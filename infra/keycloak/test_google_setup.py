import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location("google_setup", pathlib.Path(__file__).with_name("configure-google.py"))
setup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(setup)


class GoogleLinkingSafety(unittest.TestCase):
    def steps(self):
        return [
            {"level": 0, "requirement": "ALTERNATIVE", "authenticationFlow": True},
            {"level": 1, "providerId": "idp-confirm-link", "requirement": "REQUIRED"},
            {"level": 1, "providerId": "idp-username-password-form", "requirement": "REQUIRED"},
        ]

    def test_confirmation_and_reauthentication_are_supported(self):
        setup.require_safe_linking(self.steps())

    def test_missing_confirmation_is_rejected(self):
        with self.assertRaises(ValueError):
            setup.require_safe_linking(self.steps()[2:])

    def test_disabled_parent_does_not_count_as_confirmation(self):
        steps = self.steps()
        steps[0]["requirement"] = "DISABLED"
        with self.assertRaises(ValueError):
            setup.require_safe_linking(steps)

    def test_auto_link_and_missing_reauthentication_are_rejected(self):
        for provider in ("idp-auto-link", "idp-detect-existing-broker-user"):
            with self.assertRaises(ValueError):
                setup.require_safe_linking(self.steps() + [{"level": 0, "providerId": provider, "requirement": "REQUIRED"}])
        with self.assertRaises(ValueError):
            setup.require_safe_linking(self.steps()[:2])
