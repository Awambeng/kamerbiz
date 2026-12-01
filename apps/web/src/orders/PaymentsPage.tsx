import { useCallback, useEffect, useState } from "react";
import { Check, Eye, ImageIcon, ReceiptText, ShieldCheck, Smartphone, X } from "lucide-react";
import { useApi } from "../auth/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { StatusBadge } from "@/components/ui/status-badge";

type Props = { businessId: string; language: "en" | "fr"; role: "OWNER" | "MANAGER" | "STAFF" };
type Method = {
  id?: string;
  type: "MTN_MOMO" | "ORANGE_MONEY";
  recipientName: string;
  paymentNumber: string;
  enabled: boolean;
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
  status: string;
  rejectionReason: string | null;
  submittedAt: string;
};

const words = {
  en: {
    title: "Payments",
    intro: "Configure how customers pay you and verify transfers before accepting orders.",
    settings: "Payment instructions",
    mtn: "MTN Mobile Money",
    orange: "Orange Money",
    recipient: "Recipient name",
    number: "Payment number",
    enabled: "Enabled for checkout",
    save: "Save method",
    queue: "Payment submissions",
    empty: "No payment submissions yet.",
    loading: "Loading payments...",
    verify: "Verify payment",
    reject: "Reject payment",
    reason: "Explain why this payment is rejected",
    evidence: "View evidence",
    close: "Close evidence preview",
    evidenceDescription: "Customer submitted payment screenshot",
    saved: "Payment method saved.",
    failed: "Could not complete this action.",
    verified: "Verified",
    rejected: "Rejected",
    submitted: "Awaiting verification",
    reference: "Transaction reference",
    amount: "Amount",
    attempt: "Attempt",
    note: "Check the incoming transfer in your own Mobile Money account. A screenshot alone is not proof of payment.",
    ownerOnly:
      "Only business owners and managers can change payment instructions or review payments.",
  },
  fr: {
    title: "Paiements",
    intro:
      "Configurez les moyens de paiement et vérifiez les transferts avant d'accepter les commandes.",
    settings: "Instructions de paiement",
    mtn: "MTN Mobile Money",
    orange: "Orange Money",
    recipient: "Nom du bénéficiaire",
    number: "Numéro de paiement",
    enabled: "Activé pour le paiement",
    save: "Enregistrer",
    queue: "Preuves de paiement",
    empty: "Aucune preuve de paiement pour le moment.",
    loading: "Chargement des paiements...",
    verify: "Vérifier le paiement",
    reject: "Refuser le paiement",
    reason: "Expliquez le motif du refus",
    evidence: "Voir la preuve",
    close: "Fermer l’aperçu de la preuve",
    evidenceDescription: "Capture d’écran du paiement envoyée par le client",
    saved: "Moyen de paiement enregistré.",
    failed: "Impossible de terminer cette action.",
    verified: "Vérifié",
    rejected: "Refusé",
    submitted: "En attente de vérification",
    reference: "Référence de transaction",
    amount: "Montant",
    attempt: "Tentative",
    note: "Vérifiez le transfert dans votre propre compte Mobile Money. Une capture d'écran seule ne prouve pas le paiement.",
    ownerOnly:
      "Seuls les propriétaires et gestionnaires peuvent modifier les instructions ou vérifier les paiements.",
  },
} as const;
const money = (value: number) => new Intl.NumberFormat("fr-CM").format(value) + " FCFA";

