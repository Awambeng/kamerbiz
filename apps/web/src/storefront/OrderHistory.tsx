import { request } from "../network/request.mjs";
import { useEffect, useState } from "react";
import type { Language } from "@/lib/language";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatMoney } from "@/lib/utils";
import { orderStatusLabel } from "@/orders/orderStatus";
type Entry = {
  kind: "ORDER" | "FULFILMENT" | "PAYMENT" | "REFUND" | "RETURN";
  status: string;
  occurredAt: string;
  amount: number | null;
};
const words = {
  en: {
    history: "Order and payment history",
    loading: "Loading history…",
    failed: "Could not load the order history.",
    retry: "Try again",
    prev: "Previous page",
    next: "Next page",
    none: "No events on this page.",
    kinds: {
      ORDER: "Order",
      FULFILMENT: "Fulfilment",
      PAYMENT: "Payment",
      REFUND: "Refund",
      RETURN: "Return",
    },
    statuses: {
      VERIFIED: "Verified",
      SUBMITTED: "Submitted",
      UNPAID: "Unpaid",
      REFUNDED: "Refunded",
      RECORDED: "Recorded",
    },
  },
  fr: {
    history: "Historique de la commande et du paiement",
    loading: "Chargement de l’historique…",
    failed: "Impossible de charger l’historique.",
    retry: "Réessayer",
    prev: "Page précédente",
    next: "Page suivante",
    none: "Aucun événement sur cette page.",
    kinds: {
      ORDER: "Commande",
      FULFILMENT: "Préparation",
      PAYMENT: "Paiement",
      REFUND: "Remboursement",
      RETURN: "Retour",
    },
    statuses: {
      VERIFIED: "Vérifié",
      SUBMITTED: "Soumis",
      UNPAID: "Impayé",
      REFUNDED: "Remboursé",
      RECORDED: "Enregistré",
    },
  },
};
export default function OrderHistory({ language, token }: { language: Language; token: string }) {
  const t = words[language];
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [events, setEvents] = useState<Entry[] | null>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    setEvents(null);
    setFailed(false);
    request("/api/v1/public/orders/track/" + encodeURIComponent(token) + "/history?page=" + page, {
      signal: abort.signal,
      cache: "no-store",
    })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json() as Promise<Entry[]>;
      })
      .then((result) => {
        if (!abort.signal.aborted) setEvents(result);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [open, page, retry, token]);
  return (
    <Card className="space-y-3 p-5">
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {t.history}
      </Button>
      {open &&
        (failed ? (
          <p role="alert">
            {t.failed}{" "}
            <Button variant="outline" onClick={() => setRetry((n) => n + 1)}>
              {t.retry}
            </Button>
          </p>
        ) : events ? (
          <>
            {events.length === 0 && <p>{t.none}</p>}
            <ol className="divide-y">
              {events.map((e, i) => (
                <li key={i} className="space-y-1 py-3">
                  <p className="font-medium">
                    {t.kinds[e.kind]} ·{" "}
                    {t.statuses[e.status as keyof typeof t.statuses] ??
                      orderStatusLabel(language, e.status)}{" "}
                    {e.amount != null && "· " + formatMoney(e.amount)}
                  </p>
                  <time className="text-xs text-muted-foreground" dateTime={e.occurredAt}>
                    {new Date(e.occurredAt).toLocaleString(language + "-CM")}
                  </time>
                </li>
              ))}
            </ol>
            {(page > 0 || events.length === 50) && (
              <div className="flex gap-2">
                <Button disabled={!page} variant="outline" onClick={() => setPage((p) => p - 1)}>
                  {t.prev}
                </Button>
                <Button
                  disabled={events.length < 50}
                  variant="outline"
                  onClick={() => setPage((p) => p + 1)}
                >
                  {t.next}
                </Button>
              </div>
            )}
          </>
        ) : (
          <p role="status">{t.loading}</p>
        ))}
    </Card>
  );
}
