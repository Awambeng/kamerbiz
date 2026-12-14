import { useCallback, useEffect, useState } from "react";
import { Check, MapPin, Phone, Truck, X } from "lucide-react";
import Refunds from "./Refunds";
import { useApi } from "../auth/api";
import { nextFulfilmentStatuses, orderStatusLabel } from "./orderStatus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";

type Item = {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  total: number;
};

type Order = {
  id: string;
  reference: string;
  customerName: string;
  phone: string;
  fulfilmentMethod: string;
  deliveryAddress: string | null;
  note: string | null;
  status: string;
  fulfilmentStatus: string;
  paymentStatus: string;
  reservedCheckout?: boolean;
  total: number;
  refundedAmount?: number;
  createdAt: string;
  items: Item[];
};

type Props = {
  focus?: string | null;
  businessId: string;
  canRefund?: boolean;
  language: "en" | "fr";
};

const words = {
  en: {
    title: "Orders",
    intro: "Review new customer orders and keep fulfilment moving.",
    empty: "No orders yet. New customer orders will appear here.",
    loading: "Loading orders...",
    accept: "Accept order",
    reject: "Reject",
    preparing: "Preparing",
    ready: "Ready for pickup",
    dispatched: "Dispatched",
    delivered: "Delivered",
    completed: "Completed",
    delivery: "Delivery",
    pickup: "Pickup",
    payment: "Payment",
    paymentVerified: "Verified",
    paymentPending: "Awaiting payment verification",
    failed: "Could not load or update orders.",
    items: "items",
    total: "Total",
    note: "Customer note",
  },
  fr: {
    title: "Commandes",
    intro: "Consultez les commandes et suivez leur préparation.",
    empty: "Aucune commande pour le moment.",
    loading: "Chargement des commandes...",
    accept: "Accepter",
    reject: "Refuser",
    preparing: "Préparation",
    ready: "Prête au retrait",
    dispatched: "Expédiée",
    delivered: "Livrée",
    completed: "Terminée",
    delivery: "Livraison",
    pickup: "Retrait",
    payment: "Paiement",
    paymentVerified: "Vérifié",
    paymentPending: "En attente de vérification",
    failed: "Impossible de charger ou modifier les commandes.",
    items: "articles",
    total: "Total",
    note: "Note du client",
  },
} as const;

const money = (value: number) =>
  new Intl.NumberFormat("fr-CM").format(value).replace(/[\u202f\u00a0]/g, " ") + " FCFA";

function paymentLabel(order: Order, language: "en" | "fr") {
  if (order.paymentStatus === "VERIFIED") return language === "fr" ? "Vérifié" : "Verified";
  if (order.paymentStatus === "SUBMITTED") {
    return language === "fr" ? "En attente de vérification" : "Awaiting verification";
  }
  if (order.paymentStatus === "REJECTED") return language === "fr" ? "Refusé" : "Rejected";
  return language === "fr" ? "Non payé" : "Unpaid";
}

