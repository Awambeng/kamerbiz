import { useState, type FormEvent } from "react";
import type { Language } from "@/lib/language";
import { formatMoney } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PromotionTraffic from "./PromotionTraffic";
import { referralUrl, trafficGrowth } from "./promotion.mjs";
import { Feedback, Pager, selectClass, useResource } from "./data";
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
    copy: "Copy link",
    copied: "Link copied",
    copyHelp: "Select the referral URL and copy it to share.",
    filters: "Filter and sort promotions",
    activeFilters: "Filters active",
    search: "Search my promotions",
    category: "Category",
    vendor: "Vendor",
    availability: "Availability",
    all: "All",
    available: "Available",
    paused: "Unavailable",
    sort: "Sort by",
    apply: "Apply filters",
    clear: "Clear filters",
    ordersSort: "Completed orders",
    clicksSort: "Most clicks",
    earningsSort: "Earnings (payable + paid)",
    nameSort: "Product name",
    noMatch: "No promotions match these filters.",
    growth: "Traffic change",
    newTraffic: "New traffic; no clicks in the preceding period.",
    earningsHelp:
      "Pending: awaiting sale eligibility. Payable: ready for vendor payment. Paid: an external payout recorded by the vendor; check your payout receipt for confirmation.",
    termsHelp:
      "Each valid click keeps its terms until expiry. Existing earnings retain their original terms.",
    days: "days",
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
    copy: "Copier le lien",
    copied: "Lien copié",
    copyHelp: "Sélectionnez l’URL de parrainage et copiez-la pour la partager.",
    filters: "Filtrer et trier les promotions",
    activeFilters: "Filtres actifs",
    search: "Rechercher mes promotions",
    category: "Catégorie",
    vendor: "Vendeur",
    availability: "Disponibilité",
    all: "Tous",
    available: "Disponible",
    paused: "Indisponible",
    sort: "Trier par",
    apply: "Appliquer les filtres",
    clear: "Effacer les filtres",
    ordersSort: "Commandes terminées",
    clicksSort: "Plus de clics",
    earningsSort: "Commissions (à verser + versées)",
    nameSort: "Nom du produit",
    noMatch: "Aucune promotion ne correspond à ces filtres.",
    growth: "Évolution du trafic",
    newTraffic: "Nouveau trafic ; aucun clic sur la période précédente.",
    earningsHelp:
      "En attente : vente pas encore admissible. À verser : paiement dû par le vendeur. Versées : versement externe enregistré par le vendeur ; vérifiez votre reçu pour confirmer.",
    termsHelp:
      "Chaque clic valide conserve ses conditions jusqu’à expiration. Les commissions existantes conservent leurs conditions d’origine.",
    days: "jours",
  },
};
type Filters = { categories: string[]; vendors: { slug: string; name: string }[] };
const initialQuery = { q: "", category: "", vendor: "", availability: "ALL", sort: "orders" };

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
  const [query, setQuery] = useState(initialQuery);
  const facets = useResource<Filters>(
    businessId ? null : "/agent/promotion-filters",
    revision + retry,
  );
  const path = businessId
    ? "/businesses/" + businessId + "/agent-performance"
    : "/agent/performance";
  const params = new URLSearchParams({ ...(businessId ? {} : query), page: String(page) });
  const list = useResource<Performance[]>(path + "?" + params, revision + retry);
  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setQuery({
      q: String(form.get("q") ?? "").trim(),
      category: String(form.get("category") ?? ""),
      vendor: String(form.get("vendor") ?? ""),
      availability: String(form.get("availability") ?? "ALL"),
      sort: String(form.get("sort") ?? "orders"),
    });
    setPage(0);
  }
  const filtered = query.q || query.category || query.vendor || query.availability !== "ALL";
  return (
    <section className="min-w-0 space-y-4">
      <h2 className="text-lg font-semibold">{businessId ? t.agents : t.products}</h2>
      {!businessId && (
        <details className="rounded-xl border bg-card p-4">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
            {t.filters}
            {filtered ? ` · ${t.activeFilters}` : ""}
          </summary>
          <form
            className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3"
            onSubmit={filter}
            onReset={() => {
              setQuery(initialQuery);
              setPage(0);
            }}
          >
            <Label className="min-w-0">
              {t.search}
              <Input name="q" type="search" maxLength={120} />
            </Label>
            <Label className="min-w-0">
              {t.category}
              <select aria-label={t.category} name="category" className={selectClass}>
                <option value="">{t.all}</option>
                {facets?.value?.categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Label>
            <Label className="min-w-0">
              {t.vendor}
              <select aria-label={t.vendor} name="vendor" className={selectClass}>
                <option value="">{t.all}</option>
                {facets?.value?.vendors.map((v) => (
                  <option key={v.slug} value={v.slug}>
                    {v.name}
                  </option>
                ))}
              </select>
            </Label>
            <Label className="min-w-0">
              {t.availability}
              <select aria-label={t.availability} name="availability" className={selectClass}>
                <option value="ALL">{t.all}</option>
                <option value="AVAILABLE">{t.available}</option>
                <option value="UNAVAILABLE">{t.paused}</option>
              </select>
            </Label>
            <Label className="min-w-0">
              {t.sort}
              <select aria-label={t.sort} name="sort" className={selectClass}>
                <option value="orders">{t.ordersSort}</option>
                <option value="clicks">{t.clicksSort}</option>
                <option value="earnings">{t.earningsSort}</option>
                <option value="name">{t.nameSort}</option>
              </select>
            </Label>
            <div className="flex flex-wrap items-end gap-2">
              <Button>{t.apply}</Button>
              <Button type="reset" variant="ghost">
                {t.clear}
              </Button>
            </div>
          </form>
        </details>
      )}
      <Feedback
        language={language}
        loading={!list}
        status={list?.status ?? facets?.status}
        retry={() => setRetry((n) => n + 1)}
      />
      {list?.value?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {businessId ? t.noAgents : filtered ? t.noMatch : t.none}
        </p>
      )}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
        {list?.value?.map((p) =>
          businessId ? (
            <Card key={p.id} className="min-w-0 p-4">
              <h3 className="font-semibold">{p.name}</h3>
              <Metrics p={p} language={language} />
            </Card>
          ) : (
            <PromotionCard key={p.id} p={p} language={language} revision={revision + retry} />
          ),
        )}
      </div>
      {list?.value && (
        <Pager language={language} page={page} setPage={setPage} count={list.value.length} />
      )}
    </section>
  );
}

