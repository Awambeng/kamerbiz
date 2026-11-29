import { useCallback, useEffect, useRef, useState } from "react";
import "./payment.css";
import { useApi } from "../auth/api";
import "./orders.css";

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
  const closeButtonRef = useRef<HTMLButtonElement>(null);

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

  useEffect(() => {
    if (!evidenceUrl) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEvidenceUrl("");
    };
    closeButtonRef.current?.focus();
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      previousFocus?.focus();
    };
  }, [evidenceUrl]);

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
    <section className="orders-page payments-page">
      <header>
        <div>
          <p className="eyebrow">{t.title}</p>
          <h2>{t.title}</h2>
          <p>{t.intro}</p>
        </div>
      </header>
      {error && (
        <p className="orders-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <h3>{t.settings}</h3>
      {!canReview && <p>{t.ownerOnly}</p>}
      <div className="payment-method-grid">
        {methods.map((method) => (
          <article className="vendor-order" key={method.type}>
            <h4>{method.type === "MTN_MOMO" ? t.mtn : t.orange}</h4>
            <label>
              {t.recipient}
              <input
                disabled={!canReview}
                maxLength={160}
                value={method.recipientName}
                onChange={(event) => updateMethod(method.type, "recipientName", event.target.value)}
              />
            </label>
            <label>
              {t.number}
              <input
                disabled={!canReview}
                maxLength={32}
                value={method.paymentNumber}
                onChange={(event) => updateMethod(method.type, "paymentNumber", event.target.value)}
              />
            </label>
            <label className="payment-enabled">
              <input
                disabled={!canReview}
                type="checkbox"
                checked={method.enabled}
                onChange={(event) => updateMethod(method.type, "enabled", event.target.checked)}
              />
              {t.enabled}
            </label>
            {canReview && (
              <button
                disabled={
                  busy === method.type ||
                  !method.recipientName.trim() ||
                  !method.paymentNumber.trim()
                }
                onClick={() => void save(method)}
              >
                {t.save}
              </button>
            )}
          </article>
        ))}
      </div>
      <h3>{t.queue}</h3>
      <p>{t.note}</p>
      {loading ? (
        <p className="orders-empty">{t.loading}</p>
      ) : submissions.length === 0 ? (
        <p className="orders-empty">{t.empty}</p>
      ) : (
        <div className="orders-list">
          {submissions.map((item) => (
            <article className="vendor-order" key={item.id}>
              <div className="vendor-order-heading">
                <strong>{item.orderReference}</strong>
                <span className="order-status">
                  {item.status === "VERIFIED"
                    ? t.verified
                    : item.status === "REJECTED"
                      ? t.rejected
                      : t.submitted}
                </span>
              </div>
              <p>
                {item.method === "MTN_MOMO" ? t.mtn : t.orange} · {item.recipientName} ·{" "}
                {item.paymentNumber}
              </p>
              <p>
                {t.amount}: <strong>{money(item.amount)}</strong> · {t.attempt}: {item.attempt}
              </p>
              {item.transactionReference && (
                <p>
                  {t.reference}: {item.transactionReference}
                </p>
              )}
              <button disabled={busy === item.id} onClick={() => void showEvidence(item)}>
                {t.evidence}
              </button>
              {canReview && item.status === "SUBMITTED" && (
                <>
                  <label>
                    {t.reason}
                    <textarea
                      value={reason[item.id] ?? ""}
                      onChange={(event) =>
                        setReason((current) => ({ ...current, [item.id]: event.target.value }))
                      }
                      maxLength={500}
                    />
                  </label>
                  <footer>
                    <button
                      disabled={busy === item.id}
                      onClick={() => void review(item, "VERIFIED")}
                    >
                      {t.verify}
                    </button>
                    <button
                      className="order-reject"
                      disabled={busy === item.id || !(reason[item.id] ?? "").trim()}
                      onClick={() => void review(item, "REJECTED")}
                    >
                      {t.reject}
                    </button>
                  </footer>
                </>
              )}
              {item.rejectionReason && <p role="alert">{item.rejectionReason}</p>}
            </article>
          ))}
        </div>
      )}
      {evidenceUrl && (
        <div
          className="payment-evidence-preview"
          role="dialog"
          aria-modal="true"
          aria-label={t.evidence}
        >
          <button ref={closeButtonRef} aria-label={t.close} onClick={() => setEvidenceUrl("")}>
            ×
          </button>
          <img src={evidenceUrl} alt={t.evidenceDescription} />
        </div>
      )}
    </section>
  );
}
