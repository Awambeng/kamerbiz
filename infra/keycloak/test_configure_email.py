import importlib.util
import pathlib
import tempfile
import json
import io
from unittest.mock import patch
from contextlib import redirect_stdout
import unittest

spec = importlib.util.spec_from_file_location("configure_email", pathlib.Path(__file__).with_name("configure-email.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class EmailSetupTest(unittest.TestCase):
    def capture(self):
        return {"KEYCLOAK_ADMIN_URL": "http://localhost:8081", "KEYCLOAK_EMAIL_LOCAL_CAPTURE": "true",
                "SMTP_HOST": "mailpit", "SMTP_PORT": "1025", "SMTP_FROM": "accounts@kamerbiz.test",
                "SMTP_AUTH": "false", "SMTP_STARTTLS": "false"}

    def test_local_capture_does_not_change_verification_policy_by_default(self):
        base, payload = module.email_settings(self.capture())
        self.assertEqual(base, "http://localhost:8081")
        self.assertNotIn("verifyEmail", payload)
        self.assertEqual(payload["smtpServer"]["host"], "mailpit")
        self.assertNotIn("password", payload["smtpServer"])

    def test_local_capture_cannot_configure_remote_or_arbitrary_servers(self):
        for key, value in (("KEYCLOAK_ADMIN_URL", "https://identity.example.com"), ("SMTP_HOST", "smtp.example.com"), ("SMTP_PORT", "25")):
            env = self.capture()
            env[key] = value
            with self.assertRaises(ValueError):
                module.email_settings(env)

    def test_production_requires_authenticated_starttls_and_credentials(self):
        env = {"KEYCLOAK_ADMIN_URL": "https://identity.example.com", "SMTP_HOST": "smtp.example.com", "SMTP_FROM": "accounts@example.com"}
        with self.assertRaises(ValueError):
            module.email_settings(env)
        env.update(SMTP_USERNAME="fixture", SMTP_PASSWORD="synthetic-only")
        self.assertEqual(module.email_settings(env)[1]["smtpServer"]["starttls"], "true")
        for key in ("SMTP_AUTH", "SMTP_STARTTLS"):
            with self.assertRaises(ValueError):
                module.email_settings(dict(env, **{key: "false"}))

    def test_password_file_and_explicit_policy(self):
        with tempfile.NamedTemporaryFile(mode="w+") as secret:
            secret.write("synthetic-only\n")
            secret.flush()
            env = {"SMTP_HOST": "smtp.example.com", "SMTP_FROM": "accounts@example.com", "SMTP_USERNAME": "fixture",
                   "SMTP_PASSWORD_FILE": secret.name, "KEYCLOAK_VERIFY_EMAIL": "true"}
            payload = module.email_settings(env)[1]
            self.assertEqual(payload["smtpServer"]["password"], "synthetic-only")
            self.assertTrue(payload["verifyEmail"])

    def test_unsafe_urls_headers_ports_and_ambiguous_policies_are_rejected(self):
        for key, value in (("KEYCLOAK_ADMIN_URL", "http://identity.example.com"), ("KEYCLOAK_ADMIN_URL", "https://user:password@example.com"),
                           ("SMTP_FROM", "user@example.com\r\nBcc: victim@example.com"), ("SMTP_PORT", "70000"), ("KEYCLOAK_VERIFY_EMAIL", "maybe")):
            env = self.capture()
            env[key] = value
            with self.assertRaises(ValueError):
                module.email_settings(env)


class EmailAdminUpdateTest(unittest.TestCase):
    def env(self):
        return {"KEYCLOAK_ADMIN": "fixture", "KEYCLOAK_ADMIN_PASSWORD": "synthetic-only", "KEYCLOAK_EMAIL_LOCAL_CAPTURE": "true",
                "SMTP_HOST": "mailpit", "SMTP_PORT": "1025", "SMTP_FROM": "accounts@kamerbiz.test", "SMTP_AUTH": "false", "SMTP_STARTTLS": "false"}

    def response(self, body):
        class Response(io.BytesIO):
            def __enter__(self):
                return self
            def __exit__(self, *args):
                self.close()
        return Response(json.dumps(body).encode())

    def test_update_only_changes_smtp_and_preserves_provider_policy(self):
        with patch.object(module.urllib.request, "urlopen", side_effect=[self.response({"access_token": "synthetic"}), self.response({"smtpServer": {}, "verifyEmail": False, "identityProviders": [{"alias": "google"}]}), self.response({})]) as api:
            with redirect_stdout(io.StringIO()):
                module.configure(self.env())
            request = api.call_args_list[-1].args[0]
            self.assertEqual(set(json.loads(request.data)), {"smtpServer"})
            self.assertEqual(request.method, "PUT")

    def test_existing_different_sender_is_not_replaced_implicitly(self):
        with patch.object(module.urllib.request, "urlopen", side_effect=[self.response({"access_token": "synthetic"}), self.response({"smtpServer": {"host": "existing.example.invalid"}})]) as api:
            with self.assertRaises(ValueError):
                module.configure(self.env())
            self.assertEqual(api.call_count, 2)
