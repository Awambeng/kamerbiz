import { useEffect, useRef, useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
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

type Application = {
  businessId: string;
  ownerId: string;
  businessName?: string;
  shopPhone?: string;
  shopAddress?: string;
  shopCity?: string;
  shopCountry?: string;
  legalName: string;
  status: string;
  revision: number;
  testOnly: boolean;
  reason: string;
  submittedAt: string;
  reviewedAt: string | null;
  deleteAfter: string;
  retentionDays: number;
  evidenceDeletedAt: string | null;
};
type State = {
  privacyContact: string;
  promotionRequired: boolean;
  mode: "DISABLED" | "TEST" | "LIVE";
  noticeVersion: string;
  retentionDays: number;
  application: Application | null;
};
type Event = { action: string; status: string; reason: string; createdAt: string };
const labels: Record<string, [string, string]> = {
  PENDING: ["Pending review", "En cours d’examen"],
  VERIFIED: ["Verified", "Vérifiée"],
  CHANGES_REQUESTED: ["Changes needed", "Corrections demandées"],
  REVOKED: ["Verification withdrawn", "Vérification retirée"],
};
const statusLabel = (status: string, fr: boolean) => labels[status]?.[fr ? 1 : 0] ?? status;
const kinds = ["ID_FRONT", "ID_BACK", "SHOP_PROOF"] as const;
const fileLabels = {
  en: ["ID card — front", "ID card — back", "Proof of shop ownership"],
  fr: [
    "Pièce d’identité — recto",
    "Pièce d’identité — verso",
    "Justificatif de propriété de la boutique",
  ],
};
function Evidence({
  base,
  language,
  deleted,
}: {
  base: string;
  language: Language;
  deleted: boolean;
}) {
  const api = useApi(),
    fr = language === "fr";
  const [open, setOpen] = useState(false),
    [image, setImage] = useState<string>(),
    [title, setTitle] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), [base]);
  const [error, setError] = useState(false),
    [loading, setLoading] = useState(false);
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image);
    },
    [image],
  );
  async function view(kind: string, index: number) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setTitle(fileLabels[language][index]);
    setOpen(true);
    setImage(undefined);
    setError(false);
    setLoading(true);
    try {
      const response = await api("/api/v1" + base + "/documents/" + kind, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (!controller.signal.aborted) setImage(URL.createObjectURL(blob));
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {kinds.map((kind, index) => (
          <Button
            key={kind}
            size="sm"
            variant="outline"
            disabled={deleted || loading}
            onClick={() => void view(kind, index)}
          >
            {fileLabels[language][index]}
          </Button>
        ))}
      </div>
      {deleted && (
        <p className="text-sm text-muted-foreground">
          {fr
            ? "Les justificatifs ont été supprimés. L’historique de la décision est conservé."
            : "Documents have been deleted. The review history is retained."}
        </p>
      )}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) {
            pending.current?.abort();
            setImage(undefined);
            setLoading(false);
          }
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {fr ? "Document privé. Ne le partagez pas." : "Private document. Do not share it."}
            </DialogDescription>
          </DialogHeader>
          {loading && <p role="status">{fr ? "Chargement…" : "Loading…"}</p>}
          {error && (
            <p role="alert">
              {fr
                ? "Document indisponible ou délai de conservation écoulé."
                : "Document unavailable or retention period elapsed."}
            </p>
          )}
          {image && <img src={image} alt={title} className="max-h-[65vh] w-full object-contain" />}
        </DialogContent>
      </Dialog>
    </>
  );
}
function History({
  base,
  language,
  revision,
}: {
  base: string;
  language: Language;
  revision: number;
}) {
  const [page, setPage] = useState(0);
  const resource = useResource<Event[]>(base + "/history?page=" + page, revision);
  const fr = language === "fr";
  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium">
        {fr ? "Historique de vérification" : "Verification history"}
      </summary>
      <Feedback language={language} status={resource?.status} loading={!resource} />
      <ol className="mt-3 space-y-3">
        {resource?.value?.map((event, index) => (
          <li key={index} className="border-l-2 pl-3 text-sm">
            <p>
              {new Date(event.createdAt).toLocaleString(language)} · {statusLabel(event.status, fr)}
            </p>
            <p className="break-words text-muted-foreground">
              {event.action === "DOCUMENT_VIEWED"
                ? fr
                  ? "Document consulté"
                  : "Document viewed"
                : event.action === "EVIDENCE_DELETED"
                  ? fr
                    ? "Documents supprimés"
                    : "Documents deleted"
                  : event.reason || (fr ? "Dossier soumis" : "Application submitted")}
            </p>
          </li>
        ))}
      </ol>
      {(page > 0 || resource?.value?.length === 25) && (
        <div className="mt-3 flex gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!page}
            onClick={() => setPage((v) => v - 1)}
          >
            {fr ? "Précédent" : "Previous"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={resource?.value?.length !== 25}
            onClick={() => setPage((v) => v + 1)}
          >
            {fr ? "Suivant" : "Next"}
          </Button>
        </div>
      )}
    </details>
  );
}
export function ShopVerification({ business, language }: { business: string; language: Language }) {
  const fr = language === "fr",
    api = useApi(),
    mutation = useMutation();
  const base = "/businesses/" + business + "/verification";
  const resource = useResource<State>(base, mutation.revision);
  const state = resource?.value,
    application = state?.application;
  const [submitting, setSubmitting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  useEffect(() => setSubmitting(false), [business]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state) return;
    const body = new FormData(event.currentTarget);
    body.set("expectedRevision", String(application?.revision ?? 0));
    body.set("noticeVersion", state.noticeVersion);
    body.set("consent", "true");
    body.set("fictional", state.mode === "TEST" ? "true" : "false");
    await mutation.run(async () => {
      await read(api, base, { method: "POST", body });
      setSubmitting(false);
    });
  }
  return (
    <Card className="mb-6 space-y-4 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ShieldCheck className="size-5" aria-hidden="true" />
          {fr ? "Vérification du propriétaire et de la boutique" : "Owner and shop verification"}
        </h2>
        {application && (
          <Badge variant={application.status === "VERIFIED" ? "success" : "muted"}>
            {statusLabel(application.status, fr)}
            {application.testOnly ? (fr ? " · test" : " · test") : ""}
          </Badge>
        )}
      </div>
      <p className="max-w-2xl text-sm text-muted-foreground">
        {fr
          ? "Faites vérifier votre identité et votre lien avec la boutique. Une validation réelle permet d’afficher un badge public."
          : "Verify your identity and your connection to this shop. An approved live submission can display a public badge."}
      </p>
      <Feedback
        language={language}
        loading={!resource}
        status={resource?.status ?? mutation.status}
        retry={mutation.refresh}
      />
      {state && (
        <>
          {state.promotionRequired &&
            (application?.status !== "VERIFIED" || application.testOnly) && (
              <p className="text-sm font-medium">
                {fr
                  ? "Une vérification réelle est nécessaire avant que vos produits soient proposés aux agents commerciaux."
                  : "Live shop verification is required before your products are offered to sales agents."}
              </p>
            )}
          {state.mode === "DISABLED" && (
            <p className="text-sm text-muted-foreground">
              {fr
                ? "Le service de vérification n’accepte pas encore de nouveaux dossiers."
                : "Verification is not accepting new submissions yet."}
            </p>
          )}
          {state.mode === "TEST" && (
            <p
              role="status"
              className="rounded-lg border border-amber-600/40 bg-amber-50 p-3 text-sm text-amber-950"
            >
              {fr
                ? "Mode test : utilisez uniquement des documents fictifs. Aucun badge public n’est attribué."
                : "Test mode: use fictional documents only. No public verification badge is issued."}
            </p>
          )}
          {application && (
            <>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">{fr ? "Nom légal" : "Legal name"}</dt>
                  <dd className="break-words font-medium">
                    {application.legalName === "[removed]"
                      ? fr
                        ? "Supprimé"
                        : "Removed"
                      : application.legalName}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    {fr ? "Date de soumission" : "Submitted"}
                  </dt>
                  <dd>{new Date(application.submittedAt).toLocaleDateString(language)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    {fr ? "Expiration des documents" : "Document expiry"}
                  </dt>
                  <dd>
                    {application.evidenceDeletedAt
                      ? fr
                        ? "Documents supprimés"
                        : "Documents deleted"
                      : new Date(application.deleteAfter).toLocaleDateString(language)}
                  </dd>
                </div>
              </dl>
              {application.reason && (
                <p className="whitespace-pre-wrap break-words rounded-lg bg-secondary/60 p-3 text-sm">
                  {application.reason}
                </p>
              )}
              <Evidence
                base={base}
                language={language}
                deleted={Boolean(application.evidenceDeletedAt)}
              />
              <History base={base} language={language} revision={mutation.revision} />
              <Button size="sm" variant="ghost" onClick={() => setWithdrawing(true)}>
                {fr
                  ? "Retirer la vérification et supprimer les documents"
                  : "Withdraw verification and delete documents"}
              </Button>
              <Dialog open={withdrawing} onOpenChange={setWithdrawing}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>
                      {fr ? "Retirer la vérification ?" : "Withdraw verification?"}
                    </DialogTitle>
                    <DialogDescription>
                      {fr
                        ? "Vos documents seront supprimés et le badge public sera retiré. L’historique des décisions sera conservé."
                        : "Your documents will be deleted and any public badge removed. Decision history is retained."}
                    </DialogDescription>
                  </DialogHeader>
                  <Feedback language={language} status={mutation.status} />
                  <Button
                    variant="destructive"
                    disabled={mutation.busy}
                    onClick={() =>
                      void mutation.run(async () => {
                        await read(api, base + "?expectedRevision=" + application.revision, {
                          method: "DELETE",
                        });
                        setWithdrawing(false);
                      })
                    }
                  >
                    {fr ? "Confirmer le retrait" : "Confirm withdrawal"}
                  </Button>
                </DialogContent>
              </Dialog>
            </>
          )}
          {state.mode !== "DISABLED" && application?.status !== "PENDING" && !submitting && (
            <Button variant="outline" onClick={() => setSubmitting(true)}>
              {application
                ? fr
                  ? "Soumettre un nouveau dossier"
                  : "Submit updated documents"
                : fr
                  ? "Vérifier ma boutique"
                  : "Verify my shop"}
            </Button>
          )}
          {submitting && (
            <form onSubmit={submit} className="space-y-5 border-t pt-5">
              <Label>
                {fr ? "Nom complet sur la pièce d’identité" : "Full name on your ID"}
                <Input
                  name="legalName"
                  required
                  maxLength={150}
                  defaultValue={
                    application?.legalName === "[removed]" ? "" : (application?.legalName ?? "")
                  }
                />
              </Label>
              <div className="grid gap-4 sm:grid-cols-2">
                {kinds.map((kind, index) => (
                  <Label key={kind}>
                    {fileLabels[language][index]}
                    <Input
                      type="file"
                      name={["front", "back", "proof"][index]}
                      accept="image/jpeg,image/png,image/webp"
                      required
                    />
                  </Label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {fr
                  ? "Images lisibles, 5 Mo maximum chacune. Pour la boutique : bail, autorisation du propriétaire ou document commercial établissant votre lien avec la boutique."
                  : "Readable images, up to 5 MB each. For the shop: a lease, owner authorization or business document establishing your connection to the shop."}
              </p>
              <div className="rounded-lg border p-4 text-sm leading-relaxed">
                <h3 className="font-semibold">
                  {fr ? "Utilisation de vos documents" : "How your documents are used"}
                </h3>
                <p className="mt-2">
                  {fr
                    ? `KamerBiz utilise votre nom et ces documents pour vérifier votre identité et votre lien avec la boutique. Seuls vous et les vérificateurs autorisés peuvent les consulter. Les images sont chiffrées et supprimées au plus tard ${state.retentionDays} jours après la décision, ou après la soumission si aucun examen n’a lieu. La décision et l’historique sont conservés. Contactez KamerBiz pour toute question ou pour exercer vos droits.`
                    : `KamerBiz uses your name and documents to review your identity and connection to this shop. Only you and authorized reviewers can view them. Images are encrypted and deleted within ${state.retentionDays} days after a decision, or after submission if not reviewed. The decision and audit history are retained. Contact KamerBiz for questions or to exercise your privacy rights.`}
                </p>
                {state.privacyContact && (
                  <a className="mt-2 block underline" href={"mailto:" + state.privacyContact}>
                    {state.privacyContact}
                  </a>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                  {fr ? "Version de la notice" : "Notice version"}: {state.noticeVersion}
                </p>
              </div>
              <Label className="flex items-start gap-2">
                <input type="checkbox" required className="mt-1" />
                {fr
                  ? "J’ai lu la notice et j’autorise l’examen de ces documents."
                  : "I have read the notice and agree to the review of these documents."}
              </Label>
              {state.mode === "TEST" && (
                <Label className="flex items-start gap-2">
                  <input type="checkbox" required className="mt-1" />
                  {fr
                    ? "Je confirme que ces documents sont fictifs."
                    : "I confirm these documents are fictional."}
                </Label>
              )}
              <div className="flex flex-wrap gap-2">
                <Button disabled={mutation.busy} type="submit">
                  {fr ? "Soumettre à vérification" : "Submit for review"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={mutation.busy}
                  onClick={() => setSubmitting(false)}
                >
                  {fr ? "Annuler" : "Cancel"}
                </Button>
              </div>
              <Feedback language={language} status={mutation.status} retry={mutation.refresh} />
            </form>
          )}
        </>
      )}
    </Card>
  );
}
export function VerificationReview({ language }: { language: Language }) {
  const fr = language === "fr",
    api = useApi(),
    mutation = useMutation();
  const [status, setStatus] = useState("PENDING"),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<string>();
  const list = useResource<Application[]>(
    `/admin/verifications?status=${status}&page=${page}`,
    mutation.revision,
  );
  const detail = useResource<Application>(
    selected ? "/admin/verifications/" + selected : null,
    mutation.revision,
  );
  const item = detail?.value;
  const [decision, setDecision] = useState("VERIFIED");
  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item) return;
    const form = new FormData(event.currentTarget);
    await mutation.run(async () => {
      await read(
        api,
        "/admin/verifications/" + item.businessId + "/decision",
        json("POST", {
          expectedRevision: item.revision,
          decision,
          reason: form.get("reason"),
          identityChecked: form.get("identityChecked") === "on",
          shopChecked: form.get("shopChecked") === "on",
        }),
      );
      setSelected(undefined);
    });
  }
  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {fr ? "Vérification des boutiques" : "Shop verification review"}
        </h2>
        <Button size="sm" variant="outline" onClick={mutation.refresh}>
          {fr ? "Actualiser les dossiers" : "Refresh applications"}
        </Button>
      </div>
      {list?.status === 403 ? (
        <p className="text-sm text-muted-foreground">
          {fr
            ? "Une autorisation de vérificateur est nécessaire pour consulter les dossiers privés."
            : "A dedicated reviewer grant is required to access private applications."}
        </p>
      ) : (
        <>
          <Feedback
            language={language}
            loading={!list}
            status={list?.status ?? mutation.status}
            retry={mutation.refresh}
          />
          <Label>
            {fr ? "État du dossier" : "Application status"}
            <select
              className="mt-1 block h-10 w-full rounded-md border bg-background px-3 text-sm sm:w-64"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              {["PENDING", "VERIFIED", "CHANGES_REQUESTED", "REVOKED", "ALL"].map((value) => (
                <option key={value} value={value}>
                  {value === "ALL" ? (fr ? "Tous" : "All") : statusLabel(value, fr)}
                </option>
              ))}
            </select>
          </Label>
          <Table aria-label={fr ? "Dossiers de vérification" : "Verification applications"}>
            <TableHeader>
              <TableRow>
                <TableHead>{fr ? "Boutique" : "Shop"}</TableHead>
                <TableHead>{fr ? "État" : "Status"}</TableHead>
                <TableHead>{fr ? "Soumission" : "Submitted"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list?.value?.map((row) => (
                <TableRow key={row.businessId}>
                  <TableCell>
                    <Button
                      variant="link"
                      className="h-auto max-w-60 whitespace-normal break-words p-0 text-left"
                      onClick={() => {
                        setSelected(row.businessId);
                        setDecision(row.status === "VERIFIED" ? "REVOKED" : "VERIFIED");
                      }}
                    >
                      {row.businessName}
                    </Button>
                  </TableCell>
                  <TableCell>
                    {statusLabel(row.status, fr)}
                    {row.testOnly ? " · test" : ""}
                  </TableCell>
                  <TableCell>{new Date(row.submittedAt).toLocaleDateString(language)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {list?.value?.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {fr
                ? "Aucun dossier ne correspond à ce filtre."
                : "No applications match this filter."}
            </p>
          )}
          {(page > 0 || list?.value?.length === 25) && (
            <div className="flex gap-2">
              <Button variant="outline" disabled={!page} onClick={() => setPage((v) => v - 1)}>
                {fr ? "Précédent" : "Previous"}
              </Button>
              <Button
                variant="outline"
                disabled={list?.value?.length !== 25}
                onClick={() => setPage((v) => v + 1)}
              >
                {fr ? "Suivant" : "Next"}
              </Button>
            </div>
          )}
        </>
      )}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(value) => {
          if (!mutation.busy && !value) setSelected(undefined);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{fr ? "Examiner le dossier" : "Review application"}</DialogTitle>
            <DialogDescription>
              {fr
                ? "Vérifiez l’identité du propriétaire et son lien avec la boutique. Les documents sont privés."
                : "Check the owner's identity and their connection to the shop. Documents are private."}
            </DialogDescription>
          </DialogHeader>
          <Feedback
            language={language}
            loading={!detail}
            status={detail?.status ?? mutation.status}
            retry={mutation.refresh}
          />
          {item && (
            <>
              <p className="break-words font-semibold">{item.legalName}</p>
              <div className="rounded-lg bg-secondary/60 p-3 text-sm">
                <p className="font-semibold">{item.businessName}</p>
                <p className="break-words">
                  {[item.shopAddress, item.shopCity, item.shopCountry].filter(Boolean).join(", ")}
                </p>
                <p>{item.shopPhone}</p>
              </div>
              <p className="text-sm">
                {statusLabel(item.status, fr)}
                {item.testOnly ? (fr ? " · Documents fictifs" : " · Fictional documents") : ""}
              </p>
              <Evidence
                base={"/admin/verifications/" + item.businessId}
                language={language}
                deleted={Boolean(item.evidenceDeletedAt)}
              />
              <History
                base={"/admin/verifications/" + item.businessId}
                language={language}
                revision={mutation.revision}
              />
              {["PENDING", "VERIFIED"].includes(item.status) && (
                <form key={item.revision} onSubmit={decide} className="space-y-4 border-t pt-4">
                  <Label>
                    {fr ? "Décision" : "Decision"}
                    <select
                      className="mt-1 block h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={decision}
                      onChange={(e) => setDecision(e.target.value)}
                    >
                      {(item.status === "VERIFIED"
                        ? ["REVOKED"]
                        : ["VERIFIED", "CHANGES_REQUESTED"]
                      ).map((value) => (
                        <option key={value} value={value}>
                          {value === "VERIFIED"
                            ? fr
                              ? "Approuver"
                              : "Approve"
                            : value === "REVOKED"
                              ? fr
                                ? "Retirer la vérification"
                                : "Revoke verification"
                              : fr
                                ? "Demander des corrections"
                                : "Request changes"}
                        </option>
                      ))}
                    </select>
                  </Label>
                  {decision === "VERIFIED" && (
                    <>
                      <Label className="flex items-start gap-2">
                        <input type="checkbox" name="identityChecked" required className="mt-1" />
                        {fr
                          ? "J’ai examiné les deux faces de la pièce d’identité et le nom correspond."
                          : "I reviewed both sides of the ID and the name matches."}
                      </Label>
                      <Label className="flex items-start gap-2">
                        <input type="checkbox" name="shopChecked" required className="mt-1" />
                        {fr
                          ? "J’ai examiné le justificatif reliant le propriétaire à la boutique."
                          : "I reviewed the evidence connecting the owner to the shop."}
                      </Label>
                    </>
                  )}
                  <Label>
                    {fr ? "Motif communiqué au propriétaire" : "Reason shared with the owner"}
                    <Textarea name="reason" required maxLength={500} />
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {fr
                      ? "N’incluez aucun numéro de pièce d’identité dans le motif."
                      : "Do not include an ID number in the reason."}
                  </p>
                  <Button
                    disabled={
                      mutation.busy || (decision === "VERIFIED" && Boolean(item.evidenceDeletedAt))
                    }
                    type="submit"
                  >
                    {fr ? "Enregistrer la décision" : "Save review decision"}
                  </Button>
                </form>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
