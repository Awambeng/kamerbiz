import CustomerReceipt from "./CustomerReceipt";
import type { ShareableOrder } from "@/orders/ShareOrder";
import { request, recoveryMessage, requestErrorStatus } from "../network/request.mjs";
import OrderHistory from "./OrderHistory";
import { useLanguage } from "../lib/language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, CreditCard, Package, ShieldCheck, Truck, Upload } from "lucide-react";
import { orderStatusLabel } from "../orders/orderStatus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PaymentMark, PaymentMethodCard } from "@/components/ui/payment-method";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";

type Tracking = {
  reference: string;
  storeSlug?: string;
  status: string;
  fulfilmentStatus: string;
  paymentStatus: string;
  refundedAmount?: number;
  reservationExpiresAt?: string | null;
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
    instructions:
      "Send this amount to the vendor. Pay any network fees shown on your phone separately.",
    amount: "Amount to pay",
    evidence: "Payment screenshot (required)",
    submit: "Send proof of payment",
    sending: "Submitting...",
    noMethods: "The store has not added a Mobile Money number yet. Contact them directly.",
    upload: "JPG, PNG or WebP · up to 5 MB.",
    chooseReceipt: "Choose an image",
    failed:
      "Submission was not confirmed. Check the payment status before submitting again. Do not send money again.",
    method: "Paid with",
    copy: "Copy number",
    note: "The vendor verifies your transfer before confirming payment.",
    attempts: "Submission attempts",
    loading: "Loading payment details...",
    tracking: "ORDER TRACKING",
    help: "This page updates as the store processes your order.",
    invalid:
      "Could not refresh this order. Check your connection or confirm the tracking link with the store.",
    retry: "Refresh order",
    themeToggle: "Switch between light and dark mode",
    expired:
      "The stock reservation expired. If you sent money, contact the store with this order reference.",
    cancel: "Cancel unpaid checkout",
    cancelFailed: "Could not cancel checkout. Check the order status and try again.",
    cancelHelp: "If you already sent money, contact the store before cancelling.",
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
    instructions:
      "Envoyez ce montant au vendeur. Payez séparément les frais opérateur affichés sur votre téléphone.",
    amount: "Montant à payer",
    evidence: "Capture du paiement (obligatoire)",
    submit: "Envoyer la preuve de paiement",
    sending: "Envoi...",
    noMethods:
      "La boutique n'a pas encore ajouté de numéro Mobile Money. Contactez-la directement.",
    upload: "JPG, PNG ou WebP · 5 Mo maximum.",
    chooseReceipt: "Choisir une image",
    failed:
      "Envoi non confirmé. Vérifiez l’état du paiement avant de renvoyer la preuve. Ne renvoyez pas d’argent.",
    method: "Payé avec",
    copy: "Copier le numéro",
    note: "Le vendeur vérifie votre transfert avant de confirmer le paiement.",
    attempts: "Tentatives de soumission",
    loading: "Chargement des informations de paiement...",
    tracking: "SUIVI DE COMMANDE",
    help: "Cette page se met à jour au fil du traitement de votre commande.",
    invalid:
      "Impossible d’actualiser cette commande. Vérifiez votre connexion ou confirmez le lien de suivi auprès de la boutique.",
    retry: "Actualiser la commande",
    themeToggle: "Passer en mode clair ou sombre",
    expired:
      "La réservation a expiré. Si vous avez payé, contactez la boutique avec la référence de commande.",
    cancel: "Annuler la commande non payée",
    cancelFailed: "Impossible d’annuler. Vérifiez l’état de la commande, puis réessayez.",
    cancelHelp: "Si vous avez déjà payé, contactez la boutique avant d’annuler.",
  },
} as const;
const money = (amount: number) =>
  new Intl.NumberFormat("fr-CM").format(amount).replace(/[\u202f\u00a0]/g, " ") + " FCFA";

