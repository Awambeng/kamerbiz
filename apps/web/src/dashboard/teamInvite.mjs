/**
 * @param {unknown} failure
 * @returns {"agent" | "email" | "unknown"}
 */
export function inviteError(failure) {
  const code = failure && typeof failure === "object" ? failure.code : undefined;
  if (code === "AGENT_ACCOUNT") return "agent";
  if (code === "VERIFIED_EMAIL_REQUIRED") return "email";
  return "unknown";
}
