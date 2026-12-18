import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  ClipboardList,
  Clock3,
  CreditCard,
  PackageSearch,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { useApi } from "../auth/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";

type Order = {
  id: string;
  reference: string;
  customerName: string;
  status: string;
  fulfilmentStatus: string;
  paymentStatus: string;
  total: number;
  createdAt: string;
};

type Overview = {
  newOrders: number;
  activeOrders: number;
  pendingPayments: number;
  inventoryAlerts: number;
  periodSales: number;
  recentOrders: Order[];
  attentionProducts: { id: string; name: string; stockQuantity: number }[];
};

type Props = {
  businessId: string;
  language: "en" | "fr";
  onNavigate: (section: "products" | "orders" | "payments") => void;
};

const words = {
  en: {
    title: "Your business at a glance",
    intro: "A simple view of what needs your attention today.",
    refresh: "Refresh",
    loading: "Loading your business overview...",
    error: "We could not load your business overview. Please try again.",
    retry: "Try again",
    newOrders: "New orders",
    activeOrders: "Active orders",
    pendingPayments: "Payments to review",
    inventoryAlerts: "Products to restock",
    lowStock: "Low stock",
    outOfStock: "Out of stock",
    verifiedSales: "Verified sales before refunds",
    last30Days: "Orders placed in the last 30 days",
    salesBasis: "See net sales after refunds in the report below.",
    lowStockHint: "Five or fewer units",
    recentOrders: "Recent orders",
    inventoryAttention: "Inventory attention",
    viewOrders: "View orders",
    viewPayments: "View payments",
    viewProducts: "Manage products",
    noOrders: "No orders yet. New customer orders will appear here.",
    noInventory: "Your active products have healthy stock levels.",
    payment: "Payment",
    fulfilment: "Fulfilment",
    stockLeft: "left",
    noSales: "No verified sales in this period yet.",
  },
  fr: {
    title: "Votre activité en un coup d'œil",
    intro: "Une vue simple des éléments à suivre aujourd'hui.",
    refresh: "Actualiser",
    loading: "Chargement de votre activité...",
    error: "Impossible de charger votre activité. Veuillez réessayer.",
    retry: "Réessayer",
    newOrders: "Nouvelles commandes",
    activeOrders: "Commandes en cours",
    pendingPayments: "Paiements à vérifier",
    inventoryAlerts: "Produits à réapprovisionner",
    lowStock: "Stock faible",
    outOfStock: "En rupture",
    verifiedSales: "Ventes vérifiées avant remboursements",
    last30Days: "Commandes des 30 derniers jours",
    salesBasis: "Consultez les ventes nettes après remboursement dans le rapport ci-dessous.",
    lowStockHint: "Cinq unités ou moins",
    recentOrders: "Commandes récentes",
    inventoryAttention: "Surveillance du stock",
    viewOrders: "Voir les commandes",
    viewPayments: "Voir les paiements",
    viewProducts: "Gérer les produits",
    noOrders: "Aucune commande pour le moment.",
    noInventory: "Vos produits actifs ont un stock suffisant.",
    payment: "Paiement",
    fulfilment: "Livraison",
    stockLeft: "restant",
    noSales: "Aucune vente vérifiée sur cette période.",
  },
} as const;

const money = (value: number) =>
  new Intl.NumberFormat("fr-CM").format(value).replace(/[\u202f\u00a0]/g, " ") + " FCFA";

const statusLabel = (value: string, language: "en" | "fr") => {
  const labels = {
    en: {
      NEW: "New",
      ACCEPTED: "Accepted",
      REJECTED: "Rejected",
      CANCELLED: "Cancelled",
      EXPIRED: "Expired",
      COMPLETED: "Completed",
      NOT_ARRANGED: "Not arranged",
      PREPARING: "Preparing",
      READY_FOR_PICKUP: "Ready for pickup",
      DISPATCHED: "Dispatched",
      DELIVERED: "Delivered",
      FAILED: "Failed",
      UNPAID: "Unpaid",
      SUBMITTED: "Submitted",
      VERIFIED: "Verified",
      REFUNDED: "Refunded",
    },
    fr: {
      NEW: "Nouvelle",
      ACCEPTED: "Acceptée",
      REJECTED: "Refusée",
      CANCELLED: "Annulée",
      EXPIRED: "Expirée",
      COMPLETED: "Terminée",
      NOT_ARRANGED: "Non planifiée",
      PREPARING: "En préparation",
      READY_FOR_PICKUP: "Prête au retrait",
      DISPATCHED: "Expédiée",
      DELIVERED: "Livrée",
      FAILED: "Échouée",
      UNPAID: "Impayée",
      SUBMITTED: "Soumis",
      VERIFIED: "Vérifié",
      REFUNDED: "Remboursé",
    },
  };
  return labels[language][value as keyof typeof labels.en] ?? value;
};

const dateLabel = (value: string, language: "en" | "fr") =>
  new Intl.DateTimeFormat(language === "fr" ? "fr-CM" : "en-CM", {
    day: "numeric",
    month: "short",
  }).format(new Date(value));

