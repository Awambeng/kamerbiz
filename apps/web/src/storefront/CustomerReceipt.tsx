import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/utils";
import type { ShareableOrder } from "@/orders/ShareOrder";
const words = {
  en: {
    title: "Your order receipt",
    subtotal: "Items subtotal",
    delivery: "Delivery",
    withdrawal: "Vendor withdrawal fee",
    total: "Total",
    download: "Download receipt",
    preparing: "Preparing…",
    share: "Save or share PDF",
    saveHint: "On iPhone, choose Save to Files.",
    failed: "Could not download the receipt. Please try again.",
    note: "Order confirmation. The vendor verifies your payment.",
  },
  fr: {
    title: "Votre reçu de commande",
    subtotal: "Sous-total articles",
    delivery: "Livraison",
    withdrawal: "Frais de retrait du vendeur",
    total: "Total",
    download: "Télécharger le reçu",
    preparing: "Préparation…",
    share: "Enregistrer ou partager le PDF",
    saveHint: "Sur iPhone, choisissez Enregistrer dans Fichiers.",
    failed: "Téléchargement impossible. Réessayez.",
    note: "Confirmation de commande. Le vendeur vérifie votre paiement.",
  },
};
export default function CustomerReceipt({
  order,
  storeName,
  language,
}: {
  order: ShareableOrder;
  storeName: string;
  language: "en" | "fr";
}) {
  const t = words[language];
  const date = order.createdAt
    ? new Date(order.createdAt).toLocaleString(language + "-CM", { timeZone: "Africa/Douala" })
    : "";
  const delivery = order.deliveryFee ?? 0;
  const withdrawal = order.withdrawalFee ?? 0;
  const subtotal = Math.round((order.total - delivery - withdrawal) * 100) / 100;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [prepared, setPrepared] = useState<{ url: string; file: File } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let url: string | undefined;
    setPrepared(null);
    setFailed(false);
    void (async () => {
      const { createReceiptPdf } = await import("./receiptPdf");
      const pdf = await createReceiptPdf(order, storeName, language, window.location.origin);
      if (!active) return;
      const filename = `KamerBiz-${order.reference.replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`;
      const blob = pdf.output("blob");
      url = URL.createObjectURL(blob);
      setPrepared({ url, file: new File([blob], filename, { type: "application/pdf" }) });
    })().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      if (url) {
        const completedUrl = url;
        window.setTimeout(() => URL.revokeObjectURL(completedUrl), 60000);
      }
    };
  }, [order, storeName, language, attempt]);
  function download() {
    if (!prepared) {
      if (failed) setAttempt((value) => value + 1);
      return;
    }
    const link = document.createElement("a");
    link.href = prepared.url;
    link.download = prepared.file.name;
    link.style.display = "none";
    document.body.append(link);
    link.click();
    link.remove();
  }
  const canShare =
    prepared &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [prepared.file] });
  async function save() {
    if (!prepared) return;
    setBusy(true);
    setFailed(false);
    try {
      // The PDF is ready before this click, preserving native user activation on iPhone.
      await navigator.share({ files: [prepared.file], title: t.title });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-xl border bg-card p-5 text-left">
      <h2 className="font-semibold">{t.title}</h2>
      <p className="text-sm">
        {storeName} · {order.reference} · {date}
      </p>
      <div className="overflow-hidden rounded-xl border">
        <ul className="divide-y px-3">
          {order.items.map((item, i) => (
            <li className="flex justify-between gap-3 py-3 text-sm" key={i}>
              <span className="min-w-0 break-words">
                {item.quantity} × {item.name}
              </span>
              {item.unitPrice !== undefined && (
                <span className="shrink-0 tabular-nums">
                  {formatMoney(item.unitPrice * item.quantity)}
                </span>
              )}
            </li>
          ))}
        </ul>
        <dl className="space-y-2 border-t bg-secondary/30 p-3 text-sm">
          {[
            [t.subtotal, subtotal],
            [t.delivery, delivery],
            ...(withdrawal > 0 ? [[t.withdrawal, withdrawal]] : []),
          ].map(([label, amount]) => (
            <div className="flex justify-between gap-3" key={label}>
              <dt>{label}</dt>
              <dd className="shrink-0 tabular-nums">{formatMoney(Number(amount))}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t pt-2 font-bold">
            <dt>{t.total}</dt>
            <dd className="shrink-0 tabular-nums">{formatMoney(order.total)}</dd>
          </div>
        </dl>
      </div>
      <p className="text-xs text-muted-foreground">{t.note}</p>
      <Button
        type="button"
        variant="outline"
        disabled={busy || (!prepared && !failed)}
        onClick={download}
      >
        {!prepared && !failed ? t.preparing : t.download}
      </Button>
      {canShare && (
        <div className="space-y-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => void save()}>
            {t.share}
          </Button>
          <p className="text-xs text-muted-foreground">{t.saveHint}</p>
        </div>
      )}
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t.failed}
        </p>
      )}
    </section>
  );
}
