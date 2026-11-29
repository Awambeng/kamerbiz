import { useEffect, useState, type FormEvent } from "react";
import "./storefront.css";
import "../orders/payment.css";
import { orderStatusLabel } from "../orders/orderStatus";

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
  },
} as const;
const money = (amount: number) => new Intl.NumberFormat("fr-CM").format(amount) + " FCFA";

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

  return (
    <main className="public-store">
      <header className="public-store-header">
        <a className="public-store-brand" href="/">
          <span>K</span>KamerBiz
        </a>
        <div>
          <button className={!fr ? "chosen" : ""} onClick={() => setLanguage("en")}>
            EN
          </button>
          <button className={fr ? "chosen" : ""} onClick={() => setLanguage("fr")}>
            FR
          </button>
        </div>
      </header>
      <section className="public-store-success tracking-panel">
        <p className="public-store-kicker">{fr ? "SUIVI DE COMMANDE" : "ORDER TRACKING"}</p>
        {failed ? (
          <h1>
            {fr
              ? "Lien de suivi invalide ou expiré."
              : "This tracking link is invalid or unavailable."}
          </h1>
        ) : data && payment ? (
          <>
            <h1>{data.reference}</h1>
            <div className="tracking-line">
              <span>{t.order}</span>
              <strong>{orderStatusLabel(language, data.status)}</strong>
            </div>
            <div className="tracking-line">
              <span>{t.fulfilment}</span>
              <strong>{orderStatusLabel(language, data.fulfilmentStatus)}</strong>
            </div>
            <div className="tracking-line">
              <span>{t.payment}</span>
              <strong>
                {payment.status === "VERIFIED"
                  ? t.verified
                  : payment.status === "SUBMITTED"
                    ? t.submitted
                    : payment.status === "REJECTED"
                      ? t.rejected
                      : t.unpaid}
              </strong>
            </div>
            {payment.rejectionReason && (
              <p role="alert">
                {t.reason}: {payment.rejectionReason}
              </p>
            )}
            <p>
              {fr
                ? "Le vendeur mettra à jour le suivi au fur et à mesure."
                : "The vendor will update your order progress here."}
            </p>
            {payment.status !== "VERIFIED" && data.status === "NEW" && (
              <>
                <h2>{t.instructions}</h2>
                <p>
                  <strong>
                    {t.amount}: {money(payment.amount)}
                  </strong>
                </p>
                {methods.length === 0 ? (
                  <p>{t.noMethods}</p>
                ) : (
                  methods.map((method) => (
                    <div className="tracking-method" key={method.id}>
                      <strong>
                        {method.type === "MTN_MOMO" ? "MTN Mobile Money" : "Orange Money"}
                      </strong>
                      <span>{method.recipientName}</span>
                      <code>{method.paymentNumber}</code>
                      <button
                        type="button"
                        onClick={() => void navigator.clipboard?.writeText(method.paymentNumber)}
                      >
                        {t.copy}
                      </button>
                    </div>
                  ))
                )}
                {payment.status !== "SUBMITTED" && methods.length > 0 && (
                  <form className="payment-evidence-form" onSubmit={submit}>
                    <label>
                      {t.method}
                      <select
                        required
                        value={methodId}
                        onChange={(event) => setMethodId(event.target.value)}
                      >
                        {methods.map((method) => (
                          <option value={method.id} key={method.id}>
                            {method.type === "MTN_MOMO" ? "MTN Mobile Money" : "Orange Money"} ·{" "}
                            {method.paymentNumber}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t.reference}
                      <input
                        maxLength={120}
                        value={reference}
                        onChange={(event) => setReference(event.target.value)}
                      />
                    </label>
                    <label>
                      {t.evidence}
                      <input
                        required
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => setEvidence(event.target.files?.[0] ?? null)}
                      />
                    </label>
                    <small>{t.upload}</small>
                    <p>{t.note}</p>
                    {error && <p role="alert">{error}</p>}
                    <button className="public-primary" disabled={busy || !evidence}>
                      {busy ? t.sending : t.submit}
                    </button>
                  </form>
                )}
                {payment.status === "SUBMITTED" && <p>{t.submitted}</p>}
              </>
            )}
            <p>
              {t.attempts}: {payment.attempts}
            </p>
          </>
        ) : (
          <p>{t.loading}</p>
        )}
      </section>
      <footer className="public-store-footer">{footer}</footer>
    </main>
  );
}
