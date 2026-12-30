import { Fragment, useEffect, useState, type FormEvent } from "react";
import PayoutEvidence from "./PayoutEvidence";
import PaymentProofPreview from "./PaymentProofPreview";
import PayoutResponse, { receiptLabel } from "./PayoutResponse";
import { dueDate, wholeMoney } from "./Settlement";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatMoney } from "@/lib/utils";
import type { Language } from "@/lib/language";
import {
  ApiError,
  Feedback,
  json,
  Pager,
  read,
  selectClass,
  useMutation,
  useResource,
} from "./data";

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
  amountExact?: string;
  status: string;
  payoutPhone?: string;
  payoutName?: string;
  businessPhone?: string | null;
  settled?: boolean;
  dueOn?: string | null;
  overdue?: boolean;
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
  agentName: string;
  commissionIds: string[];
  hasEvidence?: boolean;
  receiptStatus?: string;
  receiptReason?: string;
  receiptAt?: string;
  receiptRevision?: number;
};
type AgentBalance = {
  agentId: string;
  agentName: string;
  pending: number;
  payable: number;
  paid: number;
  disputed: number;
  payableCount: number;
  overdue?: string;
  dueOn?: string | null;
};
const words = {
  en: {
    history: "Commission history",
    allocations: "Commissions settled",
    also: "Include other payable commissions for this agent",
    commissions: "Commissions",
    payouts: "Payout history",
    none: "No records on this page.",
    settle: "Pay agent",
    explain: "Record a transfer you have already made to the agent.",
    amount: "Amount paid (FCFA)",
    method: "Payment method",
    paidOn: "Payment date",
    reference: "Payout ID",
    reason: "Reason for dispute",
    dispute: "Report a discrepancy",
    cancel: "Cancel",
    save: "Save record",
    original: "Original commission",
    eligible: "Eligible item value",
    current: "Current commission",
    bank: "Bank transfer",
    byAgent: "Balances by agent",
    showAgent: "View agent commissions",
    showAll: "Show all agents",
    batch: "Record a batch payout",
    batchHelp: "Up to 100 payable commissions per transfer. Check the total before sending.",
    stale: "No payable commissions are available. Refresh the balance.",
    agent: "Agent",
    nameUnprovided: "Recipient name not yet provided",
    alreadyPaid: "Payout recorded",
    contact: "Contact business about payment",
    contactMissing: "This business has no contact number listed.",
    copy: "Copy number",
    copied: "Number copied",
    call: "Call business",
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
    settle: "Payer l’agent",
    explain: "Enregistrez un transfert déjà effectué à l’agent.",
    amount: "Montant versé (FCFA)",
    method: "Mode de paiement",
    paidOn: "Date du versement",
    reference: "Identifiant du versement",
    reason: "Motif de la contestation",
    dispute: "Signaler un écart",
    cancel: "Annuler",
    save: "Enregistrer",
    original: "Commission initiale",
    eligible: "Valeur admissible",
    current: "Commission actuelle",
    bank: "Virement bancaire",
    byAgent: "Soldes par agent",
    showAgent: "Voir les commissions de l’agent",
    showAll: "Afficher tous les agents",
    batch: "Enregistrer un versement groupé",
    batchHelp: "Jusqu’à 100 commissions par transfert. Vérifiez le total avant d’envoyer.",
    stale: "Aucune commission à verser. Actualisez le solde.",
    agent: "Agent",
    nameUnprovided: "Nom du bénéficiaire non renseigné",
    alreadyPaid: "Versement enregistré",
    contact: "Contacter le vendeur au sujet du versement",
    contactMissing: "Cette entreprise n’a renseigné aucun numéro de contact.",
    copy: "Copier le numéro",
    copied: "Numéro copié",
    call: "Appeler le vendeur",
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
  focus,
  payout,
}: {
  businessId?: string;
  language: Language;
  manage?: boolean;
  onChanged?: () => void;
  focus?: string | null;
  payout?: boolean;
}) {
  const api = useApi();
  const t = words[language];
  const base = businessId ? "/businesses/" + businessId : "/agent";
  const [proofPreview, setProofPreview] = useState<File | null>(null);
  const [proofInvalid, setProofInvalid] = useState<boolean | null>(false);
  const [view, setView] = useState<"commissions" | "payouts">(payout ? "payouts" : "commissions");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Commission | null>(null);
  const [action, setAction] = useState<"payout" | "dispute">("dispute");
  const [requestKey, setRequestKey] = useState("");
  const [additional, setAdditional] = useState<string[]>([]);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const mutation = useMutation();
  const [agent, setAgent] = useState<string>();
  const [balancePage, setBalancePage] = useState(0);
  const [batch, setBatch] = useState<Commission[] | null>();
  const [contactId, setContactId] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("MTN_MOMO");
  const [expanded, setExpanded] = useState<string | null>(null);
  const balances = useResource<AgentBalance[]>(
    businessId && !focus && view === "commissions"
      ? base + "/agent-balances?page=" + (balancePage ?? 0)
      : null,
    mutation.revision,
  );
  function chooseAgent(id: string | undefined) {
    setAgent(id);
    setExpanded(null);
    setSelected(null);
    setBatch(null);
    setHistoryId(null);
    setPage(0);
  }

  async function openBatch(agentId: string) {
    await mutation.run(async () => {
      const rows = await read<Commission[]>(api, base + "/agent-balances/" + agentId + "/payable");
      setBatch(rows);
      setSelected(rows[0] ?? null);
      setAdditional(rows.slice(1).map((row) => row.id));
      setAction("payout");
      setRequestKey(crypto.randomUUID());
    });
  }
  const focusQuery = focus ? "&focus=" + encodeURIComponent(focus) : "";
  const commissions = useResource<Commission[]>(
    view === "commissions"
      ? base +
          "/commissions?page=" +
          page +
          focusQuery +
          (agent && businessId ? "&agent=" + agent : "")
      : null,
    mutation.revision,
  );
  const payouts = useResource<Payout[]>(
    view === "payouts" ? base + "/payouts?page=" + page + focusQuery : null,
    mutation.revision,
  );
  const history = useResource<CommissionEvent[]>(
    historyId ? base + "/commissions/" + historyId + "/events" : null,
    mutation.revision,
  );
  useEffect(() => {
    setProofPreview(null);
    setProofInvalid(false);
  }, [selected?.id]);
  const siblings = (batch ?? commissions?.value ?? []).filter(
    (row) =>
      selected &&
      row.agentId === selected.agentId &&
      row.status === "PAYABLE" &&
      row.id !== selected.id,
  );
  const settlementAmount =
    BigInt(selected?.amountExact ?? selected?.amount ?? 0) +
    siblings.reduce(
      (total, row) =>
        total + (additional.includes(row.id) ? BigInt(row.amountExact ?? row.amount) : 0n),
      0n,
    );
  const resource = view === "commissions" ? commissions : payouts;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || mutation.busy || proofInvalid !== false) return;
    const form = new FormData(event.currentTarget);
    await mutation.run(async () => {
      if (action === "payout" && businessId) {
        const attachment = form.get("evidence");
        if (
          attachment instanceof File &&
          attachment.size &&
          (attachment.size > 2097152 ||
            !["image/jpeg", "image/png", "image/webp"].includes(attachment.type))
        )
          throw new ApiError(400);
        const recorded = await read<Payout>(
          api,
          base + "/payouts",
          json("POST", {
            requestKey,
            agentId: selected.agentId,
            commissionIds: [selected.id, ...additional],
            amount: form.get("amount"),
            method: form.get("method"),
            reference: null,
            paidOn: form.get("paidOn"),
          }),
        );
        const evidence = form.get("evidence");
        if (evidence instanceof File && evidence.size) {
          const body = new FormData();
          body.set("evidence", evidence);
          await read(api, base + "/payouts/" + recorded.id + "/evidence", { method: "POST", body });
        }
      } else {
        await read(
          api,
          base + "/commissions/" + selected.id + "/disputes",
          json("POST", { reason: form.get("reason") }),
        );
      }
      setSelected(null);
      setBatch(null);
      onChanged?.();
    });
  }
  function recordForm(c: Commission) {
    return (
      <form
        onSubmit={submit}
        className="grid w-full min-w-0 max-w-md grid-cols-[minmax(0,1fr)] gap-3 pt-2 [&_input]:min-w-0 [&_label]:min-w-0"
      >
        {action === "payout" ? (
          <>
            <p className="text-sm">
              {t.explain} {c.payoutName || t.nameUnprovided} · {c.payoutPhone}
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
              <Input name="amount" type="number" readOnly value={settlementAmount.toString()} />
            </Label>
            <Label>
              {t.method}
              <select
                className={selectClass}
                name="method"
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
              >
                {["MTN_MOMO", "ORANGE_MONEY", "BANK", "CASH"].map((v) => (
                  <option key={v} value={v}>
                    {methodLabel(v, language)}
                  </option>
                ))}
              </select>
            </Label>
            {(paymentMethod === "MTN_MOMO" || paymentMethod === "ORANGE_MONEY") && (
              <Button asChild variant="outline">
                <a href={"tel:" + (paymentMethod === "MTN_MOMO" ? "*126%23" : "%23150%23")}>
                  {language === "fr" ? "Composer " : "Dial "}
                  {paymentMethod === "MTN_MOMO" ? "*126#" : "#150#"}
                </a>
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              {language === "fr"
                ? "Versez le montant exact indiqué. Les frais opérateur restent à votre charge et ne sont pas déduits de la commission."
                : "Send the exact amount shown. You cover operator charges; they must not be deducted from the agent’s commission."}
            </p>
            <Label>
              {language === "fr"
                ? "Capture du paiement (2 Mo maximum)"
                : "Payment screenshot (up to 2 MB)"}
              <Input
                name="evidence"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={mutation.busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  const invalid = Boolean(
                    file &&
                    (!["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
                      file.size > 2097152 ||
                      file.size === 0),
                  );
                  setProofInvalid(file && !invalid ? null : invalid);
                  setProofPreview(file && !invalid ? file : null);
                }}
              />
            </Label>
            {proofPreview && (
              <PaymentProofPreview
                file={proofPreview}
                language={language}
                onInvalid={setProofInvalid}
              />
            )}
            {proofInvalid === true && (
              <p role="alert" className="text-sm text-destructive">
                {language === "fr"
                  ? "Choisissez une image JPEG, PNG ou WebP de 2 Mo maximum."
                  : "Choose a JPEG, PNG or WebP image up to 2 MB."}
              </p>
            )}
            <Label>
              {t.paidOn}
              <Input
                name="paidOn"
                required
                type="date"
                defaultValue={new Intl.DateTimeFormat("en-CA", {
                  timeZone: "Africa/Douala",
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }).format(new Date())}
              />
            </Label>
          </>
        ) : (
          <Label>
            {t.reason}
            <Input name="reason" required maxLength={500} />
          </Label>
        )}
        <div className="flex gap-2">
          {mutation.busy && (
            <p role="status" className="text-sm">
              {language === "fr" ? "Enregistrement…" : "Saving…"}
            </p>
          )}
          <Button type="submit" disabled={mutation.busy || proofInvalid !== false}>
            {t.save}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={mutation.busy}
            onClick={() => {
              setSelected(null);
              setBatch(null);
            }}
          >
            {t.cancel}
          </Button>
        </div>
      </form>
    );
  }

  function commissionDetails(c: Commission) {
    return (
      <div className="space-y-3">
        {c.status === "DISPUTED" && (
          <p className="text-sm text-muted-foreground">
            {language === "fr"
              ? businessId
                ? "Commission suspendue jusqu’à la résolution du litige par un administrateur."
                : "Commission suspendue. Contactez la boutique ; un administrateur résout le litige."
              : businessId
                ? "Commission paused until an administrator resolves the dispute."
                : "Commission paused. Contact the store; an administrator resolves the dispute."}
          </p>
        )}{" "}
        {!businessId && (c.status === "DISPUTED" || (c.status === "PAYABLE" && !c.settled)) && (
          <div className="space-y-2">
            <Button
              variant="outline"
              size="sm"
              aria-expanded={contactId === c.id}
              onClick={() => {
                setContactId(contactId === c.id ? undefined : c.id);
                setCopied(false);
              }}
            >
              {t.contact}
            </Button>
            {contactId === c.id &&
              (c.businessPhone ? (
                <div className="flex flex-wrap items-end gap-2">
                  <Label>
                    {t.contact}
                    <Input
                      readOnly
                      value={c.businessPhone}
                      onFocus={(event) => event.currentTarget.select()}
                    />
                  </Label>
                  {/^\+?[0-9]{6,15}$/.test(c.businessPhone.replace(/[ .()-]/g, "")) && (
                    <Button variant="outline" asChild>
                      <a href={"tel:" + c.businessPhone.replace(/[ .()-]/g, "")}>{t.call}</a>
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    onClick={() =>
                      void navigator.clipboard?.writeText(c.businessPhone!).then(
                        () => setCopied(true),
                        () => setCopied(false),
                      )
                    }
                  >
                    {t.copy}
                  </Button>
                  {copied && <span role="status">{t.copied}</span>}
                </div>
              ) : (
                <p className="text-sm">{t.contactMissing}</p>
              ))}
          </div>
        )}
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
                  setBatch(null);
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
                setBatch(null);
                setAction("dispute");
              }}
            >
              {t.dispute}
            </Button>
          </div>
        )}
        {selected?.id === c.id && !batch && recordForm(c)}
      </div>
    );
  }

  return (
    <section className="space-y-4">
      {focus && (
        <Button asChild variant="outline" size="sm">
          <a
            href={
              businessId ? "/workspace/commissions?business=" + businessId : "/agent?tab=activity"
            }
          >
            {language === "fr" ? "Voir tout le registre" : "Show full ledger"}
          </a>
        </Button>
      )}
      <p className="text-sm text-muted-foreground">
        {language === "fr"
          ? "Les commissions sont versées intégralement. Les frais opérateur ne sont pas déduits."
          : "Commissions are paid in full. Operator charges are not deducted."}
      </p>
      {!focus && (
        <div className="flex flex-wrap gap-2">
          {(["commissions", "payouts"] as const).map((v) => (
            <Button
              key={v}
              variant={view === v ? "default" : "outline"}
              aria-pressed={view === v}
              onClick={() => {
                chooseAgent(undefined);
                setHistoryId(null);
                setPage(0);
                setView(v);
              }}
            >
              {t[v]}
            </Button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            disabled={mutation.busy}
            onClick={() => {
              mutation.refresh();
              onChanged?.();
            }}
          >
            {language === "fr" ? "Actualiser" : "Refresh"}
          </Button>
        </div>
      )}
      <Feedback
        language={language}
        loading={!resource}
        status={resource?.status ?? mutation.status}
        retry={mutation.refresh}
      />
      {businessId && view === "commissions" && balances?.value && balances.value.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{t.byAgent}</h2>
            {agent && (
              <Button variant="outline" onClick={() => chooseAgent(undefined)}>
                {t.showAll}
              </Button>
            )}
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <Table aria-label={t.byAgent}>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{t.agent}</TableHead>
                  <TableHead scope="col" className="hidden lg:table-cell">
                    {t.statuses.PENDING}
                  </TableHead>
                  <TableHead scope="col">{t.statuses.PAYABLE}</TableHead>
                  <TableHead scope="col" className="hidden md:table-cell">
                    {t.statuses.PAID}
                  </TableHead>
                  <TableHead scope="col" className="hidden lg:table-cell">
                    {t.statuses.DISPUTED}
                  </TableHead>
                  <TableHead scope="col">
                    <span className="sr-only">{t.batch}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {balances.value.map((row) => (
                  <Fragment key={row.agentId}>
                    <TableRow>
                      <TableCell>
                        <button
                          type="button"
                          className="text-left text-sm font-semibold text-primary underline underline-offset-4"
                          aria-pressed={agent === row.agentId}
                          onClick={() => chooseAgent(row.agentId)}
                          aria-label={t.showAgent + " · " + (row.agentName || row.agentId)}
                        >
                          {row.agentName || t.agent}
                        </button>
                        <p className="text-xs text-muted-foreground">{row.agentId.slice(0, 8)}</p>
                        <p className="text-xs lg:hidden">
                          {t.statuses.PENDING} {formatMoney(row.pending)}
                        </p>
                        <p className="text-xs md:hidden">
                          {t.statuses.PAID} {formatMoney(row.paid)}
                        </p>
                        {Number(row.disputed) > 0 && (
                          <p className="text-xs lg:hidden">
                            {t.statuses.DISPUTED} {formatMoney(row.disputed)}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell tabular-nums">
                        {formatMoney(row.pending)}
                      </TableCell>
                      <TableCell className="font-semibold tabular-nums">
                        {formatMoney(row.payable)}
                        {BigInt(row.overdue ?? "0") > 0n && (
                          <p className="text-xs font-medium text-destructive">
                            {language === "fr" ? "En retard" : "Overdue"}: {wholeMoney(row.overdue)}
                          </p>
                        )}
                        {row.dueOn && (
                          <p className="text-xs font-normal text-muted-foreground">
                            {language === "fr" ? "Échéance" : "Due"}: {dueDate(row.dueOn, language)}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="hidden md:table-cell tabular-nums">
                        {formatMoney(row.paid)}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell tabular-nums">
                        {formatMoney(row.disputed)}
                      </TableCell>
                      <TableCell>
                        {manage && row.payableCount > 0 && (
                          <Button
                            size="sm"
                            aria-label={t.batch + " (" + row.payableCount + ")"}
                            disabled={mutation.busy}
                            onClick={() => void openBatch(row.agentId)}
                          >
                            <span className="hidden sm:inline">
                              {t.batch} ({row.payableCount})
                            </span>
                            <span className="sm:hidden">
                              {language === "fr" ? "Versement" : "Payout"} ({row.payableCount})
                            </span>
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                    {batch && selected?.agentId === row.agentId && (
                      <TableRow>
                        <TableCell colSpan={6} className="bg-secondary/20">
                          <p className="mb-3 text-sm font-semibold">
                            {row.agentName || t.agent} · {t.batchHelp}
                          </p>
                          {recordForm(selected)}
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </div>
          {batch?.length === 0 && <p role="status">{t.stale}</p>}
          <Pager
            language={language}
            count={balances.value.length}
            page={balancePage ?? 0}
            setPage={(next) => {
              chooseAgent(undefined);
              setBalancePage(next);
            }}
          />
        </section>
      )}
      {balances?.status !== undefined && (
        <Feedback language={language} status={balances.status} retry={mutation.refresh} />
      )}
      {resource?.value?.length === 0 && <p className="text-sm text-muted-foreground">{t.none}</p>}
      {commissions?.value && commissions.value.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table aria-label={t.commissions}>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">
                  {businessId
                    ? language === "fr"
                      ? "Commande / agent"
                      : "Order / agent"
                    : language === "fr"
                      ? "Commande / entreprise"
                      : "Order / business"}
                </TableHead>
                <TableHead scope="col" className="hidden md:table-cell">
                  {language === "fr" ? "Produit" : "Product"}
                </TableHead>
                <TableHead scope="col" className="hidden md:table-cell">
                  {language === "fr" ? "Statut" : "Status"}
                </TableHead>
                <TableHead scope="col" className="text-right">
                  {t.current}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {commissions.value.map((c) => (
                <Fragment key={c.id}>
                  <TableRow>
                    <TableCell>
                      <button
                        className="text-left text-xs font-semibold text-primary underline underline-offset-4"
                        type="button"
                        aria-expanded={expanded === c.id || Boolean(focus)}
                        onClick={() => {
                          setExpanded(expanded === c.id ? null : c.id);
                          setSelected(null);
                          setBatch(null);
                        }}
                      >
                        {c.orderReference} · {c.productName}
                      </button>
                      <p className="text-xs text-muted-foreground">
                        {businessId
                          ? (c.agentName || t.agent) + " · " + c.agentId.slice(0, 8)
                          : c.businessName}
                      </p>
                      <p className="text-xs md:hidden">
                        {t.statuses[c.status as keyof typeof t.statuses] ?? c.status}
                      </p>
                      {c.dueOn && (
                        <p
                          className={`text-xs ${c.overdue ? "font-medium text-destructive" : "text-muted-foreground"}`}
                        >
                          {c.overdue
                            ? language === "fr"
                              ? "En retard"
                              : "Overdue"
                            : language === "fr"
                              ? "Échéance"
                              : "Due"}
                          : {dueDate(c.dueOn, language)}
                        </p>
                      )}
                      {c.settled && c.status !== "PAID" && (
                        <p className="text-xs">{t.alreadyPaid}</p>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {c.productName} × {c.quantity}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <StatusBadge
                        value={c.status}
                        label={t.statuses[c.status as keyof typeof t.statuses] ?? c.status}
                      />
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatMoney(c.amount)}
                    </TableCell>
                  </TableRow>
                  {(expanded === c.id || focus) && (
                    <TableRow>
                      <TableCell colSpan={4} className="bg-secondary/20 p-4">
                        {commissionDetails(c)}
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {payouts?.value && payouts.value.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table aria-label={t.payouts}>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">
                  {businessId ? t.agent : language === "fr" ? "Entreprise" : "Business"}
                </TableHead>
                <TableHead scope="col">{t.reference}</TableHead>
                <TableHead scope="col" className="hidden md:table-cell">
                  {t.paidOn}
                </TableHead>
                <TableHead scope="col" className="text-right">
                  {t.amount}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payouts.value.map((p) => (
                <Fragment key={p.id}>
                  <TableRow>
                    <TableCell className="max-w-36 break-words">
                      {businessId ? p.agentName || t.agent : p.businessName}
                      <p className="text-xs text-muted-foreground">
                        {methodLabel(p.method, language)}
                      </p>
                      <p className="mt-1 text-xs">{receiptLabel(p.receiptStatus, language)}</p>
                    </TableCell>
                    <TableCell className="max-w-48 break-all">
                      <button
                        type="button"
                        className="text-left font-medium text-primary underline underline-offset-4"
                        aria-expanded={expanded === p.id || Boolean(focus)}
                        onClick={() => setExpanded(expanded === p.id ? null : p.id)}
                      >
                        {p.id.slice(0, 8)}
                      </button>
                      <p className="text-xs text-muted-foreground md:hidden">{p.paidOn}</p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{p.paidOn}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatMoney(p.amount)}
                    </TableCell>
                  </TableRow>
                  {(expanded === p.id || focus) && (
                    <TableRow>
                      <TableCell colSpan={4} className="bg-secondary/20 p-4 align-top">
                        <PayoutEvidence
                          payoutId={p.id}
                          canUpload={manage}
                          onChanged={mutation.refresh}
                          hasEvidence={p.hasEvidence}
                          businessId={businessId}
                          language={language}
                        />
                        <PayoutResponse
                          receipt={p}
                          businessId={businessId}
                          language={language}
                          onChanged={() => {
                            mutation.refresh();
                            onChanged?.();
                          }}
                        />
                        <details className="mt-4 text-xs">
                          <summary className="cursor-pointer font-medium">
                            {t.allocations} ({p.commissionIds.length})
                          </summary>
                          <ul className="mt-2 space-y-2">
                            {p.commissionIds.map((id, index) => (
                              <li key={id}>
                                <a
                                  className="font-medium text-primary underline underline-offset-4"
                                  href={
                                    businessId
                                      ? `/workspace/commissions?business=${businessId}&focus=${id}`
                                      : `/agent?tab=activity&focus=${id}`
                                  }
                                >
                                  {language === "fr" ? "Voir la commission" : "View commission"}{" "}
                                  {index + 1}
                                </a>
                              </li>
                            ))}
                          </ul>
                        </details>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {resource?.value && (
        <Pager
          page={page}
          count={resource.value.length}
          setPage={(v) => {
            setSelected(null);
            setBatch(null);
            setExpanded(null);
            setPage(v);
          }}
          language={language}
        />
      )}
    </section>
  );
}
