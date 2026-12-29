import { useEffect, useState } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import type { Language } from "@/lib/language";
import { recoveryMessage, requestErrorStatus } from "./request.mjs";

export type Api = ReturnType<typeof useApi>;
export class ApiError extends Error {
  constructor(
    public status: number,
    public code?: string,
  ) {
    super(String(status));
  }
}

async function errorCode(response: Response): Promise<string | undefined> {
  try {
    const body = (await response.json()) as { code?: unknown };
    return typeof body?.code === "string" ? body.code : undefined;
  } catch {
    return undefined;
  }
}

export async function read<T>(api: Api, path: string, init?: RequestInit): Promise<T> {
  const response = await api("/api/v1" + path, { cache: "no-store", ...init });
  if (!response.ok) throw new ApiError(response.status, await errorCode(response));
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
export function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
export function useResource<T>(path: string | null, revision = 0, retain = false) {
  const api = useApi();
  const [result, setResult] = useState<{
    path: string;
    revision: number;
    value?: T;
    status?: number;
  }>();
  useEffect(() => {
    if (!path) return;
    let current = true;
    const abort = new AbortController();
    read<T>(api, path, { signal: abort.signal })
      .then((value) => {
        if (current) setResult({ path, revision, value });
      })
      .catch((reason) => {
        if (current)
          setResult({
            path,
            revision,
            status: reason instanceof ApiError ? reason.status : requestErrorStatus(reason),
          });
      });
    return () => {
      current = false;
      abort.abort();
    };
  }, [api, path, revision]);
  return result && result.path === path && (retain || result.revision === revision)
    ? result
    : undefined;
}
export function useMutation() {
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<number | undefined>();
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setStatus(undefined);
    try {
      await action();
      setRevision((value) => value + 1);
    } catch (error) {
      setStatus(error instanceof ApiError ? error.status : requestErrorStatus(error));
    } finally {
      setBusy(false);
    }
  }
  return {
    revision,
    busy,
    status,
    run,
    refresh: () => {
      setStatus(undefined);
      setRevision((v) => v + 1);
    },
  };
}
const words = {
  en: {
    loading: "Loading…",
    failed: "Could not complete the request. Try again.",
    invalid: "Check the values entered and try again.",
    forbidden: "Your account does not have permission for this action.",
    conflict:
      "The record changed or the request conflicts with an existing record. Refresh and check the details.",
    retry: "Refresh",
    previous: "Previous page",
    next: "Next page",
  },
  fr: {
    loading: "Chargement…",
    failed: "Impossible de terminer la demande. Réessayez.",
    invalid: "Vérifiez les valeurs saisies et réessayez.",
    forbidden: "Votre compte n’est pas autorisé à effectuer cette action.",
    conflict:
      "La fiche a changé ou la demande est incompatible avec une fiche existante. Actualisez et vérifiez les détails.",
    retry: "Actualiser",
    previous: "Page précédente",
    next: "Page suivante",
  },
};
export function Feedback({
  language,
  status,
  loading = false,
  retry,
}: {
  language: Language;
  status?: number;
  loading?: boolean;
  retry?: () => void;
}) {
  const t = words[language];
  if (status !== undefined)
    return (
      <div role="alert" className="space-x-3 text-sm text-destructive">
        {recoveryMessage(language, status) ??
          (status === 403
            ? t.forbidden
            : status === 409
              ? t.conflict
              : status === 400 || status === 422
                ? t.invalid
                : t.failed)}{" "}
        {retry && (
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            {t.retry}
          </Button>
        )}
      </div>
    );
  return loading ? (
    <p role="status" className="animate-pulse text-sm text-muted-foreground">
      {t.loading}
    </p>
  ) : null;
}
export function Pager({
  page,
  count,
  setPage,
  language,
}: {
  page: number;
  count: number;
  setPage: (value: number) => void;
  language: Language;
}) {
  if (!page && count < 50) return null;
  return (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" disabled={!page} onClick={() => setPage(page - 1)}>
        {words[language].previous}
      </Button>
      <Button variant="outline" size="sm" disabled={count < 50} onClick={() => setPage(page + 1)}>
        {words[language].next}
      </Button>
    </div>
  );
}
export const selectClass = "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm";
