import { useState } from "react";
import { ArrowRight, Link as LinkIcon, ReceiptText, Store, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Language } from "@/lib/language";

const words = {
  en: {
    title: "Your shop and sales, in one place.",
    intro:
      "Give customers a shop link. Manage orders, check payments and work with sales agents from your phone.",
    agentTitle: "Promote products. Track your commissions.",
    agentIntro:
      "Find products from local shops, share your links and follow the commissions on your sales.",
    businessCta: "Register a business",
    agentCta: "Register as a sales agent",
    signIn: "Sign in to KamerBiz",
    trust: "For local businesses in Cameroon",
    explore: "See how it works",
    switchTitle: "For sales agents",
    switchText: "Choose products, share your links and earn commissions on qualifying sales.",
    switchAgentTitle: "For business owners",
    switchAgentText: "Create a shop and manage your orders in one workspace.",
    workspace: "Sales agent workspace",
    businessWorkspace: "Open business workspace",
    authError: "Cannot connect to sign-in. Refresh the page and try again.",
    preview: "Explore an example",
    example: "Demo data",
    shop: "Shop",
    orders: "Orders",
    agents: "Agents",
    shopName: "Atelier Douala",
    shopIntro: "Clothing and everyday accessories",
    tote: "Woven tote",
    shirt: "Batik shirt",
    available: "In stock",
    order: "Order details",
    orderRef: "Example order KB-001",
    payment: "Payment not submitted",
    delivery: "Delivery",
    total: "Total",
    paymentNote:
      "The customer sends Mobile Money and uploads a screenshot. The shop checks the payment.",
    offer: "Promotion details",
    offerNote: "Check the terms before sharing a product.",
    commission: "Commission per qualifying sale",
    attribution: "Attribution window",
    days: "30 days",
    link: "Your referral link",
    linkNote: "Your own link is created in your agent workspace.",
    caption: "Example views. Sellers set product prices and commission terms.",
  },
  fr: {
    title: "Votre boutique et vos ventes au même endroit.",
    intro:
      "Partagez votre boutique. Gérez les commandes, vérifiez les paiements et travaillez avec vos agents depuis votre téléphone.",
    agentTitle: "Recommandez des produits. Suivez vos commissions.",
    agentIntro:
      "Trouvez des produits de boutiques locales, partagez vos liens et suivez les commissions sur vos ventes.",
    businessCta: "Inscrire une entreprise",
    agentCta: "S’inscrire comme agent commercial",
    signIn: "Se connecter à KamerBiz",
    trust: "Pour les entreprises locales au Cameroun",
    explore: "Découvrir le fonctionnement",
    switchTitle: "Pour les agents commerciaux",
    switchText:
      "Choisissez des produits, partagez vos liens et gagnez des commissions sur les ventes admissibles.",
    switchAgentTitle: "Pour les entreprises",
    switchAgentText: "Créez votre boutique et gérez vos commandes dans un seul espace.",
    workspace: "Espace agent commercial",
    businessWorkspace: "Ouvrir l’espace entreprise",
    authError: "Connexion impossible. Actualisez la page pour réessayer.",
    preview: "Explorez un exemple",
    example: "Données de démonstration",
    shop: "Boutique",
    orders: "Commandes",
    agents: "Agents",
    shopName: "Atelier Douala",
    shopIntro: "Vêtements et accessoires du quotidien",
    tote: "Sac tissé",
    shirt: "Chemise batik",
    available: "En stock",
    order: "Détails de la commande",
    orderRef: "Exemple de commande KB-001",
    payment: "Paiement non soumis",
    delivery: "Livraison",
    total: "Total",
    paymentNote:
      "Le client paie par Mobile Money et ajoute une capture. La boutique vérifie le paiement.",
    offer: "Détails de la promotion",
    offerNote: "Consultez les conditions avant de partager un produit.",
    commission: "Commission par vente admissible",
    attribution: "Durée d’attribution",
    days: "30 jours",
    link: "Votre lien de recommandation",
    linkNote: "Votre lien personnel est créé dans votre espace agent.",
    caption: "Vues d’exemple. Les vendeurs définissent les prix et les commissions.",
  },
};
const views = ["shop", "orders", "agents"] as const;
type Preview = (typeof views)[number];
const viewIcons = { shop: Store, orders: ReceiptText, agents: Users };

