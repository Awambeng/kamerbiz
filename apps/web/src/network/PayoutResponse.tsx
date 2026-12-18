import { useEffect, useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Language } from "@/lib/language";
import { Feedback, json, read, useMutation, useResource, Pager } from "./data";
export type Receipt = {
  id: string;
  receiptStatus?: string;
  receiptReason?: string;
  receiptAt?: string;
  receiptRevision?: number;
};
const labels = {
  en: {
    RECORDED: "Awaiting agent confirmation",
    CONFIRMED: "Receipt confirmed",
    DISPUTED: "Receipt disputed",
  },
  fr: {
    RECORDED: "Confirmation de l’agent attendue",
    CONFIRMED: "Réception confirmée",
    DISPUTED: "Réception contestée",
  },
};
export function receiptLabel(status: string | undefined, language: Language) {
  return labels[language][(status ?? "RECORDED") as keyof typeof labels.en] ?? status;
}
export default function PayoutResponse({
  receipt,
  businessId,
  language,
  onChanged,
}: {
  receipt: Receipt;
  businessId?: string;
  language: Language;
  onChanged: () => void;
}) {
  const fr = language === "fr";
  const api = useApi();
  const mutation = useMutation();
  const [action, setAction] = useState<"CONFIRMED" | "DISPUTED" | null>(null);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [showHistory, setShowHistory] = useState(false);
  const [page, setPage] = useState(0);
  const status = receipt.receiptStatus ?? "RECORDED";
  useEffect(() => setAction(null), [receipt.receiptRevision]);
  const history = useResource<
    { priorStatus: string; status: string; reason: string; recordedAt: string }[]
  >(
    showHistory
      ? `${businessId ? "/businesses/" + businessId : "/agent"}/payouts/${receipt.id}/responses?page=${page}`
      : null,
    mutation.revision,
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) return;
    const form = new FormData(event.currentTarget);
    await mutation.run(async () => {
      await read(
        api,
        `/agent/payouts/${receipt.id}/response`,
        json("POST", {
          requestKey: key,
          expectedRevision: receipt.receiptRevision ?? 0,
          decision: action,
          reason: action === "DISPUTED" ? String(form.get("reason") ?? "") : "",
        }),
      );
      setAction(null);
      setKey(crypto.randomUUID());
      onChanged();
    });
  }
  return (
    <div className="mt-3 space-y-3 text-sm [overflow-wrap:anywhere]">
      {receipt.receiptAt && (
        <p className="text-xs text-muted-foreground">
          {new Date(receipt.receiptAt).toLocaleString(fr ? "fr-CM" : "en-CM", {
            timeZone: "Africa/Douala",
          })}
        </p>
      )}
      {receipt.receiptReason && <p className="text-xs">{receipt.receiptReason}</p>}
      {!businessId && !action && (
        <div className="flex flex-wrap gap-2">
          {status !== "CONFIRMED" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setAction("CONFIRMED");
                setKey(crypto.randomUUID());
              }}
            >
              {fr ? "Confirmer la réception" : "Confirm receipt"}
            </Button>
          )}
          {status !== "DISPUTED" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setAction("DISPUTED");
                setKey(crypto.randomUUID());
              }}
            >
              {fr ? "Signaler un problème" : "Report a payout problem"}
            </Button>
          )}
        </div>
      )}
      {action && (
        <form onSubmit={submit} className="grid gap-3">
          {action === "CONFIRMED" ? (
            <>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" required className="mt-1" />
                {fr
                  ? "J’ai reçu la totalité du montant indiqué."
                  : "I received the full amount shown."}
              </label>
              {status === "DISPUTED" && (
                <p className="text-xs text-muted-foreground">
                  {fr
                    ? "La confirmation ne clôture pas les contestations de commissions."
                    : "Confirmation does not close commission disputes."}
                </p>
              )}
            </>
          ) : (
            <Label>
              {fr ? "Décrivez le problème" : "Describe the payout problem"}
              <Input name="reason" required maxLength={500} />
            </Label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={mutation.busy}>
              {fr ? "Enregistrer la réponse" : "Save response"}
            </Button>
            <Button
              size="sm"
              type="button"
              variant="outline"
              disabled={mutation.busy}
              onClick={() => setAction(null)}
            >
              {fr ? "Annuler" : "Cancel"}
            </Button>
          </div>
        </form>
      )}
      <Feedback language={language} status={mutation.status} retry={onChanged} />
      <Button
        size="sm"
        variant="ghost"
        aria-expanded={showHistory}
        onClick={() => setShowHistory((v) => !v)}
      >
        {fr ? "Historique des réponses" : "Response history"}
      </Button>
      {showHistory && (
        <>
          <Feedback
            language={language}
            loading={!history}
            status={history?.status}
            retry={mutation.refresh}
          />
          {history?.value && !history.value.length && (
            <p className="text-xs">
              {fr ? "Aucune réponse de l’agent." : "No agent response yet."}
            </p>
          )}
          <ul className="space-y-2">
            {history?.value?.map((event, index) => (
              <li key={index} className="rounded-lg bg-secondary/50 p-2 text-xs">
                <p>
                  {receiptLabel(event.status, language)} ·{" "}
                  {new Date(event.recordedAt).toLocaleString(fr ? "fr-CM" : "en-CM", {
                    timeZone: "Africa/Douala",
                  })}
                </p>
                {event.reason && <p>{event.reason}</p>}
              </li>
            ))}
          </ul>
          {history?.value && (
            <Pager language={language} count={history.value.length} page={page} setPage={setPage} />
          )}
        </>
      )}
    </div>
  );
}
