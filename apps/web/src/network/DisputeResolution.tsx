import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/utils";
import type { Language } from "@/lib/language";
import { Feedback, json, read, useMutation, useResource } from "./data";

type Resolution = {
  id: string;
  proposedSide: "VENDOR" | "AGENT";
  reason: string;
  proposedStatus: string;
  amount: number;
  status: string;
  stale: boolean;
  responseReason?: string;
};
const words = {
  en: {
    heading: "Resolve together",
    help: "Commission paused. Agree with the other party to close this dispute.",
    propose: "Propose resolution",
    reason: "Resolution note",
    waiting: "Waiting for the other party.",
    accept: "Accept resolution",
    decline: "Decline proposal",
    withdraw: "Withdraw proposal",
    stale: "The commission changed. This proposal is outdated.",
    history: "Resolution history",
    VENDOR: "Store",
    AGENT: "Agent",
    PENDING: "Pending",
    PAYABLE: "Payable",
    PAID: "Paid",
    REVERSED: "Reversed",
    ACCEPTED: "Accepted",
    DECLINED: "Declined",
    WITHDRAWN: "Withdrawn",
    STALE: "Outdated",
    declineReason: "Reason for declining",
    proposed: "Proposed status",
  },
  fr: {
    heading: "Résoudre ensemble",
    help: "Commission suspendue. Accordez-vous pour clore ce litige.",
    propose: "Proposer une résolution",
    reason: "Note de résolution",
    waiting: "En attente de l’autre partie.",
    accept: "Accepter la résolution",
    decline: "Refuser la proposition",
    withdraw: "Retirer la proposition",
    stale: "La commission a changé. Cette proposition est obsolète.",
    history: "Historique des résolutions",
    VENDOR: "Boutique",
    AGENT: "Agent",
    PENDING: "En attente",
    PAYABLE: "À verser",
    PAID: "Versée",
    REVERSED: "Annulée",
    ACCEPTED: "Acceptée",
    DECLINED: "Refusée",
    WITHDRAWN: "Retirée",
    STALE: "Obsolète",
    declineReason: "Motif du refus",
    proposed: "État proposé",
  },
};
export default function DisputeResolution({
  base,
  commissionId,
  language,
  open,
  canAct,
  onChanged,
}: {
  base: string;
  commissionId: string;
  language: Language;
  open: boolean;
  canAct: boolean;
  onChanged: () => void;
}) {
  const t = words[language],
    api = useApi(),
    mutation = useMutation();
  const path = base + "/commissions/" + commissionId + "/resolutions";
  const list = useResource<Resolution[]>(path, mutation.revision);
  const [note, setNote] = useState("");
  const pending = list?.value?.find((p) => p.status === "PENDING");
  const ours = pending?.proposedSide === (base.startsWith("/businesses/") ? "VENDOR" : "AGENT");
  const label = (status: string) => t[status as keyof typeof t] ?? status;
  async function propose(event: FormEvent) {
    event.preventDefault();
    await mutation.run(async () => {
      await read(api, path, json("POST", { reason: note }));
      setNote("");
      onChanged();
    });
  }
  async function respond(decision: string) {
    if (!pending) return;
    await mutation.run(async () => {
      await read(api, path + "/" + pending.id, json("PUT", { decision, reason: note }));
      setNote("");
      onChanged();
    });
  }
  return (
    <section className="space-y-3 rounded-lg border p-3" aria-label={t.heading}>
      <h3 className="text-sm font-semibold">{t.heading}</h3>
      {open && <p className="text-sm text-muted-foreground">{t.help}</p>}
      <Feedback
        language={language}
        loading={!list}
        status={list?.status ?? mutation.status}
        retry={mutation.refresh}
      />
      {pending && (
        <div className="space-y-2 text-sm">
          <p>
            {label(pending.proposedSide)} · {t.proposed}: {label(pending.proposedStatus)} ·{" "}
            {formatMoney(pending.amount)}
          </p>
          <p className="break-words">{pending.reason}</p>
          {pending.stale ? (
            <p>{t.stale}</p>
          ) : (
            canAct &&
            open &&
            (ours ? (
              <>
                <p>{t.waiting}</p>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={mutation.busy}
                  onClick={() => void respond("WITHDRAWN")}
                >
                  {t.withdraw}
                </Button>
              </>
            ) : (
              <div className="space-y-3">
                <Button size="sm" disabled={mutation.busy} onClick={() => void respond("ACCEPTED")}>
                  {t.accept}
                </Button>
                <form
                  className="space-y-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void respond("DECLINED");
                  }}
                >
                  <Label>
                    {t.declineReason}
                    <Input
                      required
                      maxLength={500}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </Label>
                  <Button type="submit" variant="outline" size="sm" disabled={mutation.busy}>
                    {t.decline}
                  </Button>
                </form>
              </div>
            ))
          )}
        </div>
      )}
      {canAct && open && list?.value && (!pending || pending.stale) && (
        <form onSubmit={(event) => void propose(event)} className="space-y-2">
          <Label>
            {t.reason}
            <Input
              required
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Label>
          <Button type="submit" size="sm" variant="outline" disabled={mutation.busy}>
            {t.propose}
          </Button>
        </form>
      )}
      {Boolean(list?.value?.some((p) => p.status !== "PENDING")) && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">{t.history}</summary>
          <ol className="mt-2 space-y-2 text-sm">
            {list?.value
              ?.filter((p) => p.status !== "PENDING")
              .map((p) => (
                <li key={p.id} className="break-words border-l-2 pl-2">
                  <p>
                    {label(p.status)} · {label(p.proposedSide)} · {label(p.proposedStatus)} ·{" "}
                    {formatMoney(p.amount)}
                  </p>
                  <p>{p.reason}</p>
                  {p.responseReason && <p>{p.responseReason}</p>}
                </li>
              ))}
          </ol>
        </details>
      )}
    </section>
  );
}