export default function DashboardPage({ businessId, language, onNavigate }: Props) {
  const api = useApi();
  const t = words[language];
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setHasError(false);
    try {
      const response = await api(`/api/v1/businesses/${businessId}/overview`);
      if (!response.ok) throw new Error();
      setOverview((await response.json()) as Overview);
    } catch {
      setHasError(true);
    } finally {
      setLoading(false);
    }
  }, [api, businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <section className="space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-secondary/70" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-32 animate-pulse rounded-2xl bg-secondary/60" />
          ))}
        </div>
        <p className="sr-only">{t.loading}</p>
      </section>
    );
  }

  if (hasError || !overview) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <div role="alert" className="flex flex-col items-center gap-3">
          <div className="grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </div>
          <p className="text-sm text-muted-foreground">{t.error}</p>
          <Button onClick={() => void load()}>
            <RefreshCw className="size-4" aria-hidden="true" />
            {t.retry}
          </Button>
        </div>
      </Card>
    );
  }

  const { recentOrders, attentionProducts } = overview;
  const metrics = [
    {
      label: t.newOrders,
      value: overview.newOrders,
      icon: ClipboardList,
      tone: "bg-secondary text-primary",
      action: () => onNavigate("orders"),
      actionLabel: t.viewOrders,
    },
    {
      label: t.activeOrders,
      value: overview.activeOrders,
      icon: Clock3,
      tone: "bg-primary/8 text-primary",
      action: () => onNavigate("orders"),
      actionLabel: t.viewOrders,
    },
    {
      label: t.pendingPayments,
      value: overview.pendingPayments,
      icon: CreditCard,
      tone: "bg-accent/20 text-accent-ink",
      action: () => onNavigate("payments"),
      actionLabel: t.viewPayments,
    },
    {
      label: t.inventoryAlerts,
      value: overview.inventoryAlerts,
      icon: PackageSearch,
      tone: "bg-warning/12 text-warning",
      action: () => onNavigate("products"),
      actionLabel: t.viewProducts,
    },
  ];

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h1>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">{t.intro}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
          {t.refresh}
        </Button>
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Card key={metric.label} className="group card-interactive overflow-hidden">
              <div className="pointer-events-none absolute inset-x-5 top-0 h-px hairline-sage opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`grid size-8 place-items-center rounded-xl shadow-[inset_0_1px_0_rgb(255_255_255/0.45)] ring-1 ring-inset ring-black/[0.04] dark:shadow-none ${metric.tone}`}
                  >
                    <Icon className="size-4.5" aria-hidden="true" />
                  </span>
                  <ArrowUpRight
                    className="size-4 text-muted-foreground/40 transition-colors group-hover:text-primary"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2 text-xs font-medium text-muted-foreground">{metric.label}</p>
                <strong className="mt-1 block text-3xl font-extrabold tracking-[-0.03em] tabular-nums">
                  {metric.value}
                </strong>
                <button
                  type="button"
                  onClick={metric.action}
                  className="mt-2 inline-flex min-h-8 items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                >
                  {metric.actionLabel}
                  <ArrowRight className="size-3" aria-hidden="true" />
                </button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="on-forest relative overflow-hidden border-white/10 bg-[linear-gradient(120deg,#3a6b52_0%,#24523d_50%,#1a3f30_100%)] text-primary-foreground">
        <div className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-accent/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px hairline-sage opacity-70" />
        <CardContent className="relative flex flex-wrap items-end justify-between gap-6 p-6">
          <div>
            <div className="flex items-center gap-2 text-primary-foreground/60">
              <TrendingUp className="size-4" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em]">
                {t.verifiedSales}
              </span>
            </div>
            <strong className="mt-3 block text-3xl font-extrabold tracking-[-0.03em] tabular-nums sm:text-4xl">
              {money(overview.periodSales)}
            </strong>
            <p className="mt-1 text-xs text-primary-foreground/55">
              {t.last30Days}
              {overview.periodSales === 0 ? ` · ${t.noSales}` : ""}
            </p>
          </div>
          <p className="max-w-xs text-[11px] leading-relaxed text-primary-foreground/50">
            {t.salesBasis}
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3">
            <CardTitle>{t.recentOrders}</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => onNavigate("orders")}>
              {t.viewOrders}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {recentOrders.length === 0 ? (
              <EmptyState
                className="mx-5 mb-5 border-0 bg-transparent py-10"
                icon={<ClipboardList className="size-5" aria-hidden="true" />}
                title={t.noOrders}
              />
            ) : (
              <ul className="divide-y divide-border/70">
                {recentOrders.map((order) => (
                  <li
                    key={order.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors hover:bg-secondary/25 sm:px-6"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {order.customerName ||
                          (language === "fr" ? "Client de passage" : "Walk-in customer")}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10.5px] text-muted-foreground">
                        {order.reference} · {dateLabel(order.createdAt, language)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold">{money(order.total)}</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {t.payment}: {statusLabel(order.paymentStatus, language)} · {t.fulfilment}:{" "}
                        {statusLabel(order.fulfilmentStatus, language)}
                      </p>
                    </div>
                    <StatusBadge value={order.status} label={statusLabel(order.status, language)} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>{t.inventoryAttention}</CardTitle>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {t.lowStock} · {t.lowStockHint} / {t.outOfStock}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate("products")}>
              {t.viewProducts}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {attentionProducts.length === 0 ? (
              <EmptyState
                className="mx-5 mb-5 border-0 bg-transparent py-10"
                icon={<PackageSearch className="size-5" aria-hidden="true" />}
                title={t.noInventory}
              />
            ) : (
              <ul className="divide-y divide-border/70">
                {attentionProducts.map((product) => {
                  const empty = product.stockQuantity === 0;
                  return (
                    <li key={product.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                      <span
                        className={`size-2 shrink-0 rounded-full ${
                          empty ? "bg-destructive" : "bg-warning"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {product.name}
                      </span>
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {product.stockQuantity} {t.stockLeft}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          empty
                            ? "bg-destructive/10 text-destructive"
                            : "bg-warning/12 text-foreground"
                        }`}
                      >
                        {empty ? t.outOfStock : t.lowStock}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