function Metrics({
  p,
  language,
  summary = true,
}: {
  p: Performance;
  language: Language;
  summary?: boolean;
}) {
  const t = words[language];
  return (
    <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {(["attributedOrders", "completedOrders"] as const).map((key) => (
        <div key={key}>
          <dt className="text-xs text-muted-foreground">{t[key]}</dt>
          <dd>{p[key]}</dd>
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
            {new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 1 }).format(
              p.convertedClicks / p.measuredClicks,
            )}
          </dd>
        </div>
      )}
      {summary &&
        (["clicks", "pending", "payable", "paid"] as const).map((key) => (
          <div key={key}>
            <dt className="text-xs text-muted-foreground">{t[key]}</dt>
            <dd>{key === "clicks" ? p[key] : formatMoney(p[key])}</dd>
          </div>
        ))}
    </dl>
  );
}

function PromotionCard({
  p,
  language,
  revision,
}: {
  p: Performance;
  language: Language;
  revision: number;
}) {
  const t = words[language];
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState(false);
  const url = referralUrl(p.referralUrl, window.location.origin);
  const growth = trafficGrowth(p.recentClicks ?? 0, p.previousClicks ?? 0);
  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setNotice(t.copied);
    } catch {
      setNotice(t.copyHelp);
    }
  }
  return (
    <Card className="min-w-0 space-y-3 p-4">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words font-semibold">{p.name}</h3>
          <p className="break-words text-xs text-muted-foreground">
            {p.businessName}
            {p.category && ` · ${p.category}`}
          </p>
        </div>
        <span className="rounded-full bg-secondary px-2 py-1 text-xs">
          {p.available ? t.available : t.paused}
        </span>
      </div>
      {p.available === false && (
        <p role="status" className="text-sm text-muted-foreground">
          {t.unavailable}
        </p>
      )}
      <p className="text-sm">
        <span className="text-muted-foreground">{t.terms}: </span>
        {p.kind === "PERCENT" ? `${p.value}%` : `${formatMoney(p.value ?? 0)} ${t.perUnit}`}
      </p>
      <p className="text-xs text-muted-foreground">
        {t.window} · {p.attributionDays} {t.days}
      </p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["clicks", "pending", "payable", "paid"] as const).map((key) => (
          <div key={key}>
            <dt className="text-xs text-muted-foreground">{t[key]}</dt>
            <dd className="break-words font-semibold">
              {key === "clicks" ? p[key] : formatMoney(p[key])}
            </dd>
          </div>
        ))}
      </dl>
      {url && (
        <>
          <Label className="block text-xs">
            {t.link}
            <Input readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
          </Label>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={!p.available} onClick={copy}>
              {t.copy}
            </Button>
            {p.available && (
              <a
                className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm text-primary underline"
                href={"https://wa.me/?text=" + encodeURIComponent(p.name + " " + url)}
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp
              </a>
            )}
            <a
              className="inline-flex min-h-11 items-center text-sm text-primary underline"
              href={"/store/" + encodeURIComponent(p.storeSlug ?? "") + "/p/" + p.id}
            >
              {t.view}
            </a>
          </div>
          <p className="text-xs" role="status" aria-live="polite">
            {notice}
          </p>
        </>
      )}
      <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">{t.details}</summary>
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            {p.attributionDays} {t.windowHelp}
          </p>
          {p.conditions && <p className="break-words">{p.conditions}</p>}
          <p className="text-muted-foreground">{t.termsHelp}</p>
          <p className="text-muted-foreground">{t.earningsHelp}</p>
          <Metrics p={p} language={language} summary={false} />
          {p.trafficComparisonReady ? (
            <>
              <dl className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-muted-foreground">{t.recent}</dt>
                  <dd>{p.recentClicks}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t.previous}</dt>
                  <dd>{p.previousClicks}</dd>
                </div>
              </dl>
              <p className="font-medium">
                {t.growth}:{" "}
                {growth === null
                  ? t.newTraffic
                  : new Intl.NumberFormat(language, {
                      style: "percent",
                      maximumFractionDigits: 1,
                      signDisplay: "exceptZero",
                    }).format(growth)}
              </p>
            </>
          ) : (
            <p>{t.trafficHelp}</p>
          )}
          {expanded && (
            <PromotionTraffic productId={p.id} language={language} revision={revision} />
          )}
          <p className="text-muted-foreground">{t.trafficNote}</p>
        </div>
      </details>
    </Card>
  );
}
