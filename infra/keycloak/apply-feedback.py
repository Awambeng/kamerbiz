#!/usr/bin/env python3
"""Update existing realms without replacing users, provider credentials or SMTP."""
import json
import os
import urllib.parse
import urllib.request


def configure(env=os.environ):
    base = env.get("KEYCLOAK_ADMIN_URL", "http://localhost:8081").rstrip("/")
    parsed = urllib.parse.urlparse(base)
    if parsed.scheme != "https" and parsed.hostname not in ("localhost", "127.0.0.1"):
        raise ValueError("Remote Keycloak requires HTTPS")
    credentials = urllib.parse.urlencode({"client_id": "admin-cli", "grant_type": "password", "username": env["KEYCLOAK_ADMIN"], "password": env["KEYCLOAK_ADMIN_PASSWORD"]}).encode()
    with urllib.request.urlopen(urllib.request.Request(base + "/realms/master/protocol/openid-connect/token", data=credentials), timeout=20) as response:
        token = json.load(response)["access_token"]
    root = base + "/admin/realms/" + urllib.parse.quote(env.get("KEYCLOAK_REALM", "kamerbiz"), safe="")
    def api(path="", method="GET", body=None):
        request = urllib.request.Request(root + path, method=method, headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"}, data=None if body is None else json.dumps(body).encode())
        with urllib.request.urlopen(request, timeout=20) as response:
            return None if response.status == 204 else json.load(response)
    realm = api()
    update = {"verifyEmail": True}
    if not realm.get("smtpServer", {}).get("host"):
        if parsed.hostname not in ("localhost", "127.0.0.1"):
            raise ValueError("Configure SMTP before requiring email verification")
        update["smtpServer"] = {"host": "mailpit", "port": "1025", "from": "accounts@kamerbiz.test", "fromDisplayName": "KamerBiz", "auth": "false", "starttls": "false", "ssl": "false"}
    api(method="PUT", body=update)
    clients = api("/clients?clientId=kamerbiz-web")
    for client in clients:
        api("/clients/" + client["id"], "PUT", {"fullScopeAllowed": False})
    account_client = api("/clients?clientId=account")[0]
    view_role = api("/clients/" + account_client["id"] + "/roles/view-profile")
    for client in clients:
        api("/clients/" + client["id"] + "/scope-mappings/clients/" + account_client["id"], "POST", [view_role])
    for action in api("/authentication/required-actions"):
        if action["alias"] == "UPDATE_EMAIL":
            action["enabled"] = True
            api("/authentication/required-actions/UPDATE_EMAIL", "PUT", action)
    providers = api("/identity-provider/instances")
    google = next((p for p in providers if p["alias"] == "google"), None)
    if google and all(google.get("config", {}).get(k) for k in ("clientId", "clientSecret")):
        # The same linking safeguards as configure-google.py apply to existing providers.
        import importlib.util
        from pathlib import Path
        spec = importlib.util.spec_from_file_location("google_setup", Path(__file__).with_name("configure-google.py"))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        module.require_safe_linking(api("/authentication/flows/first%20broker%20login/executions"))
        google["enabled"] = True
        api("/identity-provider/instances/google", "PUT", google)
        print("Google enabled; existing credentials preserved.")
    else:
        print("Google needs a client ID and secret. Configure them with configure-google.py.")
    print("Email verification enabled; SMTP preserved/configured; web full scope disabled.")


if __name__ == "__main__":
    try:
        configure()
    except Exception as error:
        print("Realm update failed: " + type(error).__name__ + ". Check local services and admin access; no secrets were logged.")
        raise SystemExit(1)