export default function PaymentsPage({ businessId, language, role }: Props) {
  const api = useApi();
  const t = words[language];
  const [methods, setMethods] = useState<Method[]>([
    { type: "MTN_MOMO", recipientName: "", paymentNumber: "", enabled: false },
    { type: "ORANGE_MONEY", recipientName: "", paymentNumber: "", enabled: false },
  ]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [reason, setReason] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [methodResponse, paymentResponse] = await Promise.all([
        api(`/api/v1/businesses/${businessId}/payment-methods`),
        api(`/api/v1/businesses/${businessId}/payments`),
      ]);
      if (!methodResponse.ok || !paymentResponse.ok) throw new Error();
      const saved = (await methodResponse.json()) as Method[];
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
      setSubmissions((await paymentResponse.json()) as Submission[]);
    } catch {
      setError(t.failed);
    } finally {
      setLoading(false);
    }
  }, [api, businessId, t.failed]);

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
    field: "recipientName" | "paymentNumber" | "enabled",
    value: string | boolean,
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
          recipientName: method.recipientName,
          paymentNumber: method.paymentNumber,
          enabled: method.enabled,
        }),
      });
      if (!response.ok) throw new Error();
      setNotice(t.saved);
      await load();
    } catch {
      setError(t.failed);
    } finally {
      setBusy("");
    }
  }

  async function review(item: Submission, decision: "VERIFIED" | "REJECTED") {
    const note = reason[item.id] ?? "";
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

  const canReview = role !== "STAFF";
  return (
    <section className="space-y-8">
      <header>
        <p className="eyebrow">{t.title}</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{t.intro}</p>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/25 bg-destructive/8 px-4 py-3 text-sm text-destructive"
        >
          {error}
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

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{t.settings}</h2>
          <Badge variant="outline">
            <Smartphone className="size-3" aria-hidden="true" />
            Mobile Money
          </Badge>
        </div>
        {!canReview && (
          <p className="rounded-xl border border-border bg-secondary/50 px-4 py-3 text-xs text-muted-foreground">
            {t.ownerOnly}
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {methods.map((method) => (
            <Card key={method.type}>
              <CardHeader className="flex-row items-center justify-between gap-3 pb-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`grid size-9 place-items-center rounded-lg text-[10px] font-bold ${
                      method.type === "MTN_MOMO"
                        ? "bg-[linear-gradient(180deg,#fbe68a,#f6d34a)] text-[#6d5308] shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] ring-1 ring-inset ring-[#c9a51f]/30"
                        : "bg-[linear-gradient(180deg,#ffa24d,#ff7900)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] ring-1 ring-inset ring-[#c25e00]/30"
                    }`}
                  >
                    {method.type === "MTN_MOMO" ? "MTN" : "OM"}
                  </span>
                  <CardTitle className="text-sm">
                    {method.type === "MTN_MOMO" ? t.mtn : t.orange}
                  </CardTitle>
                </div>
                <Badge variant={method.enabled ? "success" : "muted"}>
                  {method.enabled ? "ON" : "OFF"}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <Label>
                  {t.recipient}
                  <Input
                    disabled={!canReview}
                    maxLength={160}
                    value={method.recipientName}
                    onChange={(event) =>
                      updateMethod(method.type, "recipientName", event.target.value)
                    }
                  />
                </Label>
                <Label>
                  {t.number}
                  <Input
                    disabled={!canReview}
                    maxLength={32}
                    inputMode="tel"
                    value={method.paymentNumber}
                    onChange={(event) =>
                      updateMethod(method.type, "paymentNumber", event.target.value)
                    }
                  />
                </Label>
                <label className="flex items-center gap-2.5 text-xs font-medium normal-case tracking-normal text-foreground">
                  <input
                    disabled={!canReview}
                    type="checkbox"
                    checked={method.enabled}
                    onChange={(event) => updateMethod(method.type, "enabled", event.target.checked)}
                    className="size-4 rounded border-input accent-primary"
                  />
                  {t.enabled}
                </label>
                {canReview && (
                  <Button
                    size="sm"
                    className="w-full"
                    disabled={
                      busy === method.type ||
                      !method.recipientName.trim() ||
                      !method.paymentNumber.trim()
                    }
                    onClick={() => void save(method)}
                  >
                    {t.save}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <ReceiptText className="size-4 text-muted-foreground" aria-hidden="true" />
            {t.queue}
          </h2>
          <p className="flex max-w-lg items-start gap-2 rounded-xl bg-accent/10 px-3 py-2 text-[11px] leading-relaxed text-gold-ink">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {t.note}
          </p>
        </div>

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
            title={t.empty}
          />
        ) : (
          <div className="space-y-3">
            {submissions.map((item) => (
              <Card key={item.id} className="transition-shadow duration-300 hover:shadow-lifted">
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-semibold tracking-wide">
                        {item.orderReference}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {item.method === "MTN_MOMO" ? t.mtn : t.orange} · {item.recipientName} ·{" "}
                        {item.paymentNumber}
                      </p>
                    </div>
                    <StatusBadge
                      value={item.status}
                      label={
                        item.status === "VERIFIED"
                          ? t.verified
                          : item.status === "REJECTED"
                            ? t.rejected
                            : t.submitted
                      }
                    />
                  </div>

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

                  {item.rejectionReason && (
                    <p role="alert" className="text-xs text-destructive">
                      {item.rejectionReason}
                    </p>
                  )}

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

                  {canReview && item.status === "SUBMITTED" && (
                    <div className="space-y-3 border-t border-border/70 pt-3">
                      <Label>
                        {t.reason}
                        <Textarea
                          rows={2}
                          value={reason[item.id] ?? ""}
                          onChange={(event) =>
                            setReason((current) => ({
                              ...current,
                              [item.id]: event.target.value,
                            }))
                          }
                          maxLength={500}
                        />
                      </Label>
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
                          disabled={busy === item.id || !(reason[item.id] ?? "").trim()}
                          onClick={() => void review(item, "REJECTED")}
                        >
                          <X className="size-3.5" aria-hidden="true" />
                          {t.reject}
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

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