export function ProductPreview({ language, agent }: { language: Language; agent: boolean }) {
  const t = words[language];
  const [view, setView] = useState<Preview>(() => {
    const query = new URLSearchParams(window.location.search).get("preview");
    return views.includes(query as Preview) ? (query as Preview) : agent ? "agents" : "shop";
  });
  const money = (amount: number) =>
    `${new Intl.NumberFormat(language === "fr" ? "fr-CM" : "en-CM").format(amount)} FCFA`;
  return (
    <figure className="landing-preview" aria-label={t.preview}>
      <div className="landing-preview-label">
        <span>{t.preview}</span>
        <span className="text-xs text-muted-foreground">{t.example}</span>
      </div>
      <div className="landing-preview-switch" role="group" aria-label={t.preview}>
        {views.map((item) => {
          const Icon = viewIcons[item];
          return (
            <button
              key={item}
              type="button"
              aria-pressed={view === item}
              aria-controls="homepage-preview-content"
              onClick={() => {
                setView(item);
                const url = new URL(window.location.href);
                url.searchParams.set("preview", item);
                window.history.replaceState(window.history.state, "", url);
              }}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {t[item]}
            </button>
          );
        })}
      </div>
      <Card className="landing-preview-window">
        <div className="landing-preview-store">
          <span className="landing-shop-mark" aria-hidden="true">
            <Store className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold" translate="no">
              {t.shopName}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">{t.shopIntro}</p>
          </div>
        </div>
        <div id="homepage-preview-content" className="landing-preview-content" aria-live="polite">
          <div key={view} className="landing-preview-view">
            {view === "shop" ? (
              <div className="landing-preview-products">
                {[
                  ["woven-tote", t.tote, 15000],
                  ["batik-shirt", t.shirt, 18000],
                ].map(([asset, name, price]) => (
                  <div key={asset} className="min-w-0">
                    <img
                      src={`/images/demo/${asset}.webp`}
                      alt={String(name)}
                      width={850}
                      height={850}
                      fetchPriority="high"
                    />
                    <p className="mt-3 text-xs text-primary">{t.available}</p>
                    <p className="mt-1 font-medium">{name}</p>
                    <p className="mt-1 text-sm tabular-nums">{money(Number(price))}</p>
                  </div>
                ))}
              </div>
            ) : view === "orders" ? (
              <div>
                <h2 className="text-lg font-semibold">{t.order}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{t.orderRef}</p>
                <p className="mt-5 inline-flex items-center gap-2 text-sm font-medium">
                  <span className="size-2 rounded-full bg-accent" />
                  {t.payment}
                </p>
                <dl className="landing-preview-values mt-5">
                  <div>
                    <dt>{t.tote}</dt>
                    <dd>{money(15000)}</dd>
                  </div>
                  <div>
                    <dt>{t.delivery}</dt>
                    <dd>{money(1500)}</dd>
                  </div>
                  <div className="font-semibold">
                    <dt>{t.total}</dt>
                    <dd>{money(16500)}</dd>
                  </div>
                </dl>
                <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
                  {t.paymentNote}
                </p>
              </div>
            ) : (
              <div>
                <h2 className="text-lg font-semibold">{t.offer}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t.offerNote}</p>
                <div className="mt-5 flex items-center gap-3">
                  <img
                    className="size-16 rounded-lg object-cover"
                    src="/images/demo/woven-tote.webp"
                    alt=""
                    width={64}
                    height={64}
                  />
                  <div>
                    <p className="font-medium">{t.tote}</p>
                    <p className="mt-1 text-sm tabular-nums">{money(15000)}</p>
                  </div>
                </div>
                <dl className="landing-preview-values mt-5">
                  <div>
                    <dt>{t.commission}</dt>
                    <dd>{money(1500)}</dd>
                  </div>
                  <div>
                    <dt>{t.attribution}</dt>
                    <dd>{t.days}</dd>
                  </div>
                </dl>
                <div className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                  <LinkIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <p>
                    <span className="block font-medium text-foreground">{t.link}</span>
                    {t.linkNote}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>
      <figcaption className="mt-4 max-w-lg text-xs leading-relaxed text-muted-foreground">
        {t.caption}
      </figcaption>
    </figure>
  );
}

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
      <section className="landing-hero" aria-labelledby="homepage-title">
        <div className="landing-hero-inner">
          <div className="landing-hero-copy">
            <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground sm:mb-6">
              <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
              {t.trust}
            </p>
            <h1 id="homepage-title" className="landing-hero-title">
              {agent ? t.agentTitle : t.title}
            </h1>
          </div>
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
          <div className="landing-hero-actions">
            <p className="max-w-lg text-base leading-relaxed text-muted-foreground sm:mt-6 sm:text-lg">
              {agent ? t.agentIntro : t.intro}
            </p>
            <div className="mt-5 flex flex-wrap gap-3 sm:mt-8">
              <Button
                size="lg"
                variant="accent"
                className="h-auto min-h-12 max-w-full whitespace-normal px-5 py-3 text-left shadow-none"
                onClick={() => onRegister(agent ? "/agent" : "/workspace/overview")}
              >
                {agent ? t.agentCta : t.businessCta}
                <ArrowRight aria-hidden="true" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-auto min-h-12 max-w-full whitespace-normal px-5 py-3 text-left shadow-none"
                onClick={onSignIn}
              >
                {t.signIn}
              </Button>
            </div>
            {hasAuthError && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {t.authError}
              </p>
            )}
            <a
              href="#how-it-works"
              className="mt-3 inline-flex min-h-11 sm:mt-6 items-center gap-2 rounded-sm text-sm font-medium text-primary underline underline-offset-4 hover:text-foreground"
            >
              {t.explore}
            </a>
          </div>
        </div>
      </section>
      <section
        data-landing-reveal
        className="landing-role-section"
        aria-labelledby="homepage-other-role"
      >
        <Card className="landing-role-panel">
          <span className="landing-role-icon" aria-hidden="true">
            {agent ? <Store /> : <Users />}
          </span>
          <div className="min-w-0">
            <h2 id="homepage-other-role" className="landing-role-title">
              {agent ? t.switchAgentTitle : t.switchTitle}
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {agent ? t.switchAgentText : t.switchText}
            </p>
          </div>
          <div className="landing-role-actions">
            <Button
              variant="accent"
              className="h-auto min-h-12 max-w-full whitespace-normal px-5 py-3 text-left shadow-none"
              onClick={() => onRegister(agent ? "/workspace/overview" : "/agent")}
            >
              {agent ? t.businessCta : t.agentCta}
              <ArrowRight aria-hidden="true" />
            </Button>
            <a
              href={agent ? "/" : "/agent"}
              className="inline-flex min-h-11 min-w-0 max-w-full items-center whitespace-normal rounded-sm text-center text-sm font-medium text-primary underline underline-offset-4 hover:text-foreground"
            >
              {agent ? t.businessWorkspace : t.workspace}
            </a>
          </div>
        </Card>
      </section>
    </>
  );
}
