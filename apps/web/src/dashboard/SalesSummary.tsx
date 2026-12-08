import { useState } from "react";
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
    title: "Lifetime sales",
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
    title: "Ventes cumulées",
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
  language,
}: {
  businessId: string;
  language: Language;
}) {
  const t = words[language];
  const [revision, setRevision] = useState(0);
  const report = useResource<Summary>("/businesses/" + businessId + "/sales-summary", revision);
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">{t.title}</h2>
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
