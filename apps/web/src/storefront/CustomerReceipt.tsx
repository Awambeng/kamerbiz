import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/utils";
import type { ShareableOrder } from "@/orders/ShareOrder";
export default function CustomerReceipt({
  order,
  storeName,
  language,
}: {
  order: ShareableOrder;
  storeName: string;
  language: "en" | "fr";
}) {
  const fr = language === "fr";
  const date = order.createdAt
    ? new Date(order.createdAt).toLocaleString(language + "-CM", { timeZone: "Africa/Douala" })
    : "";
  const help = fr
    ? "Conservez ce récapitulatif et votre preuve de paiement jusqu’à la réception de votre commande et pour toute demande de remboursement. Ce document confirme la commande ; le paiement reste soumis à la vérification du vendeur."
    : "Keep this summary and your payment confirmation until your order arrives, and for any refund request. This document confirms your order; payment is subject to the seller’s verification.";
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const { createReceiptPdf } = await import("./receiptPdf");
      const pdf = await createReceiptPdf(order, storeName, language, window.location.origin);
      pdf.save(`KamerBiz-${order.reference.replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-xl border bg-card p-5 text-left">
      <h2 className="font-semibold">{fr ? "Votre reçu de commande" : "Your order receipt"}</h2>
      <p className="text-sm">
        {storeName} · {order.reference} · {date}
      </p>
      <ul className="divide-y">
        {order.items.map((item, i) => (
          <li className="flex justify-between gap-3 py-2 text-sm" key={i}>
            <span>
              {item.quantity} × {item.name}
            </span>
            {item.unitPrice !== undefined && (
              <span>{formatMoney(item.unitPrice * item.quantity)}</span>
            )}
          </li>
        ))}
      </ul>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between gap-3">
          <dt>{fr ? "Livraison" : "Delivery"}</dt>
          <dd>{formatMoney(order.deliveryFee ?? 0)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{fr ? "Frais de retrait" : "Withdrawal charge"}</dt>
          <dd>{formatMoney(order.withdrawalFee ?? 0)}</dd>
        </div>
      </dl>
      <p className="font-semibold">Total: {formatMoney(order.total)}</p>
      <p className="text-xs text-muted-foreground">{help}</p>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void download()}>
        {busy
          ? fr
            ? "Préparation…"
            : "Preparing…"
          : fr
            ? "Télécharger le reçu"
            : "Download receipt"}
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {fr
            ? "Téléchargement impossible. Réessayez."
            : "Could not download the receipt. Please try again."}
        </p>
      )}
    </section>
  );
}
