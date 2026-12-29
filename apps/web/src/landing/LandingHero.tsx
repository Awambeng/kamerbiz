import {
  ArrowDown,
  ArrowUpRight,
  Check,
  Package,
  ReceiptText,
  Smartphone,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Language } from "@/lib/language";

const words = {
  en: {
    eyebrow: "LOCAL BUSINESS. NEW POSSIBILITIES.",
    title: "Your shop,",
    accent: "open online.",
    intro:
      "Put your products online, follow orders, and let sales agents help you reach customers.",
    agentTitle: "Share products.",
    agentAccent: "Follow your earnings.",
    agentIntro:
      "Choose products from local shops, share your referral links, and track commissions on qualifying sales.",
    businessCta: "Register a business",
    agentCta: "Register as a sales agent",
    signIn: "Sign in to KamerBiz",
    trust: "Built for small businesses in Cameroon",
    explore: "See how it works",
    features: ["Your own storefront", "Orders in one place", "Clear agent commissions"],
    agentFeatures: ["Products you choose", "Links ready to share", "Earnings you can follow"],
    switchTitle: "Help local shops reach more customers.",
    switchText: "Promote products and follow your commissions as an independent sales agent.",
    switchAgentTitle: "Have products of your own?",
    switchAgentText: "Open a storefront and manage your shop, orders and team in one workspace.",
    workspace: "Sales agent workspace",
    businessWorkspace: "Open business workspace",
    authError: "Cannot connect to the identity service. Refresh the page and try again.",
  },
  fr: {
    eyebrow: "COMMERCE LOCAL. NOUVELLES POSSIBILITÉS.",
    title: "Votre boutique,",
    accent: "en ligne.",
    intro:
      "Présentez vos produits en ligne, suivez vos commandes et touchez des clients avec l’aide d’agents commerciaux.",
    agentTitle: "Partagez des produits.",
    agentAccent: "Suivez vos gains.",
    agentIntro:
      "Choisissez des produits de boutiques locales, partagez vos liens et suivez vos commissions sur les ventes admissibles.",
    businessCta: "Inscrire une entreprise",
    agentCta: "S’inscrire comme agent commercial",
    signIn: "Se connecter à KamerBiz",
    trust: "Pensé pour les petites entreprises du Cameroun",
    explore: "Découvrir le fonctionnement",
    features: ["Votre boutique en ligne", "Vos commandes réunies", "Des commissions claires"],
    agentFeatures: ["Des produits à choisir", "Des liens à partager", "Des gains à suivre"],
    switchTitle: "Aidez les boutiques locales à trouver leurs clients.",
    switchText:
      "Recommandez des produits et suivez vos commissions en tant qu’agent commercial indépendant.",
    switchAgentTitle: "Vous avez vos propres produits ?",
    switchAgentText: "Ouvrez votre boutique et gérez commandes et équipe dans un même espace.",
    workspace: "Espace agent commercial",
    businessWorkspace: "Ouvrir l’espace entreprise",
    authError: "Connexion au service d’identité impossible. Actualisez la page pour réessayer.",
  },
};
const featureIcons = [Package, ReceiptText, Users];
export default function LandingHero({
  language,
  agent,
  onRegister,
  onSignIn,
  hasAuthError,
}: {
  language: Language;
  agent: boolean;
  onRegister: (path: string) => void;
  onSignIn: () => void;
  hasAuthError: boolean;
}) {
  const t = words[language];
  return (
    <>
      <section className="landing-hero on-forest" aria-labelledby="homepage-title">
        <picture className="landing-hero-photo" aria-hidden="true">
          <source media="(max-width: 767px)" srcSet="/images/kamerbiz-market-hero-small.webp" />
          <img
            src="/images/kamerbiz-market-hero.webp"
            alt=""
            width={1774}
            height={887}
            fetchPriority="high"
            decoding="async"
          />
        </picture>
        <div className="landing-hero-shade" aria-hidden="true" />
        <div className="landing-hero-inner">
          <div className="landing-hero-copy">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-primary-foreground/85 sm:text-xs">
              <span className="size-1.5 shrink-0 rounded-full bg-accent" />
              {t.eyebrow}
            </p>
            <h1 id="homepage-title" className="landing-hero-title display-title">
              {agent ? t.agentTitle : t.title}
              <span className="block italic text-accent">{agent ? t.agentAccent : t.accent}</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-primary-foreground/90 sm:mt-6 sm:text-lg">
              {agent ? t.agentIntro : t.intro}
            </p>
            <div className="mt-7 flex flex-wrap gap-3 sm:mt-8">
              <Button
                size="lg"
                variant="accent"
                className="h-auto min-h-12 max-w-full whitespace-normal px-5 py-3 text-left"
                onClick={() => onRegister(agent ? "/agent" : "/workspace/overview")}
              >
                {agent ? t.agentCta : t.businessCta}
                <ArrowUpRight aria-hidden="true" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-auto min-h-12 max-w-full whitespace-normal border-white/40 bg-white/5 px-5 py-3 text-left text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
                onClick={onSignIn}
              >
                {t.signIn}
              </Button>
            </div>
            {hasAuthError && (
              <p role="alert" className="mt-3 text-sm text-primary-foreground">
                {t.authError}
              </p>
            )}
            <p className="mt-5 flex items-center gap-2 text-xs leading-relaxed text-primary-foreground/85">
              <Smartphone className="size-4 shrink-0" aria-hidden="true" />
              {t.trust}
            </p>
            <a
              href="#how-it-works"
              className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-medium text-primary-foreground underline decoration-white/40 underline-offset-4 hover:decoration-white sm:mt-8"
            >
              {t.explore}
              <ArrowDown className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
        <ul className="landing-hero-features">
          {(agent ? t.agentFeatures : t.features).map((label, index) => {
            const Icon = featureIcons[index];
            return (
              <li
                key={label}
                className="flex items-center gap-3 text-sm font-medium text-primary-foreground"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full border border-white/20 bg-white/5">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                {label}
                <Check className="ml-auto size-4 shrink-0 text-accent" aria-hidden="true" />
              </li>
            );
          })}
        </ul>
      </section>
      <section className="landing-role-strip" aria-labelledby="homepage-other-role">
        <div className="flex min-w-0 items-start gap-4">
          <span className="hidden size-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary sm:grid">
            <Users aria-hidden="true" className="size-6" />
          </span>
          <div className="min-w-0">
            <h2 id="homepage-other-role" className="font-semibold">
              {agent ? t.switchAgentTitle : t.switchTitle}
            </h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">
              {agent ? t.switchAgentText : t.switchText}
            </p>
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
          <Button
            variant="outline"
            className="h-auto min-h-11 max-w-full whitespace-normal py-2.5 text-left"
            onClick={() => onRegister(agent ? "/workspace/overview" : "/agent")}
          >
            {agent ? t.businessCta : t.agentCta}
            <ArrowUpRight aria-hidden="true" />
          </Button>
          <a
            href={agent ? "/" : "/agent"}
            className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-sm text-sm font-medium text-primary underline underline-offset-4"
          >
            {agent ? t.businessWorkspace : t.workspace}
          </a>
        </div>
      </section>
    </>
  );
}
