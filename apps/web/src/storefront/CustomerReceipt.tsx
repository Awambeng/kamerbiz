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
  const lines = [
    storeName,
    fr ? "RÉCAPITULATIF DE COMMANDE" : "ORDER RECEIPT",
    order.reference,
    date,
    order.customerName ?? "",
    "",
    ...order.items.map(
      (item) =>
        `${item.quantity} × ${item.name}${item.unitPrice !== undefined ? ` · ${formatMoney(item.unitPrice)} · ${formatMoney(item.quantity * item.unitPrice)}` : ""}`,
    ),
    "",
    (fr ? "Livraison : " : "Delivery: ") + formatMoney(order.deliveryFee ?? 0),
    (fr ? "Frais de retrait : " : "Withdrawal charge: ") + formatMoney(order.withdrawalFee ?? 0),
    "Total: " + formatMoney(order.total),
    "",
    help,
    "",
    new URL(order.statusUrl, window.location.origin).href,
  ];
  const trackingUrl = new URL(order.statusUrl, window.location.origin).href;
  function download() {
    const escape = (value: string) =>
      value.replace(
        /[&<>"']/g,
        (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
      );
    const html = `<!doctype html><html lang="${language}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(order.reference)}</title><style>body{font:16px system-ui,sans-serif;color:#1f1f1f;max-width:640px;margin:40px auto;padding:24px;border:1px solid #ddd}h1{font-size:22px;color:#24523d}pre{white-space:pre-wrap;font:inherit;line-height:1.8}button{padding:12px}@media print{button{display:none}body{border:0;margin:0}}</style><h1>KamerBiz · ${escape(storeName)}</h1><pre>${escape(lines.join("\n"))}</pre><p><a href="${escape(trackingUrl)}">${fr ? "Suivre la commande" : "Track order"}</a></p><button onclick="window.print()">${fr ? "Imprimer / Enregistrer en PDF" : "Print / Save as PDF"}</button></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `KamerBiz-${order.reference}.html`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      <Button type="button" variant="outline" onClick={download}>
        {fr ? "Télécharger le reçu" : "Download receipt"}
      </Button>
    </section>
  );
}
