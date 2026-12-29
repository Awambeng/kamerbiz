import { request, recoveryMessage, requestErrorStatus } from "../network/request.mjs";
import { useEffect, useState, type FormEvent } from "react";
import { Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PaymentMethodCard } from "@/components/ui/payment-method";
import { formatMoney } from "@/lib/utils";

export type CheckoutReservation = {
  reference: string;
  trackingUrl: string;
  statusUrl: string;
  total: number;
  reservationExpiresAt: string;
  serverTime: string;
  createdAt?: string;
  withdrawalFee?: number;
};

type Method = { id: string; type: string; recipientName: string; paymentNumber: string };

const words = {
  en: {
    timeout: recoveryMessage("en", -1)!,
    connection: recoveryMessage("en", 0)!,
    title: "Pay for your order",
    instructions:
      "Send this amount to the vendor. Pay any network fees shown on your phone separately.",
    reserved: "Stock held for",
    method: "Payment details",
    loading: "Loading payment details…",
    unavailable:
      "Payment details are unavailable. Open your tracking link to recover this checkout.",
    reference: "Mobile Money transaction reference (optional)",
    receipt: "Payment screenshot (required)",
    formats: "JPG, PNG or WebP · up to 5 MB",
    submit: "Submit payment for review",
    busy: "Please wait…",
    cancel: "Cancel unpaid checkout",
    cancelHelp:
      "If you already sent money, keep your tracking link and contact the store before cancelling.",
    expired: "Your reservation has expired.",
    expiryHelp:
      "Return to the store to try again. If you already sent money, contact the store with your order reference.",
    track: "Open tracking link",
    back: "Return to store",
    copy: "Copy number",
    copied: "Number copied",
    copyFailed: "Select and copy the number manually.",
    submitFailed:
      "Submission was not confirmed. Open tracking to check the payment status before submitting again. Do not send money again.",
    cancelFailed: "Could not cancel this checkout. Open tracking to check the order status.",
  },
  fr: {
    timeout: recoveryMessage("fr", -1)!,
    connection: recoveryMessage("fr", 0)!,
    title: "Payer votre commande",
    instructions:
      "Envoyez ce montant au vendeur. Payez séparément les frais opérateur affichés sur votre téléphone.",
    reserved: "Stock réservé pendant",
    method: "Informations de paiement",
    loading: "Chargement des informations de paiement…",
    unavailable:
      "Les informations de paiement sont indisponibles. Ouvrez le lien de suivi pour reprendre votre commande.",
    reference: "Référence de transaction Mobile Money (facultatif)",
    receipt: "Capture du paiement (obligatoire)",
    formats: "JPG, PNG ou WebP · 5 Mo maximum",
    submit: "Soumettre le paiement pour vérification",
    busy: "Veuillez patienter…",
    cancel: "Annuler la commande non payée",
    cancelHelp:
      "Si vous avez déjà payé, conservez le lien de suivi et contactez la boutique avant d’annuler.",
    expired: "Votre réservation a expiré.",
    expiryHelp:
      "Revenez à la boutique pour réessayer. Si vous avez déjà payé, contactez la boutique avec la référence de commande.",
    track: "Ouvrir le lien de suivi",
    back: "Revenir à la boutique",
    copy: "Copier le numéro",
    copied: "Numéro copié",
    copyFailed: "Sélectionnez et copiez le numéro manuellement.",
    submitFailed:
      "Envoi non confirmé. Ouvrez le suivi pour vérifier l’état du paiement avant de renvoyer la preuve. Ne renvoyez pas d’argent.",
    cancelFailed: "Impossible d’annuler cette commande. Ouvrez le suivi pour vérifier son état.",
  },
} as const;

