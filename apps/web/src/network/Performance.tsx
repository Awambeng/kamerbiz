import { useState } from "react";
import type { Language } from "@/lib/language";
import { formatMoney } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Feedback, Pager, useResource } from "./data";
type Performance = {
  id: string;
  name: string;
  measuredClicks: number;
  convertedClicks: number;
  verifiedMerchandise: number;
  clicks: number;
  attributedOrders: number;
  completedOrders: number;
  pending: number;
  payable: number;
  paid: number;
};
const words = {
  en: {
    conversion: "Completed-purchase conversion",
    revenue: "Verified merchandise after refunds",
    agents: "Agent performance",
    products: "Product performance",
    none: "No attributed activity on this page.",
    clicks: "Clicks",
    attributedOrders: "Attributed orders",
    completedOrders: "Completed",
    payable: "Payable",
    paid: "Paid",
    pending: "Pending",
  },
  fr: {
    conversion: "Conversion en achat terminé",
    revenue: "Ventes de marchandises nettes vérifiées",
    agents: "Performance des agents",
    products: "Performance des produits",
    none: "Aucune activité attribuée sur cette page.",
    clicks: "Clics",
    attributedOrders: "Commandes attribuées",
    completedOrders: "Terminées",
    payable: "À verser",
    paid: "Versées",
    pending: "En attente",
  },
};
export default function PerformanceReport({
  language,
  businessId,
  revision = 0,
}: {
  language: Language;
  businessId?: string;
  revision?: number;
}) {
  const t = words[language];
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const path = businessId
    ? "/businesses/" + businessId + "/agent-performance"
    : "/agent/performance";
  const list = useResource<Performance[]>(path + "?page=" + page, revision + retry);
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{businessId ? t.agents : t.products}</h2>
      <Feedback
        language={language}
        loading={!list}
        status={list?.status}
        retry={() => setRetry((n) => n + 1)}
      />
      {list?.value?.length === 0 && <p className="text-sm text-muted-foreground">{t.none}</p>}
      {list?.value?.map((p) => (
        <Card key={p.id} className="p-4">
          <h3 className="font-semibold">{p.name}</h3>
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(
              [
                "clicks",
                "attributedOrders",
                "completedOrders",
                "pending",
                "payable",
                "paid",
              ] as const
            ).map((key) => (
              <div key={key}>
                <dt className="text-xs text-muted-foreground">{t[key]}</dt>
                <dd>
                  {key === "pending" || key === "payable" || key === "paid"
                    ? formatMoney(p[key])
                    : p[key]}
                </dd>
              </div>
            ))}
            <div>
              <dt className="text-xs text-muted-foreground">{t.revenue}</dt>
              <dd>{formatMoney(p.verifiedMerchandise)}</dd>
            </div>
            {p.measuredClicks > 0 && (
              <div>
                <dt className="text-xs text-muted-foreground">{t.conversion}</dt>
                <dd>
                  {new Intl.NumberFormat(language, {
                    style: "percent",
                    maximumFractionDigits: 1,
                  }).format(p.convertedClicks / p.measuredClicks)}
                </dd>
              </div>
            )}
          </dl>
        </Card>
      ))}
      {list?.value && (
        <Pager language={language} page={page} setPage={setPage} count={list.value.length} />
      )}
    </section>
  );
}
