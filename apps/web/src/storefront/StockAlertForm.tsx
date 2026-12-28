import { useState, type FormEvent } from "react";
import type { Language } from "@/lib/language";
import { request } from "@/network/request.mjs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const words = {
  en: {
    title: "Notify me when available",
    email: "Email address",
    consent: "Email me once when this product is back in stock.",
    send: "Notify me",
    sent: "Request received. Check your email to confirm.",
    error: "Could not request an alert. Please try again.",
    available: "This product is available now. Refresh to order.",
  },
  fr: {
    title: "M’avertir du retour en stock",
    email: "Adresse e-mail",
    consent: "Envoyez-moi un e-mail unique au retour en stock de ce produit.",
    send: "M’avertir",
    sent: "Demande reçue. Consultez votre e-mail pour confirmer.",
    error: "Demande impossible. Réessayez.",
    available: "Ce produit est disponible. Actualisez pour commander.",
  },
};
export default function StockAlertForm({
  slug,
  productId,
  language,
}: {
  slug: string;
  productId: string;
  language: Language;
}) {
  const t = words[language];
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await request(
        `/api/v1/public/stores/${encodeURIComponent(slug)}/products/${productId}/stock-alerts`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: String(form.get("email") ?? "").trim(),
            language,
            consent: form.get("consent") === "on",
          }),
        },
      );
      if (!response.ok) {
        setError(response.status === 409 ? t.available : t.error);
        return;
      }
      setSent(true);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mt-5 rounded-xl border bg-card p-4">
      <summary className="cursor-pointer text-sm font-semibold">{t.title}</summary>
      {sent ? (
        <p role="status" className="mt-3 text-sm">
          {t.sent}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-3">
          <Label>
            {t.email}
            <Input name="email" type="email" autoComplete="email" maxLength={254} required />
          </Label>
          <label className="flex items-start gap-2 text-sm">
            <input className="mt-1 size-4 shrink-0" name="consent" type="checkbox" required />
            {t.consent}
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? "…" : t.send}
          </Button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
      )}
    </details>
  );
}
