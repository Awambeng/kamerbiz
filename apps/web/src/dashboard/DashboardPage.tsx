import { useCallback, useEffect, useState } from "react";
import { useApi } from "../auth/api";
import "./dashboard.css";

type Order = {
  id: string;
  reference: string;
  status: string;
  fulfilmentStatus: string;
  paymentStatus: string;
  total: number;
  createdAt: string;
};

type Payment = {
  id: string;
  orderReference: string;
  status: string;
  amount: number;
};

type Product = {
  id: string;
  name: string;
  stockQuantity: number;
  archived: boolean;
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
    verifiedSales: "Verified order value",
    last30Days: "Orders placed in the last 30 days",
    salesBasis: "Only orders with verified payments are included.",
    lowStockHint: "Five or fewer units",
    recentOrders: "Recent orders",
    inventoryAttention: "Inventory attention",
    viewOrders: "View orders",
    viewPayments: "View payments",
    viewProducts: "Manage products",
    noOrders: "No orders yet. New customer orders will appear here.",
    noInventory: "Your active products have healthy stock levels.",
    order: "Order",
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
    verifiedSales: "Valeur des commandes vérifiées",
    last30Days: "Commandes des 30 derniers jours",
    salesBasis: "Seules les commandes avec un paiement vérifié sont incluses.",
    lowStockHint: "Cinq unités ou moins",
    recentOrders: "Commandes récentes",
    inventoryAttention: "Surveillance du stock",
    viewOrders: "Voir les commandes",
    viewPayments: "Voir les paiements",
    viewProducts: "Gérer les produits",
    noOrders: "Aucune commande pour le moment.",
    noInventory: "Vos produits actifs ont un stock suffisant.",
    order: "Commande",
    payment: "Paiement",
    fulfilment: "Livraison",
    stockLeft: "restant",
    noSales: "Aucune vente vérifiée sur cette période.",
  },
} as const;

const money = (value: number) => new Intl.NumberFormat("fr-CM").format(value) + " FCFA";

