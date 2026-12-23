import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, CheckCircle2, Mail, ShieldCheck, Store, UserRound } from "lucide-react";
import { useAuth } from "@/auth/KeycloakProvider";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Feedback, useResource } from "@/network/data";
import AttentionPreferences from "./AttentionPreferences";

function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        {description && (
          <p className="mt-1 break-words text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <div className="shrink-0 self-start sm:self-center">{children}</div>
    </div>
  );
}

export default function AccountSettings({
  language,
  shop,
  agent,
  navigate,
}: {
  language: "en" | "fr";
  shop?: { name: string; owner: boolean };
  agent?: boolean;
  navigate: (section: "profile" | "payments" | "team" | "whatsapp" | "commissions") => void;
}) {
  const auth = useAuth();
  const api = useApi();
  const fr = language === "fr";
  const account = useResource<{ displayName: string; email: string; emailVerified: boolean }>(
    "/account",
  );
  const [twoFactor, setTwoFactor] = useState<boolean | null>(null);
  const [securityFailed, setSecurityFailed] = useState(false);
  const [securityRevision, setSecurityRevision] = useState(0);
  const { getTwoFactorStatus } = auth;
  useEffect(() => {
    let active = true;
    setSecurityFailed(false);
    setTwoFactor(null);
    getTwoFactorStatus()
      .then((value) => {
        if (active) setTwoFactor(value);
      })
      .catch(() => {
        if (active) setSecurityFailed(true);
      });
    return () => {
      active = false;
    };
  }, [getTwoFactorStatus, securityRevision]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <section className="mx-auto w-full max-w-4xl space-y-6 pb-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{fr ? "Paramètres" : "Settings"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {fr ? "Gérez votre compte et vos préférences." : "Manage your account and preferences."}
        </p>
      </header>
      {auth.actionStatus && (
        <p role="status" className="rounded-xl border bg-card p-4 text-sm">
          {auth.actionStatus === "success"
            ? fr
              ? "Modification du compte terminée."
              : "Account update completed."
            : auth.actionStatus === "cancelled"
              ? fr
                ? "Modification annulée."
                : "Account update cancelled."
              : fr
                ? "Modification impossible. Réessayez."
                : "Account update could not be completed. Try again."}
        </p>
      )}
      <Feedback language={language} loading={!account} status={account?.status} />
      <section
        aria-labelledby="settings-account"
        className="overflow-hidden rounded-2xl border bg-card"
      >
        <div className="flex items-center gap-3 border-b px-5 py-4 sm:px-6">
          <UserRound aria-hidden="true" className="size-5 text-muted-foreground" />
          <h2 id="settings-account" className="font-semibold">
            {fr ? "Votre compte" : "Your account"}
          </h2>
        </div>
        <div className="divide-y px-5 py-5 sm:px-6">
          <SettingRow title={fr ? "Nom" : "Name"} description={account?.value?.displayName}>
            <Button
              variant="outline"
              disabled={!account?.value}
              onClick={() => auth.updateAccount("UPDATE_PROFILE", language)}
            >
              {fr ? "Modifier le profil" : "Edit profile"}
            </Button>
          </SettingRow>
          <SettingRow
            title={fr ? "Adresse e-mail" : "Email address"}
            description={account?.value?.email}
          >
            <Button
              variant="outline"
              disabled={!account?.value}
              onClick={() => auth.updateAccount("UPDATE_EMAIL", language)}
            >
              {fr ? "Modifier l’e-mail" : "Change email"}
            </Button>
          </SettingRow>
          {account?.value && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                {account.value.emailVerified ? (
                  <CheckCircle2 aria-hidden="true" className="size-4" />
                ) : (
                  <Mail aria-hidden="true" className="size-4" />
                )}
                {account.value.emailVerified
                  ? fr
                    ? "Adresse e-mail vérifiée"
                    : "Email verified"
                  : fr
                    ? "Adresse e-mail à vérifier"
                    : "Email verification required"}
              </p>
              {!account.value.emailVerified && (
                <Button onClick={() => auth.updateAccount("VERIFY_EMAIL", language)}>
                  {fr ? "Vérifier l’e-mail" : "Verify email"}
                </Button>
              )}
            </div>
          )}
        </div>
      </section>
      <section aria-labelledby="settings-security" className="rounded-2xl border bg-card">
        <div className="flex items-center gap-3 border-b px-5 py-4 sm:px-6">
          <ShieldCheck aria-hidden="true" className="size-5 text-muted-foreground" />
          <h2 id="settings-security" className="font-semibold">
            {fr ? "Sécurité" : "Security"}
          </h2>
        </div>
        <div className="divide-y px-5 py-5 sm:px-6">
          <SettingRow
            title={fr ? "Mot de passe" : "Password"}
            description={
              fr
                ? "Choisissez un mot de passe unique pour votre compte."
                : "Use a unique password for your account."
            }
          >
            <Button
              variant="outline"
              onClick={() => auth.updateAccount("UPDATE_PASSWORD", language)}
            >
              {fr ? "Modifier le mot de passe" : "Change password"}
            </Button>
          </SettingRow>
          <SettingRow
            title={fr ? "Double authentification" : "Two-factor authentication"}
            description={
              fr
                ? twoFactor === true
                  ? "Application d’authentification configurée."
                  : twoFactor === false
                    ? "Aucune application d’authentification configurée."
                    : securityFailed
                      ? "État indisponible."
                      : "Vérification de la configuration…"
                : twoFactor === true
                  ? "Authenticator app configured."
                  : twoFactor === false
                    ? "No authenticator app configured."
                    : securityFailed
                      ? "Status unavailable."
                      : "Checking authenticator setup…"
            }
          >
            <Button
              variant="outline"
              onClick={() => auth.updateAccount("CONFIGURE_TOTP", language)}
            >
              {twoFactor
                ? fr
                  ? "Ajouter un appareil"
                  : "Add authenticator"
                : fr
                  ? "Configurer"
                  : "Set up"}
            </Button>
          </SettingRow>
        </div>
        {securityFailed && (
          <div role="alert" className="px-5 pb-4 text-sm">
            <p>
              {fr
                ? "État de la double authentification indisponible."
                : "Two-factor status unavailable."}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSecurityRevision((value) => value + 1)}
            >
              {fr ? "Réessayer" : "Try again"}
            </Button>
          </div>
        )}
        <p className="border-t px-5 py-3 text-xs leading-relaxed text-muted-foreground sm:px-6">
          {fr
            ? "Les modifications du compte ouvrent un formulaire sécurisé, puis vous ramènent aux paramètres."
            : "Account changes open a secure form, then return you to Settings."}
        </p>
      </section>
      {shop && (
        <section
          aria-labelledby="settings-shop"
          className="overflow-hidden rounded-2xl border bg-card"
        >
          <div className="flex items-center gap-3 border-b px-5 py-4 sm:px-6">
            <Store aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            <h2 id="settings-shop" className="min-w-0 break-words font-semibold">
              {shop.name}
            </h2>
          </div>
          <div className="divide-y px-5 sm:px-6">
            {(
              [
                [
                  "profile",
                  fr ? "Profil de la boutique et livraison" : "Shop profile and delivery",
                ],
                ...(shop.owner
                  ? [
                      [
                        "payments",
                        fr ? "Moyens de paiement et frais" : "Payment methods and charges",
                      ],
                      [
                        "commissions",
                        fr
                          ? "Commissions et calendrier des versements"
                          : "Commission terms and payout schedule",
                      ],
                      ["team", fr ? "Équipe" : "Team"],
                      ["whatsapp", "WhatsApp"],
                    ]
                  : []),
              ] as [Parameters<typeof navigate>[0], string][]
            ).map(([section, label]) => (
              <button
                key={section}
                type="button"
                onClick={() => navigate(section)}
                className="flex w-full items-center justify-between gap-4 py-4 text-left text-sm transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span>{label}</span>
                <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </section>
      )}
      {agent && (
        <a
          href="/agent?tab=profile"
          className="flex items-center justify-between gap-4 rounded-2xl border bg-card p-5 text-sm font-medium hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
        >
          {fr ? "Coordonnées de versement et code agent" : "Payout details and agent code"}
          <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
        </a>
      )}
      <AttentionPreferences language={language} />
      <div className="space-y-3 rounded-2xl border bg-card p-5 sm:p-6">
        <h2 className="font-semibold">{fr ? "Suppression du compte" : "Account deletion"}</h2>
        <p className="text-sm text-muted-foreground">
          {fr
            ? "Votre accès sera bloqué pendant l’examen de votre demande."
            : "Your access will be locked while your request is reviewed."}
        </p>
        <Button
          variant="outline"
          disabled={busy}
          onClick={async () => {
            if (
              !window.confirm(
                fr
                  ? "Demander la suppression du compte ? Votre accès sera bloqué pendant le traitement."
                  : "Request account deletion? Access will be locked while the request is reviewed.",
              )
            )
              return;
            setBusy(true);
            setFailed(false);
            try {
              const response = await api("/api/v1/account/deletion-request", { method: "POST" });
              if (!response.ok) throw new Error();
              auth.signOut();
            } catch {
              setFailed(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          {fr ? "Demander la suppression" : "Request account deletion"}
        </Button>
        {failed && (
          <p role="alert">
            {fr ? "Demande impossible. Réessayez." : "Could not submit request. Try again."}
          </p>
        )}
      </div>
    </section>
  );
}
