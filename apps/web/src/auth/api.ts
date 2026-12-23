import { useCallback } from "react";
import { useAuth } from "./KeycloakProvider";
import { request } from "../network/request.mjs";

export function useApi() {
  const { getAccessToken } = useAuth();

  return useCallback(
    async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
      return request(input, init, { getAccessToken });
    },
    [getAccessToken],
  );
}
