import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/utils";
import type { Language } from "@/lib/language";
import { displayAmount, minorUnits } from "@/storefront/checkoutAmounts.mjs";
import { VerificationReview } from "./Verification";
import EmailDelivery from "./EmailDelivery";
import Oversight, { displayState } from "./Oversight";
import { orderStatusLabel } from "@/orders/orderStatus";
import { Feedback, json, Pager, read, useResource, useMutation } from "../network/data";
type User = { id: string; displayName: string | null; email: string; status: string };
type Summary = {
  users: number;
  businesses: number;
  agents: number;
  orders: number;
  completedOrders: number;
  verifiedOrderValue: number;
  attributedOrders: number;
  disputes: number;
};
type Notice = {
  id: string;
  kind: string;
  reference: string;
  createdAt: string;
  readAt: string | null;
  destination?: string | null;
  attentionKind?: "REMINDER" | "WEEKLY" | null;
  businessName?: string | null;
  periodOn?: string | null;
  stage?: string | null;
  scheduledAmount?: string | null;
};
const words = {
  en: {
    admin: "Administration",
    users: "Users",
    businesses: "Businesses",
    agents: "Sales agents",
    orders: "Orders",
    completedOrders: "Completed orders",
    verifiedOrderValue: "Vendor-verified order value",
    attributedOrders: "Agent-attributed orders",
    disputes: "Disputed commissions",
    active: "Active",
    suspended: "Suspended",
    suspend: "Suspend account",
    activate: "Reactivate account",
    reason: "Reason for this action",
    confirm: "Confirm change",
    cancel: "Cancel",
    notifications: "Notifications",
    read: "Mark as read",
    readAll: "Mark all as read",
    unread: "Unread",
    open: "Open record",
    none: "No notifications on this page.",
    events: {
      COMMISSION_REMINDER: "Commission payment reminder",
      WEEKLY_SUMMARY: "Your weekly business summary",
      VERIFICATION_UPDATED: "Shop verification updated",
      NEW_ORDER: "New order",
      PAYMENT_SUBMITTED: "Payment submitted",
      PAYMENT_VERIFIED: "Payment verified",
      PAYMENT_REJECTED: "Payment rejected",
      ORDER_UPDATED: "Order updated",
      ORDER_COMPLETED: "Order completed",
      ORDER_READY: "Ready to prepare",
      REFUND_RECORDED: "Refund recorded",
      COMMISSION_RESOLUTION_PROPOSED: "Resolution proposed",
      COMMISSION_RESOLUTION_DECLINED: "Resolution declined",
      COMMISSION_RESOLUTION_WITHDRAWN: "Resolution withdrawn",
      COMMISSION_PENDING: "Commission earned",
      COMMISSION_PAYABLE: "Commission payable",
      PAYOUT_RECORDED: "Payout recorded",
      PAYOUT_CONFIRMED: "Agent confirmed receipt",
      PAYOUT_DISPUTED: "Agent reported a payout problem",
      DISPUTE_OPENED: "Dispute opened",
      DISPUTE_RESOLVED: "Dispute resolved",
    },
  },
  fr: {
    admin: "Administration",
    users: "Utilisateurs",
    businesses: "Entreprises",
    agents: "Agents commerciaux",
    orders: "Commandes",
    completedOrders: "Commandes terminées",
    verifiedOrderValue: "Valeur des commandes au paiement vérifié",
    attributedOrders: "Commandes attribuées aux agents",
    disputes: "Commissions contestées",
    active: "Actif",
    suspended: "Suspendu",
    suspend: "Suspendre le compte",
    activate: "Réactiver le compte",
    reason: "Motif de cette action",
    confirm: "Confirmer la modification",
    cancel: "Annuler",
    notifications: "Notifications",
    read: "Marquer comme lu",
    readAll: "Tout marquer comme lu",
    unread: "Non lu",
    open: "Ouvrir le dossier",
    none: "Aucune notification sur cette page.",
    events: {
      COMMISSION_REMINDER: "Rappel de paiement des commissions",
      WEEKLY_SUMMARY: "Votre résumé hebdomadaire",
      VERIFICATION_UPDATED: "Vérification de la boutique mise à jour",
      NEW_ORDER: "Nouvelle commande",
      PAYMENT_SUBMITTED: "Paiement soumis",
      PAYMENT_VERIFIED: "Paiement vérifié",
      PAYMENT_REJECTED: "Paiement refusé",
      ORDER_UPDATED: "Commande modifiée",
      ORDER_COMPLETED: "Commande terminée",
      ORDER_READY: "Commande à préparer",
      REFUND_RECORDED: "Remboursement enregistré",
      COMMISSION_RESOLUTION_PROPOSED: "Résolution proposée",
      COMMISSION_RESOLUTION_DECLINED: "Résolution refusée",
      COMMISSION_RESOLUTION_WITHDRAWN: "Résolution retirée",
      COMMISSION_PENDING: "Commission acquise",
      COMMISSION_PAYABLE: "Commission à verser",
      PAYOUT_RECORDED: "Versement enregistré",
      PAYOUT_CONFIRMED: "Réception confirmée par l’agent",
      PAYOUT_DISPUTED: "Problème de versement signalé",
      DISPUTE_OPENED: "Contestation ouverte",
      DISPUTE_RESOLVED: "Contestation résolue",
    },
  },
};
export function Administration({ language }: { language: Language }) {
  const api = useApi();
  const t = words[language];
  const mutation = useMutation();
  const [page, setPage] = useState(0);
  const summary = useResource<Summary>("/admin/summary", mutation.revision);
  const list = useResource<User[]>("/admin/users?page=" + page, mutation.revision);
  const [selected, setSelected] = useState<User | null>(null);
  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const reason = new FormData(event.currentTarget).get("reason");
    await mutation.run(async () => {
      await read(
        api,
        "/admin/users/" + selected.id + "/status",
        json("PATCH", { reason, status: selected.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" }),
      );
      setSelected(null);
    });
  }
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold">{t.admin}</h1>
      <Feedback
        language={language}
        status={summary?.status ?? list?.status ?? mutation.status}
        loading={!list || !summary}
        retry={mutation.refresh}
      />
      {summary?.value && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {(
            [
              "users",
              "businesses",
              "agents",
              "orders",
              "completedOrders",
              "verifiedOrderValue",
              "attributedOrders",
              "disputes",
            ] as const
          ).map((key) => (
            <Card key={key} className="p-4">
              <h2 className="text-xs">{t[key]}</h2>
              <strong className="mt-3 block break-words text-2xl font-bold tracking-tight tabular-nums">
                {key === "verifiedOrderValue"
                  ? formatMoney(summary.value![key])
                  : summary.value![key]}
              </strong>
            </Card>
          ))}
        </div>
      )}
      <VerificationReview language={language} />
      <EmailDelivery language={language} />
      <Oversight language={language} />
      <h2 className="font-semibold">{t.users}</h2>
      <div className="grid min-w-0 items-start gap-3 xl:grid-cols-2 2xl:grid-cols-3">
        {list?.value?.map((user) => (
          <Card key={user.id} className="space-y-2 p-4">
            <p className="font-semibold">{user.displayName}</p>
            <p className="break-words text-sm">
              {user.email} · {displayState(user.status, language)}
            </p>
            {selected?.id === user.id ? (
              <form onSubmit={update} className="grid max-w-md gap-2">
                <Label>
                  {t.reason}
                  <Input required name="reason" maxLength={300} />
                </Label>
                <div className="flex gap-2">
                  <Button disabled={mutation.busy} type="submit">
                    {t.confirm}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={mutation.busy}
                    onClick={() => setSelected(null)}
                  >
                    {t.cancel}
                  </Button>
                </div>
              </form>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setSelected(user)}>
                {user.status === "ACTIVE" ? t.suspend : t.activate}
              </Button>
            )}
          </Card>
        ))}
      </div>
      {list?.value && (
        <Pager page={page} count={list.value.length} setPage={setPage} language={language} />
      )}
    </section>
  );
}
function noticeLabel(kind: string, language: Language) {
  const t = words[language];
  const known = t.events[kind as keyof typeof t.events];
  if (known) return known;
  for (const [prefix, en, fr] of [
    ["ORDER_", "Order", "Commande"],
    ["FULFILMENT_", "Fulfilment", "Préparation"],
    ["COMMISSION_", "Commission", "Commission"],
    ["PAYMENT_", "Payment", "Paiement"],
  ]) {
    if (kind.startsWith(prefix)) {
      const status = kind.slice(prefix.length);
      return (
        (language === "fr" ? fr : en) +
        " · " +
        (prefix === "FULFILMENT_"
          ? orderStatusLabel(language, status)
          : displayState(status, language))
      );
    }
  }
  return kind;
}
export function Notifications({
  language,
  onChanged,
}: {
  language: Language;
  onChanged?: () => void;
}) {
  const t = words[language];
  const api = useApi();
  const mutation = useMutation();
  const [page, setPage] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const list = useResource<Notice[]>(
    "/account/notifications?page=" + page + "&unreadOnly=" + unreadOnly,
    mutation.revision,
  );
  const unread = useResource<{ count: number }>("/account/notifications/unread", mutation.revision);
  async function markRead(id?: string) {
    await mutation.run(async () => {
      await read(
        api,
        id ? "/account/notifications/" + id + "/read" : "/account/notifications/read-all",
        { method: "POST" },
      );
      onChanged?.();
    });
  }
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t.notifications}</h1>
        <Button
          variant="outline"
          disabled={mutation.busy || !unread?.value?.count}
          onClick={() => void markRead()}
        >
          {t.readAll}
        </Button>
      </div>
      <div
        className="flex items-center gap-2"
        role="group"
        aria-label={language === "fr" ? "Filtrer les notifications" : "Filter notifications"}
      >
        <Button
          size="sm"
          variant={!unreadOnly ? "default" : "outline"}
          aria-pressed={!unreadOnly}
          onClick={() => {
            setUnreadOnly(false);
            setPage(0);
          }}
        >
          {language === "fr" ? "Toutes" : "All"}
        </Button>
        <Button
          size="sm"
          variant={unreadOnly ? "default" : "outline"}
          aria-pressed={unreadOnly}
          onClick={() => {
            setUnreadOnly(true);
            setPage(0);
          }}
        >
          {t.unread}
          {unread?.value?.count ? " (" + unread.value.count + ")" : ""}
        </Button>
      </div>
      <Feedback
        language={language}
        loading={!list}
        status={list?.status ?? mutation.status}
        retry={mutation.refresh}
      />
      {list?.value?.length === 0 && <p>{t.none}</p>}
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {list?.value?.map((n) => (
          <article
            className={
              "border-l-2 px-4 py-3 " +
              (!n.readAt ? "border-l-primary bg-primary/[0.04]" : "border-l-transparent")
            }
            key={n.id}
            aria-label={noticeLabel(n.kind, language)}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">
                  {noticeLabel(n.kind, language)}{" "}
                  {!n.readAt && (
                    <span className="ml-2 text-xs font-semibold text-primary">{t.unread}</span>
                  )}
                </p>
                {n.attentionKind ? (
                  <div className="mt-1 space-y-1 text-sm">
                    <p className="break-words">{n.businessName}</p>
                    {n.attentionKind === "REMINDER" && n.scheduledAmount && (
                      <p className="text-xs text-muted-foreground">
                        {minorUnits(n.scheduledAmount) === 0n
                          ? language === "fr"
                            ? "Les paiements programmés sont à jour."
                            : "Scheduled payments are up to date."
                          : (language === "fr"
                              ? "Échéances en cours ou à demain : "
                              : "Currently due or due tomorrow: ") +
                            displayAmount(minorUnits(n.scheduledAmount))}
                      </p>
                    )}
                    {n.attentionKind === "WEEKLY" && n.periodOn && (
                      <p className="text-xs text-muted-foreground">
                        {language === "fr" ? "Semaine du " : "Week beginning "}
                        {new Date(n.periodOn + "T12:00:00+01:00").toLocaleDateString(
                          language + "-CM",
                        )}
                      </p>
                    )}
                  </div>
                ) : n.kind === "COMMISSION_REMINDER" || n.kind === "WEEKLY_SUMMARY" ? (
                  <p className="text-xs text-muted-foreground">
                    {language === "fr"
                      ? "Cette mise à jour n’est plus accessible."
                      : "This update is no longer available."}
                  </p>
                ) : (
                  <p className="break-all text-xs text-muted-foreground">{n.reference}</p>
                )}
                <time dateTime={n.createdAt} className="text-xs text-muted-foreground">
                  {new Date(n.createdAt).toLocaleString(language + "-CM")}
                </time>
              </div>
              <div className="flex flex-wrap gap-2">
                {n.destination && (
                  <Button asChild size="sm" variant="secondary">
                    <a
                      href={n.destination}
                      onClick={(event) => {
                        if (
                          n.readAt ||
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey
                        )
                          return;
                        event.preventDefault();
                        const destination = event.currentTarget.href;
                        void markRead(n.id).finally(() => window.location.assign(destination));
                      }}
                    >
                      {t.open}
                    </a>
                  </Button>
                )}
                {!n.readAt && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mutation.busy}
                    onClick={() => void markRead(n.id)}
                  >
                    {t.read}
                  </Button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
      {list?.value && (
        <Pager page={page} count={list.value.length} setPage={setPage} language={language} />
      )}
    </section>
  );
}
