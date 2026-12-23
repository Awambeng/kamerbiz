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
  category?: string | null;
  businessName?: string;
  storeSlug?: string;
  referralUrl?: string;
  available?: boolean;
  kind?: string;
  value?: number;
  conditions?: string;
  attributionDays?: number;
  recentClicks?: number;
  previousClicks?: number;
  trafficComparisonReady?: boolean;
};
const words = {
  en: {
    conversion: "Completed-purchase conversion",
    revenue: "Verified merchandise after refunds",
    agents: "Agent performance",
    noAgents: "No attributed agent activity on this page.",
    products: "My promotions",
    window: "Attribution window",
    windowHelp:
      "days after the last valid click, for this product and browser. Clearing cookies or changing devices loses attribution.",
    view: "View product",
    link: "Your reusable referral URL",
    unavailable:
      "Currently unavailable for new referrals. Existing earnings remain in your ledger.",
    terms: "Current commission terms",
    perUnit: "per unit",
    details: "Traffic and earnings details",
    recent: "Clicks · last 7 complete days",
    previous: "Clicks · preceding 7 days",
    trafficHelp:
      "Daily tracking is collecting data. A comparison appears after 14 complete days. Historical clicks remain in lifetime totals.",
    trafficNote:
      "Cameroon calendar days. Clicks count visits, including repeat visits; they are not unique visitors or sales.",
    none: "No promotions on this page. Create a referral link from Products to promote to start.",
    clicks: "Lifetime referral clicks",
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
    noAgents: "Aucune activité attribuée aux agents sur cette page.",
    products: "Mes promotions",
    window: "Durée d’attribution",
    windowHelp:
      "jours après le dernier clic valide, pour ce produit et ce navigateur. Supprimer les cookies ou changer d’appareil fait perdre l’attribution.",
    view: "Voir le produit",
    link: "Votre URL de parrainage réutilisable",
    unavailable:
      "Actuellement indisponible pour de nouveaux parrainages. Les commissions existantes restent dans votre registre.",
    terms: "Conditions actuelles de commission",
    perUnit: "par unité",
    details: "Détails du trafic et des commissions",
    recent: "Clics · 7 derniers jours complets",
    previous: "Clics · 7 jours précédents",
    trafficHelp:
      "Collecte du trafic quotidien en cours. La comparaison apparaîtra après 14 jours complets. Les clics historiques restent dans le total cumulé.",
    trafficNote:
      "Jours calendaires du Cameroun. Les clics comptent les visites, y compris répétées ; ce ne sont pas des visiteurs uniques ni des ventes.",
    none: "Aucune promotion sur cette page. Créez un lien depuis Produits à promouvoir pour commencer.",
    clicks: "Clics cumulés",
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
      {list?.value?.length === 0 && (
        <p className="text-sm text-muted-foreground">{businessId ? t.noAgents : t.none}</p>
      )}
      {list?.value?.map((p) => (
        <Card key={p.id} className="p-4">
          <h3 className="font-semibold">{p.name}</h3>
          {!businessId && (
            <div className="mt-2 space-y-3 text-sm">
              <p className="text-muted-foreground">
                {p.businessName}
                {p.category && ` · ${p.category}`}
              </p>
              {p.available === false && <p role="status">{t.unavailable}</p>}
              <a
                className="text-primary underline"
                href={"/store/" + encodeURIComponent(p.storeSlug ?? "") + "/p/" + p.id}
              >
                {t.view}
              </a>
              <p>
                {t.window}: {p.attributionDays} {t.windowHelp}
              </p>
              {p.kind && (
                <p>
                  {t.terms}:{" "}
                  {p.kind === "PERCENT"
                    ? `${p.value}%`
                    : `${formatMoney(p.value ?? 0)} ${t.perUnit}`}
                </p>
              )}
              {p.conditions && <p>{p.conditions}</p>}
              <p className="text-muted-foreground">
                {language === "fr"
                  ? "Chaque clic valide conserve ses conditions jusqu’à expiration. Les commissions existantes conservent leurs conditions d’origine."
                  : "Each valid click keeps its terms until expiry. Existing earnings retain their original terms."}
              </p>
              {p.referralUrl && (
                <label className="block">
                  {t.link}
                  <input
                    className="mt-1 h-10 w-full rounded-md border bg-background px-3"
                    readOnly
                    value={new URL(p.referralUrl, window.location.origin).href}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </label>
              )}
            </div>
          )}
          {!businessId && (
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(["clicks", "pending", "payable", "paid"] as const).map((key) => (
                <div key={key}>
                  <dt className="text-xs text-muted-foreground">{t[key]}</dt>
                  <dd className="font-semibold">
                    {key === "clicks" ? p[key] : formatMoney(p[key])}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <details className="mt-3" open={!!businessId}>
            <summary className="cursor-pointer text-sm font-medium">{t.details}</summary>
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
            {!businessId && (
              <div className="mt-3 space-y-2 text-sm">
                {p.trafficComparisonReady ? (
                  <dl className="grid grid-cols-2 gap-2">
                    <div>
                      <dt className="text-muted-foreground">{t.recent}</dt>
                      <dd>{p.recentClicks}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t.previous}</dt>
                      <dd>{p.previousClicks}</dd>
                    </div>
                  </dl>
                ) : (
                  <p>{t.trafficHelp}</p>
                )}
                <p className="text-muted-foreground">{t.trafficNote}</p>
              </div>
            )}
          </details>
        </Card>
      ))}
      {list?.value && (
        <Pager language={language} page={page} setPage={setPage} count={list.value.length} />
      )}
    </section>
  );
}
