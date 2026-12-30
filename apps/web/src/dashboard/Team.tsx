import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { useAuth } from "@/auth/KeycloakProvider";
import { useLanguage, type Language } from "@/lib/language";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Feedback, json, read, useResource } from "@/network/data";
import { inviteError } from "./teamInvite.mjs";

type Access = { role: "MANAGER" | "STAFF"; refundGrant: boolean; exportGrant: boolean };
type Member = {
  id: string;
  email: string | null;
  name: string | null;
  role: "OWNER" | Access["role"];
  refundGrant: boolean;
  exportGrant: boolean;
};
type Pending = Access & {
  id: string;
  email: string;
  role: Access["role"];
  expiresAt: string;
  emailStatus: string;
};
const initial: Access = { role: "STAFF", refundGrant: false, exportGrant: false };

function AccessFields({
  fr,
  value,
  onChange,
}: {
  fr: boolean;
  value: Access;
  onChange: (v: Access) => void;
}) {
  return (
    <div className="grid gap-3 text-sm sm:grid-cols-2">
      <label className="space-y-1.5 sm:col-span-2">
        {fr ? "Rôle" : "Role"}{" "}
        <select
          className="block h-11 w-full rounded-xl border border-input bg-card px-3"
          value={value.role}
          onChange={(e) => onChange({ ...initial, role: e.target.value as Access["role"] })}
        >
          <option value="STAFF">{fr ? "Personnel" : "Staff"}</option>
          <option value="MANAGER">{fr ? "Responsable" : "Manager"}</option>
        </select>
      </label>
      {value.role === "MANAGER" && (
        <>
          <label>
            <input
              type="checkbox"
              checked={value.refundGrant}
              onChange={(e) => onChange({ ...value, refundGrant: e.target.checked })}
            />{" "}
            {fr ? "Enregistrer les remboursements" : "Record refunds"}
          </label>
          <label>
            <input
              type="checkbox"
              checked={value.exportGrant}
              onChange={(e) => onChange({ ...value, exportGrant: e.target.checked })}
            />{" "}
            {fr ? "Exporter les ventes" : "Export sales"}
          </label>
        </>
      )}
    </div>
  );
}

