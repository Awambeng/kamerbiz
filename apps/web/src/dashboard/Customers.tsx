import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Feedback, json, read, useResource, useMutation } from "@/network/data";
import type { Language } from "@/lib/language";
import { formatMoney } from "@/lib/utils";
import { orderStatusLabel } from "../orders/orderStatus";

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  purchases: number;
  spend: number;
  last_purchase: string | null;
  due: boolean;
  shared_phone: boolean;
  opted_in: boolean;
};
type Order = {
  id: string;
  reference: string;
  order_status: string;
  total_amount: number;
  refunded_amount: number;
  products: string | null;
};
type Details = {
  customer: Customer & {
    source: string | null;
    preference_at: string | null;
    follow_up_days: number;
  };
  orders: Order[];
  hasNext: boolean;
};
type Insights = {
  buyers: number;
  returning: number;
  second_purchases: number;
  follow_up_revenue: number;
  follow_up_days: number;
};

function Pager({
  page,
  more,
  change,
  fr,
}: {
  page: number;
  more: boolean;
  change: (p: number) => void;
  fr: boolean;
}) {
  return page > 0 || more ? (
    <div className="flex gap-2">
      <Button variant="outline" disabled={page === 0} onClick={() => change(page - 1)}>
        {fr ? "Précédent" : "Previous"}
      </Button>
      <Button variant="outline" disabled={!more} onClick={() => change(page + 1)}>
        {fr ? "Suivant" : "Next"}
      </Button>
    </div>
  ) : null;
}

