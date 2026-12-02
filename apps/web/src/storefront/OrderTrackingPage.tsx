import { useEffect, useState, type FormEvent } from "react";
import { Check, CreditCard, Package, ShieldCheck, Truck, Upload } from "lucide-react";
import { orderStatusLabel } from "../orders/orderStatus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PaymentMark, PaymentMethodCard } from "@/components/ui/payment-method";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";

type Tracking = {
  reference: string;
  status: string;
  fulfilmentStatus: string;
  paymentStatus: string;
};
type PaymentStatus = {
  status: string;
  rejectionReason: string | null;
  attempts: number;
  amount: number;
};
type Method = { id: string; type: string; recipientName: string; paymentNumber: string };

const words = {
  en: {
    order: "Order",
    fulfilment: "Fulfilment",
    payment: "Payment",
    unpaid: "Payment not submitted",
    submitted: "Payment submitted. Waiting for vendor verification.",
    verified: "Payment verified",
    rejected: "Payment rejected",
    reason: "Reason",
    instructions: "Send this amount to the store on Mobile Money, then upload the receipt.",
    amount: "Amount to pay",
    reference: "Transaction ID (optional)",
    evidence: "Payment receipt",
    submit: "Send proof of payment",
    sending: "Submitting...",
    noMethods: "The store has not added a Mobile Money number yet. Contact them directly.",
    upload: "JPG, PNG or WebP · up to 5 MB.",
    chooseReceipt: "Choose an image",
    failed: "Could not submit payment evidence. Please try again.",
    method: "Paid with",
    copy: "Copy number",
    note: "Send the money first. The store checks its own Mobile Money account before confirming your payment.",
    attempts: "Submission attempts",
    loading: "Loading payment details...",
    tracking: "ORDER TRACKING",
    help: "This page updates as the store processes your order.",
    invalid: "This tracking link is invalid or unavailable.",
    themeToggle: "Switch between light and dark mode",
  },
  fr: {
    order: "Commande",
    fulfilment: "Livraison",
    payment: "Paiement",
    unpaid: "Paiement non soumis",
    submitted: "Paiement soumis. En attente de vérification du vendeur.",
    verified: "Paiement vérifié",
    rejected: "Paiement refusé",
    reason: "Motif",
    instructions: "Envoyez ce montant à la boutique par Mobile Money, puis téléversez le reçu.",
    amount: "Montant à payer",
    reference: "Identifiant de transaction (facultatif)",
    evidence: "Reçu de paiement",
    submit: "Envoyer la preuve de paiement",
    sending: "Envoi...",
    noMethods:
      "La boutique n'a pas encore ajouté de numéro Mobile Money. Contactez-la directement.",
    upload: "JPG, PNG ou WebP · 5 Mo maximum.",
    chooseReceipt: "Choisir une image",
    failed: "Impossible d'envoyer la preuve. Veuillez réessayer.",
    method: "Payé avec",
    copy: "Copier le numéro",
    note: "Envoyez l'argent d'abord. La boutique vérifie son propre compte Mobile Money avant de confirmer le paiement.",
    attempts: "Tentatives de soumission",
    loading: "Chargement des informations de paiement...",
    tracking: "SUIVI DE COMMANDE",
    help: "Cette page se met à jour au fil du traitement de votre commande.",
    invalid: "Lien de suivi invalide ou expiré.",
    themeToggle: "Passer en mode clair ou sombre",
  },
} as const;
const money = (amount: number) =>
  new Intl.NumberFormat("fr-CM").format(amount).replace(/[\u202f\u00a0]/g, " ") + " FCFA";

