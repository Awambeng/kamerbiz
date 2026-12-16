import { useState } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Language } from "@/lib/language";
import { formatMoney } from "@/lib/utils";
import { Feedback, useResource } from "@/network/data";
type Summary = {
  netRevenue: number;
  refundedAmount: number;
  averageOrderValue: number;
  completedCount: number;
  inStockUnits: number;
  topProducts: { productId: string; name: string; revenue: number; units: number }[];
};
const words = {
  en: {
    title: "Sales report",
    periods: { DAY: "Day", WEEK: "Week", MONTH: "Month", ALL: "All time" },
    period: "Sales period",
    date: "Date within period",
    basis: "By order date in Cameroon. Net revenue includes recorded refunds on those orders.",
    netRevenue: "Net verified revenue",
    refundedAmount: "Recorded refunds",
    averageOrderValue: "Average verified order after refunds",
    completedCount: "Completed orders",
    inStockUnits: "Units available",
    top: "Best-selling products by net revenue",
    units: "units",
    empty: "No verified product sales yet.",
  },
  fr: {
    title: "Rapport des ventes",
    periods: {
      DAY: "Jour",
      WEEK: "Semaine",
      MONTH: "Mois",
      ALL: "Depuis le début",
    },
    period: "Période des ventes",
    date: "Date dans la période",
    basis:
      "Par date de commande au Cameroun. Les recettes nettes tiennent compte des remboursements de ces commandes.",
    netRevenue: "Recettes vérifiées nettes",
    refundedAmount: "Remboursements enregistrés",
    averageOrderValue: "Panier moyen vérifié après remboursement",
    completedCount: "Commandes terminées",
    inStockUnits: "Unités disponibles",
    top: "Meilleures ventes par recettes nettes",
    units: "unités",
    empty: "Aucune vente de produit vérifiée pour le moment.",
  },
};
export default function SalesSummary({
  businessId,
  canExport,
  language,
}: {
  businessId: string;
  canExport: boolean;
  language: Language;
}) {
  const t = words[language];
  type Period = keyof typeof t.periods;
  const [period, setPeriod] = useState<Period>(() => {
    const value = new URLSearchParams(window.location.search).get("period");
    return value === "DAY" || value === "WEEK" || value === "MONTH" ? value : "ALL";
  });
  const [date, setDate] = useState(() => {
    const value = new URLSearchParams(window.location.search).get("date") ?? "";
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
  });
  const todayParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Douala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const today = ["year", "month", "day"]
    .map((part) => todayParts.find(({ type }) => type === part)?.value)
    .join("-");
  const [revision, setRevision] = useState(0);
  const report = useResource<Summary>(
    "/businesses/" +
      businessId +
      "/sales-summary?period=" +
      period +
      (date && period !== "ALL" ? "&date=" + date : ""),
    revision,
  );
  const api = useApi();
  const [downloading, setDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const fr = language === "fr";
  async function download(type: "SUMMARY" | "ORDERS") {
    setDownloading(true);
    setDownloadFailed(false);
    try {
      const params = new URLSearchParams({ period, type });
      if (period !== "ALL") params.set("date", date || today);
      const response = await api(
        "/api/v1/businesses/" + businessId + "/sales-report.csv?" + params,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error();
      const href = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download =
        response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ??
        "kamerbiz-sales.csv";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch {
      setDownloadFailed(true);
    } finally {
      setDownloading(false);
    }
  }
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">{t.title}</h2>
      <div className="flex flex-wrap gap-3 rounded-xl border bg-card p-4">
        <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {t.period}
          <select
            className="rounded-lg border bg-card px-3 py-2"
            value={period}
            onChange={(event) => {
              const next = event.target.value as Period;
              const url = new URL(window.location.href);
              url.searchParams.set("period", next);
              window.history.replaceState(null, "", url);
              setPeriod(next);
            }}
          >
            {(Object.keys(t.periods) as Period[]).map((key) => (
              <option key={key} value={key}>
                {t.periods[key]}
              </option>
            ))}
          </select>
        </label>
        {period !== "ALL" && (
          <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {t.date}
            <input
              type="date"
              min="1970-01-01"
              max={today}
              className="rounded-lg border bg-card px-3 py-2"
              value={date || today}
              onChange={(event) => {
                const next = event.target.value;
                if (next && !event.target.validity.valid) return;
                const url = new URL(window.location.href);
                if (next) url.searchParams.set("date", next);
                else url.searchParams.delete("date");
                window.history.replaceState(null, "", url);
                setDate(next);
              }}
            />
          </label>
        )}
      </div>
      {canExport && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={downloading}
            onClick={() => void download("SUMMARY")}
          >
            {fr ? "Télécharger le résumé CSV" : "Download summary CSV"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={downloading}
            onClick={() => void download("ORDERS")}
          >
            {fr ? "Télécharger les commandes CSV" : "Download orders CSV"}
          </Button>
        </div>
      )}
      {downloadFailed && (
        <p role="alert">
          {fr ? "Échec du téléchargement. Réessayez." : "Download failed. Please try again."}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{t.basis}</p>
      <Feedback
        language={language}
        loading={!report}
        status={report?.status}
        retry={() => setRevision((v) => v + 1)}
      />
      {report?.value && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {(
              [
                "netRevenue",
                "refundedAmount",
                "averageOrderValue",
                "completedCount",
                "inStockUnits",
              ] as const
            ).map((key) => (
              <Card className="p-4" key={key}>
                <p className="text-xs text-muted-foreground">{t[key]}</p>
                <p className="mt-2 font-bold tabular-nums">
                  {key === "completedCount" || key === "inStockUnits"
                    ? report.value![key]
                    : formatMoney(report.value![key])}
                </p>
              </Card>
            ))}
          </div>
          <Card className="space-y-3 p-5">
            <h3 className="font-semibold">{t.top}</h3>
            {!report.value.topProducts.length && (
              <p className="text-sm text-muted-foreground">{t.empty}</p>
            )}
            {report.value.topProducts.map((p) => (
              <p className="flex flex-wrap justify-between gap-2 text-sm" key={p.productId}>
                <span>
                  {p.name} · {p.units} {t.units}
                </span>
                <strong>{formatMoney(p.revenue)}</strong>
              </p>
            ))}
          </Card>
        </>
      )}
    </section>
  );
}