export default function Team({ businessId, language }: { businessId: string; language: Language }) {
  const fr = language === "fr",
    base = "/businesses/" + businessId + "/team";
  const api = useApi();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  async function copyInvitation() {
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopyFailed(true);
    }
  }
  const [rev, setRev] = useState(0);
  const result = useResource<{ members: Member[]; pending: Pending[] }>(base, rev);
  const [email, setEmail] = useState(""),
    [access, setAccess] = useState(initial),
    [link, setLink] = useState("");
  const [edit, setEdit] = useState(""),
    [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState(false);
  async function change(action: () => Promise<void>) {
    setBusy(true);
    setFailure(false);
    try {
      await action();
      setRev((v) => v + 1);
    } catch {
      setFailure(true);
    } finally {
      setBusy(false);
    }
  }
  function invite(recipient: string, permissions: Access) {
    void change(async () => {
      const data = await read<{ path: string }>(
        api,
        base + "/invitations",
        json("POST", { email: recipient, access: permissions }),
      );
      setInviteOpen(true);
      setLink(new URL(data.path, window.location.origin).href);
      setCopied(false);
      setEmail("");
    });
  }
  function remove(path: string) {
    if (window.confirm(fr ? "Confirmer le retrait de cet accès ?" : "Remove this access?"))
      void change(async () => {
        await read(api, base + path, { method: "DELETE" });
        setLink("");
      });
  }
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{fr ? "Équipe" : "Team"}</h1>
        <Button
          variant="accent"
          onClick={() => {
            setInviteOpen(!inviteOpen);
            setLink("");
          }}
        >
          {fr ? "Inviter un collègue" : "Invite a teammate"}
        </Button>
      </header>
      {inviteOpen && (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            invite(email, access);
          }}
          className="max-w-xl space-y-4 rounded-2xl border bg-card p-5 sm:p-6"
        >
          <h2 className="font-semibold">{fr ? "Inviter un collègue" : "Invite a teammate"}</h2>
          <label className="block text-sm">
            {fr ? "Adresse e-mail" : "Email address"}
            <Input
              type="email"
              required
              maxLength={320}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <AccessFields fr={fr} value={access} onChange={setAccess} />
          <p className="text-sm text-muted-foreground">
            {fr
              ? access.role === "STAFF"
                ? "Le personnel consulte et traite les commandes."
                : "Les responsables gèrent aussi les produits, la boutique et la vérification des paiements."
              : access.role === "STAFF"
                ? "Staff can view and process orders."
                : "Managers can also manage products, edit the shop and verify payments."}
          </p>
          <Button disabled={busy}>{fr ? "Créer l’invitation" : "Create invitation"}</Button>
          {link && (
            <div className="space-y-2">
              <label className="block text-sm">
                {fr ? "Lien à partager (7 jours)" : "Share this invitation link (7 days)"}
                <Input readOnly value={link} onFocus={(e) => e.target.select()} />
              </label>
              <Button type="button" variant="outline" onClick={() => void copyInvitation()}>
                {copied
                  ? fr
                    ? "Lien copié"
                    : "Link copied"
                  : fr
                    ? "Copier le lien d’invitation"
                    : "Copy invitation link"}
              </Button>
              {copyFailed && (
                <p role="status" className="text-sm">
                  {fr
                    ? "Sélectionnez le lien ci-dessus pour le copier."
                    : "Select the link above to copy it."}
                </p>
              )}
            </div>
          )}
          <Button type="button" variant="ghost" onClick={() => setInviteOpen(false)}>
            {fr ? "Fermer" : "Close"}
          </Button>
        </form>
      )}
      {failure && (
        <p role="alert">
          {fr
            ? "Action impossible. Vérifiez les informations et réessayez."
            : "Action failed. Check the details and try again."}
        </p>
      )}
      <Feedback
        language={language}
        loading={!result}
        status={result?.status}
        retry={() => setRev((v) => v + 1)}
      />
      {result?.value && (
        <>
          <h2 className="font-semibold">{fr ? "Membres" : "Members"}</h2>
          <div className="divide-y overflow-hidden rounded-2xl border bg-card">
            {result.value.members.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5"
              >
                <div className="min-w-0">
                  <p className="break-all font-medium">{m.name || m.email}</p>
                  {m.name && <p className="break-all text-sm text-muted-foreground">{m.email}</p>}
                  <Badge variant="outline" className="mt-2">
                    {m.role === "OWNER"
                      ? fr
                        ? "Propriétaire"
                        : "Owner"
                      : m.role === "MANAGER"
                        ? fr
                          ? "Responsable"
                          : "Manager"
                        : fr
                          ? "Personnel"
                          : "Staff"}
                  </Badge>
                </div>
                {m.role !== "OWNER" &&
                  (edit === m.id ? (
                    <div className="w-full space-y-3 rounded-xl bg-secondary/40 p-3">
                      <AccessFields fr={fr} value={draft} onChange={setDraft} />
                      <Button
                        disabled={busy}
                        onClick={() =>
                          void change(async () => {
                            await read(api, base + "/members/" + m.id, json("PATCH", draft));
                            setEdit("");
                          })
                        }
                      >
                        {fr ? "Enregistrer" : "Save access"}
                      </Button>
                      <Button variant="ghost" onClick={() => setEdit("")}>
                        {fr ? "Annuler" : "Cancel"}
                      </Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        onClick={() => {
                          setEdit(m.id);
                          setDraft({
                            role: m.role as Access["role"],
                            refundGrant: m.refundGrant,
                            exportGrant: m.exportGrant,
                          });
                        }}
                      >
                        {fr ? "Modifier" : "Edit access"}
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => remove("/members/" + m.id)}
                      >
                        {fr ? "Retirer" : "Remove"}
                      </Button>
                    </div>
                  ))}
              </div>
            ))}
          </div>
          {result.value.pending.length > 0 && (
            <h2 className="font-semibold">
              {fr ? "Invitations en attente" : "Pending invitations"}
            </h2>
          )}
          {result.value.pending.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4"
            >
              <span className="min-w-0 flex-1 break-all text-sm">
                {p.email}
                <small className="block text-muted-foreground">
                  {fr ? "Expire le " : "Expires "}
                  {new Date(p.expiresAt).toLocaleDateString(language)}
                </small>
                {p.emailStatus === "FAILED" && (
                  <small className="mt-1 block text-destructive">
                    {fr
                      ? "Échec de l’e-mail. Partagez ou renouvelez le lien."
                      : "Email failed. Share or renew the link."}
                  </small>
                )}
                {p.emailStatus === "SENT" && (
                  <small className="mt-1 block text-muted-foreground">
                    {fr ? "E-mail envoyé." : "Email sent."}
                  </small>
                )}
              </span>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  invite(p.email, {
                    role: p.role,
                    refundGrant: p.refundGrant,
                    exportGrant: p.exportGrant,
                  })
                }
              >
                {fr ? "Renouveler le lien" : "Renew invitation"}
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => remove("/invitations/" + p.id)}
              >
                {fr ? "Révoquer" : "Revoke"}
              </Button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