export default function OrdersPage({ businessId, language, canRefund, focus }: Props) {
  const api = useApi();
  const t = words[language];
  const [orders, setOrders] = useState<Order[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api(
        `/api/v1/businesses/${businessId}/orders/page?page=${page}${focus ? "&focus=" + encodeURIComponent(focus) : ""}`,
      );
      if (!response.ok) throw new Error();
      const result = (await response.json()) as { entries: Order[]; hasNext: boolean };
      setOrders(result.entries);
      setHasNext(result.hasNext);
    } catch {
      setError(t.failed);
    } finally {
      setLoading(false);
    }
  }, [api, businessId, page, focus, t.failed]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(order: Order, action: "ACCEPT" | "REJECT") {
    if (
      action === "REJECT" &&
      !window.confirm(language === "fr" ? "Refuser cette commande ?" : "Reject this order?")
    )
      return;
    setBusy(order.id);
    setError("");
    try {
      const response = await api(
        `/api/v1/businesses/${businessId}/orders/${order.id}/decision?action=${action}`,
        { method: "POST" },
      );
      if (!response.ok) throw new Error();
      await load();
    } catch {
      setError(t.failed);
    } finally {
      setBusy(null);
    }
  }

  async function update(order: Order, status: string) {
    setBusy(order.id);
    setError("");
    try {
      const response = await api(
        `/api/v1/businesses/${businessId}/orders/${order.id}/fulfilment?status=${status}`,
        { method: "PATCH" },
      );
      if (!response.ok) throw new Error();
      await load();
    } catch {
      setError(t.failed);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-6">
      {focus && (
        <Button asChild variant="outline" size="sm">
          <a href={"/workspace/orders?business=" + businessId}>
            {language === "fr" ? "Voir toute la liste" : "Show full list"}
          </a>
        </Button>
      )}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{t.title}</p>
          <h1 className="mt-2 text-2xl font-bold tracking-[-0.03em] sm:text-3xl">{t.title}</h1>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">{t.intro}</p>
        </div>
        <Badge variant="outline" className="px-3 py-1.5 text-xs">
          {orders.length} {t.items}
        </Badge>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/25 bg-destructive/8 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-44 animate-pulse rounded-2xl bg-secondary/60" />
          ))}
          <p className="sr-only">{t.loading}</p>
        </div>
      ) : orders.length === 0 && !error ? (
        <EmptyState icon={<Truck className="size-5" aria-hidden="true" />} title={t.empty} />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const nextStatuses = nextFulfilmentStatuses(
              order.fulfilmentMethod,
              order.fulfilmentStatus,
            );
            return (
              <Card
                key={order.id}
                className="overflow-hidden transition-shadow duration-300 hover:shadow-lifted"
              >
                <CardContent className="p-0">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 px-5 py-4 sm:px-6">
                    <div>
                      <p className="font-mono text-xs font-semibold tracking-wide">
                        {order.reference}
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {new Date(order.createdAt).toLocaleString(
                          language === "fr" ? "fr-FR" : "en-GB",
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        value={order.paymentStatus}
                        label={`${t.payment}: ${paymentLabel(order, language)}`}
                      />
                      <StatusBadge
                        value={order.status}
                        label={orderStatusLabel(language, order.status)}
                      />
                    </div>
                  </div>

                  <div className="grid gap-5 px-5 py-4 sm:px-6 lg:grid-cols-[1fr_1.2fr]">
                    <div className="space-y-2">
                      <p className="text-sm font-semibold">{order.customerName}</p>
                      <a
                        href={`tel:${order.phone}`}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                      >
                        <Phone className="size-3.5" aria-hidden="true" />
                        {order.phone}
                      </a>
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <MapPin className="size-3.5" aria-hidden="true" />
                        {order.fulfilmentMethod === "DELIVERY" ? t.delivery : t.pickup}
                      </p>
                      {order.deliveryAddress && (
                        <p className="rounded-lg bg-secondary/50 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                          {order.deliveryAddress}
                        </p>
                      )}
                      {order.note && (
                        <p className="rounded-lg bg-accent/10 px-3 py-2 text-xs leading-relaxed text-accent-ink">
                          <span className="font-semibold">{t.note}: </span>
                          {order.note}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {order.items.map((item, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="text-muted-foreground">
                            {item.quantity} × {item.name}
                          </span>
                          <span className="font-semibold">{money(item.total)}</span>
                        </div>
                      ))}
                      <div className="flex items-center justify-between border-t border-border/70 pt-2 text-sm">
                        <span className="text-muted-foreground">{t.total}</span>
                        <strong className="font-bold">{money(order.total)}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-border/60 bg-[linear-gradient(180deg,rgb(239_233_216/0.25),rgb(239_233_216/0.45))] px-5 py-3 sm:px-6 dark:bg-[linear-gradient(180deg,rgb(255_255_255/0.015),rgb(255_255_255/0.045))]">
                    {order.status === "NEW" ? (
                      <>
                        {!order.reservedCheckout && (
                          <Button
                            size="sm"
                            disabled={busy === order.id || order.paymentStatus !== "VERIFIED"}
                            title={
                              order.paymentStatus !== "VERIFIED" ? t.paymentPending : undefined
                            }
                            onClick={() => void decide(order, "ACCEPT")}
                          >
                            <Check className="size-3.5" aria-hidden="true" />
                            {t.accept}
                          </Button>
                        )}
                        {order.paymentStatus !== "VERIFIED" && (
                          <span className="text-xs text-muted-foreground">{t.paymentPending}</span>
                        )}
                        {(!order.reservedCheckout || order.paymentStatus === "REJECTED") && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:bg-destructive/8 hover:text-destructive"
                            disabled={busy === order.id}
                            onClick={() => void decide(order, "REJECT")}
                          >
                            <X className="size-3.5" aria-hidden="true" />
                            {t.reject}
                          </Button>
                        )}
                      </>
                    ) : order.status === "ACCEPTED" && nextStatuses.length > 0 ? (
                      <select
                        aria-label={language === "fr" ? "État de préparation" : "Fulfilment status"}
                        disabled={busy === order.id}
                        value={order.fulfilmentStatus}
                        onChange={(event) => void update(order, event.target.value)}
                        className="h-9 rounded-lg border border-input bg-card px-3 text-xs font-semibold focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 focus-visible:outline-none"
                      >
                        <option value={order.fulfilmentStatus}>
                          {orderStatusLabel(language, order.fulfilmentStatus)}
                        </option>
                        {nextStatuses.map((status) => (
                          <option key={status} value={status}>
                            {orderStatusLabel(language, status)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                        <Truck className="size-3.5" aria-hidden="true" />
                        {orderStatusLabel(language, order.fulfilmentStatus)}
                      </span>
                    )}
                  </div>
                  {Number(order.refundedAmount) > 0 && (
                    <p className="px-5 py-2 text-sm">
                      {language === "fr" ? "Montant remboursé" : "Refunded amount"} ·{" "}
                      {money(order.refundedAmount!)}
                    </p>
                  )}
                  {canRefund && order.paymentStatus === "VERIFIED" && (
                    <Refunds
                      businessId={businessId}
                      orderId={order.id}
                      items={order.items}
                      total={order.total}
                      language={language}
                      onChange={() => void load()}
                    />
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      {(page > 0 || hasNext) && (
        <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
          <Button
            variant="outline"
            disabled={page === 0 || loading || Boolean(busy)}
            onClick={() => setPage(page - 1)}
          >
            {language === "fr" ? "Précédent" : "Previous"}
          </Button>
          <span aria-live="polite" className="text-sm">
            Page {page + 1}
          </span>
          <Button
            variant="outline"
            disabled={!hasNext || loading || Boolean(busy)}
            onClick={() => setPage(page + 1)}
          >
            {language === "fr" ? "Suivant" : "Next"}
          </Button>
        </nav>
      )}
    </section>
  );
}
