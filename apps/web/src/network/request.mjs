export const REQUEST_TIMEOUT_MS = 30_000;
export const UPLOAD_TIMEOUT_MS = 120_000;

// Token refresh cannot be cancelled, but its result must never dispatch a late write.
function waitForToken(getAccessToken, signal) {
  return new Promise((resolve, reject) => {
    const aborted = () => reject(signal.reason);
    signal.addEventListener("abort", aborted, { once: true });
    Promise.resolve()
      .then(() => {
        signal.throwIfAborted();
        return getAccessToken();
      })
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", aborted));
  });
}

export async function request(input, init = {}, options = {}) {
  const timeoutMs =
    options.timeoutMs ?? (init.body instanceof FormData ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS);
  const callerSignal = init.signal ?? (input instanceof Request ? input.signal : undefined);
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline;
  signal.throwIfAborted();
  const headers = new Headers(
    init.headers ?? (input instanceof Request ? input.headers : undefined),
  );
  if (options.getAccessToken) {
    const token = await waitForToken(options.getAccessToken, signal);
    signal.throwIfAborted();
    headers.set("Authorization", "Bearer " + token);
  }
  // Never replay requests here: a server may have committed a timed-out write.
  const response = await fetch(input, { ...init, headers, signal });
  // Keep the same deadline through body reads. Browsers may report AbortError
  // during a read even when the signal's actual reason is TimeoutError.
  for (const method of ["json", "text", "blob", "arrayBuffer", "formData"]) {
    const consume = response[method].bind(response);
    response[method] = async (...args) => {
      try {
        return await consume(...args);
      } catch (error) {
        if (signal.aborted) throw signal.reason;
        throw error;
      }
    };
  }
  return response;
}

export function requestErrorStatus(error) {
  return error?.name === "TimeoutError" ? -1 : 0;
}

export function recoveryMessage(language, status) {
  const fr = language === "fr";
  if (status === 401)
    return fr
      ? "Votre session a expiré. Reconnectez-vous, puis vérifiez les informations enregistrées avant de réessayer."
      : "Your session has expired. Sign in again, then check what was saved before trying again.";
  if (status === -1)
    return fr
      ? "La réponse prend trop de temps. Vérifiez votre connexion, puis actualisez pour voir si votre action a été enregistrée avant de réessayer."
      : "The response is taking too long. Check your connection, then refresh to see whether your action was saved before trying again.";
  if (status === 0)
    return fr
      ? "Connexion interrompue. Vérifiez votre connexion, puis actualisez pour voir si votre action a été enregistrée avant de réessayer."
      : "Connection interrupted. Check your connection, then refresh to see whether your action was saved before trying again.";
  return undefined;
}