const tokenKey = "kamerbiz-team-invite";
let initialInvite: string | null = null;
function storedInvite(): string | null {
  try {
    return sessionStorage.getItem(tokenKey) ?? initialInvite;
  } catch {
    return initialInvite;
  }
}
if (window.location.pathname === "/join-team" && /^#[a-f0-9-]{72}$/.test(window.location.hash)) {
  initialInvite = window.location.hash.slice(1);
  try {
    sessionStorage.setItem(tokenKey, initialInvite);
  } catch {
    // Storage can be blocked; the in-memory token still supports this visit.
  }
  window.history.replaceState(null, "", "/join-team");
}
export function JoinTeam() {
  const auth = useAuth(),
    api = useApi(),
    [language] = useLanguage(),
    fr = language === "fr";
  const [error, setError] = useState<"" | "agent" | "email" | "unknown">(""),
    [busy, setBusy] = useState(false);
  async function join() {
    setBusy(true);
    setError("");
    try {
      const business = await read<string>(
        api,
        "/team/accept",
        json("POST", { token: storedInvite() }),
      );
      try {
        sessionStorage.removeItem(tokenKey);
      } catch {
        // Nothing to clear when storage is unavailable.
      }
      initialInvite = null;
      window.location.replace("/workspace/overview?business=" + encodeURIComponent(business));
    } catch (failure) {
      setError(inviteError(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-lg space-y-4 px-5 py-16">
      <h1 className="text-2xl font-bold">{fr ? "Rejoindre la boutique" : "Join your shop team"}</h1>
      <p>
        {fr
          ? "Utilisez le compte dont l’adresse e-mail vérifiée correspond à l’invitation."
          : "Use the account with the verified email address on the invitation."}
      </p>
      {auth.authenticated ? (
        <Button disabled={busy} onClick={() => void join()}>
          {fr ? "Accepter l’invitation" : "Accept invitation"}
        </Button>
      ) : (
        <div className="flex gap-2">
          <Button disabled={auth.loading} onClick={() => auth.signIn(language)}>
            {fr ? "Connexion" : "Sign in"}
          </Button>
          <Button
            disabled={auth.loading}
            variant="outline"
            onClick={() => auth.register(language, "/join-team")}
          >
            {fr ? "Créer un compte" : "Create account"}
          </Button>
        </div>
      )}
      {auth.authenticated && (
        <Button variant="ghost" onClick={() => auth.signOut()}>
          {fr ? "Déconnexion" : "Sign out"}
        </Button>
      )}
      {error && (
        <p role="alert">
          {error === "agent"
            ? fr
              ? "Un compte agent commercial ne peut pas rejoindre une équipe boutique. Connectez-vous avec un autre compte pour cette invitation."
              : "A sales agent account cannot join a shop team. Sign in with another account for this invitation."
            : error === "email"
              ? fr
                ? "Vérifiez d’abord votre adresse e-mail, puis acceptez à nouveau l’invitation."
                : "Verify your email address first, then accept the invitation again."
              : fr
                ? "Demandez une nouvelle invitation au propriétaire et utilisez le compte dont l’adresse e-mail vérifiée correspond."
                : "Ask the owner for a fresh invitation and use the account with the matching verified email address."}
        </p>
      )}
    </main>
  );
}
