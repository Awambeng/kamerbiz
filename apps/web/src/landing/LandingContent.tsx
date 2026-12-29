import { ArrowUpRight, Package, Users, ChartNoAxesCombined, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";

const copy = {
  en: {
    eyebrow: "From the first order to the next sale",
    title: "Keep your shop moving. Keep the details together.",
    intro:
      "Your products, orders, customers and agent commissions in one workspace, with a storefront you can share.",
    features: [
      [
        "A storefront ready to share",
        "Add product photos, prices and stock. Share your shop link with customers on WhatsApp or wherever you sell.",
      ],
      [
        "Orders you can follow",
        "Review payment screenshots, organise pickup or delivery, and give customers a link to track their order.",
      ],
      [
        "Clear agent commissions",
        "Set product commissions, see what each agent has earned and record payouts with payment proof.",
      ],
      [
        "A clearer view of your business",
        "Review daily, weekly or monthly sales, download reports and find customers to follow up with.",
      ],
    ],
    agentFeaturesTitle: "Share products. Keep track of what you earn.",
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
    teamTitle: "Bring your team, keep control",
    teamText:
      "Invite a manager or staff member to help with daily orders and payments. Refunds and exports require permission; commission payouts stay with the owner.",
    teamLabel: "Built around the way your shop works",
    faqTitle: "A few things you may be wondering",
    questions: [
      [
        "Do I need a separate website?",
        "No. Your business gets a storefront link with your products and shop details. You can share it directly with customers.",
      ],
      [
        "Do customers need an account to order?",
        "No. Customers can place an order as guests and use their private tracking link to follow it. They should keep that link and their payment reference.",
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
    ctaText:
      "Choose the account that matches what you do. Businesses manage their shops; agents promote products and track commissions.",
    businessCta: "Create your business account",
    agentCta: "Create your agent account",
  },
  fr: {
    eyebrow: "De la première commande à la prochaine vente",
    title: "Faites avancer votre boutique. Gardez une vue d’ensemble.",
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
        "Définissez les commissions des produits, consultez les gains par agent et enregistrez les versements avec leur preuve.",
      ],
      [
        "Une meilleure vue de votre activité",
        "Consultez vos ventes par jour, semaine ou mois, téléchargez des rapports et retrouvez les clients à recontacter.",
      ],
    ],
    agentFeaturesTitle: "Recommandez des produits. Suivez vos gains.",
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
    teamTitle: "Travaillez en équipe, gardez le contrôle",
    teamText:
      "Invitez un responsable ou un employé pour les commandes et paiements du quotidien. Les remboursements et exports nécessitent une autorisation ; les commissions sont versées par le propriétaire.",
    teamLabel: "Un espace adapté à votre boutique",
    faqTitle: "Les réponses à vos questions",
    questions: [
      [
        "Faut-il déjà avoir un site web ?",
        "Non. Votre entreprise dispose d’un lien de boutique avec ses produits et ses informations. Vous pouvez le partager directement avec vos clients.",
      ],
      [
        "Les clients doivent-ils créer un compte ?",
        "Non. Ils peuvent commander sans compte et suivre la commande grâce à leur lien privé. Ils doivent conserver ce lien et leur référence de paiement.",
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
    ctaText:
      "Choisissez le compte adapté à votre activité. Les entreprises gèrent leur boutique ; les agents recommandent des produits et suivent leurs commissions.",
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
    <div className="mx-auto w-full max-w-[1600px] space-y-16 px-5 pb-16 pt-5 sm:space-y-24 sm:px-8 sm:pb-24 lg:px-12">
      <section
        id="features"
        aria-labelledby="landing-features"
        className="scroll-mt-8 pt-10 sm:pt-16"
      >
        <div className="max-w-2xl">
          <p className="eyebrow">{t.eyebrow}</p>
          <h2
            id="landing-features"
            className="display-title mt-3 text-3xl leading-tight sm:text-4xl"
          >
            {agent ? t.agentFeaturesTitle : t.title}
          </h2>
          <p className="mt-4 leading-relaxed text-muted-foreground">
            {agent ? t.agentFeaturesIntro : t.intro}
          </p>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(agent ? t.agentFeatures : t.features).map(([title, text], index) => {
            const Icon = icons[index];
            return (
              <article key={title} className="rounded-2xl border bg-card p-6 sm:p-7">
                <Icon aria-hidden="true" className="mb-5 size-6 text-primary" />
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </article>
            );
          })}
        </div>
      </section>
      <section id="how-it-works" aria-labelledby="landing-steps" className="scroll-mt-8">
        <h2 id="landing-steps" className="display-title text-3xl sm:text-4xl">
          {t.stepsTitle}
        </h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {(agent ? t.agentSteps : t.businessSteps).map(([title, text], index) => (
            <li key={title} className="min-w-0">
              <span
                aria-hidden="true"
                className="mb-4 flex size-10 items-center justify-center rounded-full border border-accent/40 bg-accent/10 text-sm font-bold text-accent-ink"
              >
                0{index + 1}
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>
      {!agent && (
        <section
          aria-labelledby="landing-team"
          className="rounded-3xl border bg-secondary/40 p-7 sm:p-10"
        >
          <p className="eyebrow">{t.teamLabel}</p>
          <h2 id="landing-team" className="display-title mt-3 text-3xl sm:text-4xl">
            {t.teamTitle}
          </h2>
          <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">{t.teamText}</p>
        </section>
      )}
      <section
        id="questions"
        aria-labelledby="landing-faq"
        className="grid scroll-mt-8 gap-7 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16"
      >
        <h2 id="landing-faq" className="display-title text-3xl sm:text-4xl">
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
      <section
        aria-labelledby="landing-start"
        className="rounded-3xl border border-accent/25 bg-accent/10 p-7 sm:p-10"
      >
        <h2 id="landing-start" className="display-title text-3xl sm:text-4xl">
          {t.ctaTitle}
        </h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">{t.ctaText}</p>
        <Button
          size="lg"
          variant="accent"
          className="mt-6 h-auto min-h-12 max-w-full whitespace-normal py-3 text-left"
          onClick={() => register(language, agent ? "/agent" : "/workspace/overview")}
        >
          {agent ? t.agentCta : t.businessCta}
          <ArrowUpRight aria-hidden="true" />
        </Button>
      </section>
    </div>
  );
}
