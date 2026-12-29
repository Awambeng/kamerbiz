import { useEffect, useState } from "react";
import { request } from "@/network/request.mjs";
import { useLanguage } from "@/lib/language";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";

type Alert = {
  status: string;
  productName: string;
  storeName: string;
  productUrl: string;
  canConfirm: boolean;
};
const words = {
  en: {
    title: "Stock alert",
    loading: "Loading…",
    error: "This link is unavailable or has expired.",
    retry: "Try again",
    confirm: "Confirm alert",
    cancel: "Unsubscribe",
    view: "View product",
    PENDING: "Confirm to receive one email when this product is available.",
    ACTIVE: "Your alert is active.",
    SENT: "Your availability alert was sent.",
    CANCELLED: "You’re unsubscribed.",
    EXPIRED: "This alert has expired.",
    failed: "Could not save your choice. Please try again.",
    theme: "Switch between light and dark mode",
    language: "Language",
  },
  fr: {
    title: "Alerte de stock",
    loading: "Chargement…",
    error: "Ce lien est indisponible ou expiré.",
    retry: "Réessayer",
    confirm: "Confirmer l’alerte",
    cancel: "Se désinscrire",
    view: "Voir le produit",
    PENDING: "Confirmez pour recevoir un e-mail unique au retour en stock.",
    ACTIVE: "Votre alerte est active.",
    SENT: "Votre alerte de disponibilité a été envoyée.",
    CANCELLED: "Vous êtes désinscrit.",
    EXPIRED: "Cette alerte a expiré.",
    failed: "Enregistrement impossible. Réessayez.",
    theme: "Passer en mode clair ou sombre",
    language: "Langue",
  },
};
export default function StockAlertPage() {
  const [language, setLanguage] = useLanguage();
  const t = words[language];
  const token = window.location.pathname.split("/")[2] ?? "";
  const [value, setValue] = useState<Alert | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    let current = true;
    setLoading(true);
    setValue(null);
    setError("");
    request(`/api/v1/public/stock-alerts/${encodeURIComponent(token)}`, {
      cache: "no-store",
      signal: abort.signal,
      referrerPolicy: "no-referrer",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return (await response.json()) as Alert;
      })
      .then((result) => {
        if (current) setValue(result);
      })
      .catch(() => {
        if (current) setError(t.error);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
      abort.abort();
    };
  }, [token, revision, language]);
  async function change(action: "confirm" | "unsubscribe") {
    setBusy(true);
    setError("");
    try {
      const response = await request(
        `/api/v1/public/stock-alerts/${encodeURIComponent(token)}/${action}`,
        { method: "POST", referrerPolicy: "no-referrer" },
      );
      if (!response.ok) throw new Error();
      setValue(await response.json());
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }
  const status =
    value && value.status in t
      ? t[value.status as "PENDING" | "ACTIVE" | "SENT" | "CANCELLED" | "EXPIRED"]
      : "";
  return (
    <main className="min-h-screen px-4 py-5">
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-3">
        <a href="/" aria-label="KamerBiz">
          <Logo compact />
        </a>
        <div className="flex items-center gap-2">
          <div role="group" aria-label={t.language}>
            {(["en", "fr"] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                aria-pressed={language === lang}
                className="min-h-10 rounded-lg px-2 text-xs font-semibold"
              >
                {lang.toUpperCase()}
              </button>
            ))}
          </div>
          <ThemeToggle label={t.theme} />
        </div>
      </header>
      <Card className="mx-auto mt-10 max-w-lg space-y-4 p-5 sm:p-7">
        <h1 className="text-2xl font-bold">{t.title}</h1>
        {loading ? (
          <p role="status">{t.loading}</p>
        ) : (
          value && (
            <>
              <div>
                <h2 className="break-words font-semibold">{value.productName}</h2>
                <p className="text-sm text-muted-foreground">{value.storeName}</p>
              </div>
              <p role="status" className="text-sm">
                {status}
              </p>
              <div className="flex flex-wrap gap-2">
                {value.canConfirm && (
                  <Button onClick={() => void change("confirm")} disabled={busy}>
                    {t.confirm}
                  </Button>
                )}
                {!["CANCELLED", "EXPIRED"].includes(value.status) && (
                  <Button
                    variant="outline"
                    onClick={() => void change("unsubscribe")}
                    disabled={busy}
                  >
                    {t.cancel}
                  </Button>
                )}
                {/^\/store\/[^/]+\/p\/[0-9a-f-]+$/.test(value.productUrl) && (
                  <Button asChild variant="ghost">
                    <a href={value.productUrl} rel="noreferrer">
                      {t.view}
                    </a>
                  </Button>
                )}
              </div>
            </>
          )
        )}
        {error && (
          <div role="alert" className="space-y-2 text-sm">
            <p>{error}</p>
            <Button variant="outline" size="sm" onClick={() => setRevision((n) => n + 1)}>
              {t.retry}
            </Button>
          </div>
        )}
      </Card>
    </main>
  );
}
