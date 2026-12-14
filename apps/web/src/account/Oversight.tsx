import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Language } from "@/lib/language";
import { formatMoney } from "@/lib/utils";
import { Feedback, json, Pager, read, selectClass, useMutation, useResource } from "@/network/data";
import { orderStatusLabel } from "@/orders/orderStatus";
const words = {
  en: {
    heading: "Platform oversight",
    collection: "Records",
    products: "Products",
    orders: "Orders",
    commissions: "Commissions",
    agents: "Sales agents",
    businesses: "Businesses",
    audit: "Audit log",
    hide: "Hide product",
    restore: "Restore product",
    resolve: "Resolve dispute",
    reason: "Reason",
    confirm: "Confirm",
    cancel: "Cancel",
    empty: "No records on this page.",
    hidden: "Hidden",
    visible: "Visible",
    previous: "Previous",
    current: "Current",
    status: "Status",
    amount: "Amount",
    agent: "Agent",
    vendor: "Business",
    created: "Date",
    actor: "Changed by",
    target: "Affected record",
    payment: "Payment",
    key: "Record",
  },
  fr: {
    heading: "Supervision de la plateforme",
    collection: "Dossiers",
    products: "Produits",
    orders: "Commandes",
    commissions: "Commissions",
    agents: "Agents commerciaux",
    businesses: "Entreprises",
    audit: "Journal d’audit",
    hide: "Masquer le produit",
    restore: "Rétablir le produit",
    resolve: "Résoudre le litige",
    reason: "Motif",
    confirm: "Confirmer",
    cancel: "Annuler",
    empty: "Aucun dossier sur cette page.",
    hidden: "Masqué",
    visible: "Visible",
    previous: "Avant",
    current: "Après",
    status: "État",
    amount: "Montant",
    agent: "Agent",
    vendor: "Entreprise",
    created: "Date",
    actor: "Modifié par",
    target: "Dossier concerné",
    payment: "Paiement",
    key: "Dossier",
  },
};
type Collection = "products" | "orders" | "commissions" | "agents" | "businesses" | "audit";
type Row = {
  id: string;
  name?: string;
  slug?: string;
  city?: string;
  moderated?: boolean;
  businessId?: string;
  agentId?: string;
  reference?: string;
  status?: string;
  paymentStatus?: string;
  amount?: number;
  total?: number;
  displayName?: string;
  action?: string;
  actorId?: string;
  targetId?: string;
  previous?: string;
  current?: string;
  reason?: string;
  createdAt?: string;
};
const states = {
  en: {
    ACTIVE: "Active",
    SUSPENDED: "Suspended",
    DELETION_REQUESTED: "Deletion requested",
    VERIFIED: "Verified",
    UNPAID: "Unpaid",
    SUBMITTED: "Submitted",
    PENDING: "Pending",
    PAYABLE: "Payable",
    PAID: "Paid",
    REVERSED: "Reversed",
    DISPUTED: "Disputed",
    PRODUCT_MODERATION: "Product moderation",
    ACCOUNT_STATUS: "Account status",
    REQUEST_DELETION: "Deletion requested",
  },
  fr: {
    ACTIVE: "Actif",
    SUSPENDED: "Suspendu",
    DELETION_REQUESTED: "Suppression demandée",
    VERIFIED: "Vérifié",
    UNPAID: "Impayé",
    SUBMITTED: "Soumis",
    PENDING: "En attente",
    PAYABLE: "À verser",
    PAID: "Versé",
    REVERSED: "Annulé",
    DISPUTED: "Contesté",
    PRODUCT_MODERATION: "Modération des produits",
    ACCOUNT_STATUS: "État du compte",
    REQUEST_DELETION: "Demande de suppression",
  },
};
export function displayState(value: string, lang: Language) {
  return states[lang][value as keyof typeof states.en] ?? orderStatusLabel(lang, value);
}
export default function Oversight({ language }: { language: Language }) {
  const api = useApi();
  const t = words[language];
  const mutation = useMutation();
  const [collection, setCollection] = useState<Collection>("products");
  const [page, setPage] = useState(0);
  const list = useResource<Row[]>("/admin/" + collection + "?page=" + page, mutation.revision);
  const [selected, setSelected] = useState<Row | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const reason = new FormData(event.currentTarget).get("reason");
    await mutation.run(async () => {
      if (collection === "products")
        await read(
          api,
          "/admin/products/" + selected.id + "/moderation",
          json("PATCH", { moderated: !selected.moderated, reason }),
        );
      else
        await read(
          api,
          "/admin/commissions/" + selected.id + "/resolution",
          json("PUT", { reason }),
        );
      setSelected(null);
    });
  }
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{t.heading}</h2>
      <Label>
        {t.collection}
        <select
          className={selectClass}
          value={collection}
          onChange={(e) => {
            setSelected(null);
            setPage(0);
            setCollection(e.target.value as Collection);
          }}
        >
          {(["products", "orders", "commissions", "agents", "businesses", "audit"] as const).map(
            (k) => (
              <option value={k} key={k}>
                {t[k]}
              </option>
            ),
          )}
        </select>
      </Label>
      <Feedback
        language={language}
        loading={!list}
        status={list?.status ?? mutation.status}
        retry={mutation.refresh}
      />
      {list?.value?.length === 0 && <p className="text-sm">{t.empty}</p>}
      {list?.value?.map((row) => (
        <Card className="space-y-2 break-words p-4" key={row.id}>
          <h3 className="font-semibold">
            {row.name ??
              row.displayName ??
              row.reference ??
              (row.action ? displayState(row.action, language) : t.key + " " + row.id)}
          </h3>
          <dl className="grid gap-1 text-sm">
            {[
              [t.vendor, row.businessId],
              [t.agent, row.agentId],
              [t.status, row.status && displayState(row.status, language)],
              [t.payment, row.paymentStatus && displayState(row.paymentStatus, language)],
              [
                t.amount,
                (row.total ?? row.amount) != null ? formatMoney((row.total ?? row.amount)!) : null,
              ],
              [t.previous, row.previous],
              [t.current, row.current],
              [t.reason, row.reason],
              [t.actor, row.actorId],
              [t.target, row.targetId],
              [
                t.created,
                row.createdAt && new Date(row.createdAt).toLocaleString(language + "-CM"),
              ],
            ]
              .filter(([, value]) => value != null)
              .map(([label, value]) => (
                <div key={label} className="flex flex-wrap gap-x-2">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>
          {row.slug && (
            <p className="text-sm">
              <a className="text-primary underline" href={"/store/" + encodeURIComponent(row.slug)}>
                {row.slug}
              </a>{" "}
              {row.city}
            </p>
          )}
          {collection === "products" && (
            <p className="text-sm">{row.moderated ? t.hidden : t.visible}</p>
          )}
          {selected?.id === row.id ? (
            <form onSubmit={submit} className="grid max-w-md gap-2">
              <Label>
                {t.reason}
                <Input name="reason" required maxLength={500} />
              </Label>
              <div className="flex gap-2">
                <Button disabled={mutation.busy}>{t.confirm}</Button>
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
            (collection === "products" ||
              (collection === "commissions" && row.status === "DISPUTED")) && (
              <Button variant="outline" size="sm" onClick={() => setSelected(row)}>
                {collection === "commissions" ? t.resolve : row.moderated ? t.restore : t.hide}
              </Button>
            )
          )}
        </Card>
      ))}
      {list?.value && (
        <Pager
          language={language}
          page={page}
          setPage={(v) => {
            setSelected(null);
            setPage(v);
          }}
          count={list.value.length}
        />
      )}
    </section>
  );
}
