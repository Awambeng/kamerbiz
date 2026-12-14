import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { formatMoney } from "@/lib/utils";
import type { Language } from "@/lib/language";
import { Feedback, json, Pager, read, selectClass, useMutation, useResource } from "./data";

type Commission = {
  id: string;
  agentId: string;
  agentName: string;
  productName: string;
  orderReference: string;
  businessName: string;
  quantity: number;
  kind: string;
  value: number;
  basis: number;
  originalAmount: number;
  amount: number;
  status: string;
  payoutPhone?: string;
};
type CommissionEvent = {
  status: string;
  priorStatus: string | null;
  amount: number;
  reason: string | null;
  createdAt: string;
};
type Payout = {
  id: string;
  amount: number;
  method: string;
  reference: string;
  paidOn: string;
  businessName: string;
  commissionIds: string[];
};
const words = {
  en: {
    history: "Commission history",
    allocations: "Commissions settled",
    also: "Include other payable commissions for this agent",
    commissions: "Commissions",
    payouts: "Payout history",
    none: "No records on this page.",
    settle: "Record direct payout",
    explain: "Record a transfer you have already made to the agent.",
    amount: "Amount paid (FCFA)",
    method: "Payment method",
    paidOn: "Payment date",
    reference: "Transfer reference",
    reason: "Reason for dispute",
    dispute: "Report a discrepancy",
    cancel: "Cancel",
    save: "Save record",
    original: "Original commission",
    eligible: "Eligible item value",
    current: "Current commission",
    bank: "Bank transfer",
    cash: "Cash",
    statuses: {
      PENDING: "Pending",
      PAYABLE: "Payable",
      PAID: "Paid",
      REVERSED: "Reversed",
      DISPUTED: "Disputed",
    },
  },
  fr: {
    history: "Historique de la commission",
    allocations: "Commissions réglées",
    also: "Inclure d’autres commissions à verser à cet agent",
    commissions: "Commissions",
    payouts: "Historique des versements",
    none: "Aucun enregistrement sur cette page.",
    settle: "Enregistrer un versement direct",
    explain: "Enregistrez un transfert déjà effectué à l’agent.",
    amount: "Montant versé (FCFA)",
    method: "Mode de paiement",
    paidOn: "Date du versement",
    reference: "Référence du transfert",
    reason: "Motif de la contestation",
    dispute: "Signaler un écart",
    cancel: "Annuler",
    save: "Enregistrer",
    original: "Commission initiale",
    eligible: "Valeur admissible",
    current: "Commission actuelle",
    bank: "Virement bancaire",
    cash: "Espèces",
    statuses: {
      PENDING: "En attente",
      PAYABLE: "À verser",
      PAID: "Versée",
      REVERSED: "Annulée",
      DISPUTED: "Contestée",
    },
  },
};
function methodLabel(code: string, language: Language) {
  return (
    {
      MTN_MOMO: "MTN Mobile Money",
      ORANGE_MONEY: "Orange Money",
      BANK: words[language].bank,
      CASH: words[language].cash,
    }[code] ?? code
  );
}
export default function Ledger({
  businessId,
  language,
  manage = true,
  onChanged,
}: {
  businessId?: string;
  language: Language;
  manage?: boolean;
  onChanged?: () => void;
}) {
  const api = useApi();
  const t = words[language];
  const base = businessId ? "/businesses/" + businessId : "/agent";
  const [view, setView] = useState<"commissions" | "payouts">("commissions");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Commission | null>(null);
  const [action, setAction] = useState<"payout" | "dispute">("dispute");
  const [requestKey, setRequestKey] = useState("");
  const [additional, setAdditional] = useState<string[]>([]);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const mutation = useMutation();
  const commissions = useResource<Commission[]>(
    view === "commissions" ? base + "/commissions?page=" + page : null,
    mutation.revision,
  );
  const payouts = useResource<Payout[]>(
    view === "payouts" ? base + "/payouts?page=" + page : null,
    mutation.revision,
  );
  const history = useResource<CommissionEvent[]>(
    historyId ? base + "/commissions/" + historyId + "/events" : null,
    mutation.revision,
  );
  const siblings = (commissions?.value ?? []).filter(
    (row) =>
      selected &&
      row.agentId === selected.agentId &&
      row.status === "PAYABLE" &&
      row.id !== selected.id,
  );
  const settlementAmount =
    BigInt(selected?.amount ?? 0) +
    siblings.reduce(
      (total, row) => total + (additional.includes(row.id) ? BigInt(row.amount) : 0n),
      0n,
    );
  const resource = view === "commissions" ? commissions : payouts;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || mutation.busy) return;
    const form = new FormData(event.currentTarget);
    await mutation.run(async () => {
      if (action === "payout" && businessId) {
        await read(
          api,
          base + "/payouts",
          json("POST", {
            requestKey,
            agentId: selected.agentId,
            commissionIds: [selected.id, ...additional],
            amount: form.get("amount"),
            method: form.get("method"),
            reference: form.get("reference"),
            paidOn: form.get("paidOn"),
          }),
        );
      } else {
        await read(
          api,
          base + "/commissions/" + selected.id + "/disputes",
          json("POST", { reason: form.get("reason") }),
        );
      }
      setSelected(null);
      onChanged?.();
    });
  }
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(["commissions", "payouts"] as const).map((v) => (
          <Button
            key={v}
            variant={view === v ? "default" : "outline"}
            aria-pressed={view === v}
            onClick={() => {
              setSelected(null);
              setHistoryId(null);
              setPage(0);
              setView(v);
            }}
          >
            {t[v]}
          </Button>
        ))}
      </div>
      <Feedback
        language={language}
        loading={!resource}
        status={resource?.status ?? mutation.status}
        retry={mutation.refresh}
      />
      {resource?.value?.length === 0 && <p className="text-sm text-muted-foreground">{t.none}</p>}
      {commissions?.value?.map((c) => (
        <Card key={c.id} className="space-y-2 p-4">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="font-semibold">
              {c.productName} × {c.quantity}
            </h3>
            <strong>{formatMoney(c.amount)}</strong>
          </div>
          <p className="text-sm">
            {c.orderReference} · {businessId ? c.agentName : c.businessName} ·{" "}
            {t.statuses[c.status as keyof typeof t.statuses] ?? c.status}
          </p>
          <p className="text-xs text-muted-foreground">
            {t.eligible} {formatMoney(c.basis)} ·{" "}
            {c.kind === "PERCENT" ? c.value + "%" : formatMoney(c.value)} · {t.original}{" "}
            {formatMoney(c.originalAmount)}
          </p>
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={historyId === c.id}
            onClick={() => setHistoryId(historyId === c.id ? null : c.id)}
          >
            {t.history}
          </Button>
          {historyId === c.id && (
            <>
              <Feedback
                language={language}
                loading={!history}
                status={history?.status}
                retry={mutation.refresh}
              />
              <ol className="space-y-2">
                {history?.value?.map((event, index) => (
                  <li className="border-l-2 border-primary/25 pl-3 text-xs" key={index}>
                    <strong>
                      {t.statuses[event.status as keyof typeof t.statuses] ?? event.status}
                    </strong>{" "}
                    · {formatMoney(event.amount)} ·{" "}
                    {new Date(event.createdAt).toLocaleString(language + "-CM")}
                    {event.reason && (
                      <p className="break-words text-muted-foreground">{event.reason}</p>
                    )}
                  </li>
                ))}
              </ol>
            </>
          )}
          {manage && selected?.id !== c.id && c.status !== "DISPUTED" && (
            <div className="flex flex-wrap gap-2">
              {businessId && c.status === "PAYABLE" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelected(c);
                    setAction("payout");
                    setAdditional([]);
                    setRequestKey(crypto.randomUUID());
                  }}
                >
                  {t.settle}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelected(c);
                  setAction("dispute");
                }}
              >
                {t.dispute}
              </Button>
            </div>
          )}
          {selected?.id === c.id && (
            <form onSubmit={submit} className="grid max-w-md gap-3 pt-2">
              {action === "payout" ? (
                <>
                  <p className="text-sm">
                    {t.explain} {c.payoutPhone}
                  </p>
                  {siblings.length > 0 && (
                    <fieldset className="space-y-2">
                      <legend className="mb-2 text-sm font-semibold">{t.also}</legend>
                      {siblings.map((row) => (
                        <label className="flex gap-2 text-sm" key={row.id}>
                          <input
                            type="checkbox"
                            checked={additional.includes(row.id)}
                            onChange={(event) => {
                              setAdditional((items) =>
                                event.target.checked
                                  ? [...items, row.id]
                                  : items.filter((id) => id !== row.id),
                              );
                              setRequestKey(crypto.randomUUID());
                            }}
                          />
                          {row.orderReference} · {row.productName} · {formatMoney(row.amount)}
                        </label>
                      ))}
                    </fieldset>
                  )}
                  <Label>
                    {t.amount}
                    <Input
                      name="amount"
                      type="number"
                      readOnly
                      value={settlementAmount.toString()}
                    />
                  </Label>
                  <Label>
                    {t.method}
                    <select className={selectClass} name="method">
                      {["MTN_MOMO", "ORANGE_MONEY", "BANK", "CASH"].map((v) => (
                        <option key={v} value={v}>
                          {methodLabel(v, language)}
                        </option>
                      ))}
                    </select>
                  </Label>
                  <Label>
                    {t.reference}
                    <Input required maxLength={100} name="reference" />
                  </Label>
                  <Label>
                    {t.paidOn}
                    <Input name="paidOn" required type="date" />
                  </Label>
                </>
              ) : (
                <Label>
                  {t.reason}
                  <Input name="reason" required maxLength={500} />
                </Label>
              )}
              <div className="flex gap-2">
                <Button type="submit" disabled={mutation.busy}>
                  {t.save}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={mutation.busy}
                  onClick={() => setSelected(null)}
                >
                  {t.cancel}
                </Button>
              </div>
            </form>
          )}
        </Card>
      ))}
      {payouts?.value?.map((p) => (
        <Card key={p.id} className="space-y-1 p-4">
          <div className="flex justify-between gap-2">
            <strong>{p.businessName}</strong>
            <strong>{formatMoney(p.amount)}</strong>
          </div>
          <p className="text-sm">
            {p.paidOn} · {methodLabel(p.method, language)} · {p.reference}
          </p>
          <details className="break-words text-xs">
            <summary>
              {t.allocations} ({p.commissionIds.length})
            </summary>
            <ul>
              {p.commissionIds.map((id) => (
                <li key={id}>{id}</li>
              ))}
            </ul>
          </details>
        </Card>
      ))}
      {resource?.value && (
        <Pager
          page={page}
          count={resource.value.length}
          setPage={(v) => {
            setSelected(null);
            setPage(v);
          }}
          language={language}
        />
      )}
    </section>
  );
}
