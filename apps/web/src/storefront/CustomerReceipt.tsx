import { useState } from "react";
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
  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const { createReceiptPdf } = await import("./receiptPdf");
      const pdf = await createReceiptPdf(order, storeName, language, window.location.origin);
      const url = URL.createObjectURL(pdf.output("blob"));
      const link = document.createElement("a");
      link.href = url;
      link.download = `KamerBiz-${order.reference.replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`;
      link.style.display = "none";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setFailed(true);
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
      <Button type="button" variant="outline" disabled={busy} onClick={() => void download()}>
        {busy ? t.preparing : t.download}
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t.failed}
        </p>
      )}
    </section>
  );
}
