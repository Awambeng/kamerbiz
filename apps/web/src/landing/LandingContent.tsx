import { ArrowUpRight, Package, Users, ChartNoAxesCombined, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductPreview } from "./LandingHero";

const copy = {
  en: {
    title: "Built around your daily work.",
    intro:
      "Your products, orders, customers and agent commissions in one workspace, with a storefront you can share.",
    features: [
      [
        "A storefront ready to share",
        "Add photos, prices and stock. Share your shop link on WhatsApp or wherever you sell.",
      ],
      [
        "Orders you can follow",
        "Check payment screenshots, arrange delivery or pickup and keep customers updated.",
      ],
      [
        "Clear agent commissions",
        "Set product commissions, follow agent sales and record payouts.",
      ],
      [
        "A clearer view of your business",
        "Review sales, download reports and find customers to follow up with.",
      ],
    ],
    agentFeaturesTitle: "Choose products. Follow your earnings.",
    agentFeaturesIntro: "A dedicated workspace for your offers, referral links and commissions.",
    agentFeatures: [
      [
        "Offers with clear terms",
        "Check each seller’s prices, stock and commission terms before choosing products to promote.",
      ],
      [
        "Links you can share",
        "Create referral links and share them with customers. Follow the sales attributed to your links.",
      ],
      [
        "Your own product selection",
        "Build an agent storefront with selected offers and a shareable link for your customers.",
      ],
      [
        "Earnings you can follow",
        "See payable commissions and recorded payouts. Check your Mobile Money balance before confirming receipt.",
      ],
    ],
    stepsTitle: "A simple way to get started",
    businessSteps: [
      [
        "Set up your shop",
        "Create a business account. Add your products, payment details and delivery options.",
      ],
      [
        "Share and take orders",
        "Share your storefront. Customers order without creating an account; you verify their payment.",
      ],
      [
        "Manage the next step",
        "Update fulfilment, review sales and settle the commissions earned by your agents.",
      ],
    ],
    agentSteps: [
      [
        "Create your agent account",
        "Add your payout number and the name registered to that number.",
      ],
      [
        "Choose what to promote",
        "Explore available offers, check commission terms and share your referral links.",
      ],
      [
        "Follow your earnings",
        "Track attributed sales, commissions and recorded payouts in your agent workspace.",
      ],
    ],
    faqTitle: "Common questions",
    questions: [
      [
        "Do I need a separate website?",
        "No. Your business gets a storefront link with your products and shop details. You can share it directly with customers.",
      ],
      [
        "Do customers need an account to order?",
        "No. Customers can place an order as guests and use their private tracking link to follow it. They should keep that link and their order reference.",
      ],
      [
        "Does KamerBiz transfer payments automatically?",
        "Payments are made outside KamerBiz using the seller’s payment details. The seller checks receipt before confirming payment. Agent payouts are also sent externally and then recorded in KamerBiz.",
      ],
      [
        "Who controls product prices?",
        "The business controls product prices and commission terms; agents cannot change them. Agents promote available offers and follow their own sales and earnings.",
      ],
    ],
    ctaTitle: "Ready to organise your next sale?",
    businessCta: "Create your business account",
    agentCta: "Create your agent account",
  },
  fr: {
    title: "Tout pour votre quotidien.",
    intro:
      "Vos produits, commandes, clients et commissions dans un même espace, avec une boutique en ligne à partager.",
    features: [
      [
        "Une boutique à partager",
        "Ajoutez photos, prix et stock. Partagez votre lien sur WhatsApp ou partout où vous vendez.",
      ],
      [
        "Des commandes à suivre",
        "Vérifiez les captures de paiement, organisez le retrait ou la livraison et donnez au client son lien de suivi.",
      ],
      [
        "Des commissions claires",
        "Définissez les commissions, suivez les ventes des agents et enregistrez les versements.",
      ],
      [
        "Une meilleure vue de votre activité",
        "Consultez les ventes, téléchargez des rapports et retrouvez les clients à recontacter.",
      ],
    ],
    agentFeaturesTitle: "Choisissez vos produits. Suivez vos gains.",
    agentFeaturesIntro: "Un espace dédié à vos offres, liens de recommandation et commissions.",
    agentFeatures: [
      [
        "Des offres aux conditions claires",
        "Consultez les prix, le stock et les commissions du vendeur avant de choisir les produits à recommander.",
      ],
      [
        "Des liens à partager",
        "Créez vos liens de recommandation, partagez-les avec vos clients et suivez les ventes attribuées à ces liens.",
      ],
      [
        "Votre sélection de produits",
        "Créez votre vitrine d’agent avec une sélection d’offres et un lien à partager avec vos clients.",
      ],
      [
        "Des gains à suivre",
        "Consultez vos commissions à verser et vos versements enregistrés. Vérifiez votre solde Mobile Money avant de confirmer la réception.",
      ],
    ],
    stepsTitle: "Des étapes simples pour commencer",
    businessSteps: [
      [
        "Configurez votre boutique",
        "Créez un compte entreprise. Ajoutez vos produits, moyens de paiement et options de livraison.",
      ],
      [
        "Partagez et recevez des commandes",
        "Partagez votre boutique. Les clients commandent sans compte ; vous vérifiez leur paiement.",
      ],
      [
        "Gérez la suite",
        "Actualisez la livraison ou le retrait, consultez vos ventes et réglez les commissions de vos agents.",
      ],
    ],
    agentSteps: [
      [
        "Créez votre compte agent",
        "Ajoutez votre numéro de versement et le nom enregistré sur ce numéro.",
      ],
      [
        "Choisissez vos offres",
        "Explorez les offres disponibles, consultez les commissions et partagez vos liens de recommandation.",
      ],
      [
        "Suivez vos gains",
        "Retrouvez vos ventes attribuées, vos commissions et les versements enregistrés dans votre espace agent.",
      ],
    ],
    faqTitle: "Questions fréquentes",
    questions: [
      [
        "Faut-il déjà avoir un site web ?",
        "Non. Votre entreprise dispose d’un lien de boutique avec ses produits et ses informations. Vous pouvez le partager directement avec vos clients.",
      ],
      [
        "Les clients doivent-ils créer un compte ?",
        "Non. Ils peuvent commander sans compte et suivre la commande grâce à leur lien privé. Ils doivent conserver ce lien et leur numéro de commande.",
      ],
      [
        "KamerBiz transfère-t-il les paiements automatiquement ?",
        "Les paiements se font hors de KamerBiz, avec les coordonnées du vendeur. Celui-ci vérifie la réception avant de confirmer le paiement. Les versements aux agents se font aussi hors plateforme, puis sont enregistrés dans KamerBiz.",
      ],
      [
        "Qui définit les prix des produits ?",
        "L’entreprise contrôle les prix et les commissions ; les agents ne peuvent pas les modifier. Les agents partagent les offres disponibles et suivent leurs propres ventes et gains.",
      ],
    ],
    ctaTitle: "Prêt pour votre prochaine vente ?",
    businessCta: "Créer mon compte entreprise",
    agentCta: "Créer mon compte agent",
  },
};
const icons = [Package, ReceiptText, Users, ChartNoAxesCombined];

