#!/usr/bin/env python3
"""Configure Google through Keycloak Admin REST; secrets stay out of CLI arguments/logs."""
import json
import os
import sys
import urllib.parse
import urllib.request


def require_safe_linking(executions):
    active = {}
    disabled_level = None
    for step in executions:
        level = step.get("level", 0)
        if disabled_level is not None:
            if level > disabled_level:
                continue
            disabled_level = None
        if step.get("requirement") == "DISABLED":
            disabled_level = level
            continue
        if step.get("providerId"):
            active[step["providerId"]] = step.get("requirement")
    if (active.get("idp-confirm-link") != "REQUIRED"
            or active.get("idp-username-password-form") != "REQUIRED"
            or {"idp-auto-link", "idp-detect-existing-broker-user"} & active.keys()):
        raise ValueError("Restore standard First Broker Login confirmation and reauthentication before enabling Google")


def configure(env=os.environ):
    base = env.get("KEYCLOAK_ADMIN_URL", "http://localhost:8081").rstrip("/")
    realm = env.get("KEYCLOAK_REALM", "kamerbiz")
    if not base.startswith("https://") and urllib.parse.urlparse(base).hostname not in ("localhost", "127.0.0.1"):
        raise ValueError("Use HTTPS for a remote Keycloak server")
    client = env["GOOGLE_CLIENT_ID"]
    if env.get("GOOGLE_CLIENT_SECRET_FILE"):
        with open(env["GOOGLE_CLIENT_SECRET_FILE"], encoding="utf-8") as source:
            secret = source.read().strip()
    else:
        secret = env.get("GOOGLE_CLIENT_SECRET", "").strip()
    password = env["KEYCLOAK_ADMIN_PASSWORD"]
    if not client or not secret:
        raise ValueError("Google credentials are required")
    data = urllib.parse.urlencode({"client_id": "admin-cli", "grant_type": "password", "username": env["KEYCLOAK_ADMIN"], "password": password}).encode()
    with urllib.request.urlopen(urllib.request.Request(base + "/realms/master/protocol/openid-connect/token", data=data), timeout=20) as response:
        token = json.load(response)["access_token"]

    def api(path, method="GET", body=None):
        request = urllib.request.Request(base + "/admin/realms/" + urllib.parse.quote(realm, safe="") + "/" + path, method=method,
            data=None if body is None else json.dumps(body).encode(),
            headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
        with urllib.request.urlopen(request, timeout=20) as response:
            return json.load(response) if response.status != 204 and response.headers.get("Content-Length") != "0" else None

    # Refuse to enable an identity provider against an altered auto-link flow.
    executions = api("authentication/flows/first%20broker%20login/executions")
    require_safe_linking(executions)
    provider = {"alias": "google", "providerId": "google", "displayName": "Google", "enabled": True,
        "trustEmail": False, "storeToken": False, "linkOnly": False, "firstBrokerLoginFlowAlias": "first broker login",
        "config": {"clientId": client, "clientSecret": secret, "defaultScope": "openid email profile", "syncMode": "IMPORT", "useJwksUrl": "true"}}
    instances = api("identity-provider/instances")
    exists = any(row["alias"] == "google" for row in instances)
    api("identity-provider/instances" + ("/google" if exists else ""), "PUT" if exists else "POST", provider)
    print("Google enabled. Register the exact broker callback URL in Google Cloud:")
    print(base + "/realms/" + urllib.parse.quote(realm, safe="") + "/broker/google/endpoint")


if __name__ == "__main__":
    try:
        configure()
    except Exception as error:
        # Do not echo HTTP response bodies, tokens or credential values.
        print("Google setup failed: " + (str(error) if isinstance(error, (ValueError, KeyError)) else type(error).__name__), file=sys.stderr)
        sys.exit(1)