export default function OrderTrackingPage() {
  const shared = window.location.pathname.startsWith("/order-status/");
  const token = window.location.pathname.split("/").filter(Boolean)[1] ?? "";
  const [data, setData] = useState<Tracking | null>(null);
  const [payment, setPayment] = useState<PaymentStatus | null>(null);
  const [methods, setMethods] = useState<Method[]>([]);
  const [language, setLanguage] = useLanguage();
  const [failed, setFailed] = useState(false);
  const [methodId, setMethodId] = useState("");
  const [evidence, setEvidence] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [refreshRevision, setRefreshRevision] = useState(0);
  const [receipt, setReceipt] = useState<(ShareableOrder & { storeName: string }) | null>(null);
  const orderRevision = useRef(0);
  const paymentRevision = useRef(0);

  async function refreshPayment(signal?: AbortSignal) {
    const revision = ++paymentRevision.current;
    const [statusResult, methodsResult] = await Promise.allSettled([
      request(`/api/v1/public/orders/track/${encodeURIComponent(token)}/payment`, {
        signal,
        cache: "no-store",
      }).then(async (response) => {
        if (!response.ok) throw new Error();
        return (await response.json()) as PaymentStatus;
      }),
      request(`/api/v1/public/orders/track/${encodeURIComponent(token)}/payment-methods`, {
        signal,
        cache: "no-store",
      }).then(async (response) => {
        if (!response.ok) throw new Error();
        return (await response.json()) as Method[];
      }),
    ]);
    if (statusResult.status === "rejected") throw statusResult.reason;
    if (methodsResult.status === "rejected") throw methodsResult.reason;
    const paymentStatus = statusResult.value;
    const available = methodsResult.value;
    signal?.throwIfAborted();
    if (revision !== paymentRevision.current) return;
    setPayment(paymentStatus);
    setMethods(available);
    setMethodId((current) =>
      available.some((method) => method.id === current) ? current : available[0]?.id || "",
    );
  }

  async function refreshOrder(signal?: AbortSignal) {
    const revision = ++orderRevision.current;
    const response = await request(
      `/api/v1/public/orders/${shared ? "status" : "track"}/${encodeURIComponent(token)}`,
      {
        cache: "no-store",
        signal,
      },
    );
    if (!response.ok) throw new Error();
    const tracking = (await response.json()) as Tracking;
    signal?.throwIfAborted();
    if (revision === orderRevision.current) setData(tracking);
  }

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const results = await Promise.allSettled(
          shared
            ? [refreshOrder(controller.signal)]
            : [refreshOrder(controller.signal), refreshPayment(controller.signal)],
        );
        if (!controller.signal.aborted)
          setFailed(results.some((result) => result.status === "rejected"));
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(tick, 10000);
      }
    }
    function tick() {
      if (document.visibilityState === "visible") void poll();
      else timer = setTimeout(tick, 10000);
    }
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [token, shared, refreshRevision]);

  const fr = language === "fr";
  const t = words[language];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!methodId || !evidence || busy) return;
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("paymentMethodId", methodId);
    if (evidence) body.set("evidence", evidence);
    try {
      const response = await request(
        `/api/v1/public/orders/track/${encodeURIComponent(token)}/payments`,
        { method: "POST", body },
      );
      if (!response.ok) throw new Error();
      setEvidence(null);
      await Promise.all([refreshOrder(), refreshPayment()]);
    } catch (error) {
      setError(requestErrorStatus(error) === -1 ? recoveryMessage(language, -1)! : t.failed);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (busy || !window.confirm(t.cancel + "?")) return;
    setBusy(true);
    setError("");
    try {
      const response = await request(
        `/api/v1/public/orders/track/${encodeURIComponent(token)}/cancel`,
        { method: "POST" },
      );
      if (!response.ok) throw new Error();
      await Promise.all([refreshOrder(), refreshPayment()]);
    } catch (error) {
      setError(requestErrorStatus(error) === -1 ? recoveryMessage(language, -1)! : t.cancelFailed);
    } finally {
      setBusy(false);
    }
  }

  const paymentStatus = shared ? data?.paymentStatus : payment?.status;
  useEffect(() => {
    if (shared || !paymentStatus || paymentStatus === "UNPAID") {
      setReceipt(null);
      return;
    }
    let active = true;
    const abort = new AbortController();
    void request(`/api/v1/public/orders/track/${encodeURIComponent(token)}/receipt`, {
      cache: "no-store",
      signal: abort.signal,
    })
      .then(async (response) => {
        if (active && response.ok) setReceipt(await response.json());
      })
      .catch(() => {});
    return () => {
      active = false;
      abort.abort();
    };
  }, [shared, token, paymentStatus, refreshRevision]);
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
            paymentStatus === "VERIFIED"
              ? t.verified
              : paymentStatus === "SUBMITTED"
                ? t.submitted
                : paymentStatus === "REJECTED"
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
        {data?.storeSlug && (
          <a
            href={"/store/" + encodeURIComponent(data.storeSlug)}
            className="mb-4 inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4"
          >
            {language === "fr" ? "Retour à la boutique" : "Back to store"}
          </a>
        )}
        <p className="eyebrow text-center">{t.tracking}</p>

        {failed && data && (
          <div role="alert" className="mb-4 space-y-2 rounded-xl border p-4 text-sm">
            <p>{t.invalid}</p>
            <Button variant="outline" onClick={() => setRefreshRevision((value) => value + 1)}>
              {t.retry}
            </Button>
          </div>
        )}
        {failed && !data ? (
          <Card className="mx-auto mt-6 max-w-lg p-10 text-center">
            <h1 className="text-xl font-bold tracking-tight">{t.invalid}</h1>
            <Button
              className="mt-4"
              variant="outline"
              onClick={() => setRefreshRevision((value) => value + 1)}
            >
              {t.retry}
            </Button>
          </Card>
        ) : data && (shared || payment) ? (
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
                {payment && payment.attempts > 0 && (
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

                {Number(data.refundedAmount) > 0 && (
                  <p className="mt-4 text-sm">
                    {fr ? "Montant remboursé" : "Refunded amount"} · {money(data.refundedAmount!)}
                  </p>
                )}
                {payment?.rejectionReason && (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl border border-destructive/25 bg-destructive/8 px-4 py-3 text-xs text-destructive"
                  >
                    {t.reason}: {payment.rejectionReason}
                  </p>
                )}
                {data.status === "EXPIRED" && (
                  <p role="status" className="mt-4 text-sm text-muted-foreground">
                    {t.expired}
                  </p>
                )}
                <p className="mt-4 text-xs text-muted-foreground">{t.help}</p>
              </CardContent>
            </Card>

            {!shared && <OrderHistory token={token} language={language} />}
            {!shared &&
              payment &&
              ["UNPAID", "REJECTED"].includes(payment.status) &&
              data.status === "NEW" && (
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
                        <div
                          role="group"
                          aria-label={t.method}
                          className="grid gap-2 sm:grid-cols-2"
                        >
                          {methods.map((methodItem) => (
                            <PaymentMethodCard
                              key={methodItem.id}
                              type={methodItem.type}
                              language={language}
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
                              type="file"
                              required
                              aria-label={t.evidence}
                              accept="image/jpeg,image/png,image/webp"
                              className="sr-only"
                              onChange={(event) => setEvidence(event.target.files?.[0] ?? null)}
                            />
                          </label>
                        </div>

                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                          {t.note}
                        </p>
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

                    {(payment.status === "UNPAID" || payment.status === "REJECTED") &&
                      data.reservationExpiresAt && (
                        <div>
                          <p className="mb-2 text-xs text-muted-foreground">{t.cancelHelp}</p>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void cancel()}
                          >
                            {t.cancel}
                          </Button>
                          {error && !methods.length && (
                            <p role="alert" className="mt-2 text-xs text-destructive">
                              {error}
                            </p>
                          )}
                        </div>
                      )}
                  </CardContent>
                </Card>
              )}
            {receipt && (
              <CustomerReceipt order={receipt} storeName={receipt.storeName} language={language} />
            )}
          </div>
        ) : (
          <p className="mt-10 text-center text-sm text-muted-foreground">{t.loading}</p>
        )}
      </div>
    </main>
  );
}
