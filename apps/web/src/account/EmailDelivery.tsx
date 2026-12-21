import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useApi } from "@/auth/api";
import { Feedback, read, selectClass, useMutation, useResource } from "@/network/data";
import type { Language } from "@/lib/language";

type Delivery = {
  id: string;
  kind: string;
  recipient: string;
  status: string;
  attempts: number;
  failure?: string;
  updatedAt: string;
  nextAttemptAt?: string;
  canRetry: boolean;
};
type Queue = {
  enabled: boolean;
  counts: { queued: number; retrying: number; failed: number; accepted: number };
  entries: Delivery[];
  hasNext: boolean;
};
const labels = {
  en: {
    ATTENTION: "Needs attention",
    ALL: "All",
    QUEUED: "Queued",
    RETRYING: "Retrying",
    FAILED: "Failed",
    SENT: "Accepted by SMTP",
    UNAVAILABLE: "Not eligible",
    AUTHENTICATION: "SMTP authentication failed",
    CONFIGURATION: "Check email configuration",
    TRANSPORT: "SMTP connection or sending failed",
  },
  fr: {
    ATTENTION: "À suivre",
    ALL: "Tous",
    QUEUED: "En attente",
    RETRYING: "Nouvelle tentative prévue",
    FAILED: "Échec",
    SENT: "Accepté par SMTP",
    UNAVAILABLE: "Non admissible",
    AUTHENTICATION: "Authentification SMTP échouée",
    CONFIGURATION: "Vérifiez la configuration e-mail",
    TRANSPORT: "Échec de connexion ou d’envoi SMTP",
  },
};
export default function EmailDelivery({ language }: { language: Language }) {
  const fr = language === "fr",
    api = useApi(),
    mutation = useMutation();
  const [status, setStatus] = useState("ATTENTION"),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<Delivery | null>(null);
  const resource = useResource<Queue>(
    `/admin/email-delivery?status=${status}&page=${page}`,
    mutation.revision,
  );
  const returnFocus = useRef<HTMLElement | null>(null);
  const value = resource?.value;
  const text = (key: string) => labels[language][key as keyof typeof labels.en] ?? key;
  const date = (v: string) => new Date(v).toLocaleString(fr ? "fr-CM" : "en-CM");
  return (
    <details className="rounded-2xl border bg-card p-4">
      <summary className="cursor-pointer font-semibold">
        <span>{fr ? "Envoi des e-mails" : "Email delivery"}</span>
        {!!value?.counts.failed && (
          <span className="ml-3 text-sm text-destructive">
            {value.counts.failed} {fr ? "en échec" : "failed"}
          </span>
        )}
        {value && !value.enabled && (
          <span className="ml-3 text-sm font-normal text-muted-foreground">
            {fr ? "Désactivé" : "Disabled"}
          </span>
        )}
      </summary>
      <div className="mt-4 space-y-4">
        <p className="text-xs text-muted-foreground">
          {fr
            ? "L’acceptation SMTP ne confirme pas la réception en boîte de réception. Les e-mails de connexion et de récupération se gèrent dans Keycloak."
            : "SMTP acceptance does not confirm inbox delivery. Sign-in and recovery emails are managed in Keycloak."}
        </p>
        {value && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ["QUEUED", "queued"],
                ["RETRYING", "retrying"],
                ["FAILED", "failed"],
                ["SENT", "accepted"],
              ] as const
            ).map(([label, key]) => (
              <div key={key} className="rounded-xl bg-secondary/60 p-3">
                <p className="text-xs text-muted-foreground">{text(label)}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">{value.counts[key]}</p>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="email-delivery-filter">
              {fr ? "État de l’e-mail" : "Email status"}
            </Label>
            <select
              id="email-delivery-filter"
              className={selectClass}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              {["ATTENTION", "ALL", "QUEUED", "RETRYING", "FAILED", "SENT", "UNAVAILABLE"].map(
                (s) => (
                  <option key={s} value={s}>
                    {text(s)}
                  </option>
                ),
              )}
            </select>
          </div>
          <Button variant="outline" onClick={mutation.refresh}>
            {fr ? "Actualiser les envois" : "Refresh deliveries"}
          </Button>
        </div>
        <Feedback
          language={language}
          loading={!resource}
          status={resource?.status ?? mutation.status}
          retry={mutation.refresh}
        />
        {value?.entries.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {fr ? "Aucun e-mail pour ce filtre." : "No emails match this filter."}
          </p>
        )}
        {!!value?.entries.length && (
          <Table
            aria-label={fr ? "Envois d’e-mails applicatifs" : "Application email deliveries"}
            containerProps={{
              tabIndex: 0,
              role: "region",
              "aria-label": fr
                ? "Défilement du tableau des e-mails"
                : "Email delivery table scrolling",
              className:
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            }}
          >
            <TableHeader>
              <TableRow>
                {[
                  fr ? "Message" : "Message",
                  fr ? "Destinataire" : "Recipient",
                  fr ? "État" : "Status",
                  fr ? "Dernière mise à jour" : "Last update",
                  fr ? "Action" : "Action",
                ].map((h) => (
                  <TableHead key={h}>{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {value.entries.map((row) => (
                <TableRow key={row.id} data-email-id={row.id}>
                  <TableCell>
                    {row.kind === "INVITATION"
                      ? fr
                        ? "Invitation à une équipe"
                        : "Team invitation"
                      : fr
                        ? "Notification"
                        : "Notification"}
                  </TableCell>
                  <TableCell className="break-all">{row.recipient}</TableCell>
                  <TableCell>
                    <span
                      className={
                        row.status === "FAILED" ? "font-semibold text-destructive" : "font-medium"
                      }
                    >
                      {text(row.status)}
                    </span>
                    {row.failure && (
                      <p className="mt-1 text-xs text-muted-foreground">{text(row.failure)}</p>
                    )}
                    {row.nextAttemptAt && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {fr ? "Prévu : " : "Scheduled: "}
                        {date(row.nextAttemptAt)}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">{date(row.updatedAt)}</TableCell>
                  <TableCell>
                    {row.canRetry ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(event) => {
                          returnFocus.current = event.currentTarget;
                          setSelected(row);
                        }}
                      >
                        {fr ? "Réessayer" : "Retry email"}
                      </Button>
                    ) : row.kind === "INVITATION" && row.status === "FAILED" ? (
                      <span className="text-xs text-muted-foreground">
                        {fr
                          ? "Le propriétaire peut renouveler l’invitation."
                          : "Owner can renew the invitation."}
                      </span>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {(page > 0 || value?.hasNext) && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!page}
              onClick={() => setPage((v) => v - 1)}
            >
              {fr ? "Page précédente" : "Previous page"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!value?.hasNext}
              onClick={() => setPage((v) => v + 1)}
            >
              {fr ? "Page suivante" : "Next page"}
            </Button>
          </div>
        )}
      </div>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (returnFocus.current?.isConnected) returnFocus.current.focus();
            else document.getElementById("email-delivery-filter")?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{fr ? "Réessayer cet e-mail ?" : "Retry this email?"}</DialogTitle>
            <DialogDescription>
              {fr
                ? "Corrigez d’abord la configuration SMTP. Un e-mail déjà accepté peut arriver en double."
                : "Fix the SMTP configuration first. An email already accepted by the server may arrive twice."}
            </DialogDescription>
          </DialogHeader>
          <Feedback language={language} status={mutation.status} />
          <DialogFooter>
            <Button variant="outline" disabled={mutation.busy} onClick={() => setSelected(null)}>
              {fr ? "Annuler" : "Cancel"}
            </Button>
            <Button
              disabled={mutation.busy}
              onClick={() =>
                void mutation.run(async () => {
                  if (!selected) return;
                  await read(api, `/admin/email-delivery/${selected.id}/retry`, { method: "POST" });
                  setSelected(null);
                })
              }
            >
              {fr ? "Réessayer" : "Retry email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </details>
  );
}
