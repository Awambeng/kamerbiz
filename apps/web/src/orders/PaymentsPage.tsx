import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Eye, ImageIcon, ReceiptText, Save, ShieldCheck, Smartphone, X } from "lucide-react";
import { useApi } from "../auth/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PaymentMark } from "@/components/ui/payment-method";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { QueueFilters } from "./QueueControls";
import { StatusBadge } from "@/components/ui/status-badge";

type Props = {
  businessId: string;
  language: "en" | "fr";
  role: "OWNER" | "MANAGER" | "STAFF";
  onReviewed?: () => void;
  focus?: string | null;
};
type Method = {
  id?: string;
  type: "MTN_MOMO" | "ORANGE_MONEY";
  recipientName: string;
  paymentNumber: string;
  enabled: boolean;
  withdrawalFee?: number;
};
type Submission = {
  id: string;
  orderId: string;
  orderReference: string;
  attempt: number;
  method: string;
  recipientName: string;
  paymentNumber: string;
  amount: number;
  transactionReference: string | null;
  hasEvidence: boolean;
  duplicateEvidence?: boolean;
  status: string;
  rejectionReason: string | null;
  submittedAt: string;
};

const words = {
  en: {
    title: "Payments",
    intro: "Review customer transfers and track their verification status.",
    settings: "Payment methods",
    mtn: "MTN Mobile Money",
    orange: "Orange Money",
    recipient: "Recipient name",
    number: "Payment number",
    recipientPlaceholder: "e.g. Maison Ndé",
    numberPlaceholder: "e.g. 6XX XX XX XX",
    enabled: "Accept payments with this method",
    settingsHint:
      "Customers see these numbers at checkout and on their tracking page. You confirm every transfer yourself.",
    save: "Save method",
    savingMethod: "Saving...",
    queue: "Payment proofs",
    empty: "No payments to review yet.",
    loading: "Loading payments...",
    verify: "Confirm payment",
    reject: "Reject payment",
    reason: "Explain why this payment is rejected",
    evidence: "View receipt",
    close: "Close evidence preview",
    evidenceDescription: "Payment receipt uploaded by the customer",
    saved: "Payment method saved.",
    failed: "Could not complete this action.",
    verified: "Verified",
    rejected: "Rejected",
    submitted: "Awaiting verification",
    reference: "Transaction reference",
    amount: "Amount",
    attempt: "Attempt",
    note: "Confirm the transfer in your own Mobile Money account first. A receipt on its own is not proof of payment.",
    ownerOnly:
      "Only the shop owner can change payment instructions. Owners and managers can review payments.",
  },
  fr: {
    title: "Paiements",
    intro: "Vérifiez les transferts des clients et suivez leur statut.",
    settings: "Moyens de paiement",
    mtn: "MTN Mobile Money",
    orange: "Orange Money",
    recipient: "Nom du bénéficiaire",
    number: "Numéro de paiement",
    recipientPlaceholder: "ex. Maison Ndé",
    numberPlaceholder: "ex. 6XX XX XX XX",
    enabled: "Accepter les paiements avec ce moyen",
    settingsHint:
      "Les clients voient ces numéros au paiement et sur leur page de suivi. C'est vous qui vérifiez chaque transfert.",
    save: "Enregistrer",
    savingMethod: "Enregistrement...",
    queue: "Preuves de paiement",
    empty: "Aucun paiement à vérifier pour le moment.",
    loading: "Chargement des paiements...",
    verify: "Vérifier le paiement",
    reject: "Refuser le paiement",
    reason: "Expliquez le motif du refus",
    evidence: "Voir le reçu",
    close: "Fermer l’aperçu de la preuve",
    evidenceDescription: "Reçu de paiement envoyé par le client",
    saved: "Moyen de paiement enregistré.",
    failed: "Impossible de terminer cette action.",
    verified: "Vérifié",
    rejected: "Refusé",
    submitted: "En attente de vérification",
    reference: "Référence de transaction",
    amount: "Montant",
    attempt: "Tentative",
    note: "Vérifiez d'abord le transfert dans votre propre compte Mobile Money. Un reçu seul ne prouve pas le paiement.",
    ownerOnly:
      "Seul le propriétaire peut modifier les instructions de paiement. Le propriétaire et les responsables peuvent vérifier les paiements.",
  },
} as const;
const money = (value: number) =>
  new Intl.NumberFormat("fr-CM").format(value).replace(/[\u202f\u00a0]/g, " ") + " FCFA";

