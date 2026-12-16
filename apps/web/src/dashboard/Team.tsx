import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { useAuth } from "@/auth/KeycloakProvider";
import { useLanguage, type Language } from "@/lib/language";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Feedback, json, read, useResource } from "@/network/data";

type Access = { role: "MANAGER" | "STAFF"; refundGrant: boolean; exportGrant: boolean };
type Member = {
  id: string;
  email: string | null;
  name: string | null;
  role: "OWNER" | Access["role"];
  refundGrant: boolean;
  exportGrant: boolean;
};
type Pending = Access & { id: string; email: string; role: Access["role"]; expiresAt: string };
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
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label>
        {fr ? "Rôle" : "Role"}{" "}
        <select
          className="rounded border p-2"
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
      setLink(new URL(data.path, window.location.origin).href);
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
      <h1 className="text-2xl font-bold">{fr ? "Équipe" : "Team"}</h1>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          invite(email, access);
        }}
        className="space-y-3 rounded-xl border bg-card p-5"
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
            ? "Le personnel traite les commandes. Les responsables peuvent aussi gérer le catalogue, modifier la boutique et vérifier les paiements."
            : "Staff process orders. Managers can also manage products, edit the shop profile and verify payments."}
        </p>
        <Button disabled={busy}>{fr ? "Créer l’invitation" : "Create invitation"}</Button>
        {link && (
          <label className="block text-sm">
            {fr ? "Lien à partager (7 jours)" : "Share this invitation link (7 days)"}
            <Input readOnly value={link} onFocus={(e) => e.target.select()} />
          </label>
        )}
      </form>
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
          {result.value.members.map((m) => (
            <div key={m.id} className="space-y-2 rounded-xl border p-4">
              <p>
                {m.name || m.email} · {m.role}
              </p>
              {m.name && <p className="text-sm">{m.email}</p>}
              {m.role !== "OWNER" &&
                (edit === m.id ? (
                  <>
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
                  </>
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
          <h2 className="font-semibold">{fr ? "Invitations en attente" : "Pending invitations"}</h2>
          {result.value.pending.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b py-2"
            >
              <span>
                {p.email} · {p.role} · {new Date(p.expiresAt).toLocaleDateString(language)}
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
if (window.location.pathname === "/join-team" && /^#[a-f0-9-]{72}$/.test(window.location.hash)) {
  sessionStorage.setItem(tokenKey, window.location.hash.slice(1));
  window.history.replaceState(null, "", "/join-team");
}
export function JoinTeam() {
  const auth = useAuth(),
    api = useApi(),
    [language] = useLanguage(),
    fr = language === "fr";
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  async function join() {
    setBusy(true);
    setError(false);
    try {
      const business = await read<string>(
        api,
        "/team/accept",
        json("POST", { token: sessionStorage.getItem(tokenKey) }),
      );
      sessionStorage.removeItem(tokenKey);
      window.location.replace("/workspace/overview?business=" + encodeURIComponent(business));
    } catch {
      setError(true);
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
          {fr
            ? "Vérifiez votre adresse e-mail ou demandez une nouvelle invitation au propriétaire."
            : "Check your email verification or ask the owner for a fresh invitation."}
        </p>
      )}
    </main>
  );
}