const statusLabel = (value: string, language: "en" | "fr") => {
  const labels = {
    en: {
      NEW: "New",
      ACCEPTED: "Accepted",
      REJECTED: "Rejected",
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
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setHasError(false);
    try {
      const [ordersResponse, paymentsResponse, productsResponse] = await Promise.all([
        api(`/api/v1/businesses/${businessId}/orders`),
        api(`/api/v1/businesses/${businessId}/payments`),
        api(`/api/v1/businesses/${businessId}/products`),
      ]);
      if (!ordersResponse.ok || !paymentsResponse.ok || !productsResponse.ok) {
        throw new Error();
      }
      const [nextOrders, nextPayments, nextProducts] = await Promise.all([
        ordersResponse.json() as Promise<Order[]>,
        paymentsResponse.json() as Promise<Payment[]>,
        productsResponse.json() as Promise<Product[]>,
      ]);
      setOrders(nextOrders);
      setPayments(nextPayments);
      setProducts(nextProducts);
    } catch {
      setHasError(true);
    } finally {
      setLoading(false);
    }
  }, [api, businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const now = Date.now();
  const periodStart = now - 30 * 24 * 60 * 60 * 1000;
  const periodOrders = orders.filter(
    (order) =>
      order.paymentStatus === "VERIFIED" && new Date(order.createdAt).getTime() >= periodStart,
  );
  const sales = periodOrders.reduce((total, order) => total + order.total, 0);
  const activeProducts = products.filter((product) => !product.archived);
  const lowStockProducts = activeProducts.filter(
    (product) => product.stockQuantity > 0 && product.stockQuantity <= 5,
  );
  const outOfStockProducts = activeProducts.filter((product) => product.stockQuantity === 0);
  const recentOrders = [...orders]
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, 5);
  const attentionProducts = [...outOfStockProducts, ...lowStockProducts].slice(0, 5);

  if (loading) {
    return (
      <section className="overviewPage">
        <p className="overviewStatus">{t.loading}</p>
      </section>
    );
  }

  if (hasError) {
    return (
      <section className="overviewPage">
        <div className="overviewError" role="alert">
          <p>{t.error}</p>
          <button className="primary-button" onClick={() => void load()}>
            {t.retry}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="overviewPage">
      <header className="overviewHeading">
        <div>
          <p className="eyebrow">KAMERBIZ OVERVIEW</p>
          <h2>{t.title}</h2>
          <p>{t.intro}</p>
        </div>
        <button className="overviewRefresh" onClick={() => void load()}>
          {t.refresh}
        </button>
      </header>

      <div className="overviewMetrics">
        <article className="overviewMetric">
          <span className="metricIcon orderIcon" aria-hidden="true">
            ↗
          </span>
          <span className="metricLabel">{t.newOrders}</span>
          <strong>{orders.filter((order) => order.status === "NEW").length}</strong>
          <button onClick={() => onNavigate("orders")}>
            {t.viewOrders} <span aria-hidden="true">→</span>
          </button>
        </article>
        <article className="overviewMetric">
          <span className="metricIcon activeIcon" aria-hidden="true">
            ◷
          </span>
          <span className="metricLabel">{t.activeOrders}</span>
          <strong>{orders.filter((order) => order.status === "ACCEPTED").length}</strong>
          <button onClick={() => onNavigate("orders")}>
            {t.viewOrders} <span aria-hidden="true">→</span>
          </button>
        </article>
        <article className="overviewMetric">
          <span className="metricIcon paymentIcon" aria-hidden="true">
            ◈
          </span>
          <span className="metricLabel">{t.pendingPayments}</span>
          <strong>{payments.filter((payment) => payment.status === "SUBMITTED").length}</strong>
          <button onClick={() => onNavigate("payments")}>
            {t.viewPayments} <span aria-hidden="true">→</span>
          </button>
        </article>
        <article className="overviewMetric">
          <span className="metricIcon inventoryIcon" aria-hidden="true">
            ▦
          </span>
          <span className="metricLabel">{t.inventoryAlerts}</span>
          <strong>{lowStockProducts.length + outOfStockProducts.length}</strong>
          <button onClick={() => onNavigate("products")}>
            {t.viewProducts} <span aria-hidden="true">→</span>
          </button>
        </article>
        <article className="overviewMetric salesMetric">
          <span className="metricIcon salesIcon" aria-hidden="true">
            FCFA
          </span>
          <span className="metricLabel">{t.verifiedSales}</span>
          <strong>{money(sales)}</strong>
          <small>{t.last30Days}</small>
        </article>
      </div>

      <div className="overviewColumns">
        <section className="overviewPanel">
          <div className="overviewPanelHeading">
            <div>
              <h3>{t.recentOrders}</h3>
            </div>
            <button onClick={() => onNavigate("orders")}>{t.viewOrders} →</button>
          </div>
          {recentOrders.length === 0 ? (
            <p className="overviewEmpty">{t.noOrders}</p>
          ) : (
            <div className="recentOrderList">
              {recentOrders.map((order) => (
                <article className="recentOrder" key={order.id}>
                  <div>
                    <strong>{order.reference}</strong>
                    <small>{dateLabel(order.createdAt, language)}</small>
                  </div>
                  <div className="recentOrderMeta">
                    <strong>{money(order.total)}</strong>
                    <small>
                      {t.payment}: {statusLabel(order.paymentStatus, language)}
                    </small>
                    <small>
                      {t.fulfilment}: {statusLabel(order.fulfilmentStatus, language)}
                    </small>
                  </div>
                  <span className={`orderState state${order.status.toLowerCase()}`}>
                    {statusLabel(order.status, language)}
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="overviewPanel">
          <div className="overviewPanelHeading">
            <div>
              <h3>{t.inventoryAttention}</h3>
              <p>
                {t.lowStock} · {t.lowStockHint} / {t.outOfStock}
              </p>
            </div>
            <button onClick={() => onNavigate("products")}>{t.viewProducts} →</button>
          </div>
          {attentionProducts.length === 0 ? (
            <p className="overviewEmpty">{t.noInventory}</p>
          ) : (
            <div className="inventoryList">
              {attentionProducts.map((product) => (
                <article className="inventoryItem" key={product.id}>
                  <span
                    className={product.stockQuantity === 0 ? "inventoryDot empty" : "inventoryDot"}
                  />
                  <strong>{product.name}</strong>
                  <span className="inventoryQuantity">
                    {product.stockQuantity} {t.stockLeft}
                  </span>
                  <span
                    className={
                      product.stockQuantity === 0 ? "inventoryLabel empty" : "inventoryLabel"
                    }
                  >
                    {product.stockQuantity === 0 ? t.outOfStock : t.lowStock}
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
      <p className="overviewFootnote">
        {t.salesBasis} {periodOrders.length === 0 ? t.noSales : ""}
      </p>
    </section>
  );
}