export default function PaymentsPage({ businessId, language, role, onReviewed, focus }: Props) {
  const api = useApi();
  const t = words[language];
  const [methods, setMethods] = useState<Method[]>([
    { type: "MTN_MOMO", recipientName: "", paymentNumber: "", enabled: false },
    { type: "ORANGE_MONEY", recipientName: "", paymentNumber: "", enabled: false },
  ]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");

  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [methodsReady, setMethodsReady] = useState(false);
  const [methodAttempt, setMethodAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rowTrigger = useRef<HTMLButtonElement | null>(null);
  const queueHeading = useRef<HTMLHeadingElement>(null);
  const [rejecting, setRejecting] = useState(false);
  const item = submissions.find((entry) => entry.id === selectedId);
  const fr = language === "fr";
  const statusLabel = (status: string) =>
    status === "VERIFIED" ? t.verified : status === "REJECTED" ? t.rejected : t.submitted;

  const loadVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    setError("");
    try {
      const paymentResponse = await api(
        `/api/v1/businesses/${businessId}/payments/page?page=${page}${focus ? "&focus=" + encodeURIComponent(focus) : "&search=" + encodeURIComponent(search) + "&status=" + statusFilter}`,
      );
      if (!paymentResponse.ok) throw new Error();
      const result = (await paymentResponse.json()) as { entries: Submission[]; hasNext: boolean };
      if (version !== loadVersion.current) return;
      setSubmissions(result.entries);
      setHasNext(result.hasNext);
    } catch {
      if (version === loadVersion.current) setError(t.failed);
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [api, businessId, page, focus, search, statusFilter, t.failed]);

  useEffect(() => {
    let active = true;
    setMethodsReady(false);
    async function loadMethods() {
      const methodResponse = await api(`/api/v1/businesses/${businessId}/payment-methods`);
      if (!methodResponse.ok) throw new Error();
      const saved = (await methodResponse.json()) as Method[];
      if (!active) return;
      setMethods(
        ["MTN_MOMO", "ORANGE_MONEY"].map(
          (type) =>
            saved.find((item) => item.type === type) ?? {
              type: type as Method["type"],
              recipientName: "",
              paymentNumber: "",
              enabled: false,
            },
        ),
      );
      setMethodsReady(true);
    }
    void loadMethods().catch(() => {
      if (active) setError(t.failed);
    });
    return () => {
      active = false;
    };
  }, [api, businessId, methodAttempt, t.failed]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(
    () => () => {
      if (evidenceUrl) URL.revokeObjectURL(evidenceUrl);
    },
    [evidenceUrl],
  );

  function updateMethod(
    type: Method["type"],
    field: "recipientName" | "paymentNumber" | "enabled" | "withdrawalFee",
    value: string | boolean | number,
  ) {
    setMethods((current) =>
      current.map((method) => (method.type === type ? { ...method, [field]: value } : method)),
    );
  }

  async function save(method: Method) {
    setBusy(method.type);
    setError("");
    setNotice("");
    try {
      const response = await api(`/api/v1/businesses/${businessId}/payment-methods`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: method.type,
          withdrawalFee: method.withdrawalFee ?? 0,
          recipientName: method.recipientName,
          paymentNumber: method.paymentNumber,
          enabled: method.enabled,
        }),
      });
      if (!response.ok) throw new Error();
      const saved = (await response.json()) as Method;
      setMethods((current) => current.map((item) => (item.type === saved.type ? saved : item)));
      setNotice(t.saved);
    } catch {
      setError(t.failed);
    } finally {
      setBusy("");
    }
  }

  async function review(item: Submission, decision: "VERIFIED" | "REJECTED") {
    const note = decision === "REJECTED" ? reason.trim() : "";
    if (decision === "REJECTED" && !note.trim()) {
      setError(t.failed);
      return;
    }
    setBusy(item.id);
    setError("");
    setNotice("");
    try {
      const response = await api(`/api/v1/businesses/${businessId}/payments/${item.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason: note }),
      });
      if (!response.ok) throw new Error();
      onReviewed?.();
      setSelectedId(null);
      await load();
    } catch {
      setError(t.failed);
    } finally {
      setBusy("");
    }
  }

  async function showEvidence(item: Submission) {
    setBusy(item.id);
    setError("");
    try {
      const response = await api(`/api/v1/businesses/${businessId}/payments/${item.id}/evidence`);
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      setEvidenceUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return url;
      });
    } catch {
      setError(t.failed);
    } finally {
      setBusy("");
    }
  }

  const canConfigure = role === "OWNER";
  const canReview = role !== "STAFF";
  return (
    <section className="space-y-5">
      {focus && (
        <Button asChild variant="outline" size="sm">
          <a href={"/workspace/payments?business=" + businessId}>
            {language === "fr" ? "Voir toute la liste" : "Show full list"}
          </a>
        </Button>
      )}
      <header>
        <h1
          ref={queueHeading}
          tabIndex={-1}
          className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
        >
          {t.title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{t.intro}</p>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/25 bg-destructive/8 px-4 py-3 text-sm text-destructive"
        >
          {error}
          {!methodsReady && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMethodAttempt((v) => v + 1)}
            >
              {language === "fr" ? "Réessayer" : "Retry"}
            </Button>
          )}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-success/25 bg-success/8 px-4 py-3 text-sm text-success"
        >
          {notice}
        </p>
      )}

      {!focus && (
        <details className="rounded-xl border border-border bg-card px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold">{t.settings}</summary>
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div>
                <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">
                  {t.settingsHint}
                </p>
              </div>
              <Badge variant="outline" className="shrink-0">
                <Smartphone className="size-3" aria-hidden="true" />
                Mobile Money
              </Badge>
            </div>
            {!canConfigure && (
              <p className="rounded-xl border border-border bg-secondary/50 px-4 py-3 text-xs text-muted-foreground">
                {t.ownerOnly}
              </p>
            )}
            <div className="grid items-start gap-4 md:grid-cols-2">
              {methods.map((method) => {
                const isMtn = method.type === "MTN_MOMO";
                const name = isMtn ? t.mtn : t.orange;
                const fieldId = isMtn ? "mtn" : "orange";
                const saving = busy === method.type;
                return (
                  <Card key={method.type} className="overflow-hidden shadow-card">
                    <div
                      className={`flex items-center justify-between gap-3 border-b border-border/50 px-4 py-3.5 ${
                        isMtn
                          ? "bg-[linear-gradient(100deg,rgba(255,203,5,0.04),rgba(255,203,5,0.34))] dark:bg-[linear-gradient(100deg,rgba(255,203,5,0.06),rgba(255,203,5,0.2))]"
                          : "bg-[linear-gradient(100deg,rgba(255,121,0,0.03),rgba(255,121,0,0.2))] dark:bg-[linear-gradient(100deg,rgba(255,121,0,0.05),rgba(255,121,0,0.18))]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <PaymentMark type={method.type} className="h-10 w-14 rounded-lg" />
                        <CardTitle className="truncate text-[0.95rem]">{name}</CardTitle>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={method.enabled}
                        aria-label={`${t.enabled}: ${name}`}
                        disabled={!canConfigure || !methodsReady}
                        onClick={() => updateMethod(method.type, "enabled", !method.enabled)}
                        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
                          method.enabled
                            ? "bg-primary"
                            : "bg-input shadow-[inset_0_1px_2px_rgb(23_61_50/0.18)]"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 size-6 rounded-full shadow-[0_1px_2px_rgb(23_61_50/0.3)] transition-transform duration-200 ease-out-expo ${
                            method.enabled
                              ? "translate-x-5 bg-primary-foreground"
                              : "translate-x-0 bg-card"
                          }`}
                        />
                      </button>
                    </div>
                    <CardContent className="space-y-4 px-4 pb-4 pt-4 sm:px-4">
                      <label htmlFor={`${fieldId}-recipient`} className="block space-y-1.5">
                        <span className="text-xs font-semibold text-foreground">{t.recipient}</span>
                        <Input
                          id={`${fieldId}-recipient`}
                          className="h-11 rounded-lg"
                          disabled={!canConfigure || !methodsReady}
                          maxLength={160}
                          placeholder={t.recipientPlaceholder}
                          value={method.recipientName}
                          onChange={(event) =>
                            updateMethod(method.type, "recipientName", event.target.value)
                          }
                        />
                      </label>
                      <label htmlFor={`${fieldId}-number`} className="block space-y-1.5">
                        <span className="text-xs font-semibold text-foreground">{t.number}</span>
                        <Input
                          id={`${fieldId}-number`}
                          className="h-11 rounded-lg font-mono tracking-wide"
                          disabled={!canConfigure || !methodsReady}
                          maxLength={32}
                          inputMode="tel"
                          autoComplete="tel"
                          placeholder={t.numberPlaceholder}
                          value={method.paymentNumber}
                          onChange={(event) =>
                            updateMethod(method.type, "paymentNumber", event.target.value)
                          }
                        />
                      </label>
                      {canConfigure && (
                        <>
                          <Label>
                            {language === "fr"
                              ? "Frais de retrait facturés au client (FCFA)"
                              : "Customer withdrawal charge (FCFA)"}
                            <Input
                              type="number"
                              min="0"
                              max="100000"
                              step="1"
                              value={method.withdrawalFee ?? 0}
                              onChange={(event) =>
                                updateMethod(
                                  method.type,
                                  "withdrawalFee",
                                  Number(event.target.value),
                                )
                              }
                            />
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            {language === "fr"
                              ? "Montant fixe ajouté au total avant la commande. Vérifiez votre tarif opérateur."
                              : "A fixed charge added to the total before ordering. Check your operator’s tariff."}
                          </p>
                          <Button
                            className="w-full rounded-lg"
                            disabled={
                              !methodsReady ||
                              saving ||
                              !method.recipientName.trim() ||
                              !method.paymentNumber.trim()
                            }
                            onClick={() => void save(method)}
                          >
                            <Save className="size-4" aria-hidden="true" />
                            {saving ? t.savingMethod : t.save}
                          </Button>
                        </>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </details>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <ReceiptText className="size-4 text-muted-foreground" aria-hidden="true" />
            {t.queue}
          </h2>
        </div>
        {!focus && (
          <QueueFilters
            language={language}
            label={fr ? "Rechercher un paiement" : "Find a payment"}
            hint={fr ? "Référence de commande ou de transaction" : "Order or transaction reference"}
            statuses={["SUBMITTED", "VERIFIED", "REJECTED"].map((value) => ({
              value,
              label: statusLabel(value),
            }))}
            status={statusFilter}
            onStatus={(value) => {
              setPage(0);
              setStatusFilter(value);
            }}
            onSearch={(value) => {
              setPage(0);
              setSearch(value);
            }}
          />
        )}

        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((item) => (
              <div key={item} className="h-36 animate-pulse rounded-2xl bg-secondary/60" />
            ))}
            <p className="sr-only">{t.loading}</p>
          </div>
        ) : submissions.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="size-5" aria-hidden="true" />}
            title={
              search || statusFilter
                ? fr
                  ? "Aucun paiement ne correspond aux filtres."
                  : "No payments match these filters."
                : t.empty
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <Table aria-label={t.queue} className="[&_td]:py-2.5">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{fr ? "Commande" : "Order"}</TableHead>
                  <TableHead scope="col" className="hidden lg:table-cell">
                    {t.reference}
                  </TableHead>
                  <TableHead scope="col" className="hidden md:table-cell">
                    {fr ? "Statut" : "Status"}
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    {t.amount}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {submissions.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={(event) => {
                          rowTrigger.current = event.currentTarget;
                          setRejecting(false);
                          setReason("");
                          setSelectedId(entry.id);
                        }}
                        className="break-all text-left font-mono text-xs font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-current"
                      >
                        {entry.orderReference}
                        <span className="sr-only">
                          {" "}
                          · {t.attempt} {entry.attempt}
                        </span>
                      </button>
                      <p className="text-xs text-muted-foreground">
                        {entry.method === "MTN_MOMO" ? t.mtn : t.orange} · {t.attempt}{" "}
                        {entry.attempt}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {entry.submittedAt &&
                          new Date(entry.submittedAt).toLocaleDateString(fr ? "fr-FR" : "en-GB")}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground md:hidden">
                        {statusLabel(entry.status)}
                      </p>
                    </TableCell>
                    <TableCell className="hidden max-w-40 break-all lg:table-cell">
                      {entry.transactionReference || "—"}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <StatusBadge value={entry.status} label={statusLabel(entry.status)} />
                      {entry.duplicateEvidence && (
                        <p className="mt-1 text-xs text-accent-ink">
                          {fr ? "Doublon possible" : "Possible duplicate"}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {money(entry.amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {(page > 0 || hasNext) && (
          <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
            <Button
              variant="outline"
              disabled={page === 0 || loading || Boolean(busy)}
              onClick={() => setPage(page - 1)}
            >
              {language === "fr" ? "Précédent" : "Previous"}
            </Button>
            <span aria-live="polite" className="text-sm">
              Page {page + 1}
            </span>
            <Button
              variant="outline"
              disabled={!hasNext || loading || Boolean(busy)}
              onClick={() => setPage(page + 1)}
            >
              {language === "fr" ? "Suivant" : "Next"}
            </Button>
          </nav>
        )}
      </section>

      <Dialog open={Boolean(item)} onOpenChange={(open) => !open && !busy && setSelectedId(null)}>
        {item && (
          <DialogContent
            className="max-w-xl"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              (rowTrigger.current?.isConnected
                ? rowTrigger.current
                : queueHeading.current
              )?.focus();
            }}
          >
            <DialogHeader className="pr-8">
              <DialogTitle>{item.orderReference}</DialogTitle>
              <DialogDescription>
                {item.method === "MTN_MOMO" ? t.mtn : t.orange} · {item.recipientName} ·{" "}
                {item.paymentNumber}
              </DialogDescription>
              <StatusBadge value={item.status} label={statusLabel(item.status)} />
            </DialogHeader>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {canReview && item.status === "SUBMITTED" && (
              <p className="flex max-w-lg items-start gap-2 rounded-xl bg-accent/10 px-3 py-2 text-[11px] leading-relaxed text-accent-ink">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {t.note}
              </p>
            )}
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
              <span className="text-muted-foreground">
                {t.amount}: <strong className="text-foreground">{money(item.amount)}</strong>
              </span>
              <span className="text-muted-foreground">
                {t.attempt}: <strong className="text-foreground">{item.attempt}</strong>
              </span>
              {item.transactionReference && (
                <span className="text-muted-foreground">
                  {t.reference}:{" "}
                  <strong className="text-foreground">{item.transactionReference}</strong>
                </span>
              )}
            </div>

            {item.duplicateEvidence && (
              <p className="rounded-xl bg-accent/10 p-3 text-sm">
                {language === "fr"
                  ? "Une autre commande utilise le même justificatif ou la même référence. Vérifiez le transfert auprès de votre opérateur."
                  : "Another order uses the same receipt or transfer reference. Check the transfer with your provider."}
              </p>
            )}
            {item.rejectionReason && (
              <p className="text-xs text-destructive">{item.rejectionReason}</p>
            )}

            {item.hasEvidence && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy === item.id}
                  onClick={() => void showEvidence(item)}
                >
                  <Eye className="size-3.5" aria-hidden="true" />
                  {t.evidence}
                </Button>
              </div>
            )}

            {canReview && item.status === "SUBMITTED" && (
              <div className="space-y-3 border-t border-border/70 pt-3">
                {rejecting && (
                  <Label>
                    {t.reason}
                    <Textarea
                      rows={2}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      maxLength={500}
                      autoFocus
                    />
                  </Label>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={busy === item.id}
                    onClick={() => void review(item, "VERIFIED")}
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                    {t.verify}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:bg-destructive/8 hover:text-destructive"
                    disabled={busy === item.id || (rejecting && !reason.trim())}
                    onClick={() => (rejecting ? void review(item, "REJECTED") : setRejecting(true))}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    {rejecting ? (fr ? "Confirmer le refus" : "Confirm rejection") : t.reject}
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={Boolean(evidenceUrl)} onOpenChange={(open) => !open && setEvidenceUrl("")}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ImageIcon className="size-4" aria-hidden="true" />
              {t.evidence}
            </DialogTitle>
            <DialogDescription>{t.evidenceDescription}</DialogDescription>
          </DialogHeader>
          {evidenceUrl && (
            <img
              src={evidenceUrl}
              alt={t.evidenceDescription}
              className="max-h-[70vh] w-full rounded-xl border border-border/70 bg-secondary/30 object-contain shadow-card"
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
