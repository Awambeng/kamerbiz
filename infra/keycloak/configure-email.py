#!/usr/bin/env python3
"""Configure Keycloak SMTP without exposing secrets in process arguments or logs."""
import json
import os
import sys
import urllib.parse
import urllib.request


def secret(env, name):
    if env.get(name + "_FILE"):
        with open(env[name + "_FILE"], encoding="utf-8") as source:
            return source.read().strip()
    return env.get(name, "")


def email_settings(env):
    base = env.get("KEYCLOAK_ADMIN_URL", "http://localhost:8081").rstrip("/")
    parsed = urllib.parse.urlparse(base)
    local = parsed.hostname in ("localhost", "127.0.0.1", "::1")
    if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username is not None or parsed.password is not None or parsed.query or parsed.fragment:
        raise ValueError("Use a valid Keycloak URL without embedded credentials")
    if parsed.scheme != "https" and not local:
        raise ValueError("Remote Keycloak requires HTTPS")
    capture = env.get("KEYCLOAK_EMAIL_LOCAL_CAPTURE") == "true"
    host = env.get("SMTP_HOST", "")
    sender = env.get("SMTP_FROM", "")
    if not host or not sender or any(c in host + sender for c in "\r\n") or "@" not in sender:
        raise ValueError("Supply the SMTP host and sender")
    try:
        port = int(env.get("SMTP_PORT", "587"))
    except ValueError:
        raise ValueError("Invalid SMTP port") from None
    if port < 1 or port > 65535:
        raise ValueError("Invalid SMTP port")
    auth = env.get("SMTP_AUTH", "true") == "true"
    tls = env.get("SMTP_STARTTLS", "true") == "true"
    if capture:
        if not local or host != "mailpit" or port != 1025 or auth or tls:
            raise ValueError("Local capture requires local Keycloak and the private mailpit:1025 service")
    elif not auth or not tls:
        raise ValueError("SMTP requires authentication and STARTTLS")
    result = {"host": host, "port": str(port), "from": sender, "fromDisplayName": "KamerBiz",
              "auth": str(auth).lower(), "starttls": str(tls).lower(), "ssl": "false"}
    if auth:
        username, password = env.get("SMTP_USERNAME", ""), secret(env, "SMTP_PASSWORD")
        if not username or not password:
            raise ValueError("Supply SMTP credentials")
        result.update(user=username, password=password)
    payload = {"smtpServer": result, "verifyEmail": True}
    if "KEYCLOAK_VERIFY_EMAIL" in env:
        if env["KEYCLOAK_VERIFY_EMAIL"] not in ("true", "false"):
            raise ValueError("Choose an explicit email verification policy")
        payload["verifyEmail"] = env["KEYCLOAK_VERIFY_EMAIL"] == "true"
    return base, payload


def configure(env=os.environ):
    base, payload = email_settings(env)
    data = urllib.parse.urlencode({"client_id": "admin-cli", "grant_type": "password",
                                  "username": env["KEYCLOAK_ADMIN"], "password": secret(env, "KEYCLOAK_ADMIN_PASSWORD")}).encode()
    with urllib.request.urlopen(urllib.request.Request(base + "/realms/master/protocol/openid-connect/token", data=data), timeout=20) as response:
        token = json.load(response)["access_token"]
    url = base + "/admin/realms/" + urllib.parse.quote(env.get("KEYCLOAK_REALM", "kamerbiz"), safe="")
    headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json"}
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=20) as response:
        current = json.load(response).get("smtpServer", {})
    old_host = current.get("host", "")
    if old_host and old_host != payload["smtpServer"]["host"] and env.get("KEYCLOAK_EMAIL_REPLACE") != "true":
        raise ValueError("SMTP is already configured; review it before explicitly choosing replacement")
    with urllib.request.urlopen(urllib.request.Request(url, method="PUT", headers=headers, data=json.dumps(payload).encode()), timeout=20):
        pass
    print("Keycloak email settings updated. Google and other realm settings were preserved.")


if __name__ == "__main__":
    try:
        configure()
    except ValueError as error:
        print("Email setup failed: " + str(error), file=sys.stderr)
        sys.exit(1)
    except (KeyError, OSError):
        print("Email setup failed. Check access, required settings and secret files. Secrets were not logged.", file=sys.stderr)
        sys.exit(1)