export default function CheckoutPayment({
  reservation,
  language,
  onSubmitted,
  onCancelled,
}: {
  reservation: CheckoutReservation;
  language: keyof typeof words;
  onSubmitted: () => void;
  onCancelled: () => void;
}) {
  const [whatsapp, setWhatsapp] = useState(false);
  const [requested, setRequested] = useState(false);
  const [whatsappBusy, setWhatsappBusy] = useState(false);
  const [whatsappFailed, setWhatsappFailed] = useState(false);
  const t = words[language];
  const endpoint = "/api/v1/public/orders" + reservation.trackingUrl;
  const [deadline] = useState(
    () =>
      performance.now() +
      Date.parse(reservation.reservationExpiresAt) -
      Date.parse(reservation.serverTime),
  );
  const [now, setNow] = useState(() => performance.now());
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const expired = seconds === 0;
  const [method, setMethod] = useState<Method | null>(null);
  const [loading, setLoading] = useState(true);
  const [reference, setReference] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<
    "" | "submitFailed" | "cancelFailed" | "timeout" | "connection"
  >("");
  const [copyFeedback, setCopyFeedback] = useState<"" | "copied" | "copyFailed">("");

  useEffect(() => {
    const interval = window.setInterval(() => setNow(performance.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    request(endpoint + "/payment-methods", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (response.ok) {
          const methods = (await response.json()) as Method[];
          setMethod(methods[0] ?? null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [endpoint]);

  useEffect(() => {
    const controller = new AbortController();
    request(endpoint + "/whatsapp", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.ok) setWhatsapp((await response.json()) === true);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [endpoint]);
  async function requestWhatsApp() {
    setWhatsappBusy(true);
    setWhatsappFailed(false);
    try {
      const response = await request(endpoint + "/whatsapp", { method: "POST" });
      if (!response.ok) throw new Error();
      setRequested(true);
    } catch {
      setWhatsappFailed(true);
    } finally {
      setWhatsappBusy(false);
    }
  }
  async function submitted() {
    try {
      const status = await request(endpoint + "/payment", { cache: "no-store" });
      if (!status.ok) return false;
      const result = (await status.json()) as { status: string };
      return result.status === "SUBMITTED" || result.status === "VERIFIED";
    } catch {
      return false;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!method || busy || performance.now() >= deadline || !receipt) return;
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("paymentMethodId", method.id);
    body.set("transactionReference", reference.trim());
    if (receipt) body.set("evidence", receipt);
    try {
      const response = await request(endpoint + "/payments", { method: "POST", body });
      if (response.ok || (response.status === 409 && (await submitted()))) {
        onSubmitted();
        return;
      }
      setError("submitFailed");
    } catch (error) {
      if (await submitted()) onSubmitted();
      else setError(requestErrorStatus(error) === -1 ? "timeout" : "connection");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await request(endpoint + "/cancel", { method: "POST" });
      if (!response.ok) throw new Error();
      onCancelled();
    } catch {
      setError("cancelFailed");
    } finally {
      setBusy(false);
    }
  }

  async function copyNumber(number: string) {
    try {
      await navigator.clipboard.writeText(number);
      setCopyFeedback("copied");
    } catch {
      setCopyFeedback("copyFailed");
    }
  }

  return (
    <Card className="overflow-hidden">
      <header className="on-forest space-y-2 bg-brand-forest-deep p-5 text-primary-foreground sm:p-7">
        <p className="font-mono text-sm">{reservation.reference}</p>
        <h1 className="display-title text-4xl">{t.title}</h1>
        <p className="text-2xl font-bold tabular-nums">{formatMoney(reservation.total)}</p>
        {(reservation.withdrawalFee ?? 0) > 0 && (
          <p className="text-sm">
            {language === "fr"
              ? "Frais de retrait du vendeur inclus : "
              : "Vendor withdrawal fee included: "}
            {formatMoney(reservation.withdrawalFee ?? 0)}
          </p>
        )}
        {!expired && (
          <p className="flex items-center gap-2 text-sm text-primary-foreground/85">
            <Clock3 className="size-4" aria-hidden="true" />
            {t.reserved} {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </p>
        )}
      </header>
      <CardContent className="space-y-5 p-5 sm:p-7">
        {expired ? (
          <div role="status">
            <p className="font-semibold">{t.expired}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t.expiryHelp}</p>
          </div>
        ) : method ? (
          <form className="space-y-4" onSubmit={submit}>
            <p className="text-sm text-muted-foreground">{t.instructions}</p>
            <section aria-label={t.method}>
              <PaymentMethodCard
                type={method.type}
                language={language}
                recipientName={method.recipientName}
                paymentNumber={method.paymentNumber}
                copyLabel={t.copy}
                onCopy={() => void copyNumber(method.paymentNumber)}
              />
              {copyFeedback && (
                <p role="status" className="mt-2 text-sm text-muted-foreground">
                  {t[copyFeedback]}
                </p>
              )}
            </section>
            <Label>
              {t.reference}
              <Input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                maxLength={120}
              />
            </Label>
            <Label>
              {t.receipt}
              <Input
                type="file"
                required
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setReceipt(event.target.files?.[0] ?? null)}
              />
              <span className="text-xs font-normal text-muted-foreground">{t.formats}</span>
            </Label>
            <Button
              type="submit"
              variant="accent"
              className="w-full whitespace-normal"
              disabled={busy || !receipt}
            >
              {busy ? t.busy : t.submit}
            </Button>
          </form>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            {loading ? t.loading : t.unavailable}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {t[error]}
            {(error === "timeout" || error === "connection") && " " + t.submitFailed}
          </p>
        )}
        {whatsapp && (
          <section className="space-y-2 rounded-xl border p-4">
            <p className="text-sm">
              {language === "fr"
                ? "Recevoir le récapitulatif et le lien de suivi sur le numéro WhatsApp indiqué pour cette commande."
                : "Receive your summary and tracking link on the WhatsApp number entered for this order."}
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={requested || whatsappBusy}
              onClick={() => void requestWhatsApp()}
            >
              {requested
                ? language === "fr"
                  ? "Envoi demandé"
                  : "Message requested"
                : language === "fr"
                  ? "Envoyez-moi le récapitulatif"
                  : "Send my order summary"}
            </Button>
            {whatsappFailed && (
              <p role="alert" className="text-sm text-destructive">
                {language === "fr"
                  ? "Demande impossible. Réessayez."
                  : "Could not request the message. Try again."}
              </p>
            )}
          </section>
        )}
        {!expired && <p className="text-xs text-muted-foreground">{t.cancelHelp}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <a href={reservation.trackingUrl}>{t.track}</a>
          </Button>
          <Button type="button" variant="ghost" onClick={() => void cancel()} disabled={busy}>
            {expired ? t.back : t.cancel}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