export default function LandingContent({
  language,
  agent,
  register,
}: {
  language: "en" | "fr";
  agent: boolean;
  register: (locale: string, path: string) => void;
}) {
  const t = copy[language];
  return (
    <div className="landing-content">
      <section
        data-landing-reveal
        id="features"
        aria-labelledby="landing-features"
        className="scroll-mt-8"
      >
        <div className="max-w-2xl">
          <h2 id="landing-features" className="landing-section-title">
            {agent ? t.agentFeaturesTitle : t.title}
          </h2>
          <p className="mt-4 leading-relaxed text-muted-foreground">
            {agent ? t.agentFeaturesIntro : t.intro}
          </p>
        </div>
        <div className="landing-feature-layout">
          <div className="landing-capabilities">
            {(agent ? t.agentFeatures : t.features).map(([title, text], index) => {
              const Icon = icons[index];
              return (
                <article key={title}>
                  <Icon aria-hidden="true" className="mb-4 size-5 text-primary" />
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
                </article>
              );
            })}
          </div>
          <ProductPreview language={language} agent={agent} />
        </div>
      </section>
      <section
        data-landing-reveal="steps"
        id="how-it-works"
        aria-labelledby="landing-steps"
        className="scroll-mt-8"
      >
        <h2 id="landing-steps" className="landing-section-title">
          {t.stepsTitle}
        </h2>
        <ol className="landing-steps">
          {(agent ? t.agentSteps : t.businessSteps).map(([title, text], index) => (
            <li key={title} className="min-w-0">
              <span aria-hidden="true" className="landing-step-number">
                0{index + 1}
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section
        data-landing-reveal
        id="questions"
        aria-labelledby="landing-faq"
        className="grid scroll-mt-8 gap-7 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16"
      >
        <h2 id="landing-faq" className="landing-section-title">
          {t.faqTitle}
        </h2>
        <div className="divide-y border-y">
          {t.questions.map(([question, answer]) => (
            <details key={question} className="group py-5">
              <summary className="cursor-pointer rounded-sm pr-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
                {question}
              </summary>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                {answer}
              </p>
            </details>
          ))}
        </div>
      </section>
      <section data-landing-reveal aria-labelledby="landing-start" className="landing-start">
        <div>
          <h2 id="landing-start" className="landing-section-title">
            {t.ctaTitle}
          </h2>
        </div>
        <Button
          size="lg"
          variant="accent"
          className="h-auto min-h-12 max-w-full whitespace-normal py-3 text-left shadow-none"
          onClick={() => register(language, agent ? "/agent" : "/workspace/overview")}
        >
          {agent ? t.agentCta : t.businessCta}
          <ArrowUpRight aria-hidden="true" />
        </Button>
      </section>
    </div>
  );
}