export default function OrderTrackingPage() {
  const token = window.location.pathname.split("/").filter(Boolean)[1] ?? "";
  const [data, setData] = useState<Tracking | null>(null);
  const [payment, setPayment] = useState<PaymentStatus | null>(null);
  const [methods, setMethods] = useState<Method[]>([]);
  const [language, setLanguage] = useState<"en" | "fr">("en");
  const [failed, setFailed] = useState(false);
  const [methodId, setMethodId] = useState("");
  const [reference, setReference] = useState("");
  const [evidence, setEvidence] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function refreshPayment() {
    const [statusResponse, methodsResponse] = await Promise.all([
      fetch(`/api/v1/public/orders/track/${encodeURIComponent(token)}/payment`),
      fetch(`/api/v1/public/orders/track/${encodeURIComponent(token)}/payment-methods`),
    ]);
    if (!statusResponse.ok || !methodsResponse.ok) throw new Error();
    setPayment((await statusResponse.json()) as PaymentStatus);
    const available = (await methodsResponse.json()) as Method[];
    setMethods(available);
    setMethodId((current) => current || available[0]?.id || "");
  }

  useEffect(() => {
    Promise.all([
      fetch(`/api/v1/public/orders/track/${encodeURIComponent(token)}`).then(async (response) => {
        if (!response.ok) throw new Error();
        setData((await response.json()) as Tracking);
      }),
      refreshPayment(),
    ]).catch(() => setFailed(true));
  }, [token]);

  const fr = language === "fr";
  const t = words[language];
  const footer = fr
    ? "KamerBiz · Des entreprises plus fortes. Un Cameroun plus fort."
    : "KamerBiz · Stronger businesses. A stronger Cameroon.";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!methodId || !evidence) return;
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("paymentMethodId", methodId);
    body.set("transactionReference", reference);
    body.set("evidence", evidence);
    try {
      const response = await fetch(
        `/api/v1/public/orders/track/${encodeURIComponent(token)}/payments`,
        { method: "POST", body },
      );
      if (!response.ok) throw new Error();
      setReference("");
      setEvidence(null);
      await refreshPayment();
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  const steps = data
    ? [
        { label: t.order, value: orderStatusLabel(language, data.status), icon: Package },
        {
          label: t.fulfilment,
          value: orderStatusLabel(language, data.fulfilmentStatus),
          icon: Truck,
        },
        {
          label: t.payment,
          value:
            payment?.status === "VERIFIED"
              ? t.verified
              : payment?.status === "SUBMITTED"
                ? t.submitted
                : payment?.status === "REJECTED"
                  ? t.rejected
                  : t.unpaid,
          icon: CreditCard,
        },
      ]
    : [];

  return (
    <main className="flex min-h-screen flex-col">
      <header className="border-b border-border/60 bg-background/75 shadow-[0_1px_0_rgb(255_255_255/0.6)] backdrop-blur-xl saturate-150 dark:shadow-none">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <a href="/" aria-label="KamerBiz home">
            <Logo compact />
          </a>
          <div className="flex items-center gap-2">
            <ThemeToggle label={t.themeToggle} />
            <div className="flex rounded-full border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  !fr ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage("fr")}
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  fr ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                FR
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <p className="eyebrow text-center">{t.tracking}</p>

        {failed ? (
          <Card className="mx-auto mt-6 max-w-lg p-10 text-center">
            <h1 className="text-xl font-bold tracking-tight">{t.invalid}</h1>
          </Card>
        ) : data && payment ? (
          <div className="mt-5 space-y-5">
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-secondary/30 px-5 py-4 sm:px-6">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    {t.order}
                  </p>
                  <h1 className="mt-1 font-mono text-lg font-bold tracking-wide">
                    {data.reference}
                  </h1>
                </div>
                {payment.attempts > 0 && (
                  <Badge variant="accent">
                    <ShieldCheck className="size-3" aria-hidden="true" />
                    {t.attempts}: {payment.attempts}
                  </Badge>
                )}
              </div>

              <CardContent className="p-5 sm:p-6">
                <ol className="grid gap-3 sm:grid-cols-3">
                  {steps.map((step) => {
                    const Icon = step.icon;
                    return (
                      <li
                        key={step.label}
                        className="rounded-xl border border-border/60 bg-[linear-gradient(180deg,rgb(255_255_255/0.7),rgb(239_233_216/0.35))] p-3.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.8)] dark:bg-[linear-gradient(180deg,rgb(255_255_255/0.04),rgb(255_255_255/0.01))] dark:shadow-none"
                      >
                        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                          <span className="grid size-6 place-items-center rounded-md bg-gradient-to-b from-secondary/80 to-card text-primary ring-1 ring-inset ring-border/50">
                            <Icon className="size-3" aria-hidden="true" />
                          </span>
                          {step.label}
                        </div>
                        <p className="mt-2 text-sm font-semibold leading-snug">{step.value}</p>
                      </li>
                    );
                  })}
                </ol>

                {payment.rejectionReason && (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl border border-destructive/25 bg-destructive/8 px-4 py-3 text-xs text-destructive"
                  >
                    {t.reason}: {payment.rejectionReason}
                  </p>
                )}
                <p className="mt-4 text-xs text-muted-foreground">{t.help}</p>
              </CardContent>
            </Card>

            {payment.status !== "VERIFIED" && data.status === "NEW" && (
              <Card className="overflow-hidden">
                <div className="on-forest relative overflow-hidden bg-[linear-gradient(140deg,#2a5b45_0%,#24523d_55%,#1a3f30_100%)] px-5 py-5 text-primary-foreground sm:px-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary-foreground/65">
                        {t.amount}
                      </p>
                      <p className="mt-1 font-display text-4xl font-semibold tabular-nums">
                        {money(payment.amount)}
                      </p>
                    </div>
                    {methods.length > 0 && (
                      <span className="flex shrink-0 gap-1.5">
                        {methods.slice(0, 2).map((methodItem) => (
                          <PaymentMark key={methodItem.id} type={methodItem.type} />
                        ))}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 border-t border-white/10 pt-2.5 text-[11px] leading-relaxed text-primary-foreground/70">
                    {t.instructions}
                  </p>
                </div>

                <CardContent className="space-y-4 p-5 sm:p-6">
                  {methods.length === 0 ? (
                    <p className="rounded-xl border border-border/70 bg-secondary/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                      {t.noMethods}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                        {t.method}
                      </p>
                      <div role="group" aria-label={t.method} className="grid gap-2 sm:grid-cols-2">
                        {methods.map((methodItem) => (
                          <PaymentMethodCard
                            key={methodItem.id}
                            type={methodItem.type}
                            recipientName={methodItem.recipientName}
                            paymentNumber={methodItem.paymentNumber}
                            selected={methodId === methodItem.id}
                            onSelect={
                              payment.status === "SUBMITTED"
                                ? undefined
                                : () => setMethodId(methodItem.id)
                            }
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {payment.status !== "SUBMITTED" && methods.length > 0 && (
                    <form onSubmit={submit} className="space-y-4 border-t border-border/70 pt-4">
                      <Label>
                        {t.reference}
                        <Input
                          maxLength={120}
                          value={reference}
                          onChange={(event) => setReference(event.target.value)}
                        />
                      </Label>

                      <div>
                        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                          {t.evidence}
                        </p>
                        <label
                          className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-dashed px-4 py-5 text-center transition-colors ${
                            evidence
                              ? "border-success/40 bg-success/[0.06]"
                              : "border-input bg-secondary/30 hover:border-primary/35 hover:bg-secondary/50"
                          }`}
                        >
                          <span
                            className={`grid size-9 place-items-center rounded-full ${
                              evidence
                                ? "bg-success/12 text-success"
                                : "bg-card text-muted-foreground ring-1 ring-inset ring-border/70"
                            }`}
                          >
                            <Upload className="size-4" aria-hidden="true" />
                          </span>
                          <span className="max-w-full truncate text-xs font-semibold">
                            {evidence?.name ?? t.chooseReceipt}
                          </span>
                          <span className="text-[10px] text-muted-foreground">{t.upload}</span>
                          <input
                            required
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={(event) => setEvidence(event.target.files?.[0] ?? null)}
                          />
                        </label>
                      </div>

                      <p className="text-[11px] leading-relaxed text-muted-foreground">{t.note}</p>
                      {error && (
                        <p role="alert" className="text-xs text-destructive">
                          {error}
                        </p>
                      )}
                      <Button
                        className="w-full rounded-full"
                        disabled={busy || !evidence || !methodId}
                      >
                        {busy ? t.sending : t.submit}
                        <Check className="size-4" aria-hidden="true" />
                      </Button>
                    </form>
                  )}

                  {payment.status === "SUBMITTED" && (
                    <p className="rounded-xl border border-warning/25 bg-warning/10 px-4 py-3 text-xs font-medium text-warning">
                      {t.submitted}
                    </p>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        ) : (
          <p className="mt-10 text-center text-sm text-muted-foreground">{t.loading}</p>
        )}
      </div>

      <footer className="border-t border-border/70 py-6">
        <p className="text-center text-[11px] text-muted-foreground">{footer}</p>
      </footer>
    </main>
  );
}
