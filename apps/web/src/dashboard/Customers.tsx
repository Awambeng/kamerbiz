import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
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
                <details className="rounded-lg border p-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    {fr ? "Modifier le choix" : "Update preference"}
                  </summary>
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
                        className="rounded-lg border border-input bg-card px-3 py-2"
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
                </details>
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
    [days, setDays] = useState<string | null>(null),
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
      <h1 className="text-2xl font-bold tracking-tight">{fr ? "Clients" : "Customers"}</h1>
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <label className="text-sm">
          {fr ? "Mois des achats" : "Purchase month"}{" "}
          <input
            className="rounded-lg border border-input bg-card px-3 py-2"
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
            <dl className="grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">
                  {fr ? "Clients revenus" : "Returning buyers"}
                </dt>
                <dd className="mt-2 text-2xl font-semibold tabular-nums">
                  {stats.returning}
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    / {stats.buyers}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  {fr ? "Deuxièmes achats" : "Second purchases"}
                </dt>
                <dd className="mt-2 text-2xl font-semibold tabular-nums">
                  {stats.second_purchases}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  {fr ? "Ventes après relance" : "Sales following a contact"}
                </dt>
                <dd className="mt-2 text-2xl font-semibold tabular-nums">
                  {formatMoney(stats.follow_up_revenue)}
                </dd>
              </div>
            </dl>
            <details className="border-t pt-3 text-xs text-muted-foreground">
              <summary className="cursor-pointer">
                {fr ? "Comprendre ces chiffres" : "How these figures are calculated"}
              </summary>
              <p className="mt-2">
                {fr
                  ? "Achats terminés et vérifiés, hors remboursements intégraux. Un client revenu a déjà effectué un achat. Les ventes après relance concernent les commandes passées dans les 30 jours suivant un contact enregistré."
                  : "Counts use completed, verified purchases after refunds. A returning buyer has an earlier purchase. Sales following a contact include orders placed within 30 days after a recorded contact."}
              </p>
            </details>
          </>
        )}
      </div>
      <details className="rounded-xl border bg-card p-4">
        <summary className="cursor-pointer text-sm font-medium">
          {fr ? "Paramètres de relance" : "Follow-up settings"}
        </summary>
        <form
          className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void mutation.run(async () => {
              await read(
                api,
                base + "/follow-up-days",
                json("PUT", { days: Number(days ?? stats?.follow_up_days) }),
              );
              setDays(null);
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
              value={days ?? String(stats?.follow_up_days ?? "")}
              onChange={(e) => setDays(e.target.value)}
            />
          </label>
          <Button disabled={mutation.busy || !days} variant="outline">
            {fr ? "Enregistrer" : "Save interval"}
          </Button>
        </form>
      </details>
      <form
        onSubmit={filter}
        className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4"
      >
        <label>
          {fr ? "Nom ou téléphone" : "Name or phone"}
          <Input value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <Button variant="outline">{fr ? "Rechercher" : "Search"}</Button>
        <label>
          {fr ? "Groupe" : "Group"}{" "}
          <select
            className="block h-11 rounded-xl border border-input bg-card px-3"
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
          {rows.value.entries.length > 0 && (
            <div className="overflow-hidden rounded-2xl border bg-card">
              <Table aria-label={fr ? "Clients" : "Customers"}>
                <TableHeader>
                  <TableRow>
                    <TableHead>{fr ? "Client" : "Customer"}</TableHead>
                    <TableHead className="text-right">{fr ? "Achats" : "Purchases"}</TableHead>
                    <TableHead className="text-right">{fr ? "Total net" : "Net spend"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.value.entries.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <button
                          className="rounded text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2"
                          onClick={() => setSelected(row.id)}
                        >
                          <span>{row.name}</span>
                          <span className="sr-only">
                            {" "}
                            · {row.purchases} {fr ? "achats" : "purchases"}
                          </span>
                        </button>
                        <small className="block text-muted-foreground">{row.phone || "—"}</small>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{row.purchases}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatMoney(row.spend)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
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
