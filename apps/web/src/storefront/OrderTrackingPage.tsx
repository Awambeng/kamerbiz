import { useEffect, useState, type FormEvent } from "react";
import {
  Check,
  ClipboardCopy,
  CreditCard,
  Package,
  ShieldCheck,
  Truck,
  Upload,
} from "lucide-react";
import { orderStatusLabel } from "../orders/orderStatus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
    instructions: "Pay the amount below directly to the vendor.",
    amount: "Amount to pay",
    reference: "Transaction reference (optional)",
    evidence: "Payment screenshot",
    submit: "Submit payment evidence",
    sending: "Submitting...",
    noMethods: "The vendor has not configured a payment method yet. Contact the store.",
    upload: "Choose a JPG, PNG or WebP image, maximum 5 MB.",
    failed: "Could not submit payment evidence. Please try again.",
    method: "Payment method",
    copy: "Copy number",
    note: "Only submit evidence after making the transfer. The vendor verifies payment in their own account.",
    attempts: "Submission attempts",
    loading: "Loading payment details...",
    tracking: "ORDER TRACKING",
    help: "The vendor will update your order progress here.",
    copied: "Number copied.",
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
    instructions: "Payez le montant ci-dessous directement au vendeur.",
    amount: "Montant à payer",
    reference: "Référence de transaction (facultatif)",
    evidence: "Capture du paiement",
    submit: "Envoyer la preuve de paiement",
    sending: "Envoi...",
    noMethods: "Le vendeur n'a pas encore configuré de moyen de paiement. Contactez la boutique.",
    upload: "Choisissez une image JPG, PNG ou WebP, maximum 5 Mo.",
    failed: "Impossible d'envoyer la preuve. Veuillez réessayer.",
    method: "Moyen de paiement",
    copy: "Copier le numéro",
    note: "Envoyez la preuve uniquement après le transfert. Le vendeur vérifie le paiement dans son propre compte.",
    attempts: "Tentatives de soumission",
    loading: "Chargement des informations de paiement...",
    tracking: "SUIVI DE COMMANDE",
    help: "Le vendeur mettra à jour le suivi au fur et à mesure.",
    copied: "Numéro copié.",
    invalid: "Lien de suivi invalide ou expiré.",
    themeToggle: "Passer en mode clair ou sombre",
  },
} as const;
const money = (amount: number) => new Intl.NumberFormat("fr-CM").format(amount) + " FCFA";

function paymentLabel(type: string) {
  if (type === "MTN_MOMO") return "MTN Mobile Money";
  if (type === "ORANGE_MONEY") return "Orange Money";
  return type;
}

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
  const [copied, setCopied] = useState(false);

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
                <Badge variant="gold">
                  <ShieldCheck className="size-3" aria-hidden="true" />
                  {t.attempts}: {payment.attempts}
                </Badge>
              </div>

              <CardContent className="p-5 sm:p-6">
                <ol className="grid gap-3 sm:grid-cols-3">
                  {steps.map((step, index) => {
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
                        <span className="mt-2 block h-1 w-full overflow-hidden rounded-full bg-secondary">
                          <span
                            className={`block h-full rounded-full ${
                              index === 0
                                ? "bg-[linear-gradient(90deg,#173d32,#2f6b4f)]"
                                : payment.status === "VERIFIED"
                                  ? "bg-[linear-gradient(90deg,#2f6b4f,#4f9a72)]"
                                  : "bg-[linear-gradient(90deg,#d8a73a,#f1d07e)]"
                            }`}
                            style={{ width: `${(index + 1) * 33}%` }}
                          />
                        </span>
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
              <Card>
                <CardContent className="space-y-4 p-5 sm:p-6">
                  <div>
                    <h2 className="text-base font-semibold">{t.instructions}</h2>
                    <div className="mt-2 flex flex-wrap items-baseline gap-2">
                      <span className="text-xs text-muted-foreground">{t.amount}:</span>
                      <strong className="text-2xl font-extrabold tracking-[-0.03em] tabular-nums">
                        {money(payment.amount)}
                      </strong>
                    </div>
                  </div>

                  {methods.length === 0 ? (
                    <p className="rounded-xl bg-secondary/50 px-4 py-3 text-xs text-muted-foreground">
                      {t.noMethods}
                    </p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {methods.map((methodItem) => (
                        <div
                          key={methodItem.id}
                          className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-background/50 p-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold">{paymentLabel(methodItem.type)}</p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {methodItem.recipientName}
                            </p>
                            <code className="mt-1 block font-mono text-xs font-semibold">
                              {methodItem.paymentNumber}
                            </code>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(methodItem.paymentNumber);
                              setCopied(true);
                            }}
                          >
                            <ClipboardCopy className="size-3.5" aria-hidden="true" />
                            {t.copy}
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  {copied && <p className="text-[11px] text-success">{t.copied}</p>}

                  {payment.status !== "SUBMITTED" && methods.length > 0 && (
                    <form
                      onSubmit={submit}
                      className="space-y-4 rounded-xl border border-border/70 bg-secondary/20 p-4"
                    >
                      <Label>
                        {t.method}
                        <select
                          required
                          value={methodId}
                          onChange={(event) => setMethodId(event.target.value)}
                          className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 focus-visible:outline-none"
                        >
                          {methods.map((methodItem) => (
                            <option value={methodItem.id} key={methodItem.id}>
                              {paymentLabel(methodItem.type)} · {methodItem.paymentNumber}
                            </option>
                          ))}
                        </select>
                      </Label>
                      <Label>
                        {t.reference}
                        <Input
                          maxLength={120}
                          value={reference}
                          onChange={(event) => setReference(event.target.value)}
                        />
                      </Label>
                      <Label>
                        {t.evidence}
                        <span className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-input bg-card/60 px-3.5 py-3 text-xs font-medium normal-case tracking-normal text-muted-foreground transition-colors hover:border-primary/40">
                          <Upload className="size-4" aria-hidden="true" />
                          {evidence?.name ?? t.evidence}
                          <input
                            required
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={(event) => setEvidence(event.target.files?.[0] ?? null)}
                          />
                        </span>
                      </Label>
                      <small className="block text-[11px] text-muted-foreground">{t.upload}</small>
                      <p className="text-[11px] leading-relaxed text-muted-foreground">{t.note}</p>
                      {error && (
                        <p role="alert" className="text-xs text-destructive">
                          {error}
                        </p>
                      )}
                      <Button className="w-full" disabled={busy || !evidence}>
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