function CustomerDetails({
  path,
  language,
  shop,
  close,
  refresh,
}: {
  path: string;
  language: Language;
  shop: string;
  close: () => void;
  refresh: () => void;
}) {
  const fr = language === "fr",
    api = useApi(),
    mutation = useMutation();
  const [page, setPage] = useState(0),
    [source, setSource] = useState(""),
    [correction, setCorrection] = useState(""),
    [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [allowed, setAllowed] = useState(false);
  const result = useResource<Details>(path + "?page=" + page, mutation.revision);
  const person = result?.value?.customer;
  async function update(url: string, options: RequestInit, done?: () => void) {
    await mutation.run(async () => {
      await read(api, path + url, options);
      refresh();
      done?.();
    });
  }
  async function reviewDraft() {
    await mutation.run(async () => {
      const latest = await read<Details>(api, path);
      if (!latest.customer.due || !latest.customer.phone) return;
      const message = fr
        ? `Bonjour ${latest.customer.name}, ici ${shop}. Comment s’est passé votre dernier achat ?`
        : `Hi ${latest.customer.name}, this is ${shop}. How did your last purchase work out?`;
      window.location.assign(
        "https://wa.me/" + latest.customer.phone + "?text=" + encodeURIComponent(message),
      );
    });
  }
  const last = person?.last_purchase
    ? new Date(person.last_purchase).toLocaleDateString(language, { timeZone: "Africa/Douala" })
    : "—";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{person?.name || (fr ? "Client" : "Customer")}</DialogTitle>
          <DialogDescription>
            {person?.phone || (fr ? "Téléphone non reconnu" : "Unrecognized phone number")}
          </DialogDescription>
        </DialogHeader>
        <Feedback
          language={language}
          loading={!result}
          status={result?.status ?? mutation.status}
          retry={() => mutation.refresh()}
        />
        {person && (
          <div className="space-y-5">
            <p className="text-sm">
              {fr ? "Achats terminés" : "Completed purchases"} · {person.purchases} ·{" "}
              {formatMoney(person.spend)}
              <br />
              {fr ? "Dernier achat" : "Last purchase"} · {last}
            </p>
            <section className="space-y-2">
              <h3 className="font-semibold">
                {fr ? "Préférence WhatsApp" : "WhatsApp preference"}
              </h3>
              <p className="text-sm">
                {person.shared_phone
                  ? fr
                    ? "Numéro partagé. Vérifiez les commandes avant toute relance."
                    : "Shared number. Review the order contacts before following up."
                  : person.opted_in
                    ? fr
                      ? "Accord enregistré"
                      : "Consent recorded"
                    : fr
                      ? "Aucun accord actif"
                      : "No active consent"}
              </p>
              {person.source && (
                <p className="text-xs">
                  {person.source} · {new Date(person.preference_at!).toLocaleDateString(language)}
                </p>
              )}
              {person.phone && (
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void update("/whatsapp-preference", json("PUT", { allowed, source }), () =>
                      setSource(""),
                    );
                  }}
                >
                  <label className="block text-sm">
                    {fr ? "Choix du client" : "Customer’s choice"}{" "}
                    <select
                      className="rounded border p-1"
                      value={String(allowed)}
                      onChange={(e) => setAllowed(e.target.value === "true")}
                    >
                      <option value="false">{fr ? "Refus / retrait" : "Opt out"}</option>
                      <option value="true" disabled={person.shared_phone}>
                        {fr ? "Accord explicite" : "Explicit opt-in"}
                      </option>
                    </select>
                  </label>
                  <label className="block text-sm">
                    {fr
                      ? "Comment ce choix a-t-il été confirmé ?"
                      : "How was this preference confirmed?"}
                    <Input
                      required
                      maxLength={200}
                      value={source}
                      onChange={(e) => setSource(e.target.value)}
                    />
                  </label>
                  <Button size="sm" disabled={mutation.busy || !source.trim()}>
                    {fr ? "Enregistrer le choix" : "Save preference"}
                  </Button>
                </form>
              )}
            </section>
            {person.due && (
              <section className="space-y-2 rounded-lg border p-3">
                <h3 className="font-semibold">{fr ? "Relance suggérée" : "Suggested follow-up"}</h3>
                <p className="text-sm">
                  {fr ? "Dernier achat le" : "Last purchase on"} {last} · {person.follow_up_days}{" "}
                  {fr ? "jours écoulés ou plus" : "days or more have passed"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mutation.busy}
                    onClick={() => void reviewDraft()}
                  >
                    {fr ? "Ouvrir le brouillon" : "Review WhatsApp draft"}
                  </Button>
                  {(["CONTACTED", "DISMISSED"] as const).map((action) => (
                    <Button
                      key={action}
                      variant="ghost"
                      size="sm"
                      disabled={mutation.busy}
                      onClick={() =>
                        void update("/follow-ups?action=" + action, { method: "POST" })
                      }
                    >
                      {action === "CONTACTED"
                        ? fr
                          ? "J’ai envoyé le message"
                          : "I sent the message"
                        : fr
                          ? "Ignorer"
                          : "Dismiss"}
                    </Button>
                  ))}
                </div>
              </section>
            )}
            <section className="space-y-2">
              <h3 className="font-semibold">{fr ? "Commandes" : "Order history"}</h3>
              {result.value?.orders.map((order) => (
                <div key={order.id} className="space-y-1 border-t py-2 text-sm">
                  <p>
                    {order.reference} · {orderStatusLabel(language, order.order_status)} ·{" "}
                    {formatMoney(order.total_amount)}
                  </p>
                  <p>{order.products}</p>
                  {order.refunded_amount > 0 && (
                    <p>
                      {fr ? "Remboursé" : "Refunded"} · {formatMoney(order.refunded_amount)}
                    </p>
                  )}
                  {correction === order.id ? (
                    <form
                      className="space-y-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void update(
                          "/orders/" + order.id + "/contact",
                          json("PUT", { name, phone }),
                          close,
                        );
                      }}
                    >
                      <label>
                        {fr ? "Nom du client" : "Customer name"}
                        <Input
                          required
                          maxLength={160}
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                        />
                      </label>
                      <label>
                        {fr ? "Téléphone" : "Phone"}
                        <Input
                          required
                          maxLength={32}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                        />
                      </label>
                      <Button size="sm" disabled={mutation.busy}>
                        {fr ? "Corriger cette commande" : "Save order contact"}
                      </Button>
                    </form>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setCorrection(order.id);
                        setName(person.name);
                        setPhone(person.phone || "");
                      }}
                    >
                      {fr ? "Corriger le contact" : "Correct order contact"}
                    </Button>
                  )}
                </div>
              ))}
              <Pager page={page} more={!!result.value?.hasNext} change={setPage} fr={fr} />
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Customers({
  businessId,
  shop,
  language,
}: {
  businessId: string;
  shop: string;
  language: Language;
}) {
  const fr = language === "fr",
    base = "/businesses/" + businessId + "/customers",
    api = useApi(),
    mutation = useMutation();
  const [text, setText] = useState(""),
    [search, setSearch] = useState(""),
    [segment, setSegment] = useState("ALL"),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState(""),
    [days, setDays] = useState(""),
    [month, setMonth] = useState(() =>
      new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Africa/Douala",
        year: "numeric",
        month: "2-digit",
      }).format(new Date()),
    );
  const rows = useResource<{ entries: Customer[]; hasNext: boolean }>(
    base + "?" + new URLSearchParams({ page: String(page), search, segment }),
    mutation.revision,
  );
  const insights = useResource<Insights>(base + "/insights?month=" + month, mutation.revision);
  const stats = insights?.value;
  function filter(e: FormEvent) {
    e.preventDefault();
    setPage(0);
    setSearch(text);
  }
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold">{fr ? "Clients" : "Customers"}</h1>
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <label className="text-sm">
          {fr ? "Mois des achats" : "Purchase month"}{" "}
          <input
            className="rounded border p-1"
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) setMonth(e.target.value);
            }}
          />
        </label>
        <Feedback
          language={language}
          loading={!insights}
          status={insights?.status}
          retry={() => mutation.refresh()}
        />
        {stats && (
          <>
            <p>
              {fr ? "Clients revenus" : "Returning buyers"} ·{" "}
              <strong>
                {stats.returning} / {stats.buyers}
                {stats.buyers > 0
                  ? " (" + Math.round((stats.returning * 100) / stats.buyers) + "%)"
                  : ""}
              </strong>
            </p>
            <p className="text-sm">
              {fr
                ? "Clients du mois ayant déjà effectué un achat. Les achats terminés et vérifiés comptent, hors remboursements intégraux."
                : "Buyers this month who had an earlier purchase, including earlier in the month. Purchases must be completed, verified and have a positive balance after refunds."}
            </p>
            <p className="text-sm">
              {fr ? "Deuxièmes achats" : "Second purchases"} · {stats.second_purchases}
            </p>
            <p className="text-sm">
              {fr ? "Ventes après relance" : "Sales following a contact"} ·{" "}
              {formatMoney(stats.follow_up_revenue)} ·{" "}
              {fr
                ? "Commandes passées dans les 30 jours suivant un contact enregistré."
                : "Orders placed within 30 days after a recorded contact."}
            </p>
          </>
        )}
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void mutation.run(async () => {
            await read(api, base + "/follow-up-days", json("PUT", { days: Number(days) }));
            setDays("");
          });
        }}
      >
        <label className="text-sm">
          {fr ? "Intervalle de relance (jours)" : "Follow-up interval (days)"}
          <Input
            type="number"
            min={1}
            max={365}
            required
            value={days || stats?.follow_up_days || ""}
            onChange={(e) => setDays(e.target.value)}
          />
        </label>
        <Button disabled={mutation.busy || !days} variant="outline">
          {fr ? "Enregistrer" : "Save interval"}
        </Button>
      </form>
      <form onSubmit={filter} className="flex flex-wrap items-end gap-2">
        <label>
          {fr ? "Nom ou téléphone" : "Name or phone"}
          <Input value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <Button variant="outline">{fr ? "Rechercher" : "Search"}</Button>
        <label>
          {fr ? "Groupe" : "Group"}{" "}
          <select
            className="rounded border p-2"
            value={segment}
            onChange={(e) => {
              setSegment(e.target.value);
              setPage(0);
            }}
          >
            {[
              ["ALL", fr ? "Tous" : "All customers"],
              ["FIRST", fr ? "Premier achat" : "First purchase"],
              ["RETURNING", fr ? "Clients revenus" : "Returning customers"],
              ["DUE", fr ? "À relancer" : "Due for follow-up"],
            ].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </form>
      <Feedback
        language={language}
        loading={!rows}
        status={rows?.status ?? mutation.status}
        retry={() => mutation.refresh()}
      />
      {rows?.value && (
        <>
          <ul className="divide-y rounded-xl border bg-card">
            {rows.value.entries.map((row) => (
              <li key={row.id}>
                <button
                  className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left hover:bg-secondary"
                  onClick={() => setSelected(row.id)}
                >
                  <span>
                    {row.name}
                    <small className="block text-muted-foreground">{row.phone || "—"}</small>
                  </span>
                  <span>
                    {row.purchases} {fr ? "achats" : "purchases"} · {formatMoney(row.spend)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!rows.value.entries.length && (
            <p>{fr ? "Aucun client pour ce filtre." : "No customers match this filter."}</p>
          )}
          <Pager page={page} more={rows.value.hasNext} change={setPage} fr={fr} />
        </>
      )}
      {selected && (
        <CustomerDetails
          key={selected}
          path={base + "/" + selected}
          language={language}
          shop={shop}
          close={() => setSelected("")}
          refresh={() => mutation.refresh()}
        />
      )}
    </section>
  );
}
