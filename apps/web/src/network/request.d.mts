export const REQUEST_TIMEOUT_MS: number;
export const UPLOAD_TIMEOUT_MS: number;
export function request(
  input: RequestInfo | URL,
  init?: RequestInit,
  options?: { timeoutMs?: number; getAccessToken?: () => Promise<string> },
): Promise<Response>;
export function requestErrorStatus(error: unknown): number;
export function recoveryMessage(language: "en" | "fr", status: number): string | undefined;
