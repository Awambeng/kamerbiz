import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/utils";

export type ShareableOrder = {
  reference: string;
  total: number;
  statusUrl: string;
  createdAt?: string;
  customerName?: string;
  deliveryFee?: number;
  withdrawalFee?: number;
  items: { name: string; quantity: number; unitPrice?: number }[];
};

export default function ShareOrder({
  order,
  storeName,
  phone,
  language,
}: {
  order: ShareableOrder;
  storeName: string;
  phone: string;
  language: "en" | "fr";
}) {
  const [feedback, setFeedback] = useState<"" | "copied" | "manual">("");
  const fr = language === "fr";
  const url = new URL(order.statusUrl, window.location.origin).href;
  const summary = [
    storeName + " · " + (fr ? "Commande " : "Order ") + order.reference,
    ...order.items.map((item) => item.quantity + " × " + item.name),
    "Total · " + formatMoney(order.total),
    (fr ? "Suivre la commande" : "Track your order") + "\n" + url,
  ].join("\n");
  const compact = phone.trim().replace(/[\s().-]/g, "");
  const number = /^[26]\d{8}$/.test(compact) ? "237" + compact : compact.replace(/^(\+|00)/, "");
  const valid = /^[1-9]\d{7,14}$/.test(number);
  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setFeedback("copied");
    } catch {
      setFeedback("manual");
    }
  }
  return (
    <section className="space-y-2 rounded-xl border bg-card p-4 text-left">
      <h3 className="text-sm font-semibold">
        {fr ? "Partager le récapitulatif" : "Share order summary"}
      </h3>
      <p className="text-xs text-muted-foreground">
        {valid
          ? (fr ? "Vérifiez le message WhatsApp pour " : "Review the WhatsApp message for ") +
            phone +
            (fr ? " avant de l’envoyer." : " before sending.")
          : fr
            ? "Copiez le message et envoyez-le au client."
            : "Copy the message and send it to the customer."}
      </p>
      <div className="flex flex-wrap gap-2">
        {valid && (
          <Button asChild size="sm" variant="outline">
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={"https://wa.me/" + number + "?text=" + encodeURIComponent(summary)}
            >
              {fr ? "Ouvrir WhatsApp" : "Open WhatsApp"}
            </a>
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" onClick={copy}>
          {fr ? "Copier le message" : "Copy message"}
        </Button>
      </div>
      {feedback === "copied" && (
        <p role="status" className="text-xs">
          {fr ? "Message copié." : "Message copied."}
        </p>
      )}
      {feedback === "manual" && (
        <textarea
          aria-label={fr ? "Message à copier" : "Message to copy"}
          className="w-full rounded border p-2 text-sm"
          rows={5}
          readOnly
          value={summary}
          onFocus={(event) => event.target.select()}
        />
      )}
    </section>
  );
}
