import assert from "node:assert/strict";
import test from "node:test";
import { inviteError } from "./teamInvite.mjs";

test("agent accounts get their own join message", () => {
  assert.equal(inviteError({ status: 403, code: "AGENT_ACCOUNT" }), "agent");
});

test("unverified accounts are asked to verify the email", () => {
  assert.equal(inviteError({ status: 403, code: "VERIFIED_EMAIL_REQUIRED" }), "email");
});

test("unknown failures fall back to the invitation message", () => {
  assert.equal(inviteError({ status: 404 }), "unknown");
  assert.equal(inviteError(new Error("network")), "unknown");
  assert.equal(inviteError(undefined), "unknown");
});
