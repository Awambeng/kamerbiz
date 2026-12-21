import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Feedback, json, read, useMutation, useResource } from "@/network/data";
import type { Language } from "@/lib/language";

type Connection = {
  order_preview: string;
  follow_preview: string;
  display_phone: string;
  orders_enabled: boolean;
  follow_enabled: boolean;
  order_template: string;
  follow_template: string;
  language: string;
};
type Message = {
  id: string;
  kind: string;
  phone: string;
  status: string;
  error_code: string | null;
  created_at: string;
  reference: string | null;
};
const statuses: Record<string, [string, string]> = {
  QUEUED: ["Scheduled", "Programmé"],
  SENDING: ["Sending", "Envoi"],
  SENT: ["Sent", "Envoyé"],
  DELIVERED: ["Delivered", "Livré"],
  READ: ["Read", "Lu"],
  FAILED: ["Failed", "Échec"],
  UNKNOWN: ["Check delivery", "Envoi à vérifier"],
  CANCELLED: ["Cancelled", "Annulé"],
};
export default function WhatsApp({
  businessId,
  shop,
  language,
}: {
  businessId: string;
  shop: string;
  language: Language;
}) {
  const fr = language === "fr",
    api = useApi(),
    change = useMutation(),
    base = "/businesses/" + businessId + "/whatsapp";
  const settings = useResource<{ available: boolean; connection: Connection | null }>(
    base,
    change.revision,
    true,
  );
  const [page, setPage] = useState(0),
    [setup, setSetup] = useState(false);
  const history = useResource<{ entries: Message[]; hasNext: boolean }>(
    base + "/messages?page=" + page,
    change.revision,
  );
  const c = settings?.value?.connection;
  const saving = change.busy || settings?.revision !== change.revision;
  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    await change.run(async () => {
      await read(api, base, json("PUT", data));
      form.reset();
      setSetup(false);
    });
  }
  async function toggle(orders: boolean, followUps: boolean) {
    await change.run(async () => {
      await read(api, base, json("PATCH", { orders, followUps }));
    });
  }
  function disconnect() {
    if (
      window.confirm(
        fr
          ? "Déconnecter WhatsApp et arrêter les envois programmés ?"
          : "Disconnect WhatsApp and cancel scheduled messages?",
      )
    )
      void change.run(async () => {
        await read(api, base, { method: "DELETE" });
      });
  }
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">WhatsApp</h1>
        {c && <Badge variant="outline">{c.display_phone}</Badge>}
      </header>
      <Feedback
        language={language}
        loading={!settings}
        status={settings?.status ?? change.status}
        retry={() => change.refresh()}
      />
      {settings?.value && !settings.value.available && (
        <div className="rounded-2xl border bg-card p-5">
          <h2 className="font-semibold">{fr ? "Configuration requise" : "Setup required"}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {fr
              ? "Contactez votre administrateur KamerBiz pour activer la connexion WhatsApp Business."
              : "Ask your KamerBiz administrator to enable the WhatsApp Business connection."}
          </p>
        </div>
      )}
      {settings?.value?.available && (
        <div className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6">
          {c ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">
                  {fr ? "Envois automatiques" : "Automatic messages"}
                </h2>
                <Button variant="ghost" size="sm" disabled={saving} onClick={disconnect}>
                  {fr ? "Déconnecter" : "Disconnect"}
                </Button>
              </div>
              <label className="flex items-start justify-between gap-4 border-t pt-4">
                <span>
                  <span className="block font-medium">
                    {fr ? "Confirmation de commande" : "Order confirmation"}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {fr
                      ? "Récapitulatif et lien de suivi, à la demande du client lors du paiement."
                      : "Summary and tracking link when the customer requests WhatsApp during checkout."}
                  </span>
                </span>
                <input
                  type="checkbox"
                  className="mt-1 size-5 shrink-0 accent-primary"
                  checked={c.orders_enabled}
                  disabled={saving}
                  onChange={(e) => void toggle(e.target.checked, c.follow_enabled)}
                />
              </label>
              <label className="flex items-start justify-between gap-4 border-t pt-4">
                <span>
                  <span className="block font-medium">
                    {fr ? "Relance client" : "Customer follow-up"}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {fr
                      ? "Message aux clients ayant donné leur accord, selon l’intervalle défini dans Clients."
                      : "A check-in for opted-in customers, using the interval in Customers."}
                  </span>
                </span>
                <input
                  type="checkbox"
                  className="mt-1 size-5 shrink-0 accent-primary"
                  checked={c.follow_enabled}
                  disabled={saving}
                  onChange={(e) => void toggle(c.orders_enabled, e.target.checked)}
                />
              </label>
              <details className="rounded-xl bg-secondary/40 p-3 text-sm">
                <summary className="cursor-pointer font-medium">
                  {fr ? "Aperçu des messages" : "Message previews"}
                </summary>
                <p className="mt-3 whitespace-pre-wrap">
                  {c.order_preview
                    .replaceAll("{{1}}", shop)
                    .replaceAll("{{2}}", fr ? "Référence de commande" : "Order reference")
                    .replaceAll("{{3}}", fr ? "Articles commandés" : "Ordered items")
                    .replaceAll("{{4}}", fr ? "Montant en XAF" : "Amount in XAF")
                    .replaceAll("{{5}}", fr ? "Lien de suivi" : "Tracking link")}
                </p>
                <p className="mt-3 border-t pt-3 whitespace-pre-wrap">
                  {c.follow_preview
                    .replaceAll("{{1}}", fr ? "Nom du client" : "Customer name")
                    .replaceAll("{{2}}", shop)}
                </p>
              </details>
              <Button variant="ghost" size="sm" onClick={() => setSetup(!setup)}>
                {fr ? "Modifier la connexion" : "Edit connection"}
              </Button>
            </>
          ) : (
            <div>
              <h2 className="font-semibold">
                {fr ? "Connecter votre boutique" : "Connect your shop"}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {fr
                  ? "Utilisez le compte WhatsApp Business et les modèles approuvés de votre boutique."
                  : "Use your shop’s WhatsApp Business account and approved message templates."}
              </p>
              <Button className="mt-4" variant="accent" onClick={() => setSetup(!setup)}>
                {fr ? "Configurer la connexion" : "Set up connection"}
              </Button>
            </div>
          )}
          {setup && (
            <form onSubmit={(e) => void connect(e)} className="max-w-xl space-y-4 border-t pt-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  [
                    "accountId",
                    fr ? "Identifiant du compte Business" : "Business account ID",
                    "text",
                  ],
                  ["phoneId", fr ? "Identifiant du numéro" : "Phone number ID", "text"],
                  ["orderTemplate", fr ? "Modèle de confirmation" : "Order template", "text"],
                  ["followTemplate", fr ? "Modèle de relance" : "Follow-up template", "text"],
                  ["language", fr ? "Code de langue du modèle" : "Template language code", "text"],
                  ["token", fr ? "Jeton d’accès Meta" : "Meta access token", "password"],
                ].map(([name, label, type]) => (
                  <label
                    key={name}
                    className={"space-y-1 text-sm " + (name === "token" ? "sm:col-span-2" : "")}
                  >
                    {label}
                    <Input
                      name={name}
                      type={type}
                      required
                      autoComplete="off"
                      maxLength={name === "token" ? 4096 : 100}
                      defaultValue={name === "language" ? (c?.language ?? (fr ? "fr" : "en")) : ""}
                    />
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {fr
                  ? "La connexion est vérifiée avant l’enregistrement. Activez ensuite les envois souhaités."
                  : "The connection is verified before saving. Enable the messages you want afterward."}
              </p>
              <div className="flex gap-2">
                <Button disabled={saving}>
                  {fr ? "Vérifier et connecter" : "Verify and connect"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setSetup(false)}>
                  {fr ? "Annuler" : "Cancel"}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
      <header className="flex items-center justify-between">
        <h2 className="font-semibold">{fr ? "Historique des messages" : "Message history"}</h2>
        <Button variant="ghost" size="sm" onClick={() => change.refresh()}>
          {fr ? "Actualiser" : "Refresh"}
        </Button>
      </header>
      <Feedback
        language={language}
        loading={!history}
        status={history?.status}
        retry={() => change.refresh()}
      />
      {history?.value &&
        (history.value.entries.length ? (
          <div className="overflow-hidden rounded-2xl border bg-card">
            <Table aria-label={fr ? "Messages WhatsApp" : "WhatsApp messages"}>
              <TableHeader>
                <TableRow>
                  <TableHead>{fr ? "Destinataire" : "Recipient"}</TableHead>
                  <TableHead>{fr ? "Message" : "Message"}</TableHead>
                  <TableHead>{fr ? "État" : "Status"}</TableHead>
                  <TableHead>{fr ? "Date" : "Date"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.value.entries.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="whitespace-nowrap">+{m.phone}</TableCell>
                    <TableCell>
                      {m.kind === "ORDER"
                        ? fr
                          ? "Commande"
                          : "Order"
                        : fr
                          ? "Relance"
                          : "Follow-up"}
                      <small className="block text-muted-foreground">{m.reference}</small>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {statuses[m.status]?.[fr ? 1 : 0] ?? m.status}
                      </Badge>
                      {m.status === "UNKNOWN" && (
                        <p className="mt-1 max-w-52 text-xs text-muted-foreground">
                          {fr
                            ? "Vérifiez WhatsApp avant de recontacter ce client."
                            : "Check WhatsApp before contacting this customer again."}
                        </p>
                      )}
                      {m.status === "FAILED" && m.error_code?.startsWith("META_HTTP_") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={saving}
                          onClick={() =>
                            void change.run(async () => {
                              await read(api, base + "/messages/" + m.id + "/retry", {
                                method: "POST",
                              });
                            })
                          }
                        >
                          {fr ? "Réessayer" : "Retry"}
                        </Button>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {new Date(m.created_at).toLocaleString(language, {
                        timeZone: "Africa/Douala",
                      })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
            {fr
              ? "Les messages programmés et envoyés apparaîtront ici."
              : "Scheduled and sent messages will appear here."}
          </div>
        ))}
      {history?.value && (page > 0 || history.value.hasNext) && (
        <div className="flex gap-2">
          <Button variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>
            {fr ? "Précédent" : "Previous"}
          </Button>
          <Button
            variant="outline"
            disabled={!history.value.hasNext}
            onClick={() => setPage(page + 1)}
          >
            {fr ? "Suivant" : "Next"}
          </Button>
        </div>
      )}
    </section>
  );
}
