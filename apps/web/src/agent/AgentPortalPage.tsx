import { useState } from "react";
import {
  ArrowUpRight,
  Banknote,
  Check,
  Clock3,
  Compass,
  Copy,
  Info,
  Link2,
  Search,
  Sparkles,
  Store,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";

type Language = "en" | "fr";
type Tab = "discover" | "links" | "commissions";

type PromotedProduct = {
  id: string;
  name: string;
  business: string;
  category: string;
  price: number;
  commission: string;
  accent: string;
  eligible: boolean;
};

const promotedProducts: PromotedProduct[] = [
  {
    id: "p-1",
    name: "Ankara Wrap Dress",
    business: "Grace Fashion",
    category: "Fashion",
    price: 18500,
    commission: "10%",
    accent: "from-[#173D32] to-[#2F6B4F]",
    eligible: true,
  },
  {
    id: "p-2",
    name: "Amber Perfume 50ml",
    business: "Maison Belle",
    category: "Perfume",
    price: 24000,
    commission: "2 000 FCFA",
    accent: "from-[#7A5A10] to-[#E5B94F]",
    eligible: true,
  },
  {
    id: "p-3",
    name: "Shea Body Butter",
    business: "Kmer Cosmetics",
    category: "Cosmetics",
    price: 6500,
    commission: "500 FCFA",
    accent: "from-[#A84A35] to-[#E4775C]",
    eligible: true,
  },
  {
    id: "p-4",
    name: "Urban Runner Sneakers",
    business: "Douala Sneakers",
    category: "Fashion",
    price: 32000,
    commission: "8%",
    accent: "from-[#2C3E50] to-[#5D7A8C]",
    eligible: true,
  },
  {
    id: "p-5",
    name: "Woven Storage Basket",
    business: "Nkolo Home",
    category: "Home",
    price: 9000,
    commission: "1 000 FCFA",
    accent: "from-[#6B4F2A] to-[#C09A5B]",
    eligible: true,
  },
  {
    id: "p-6",
    name: "Matte Lip Set",
    business: "Bella Beauty",
    category: "Cosmetics",
    price: 11000,
    commission: "12%",
    accent: "from-[#7A2E4A] to-[#C46A88]",
    eligible: false,
  },
];

const links = [
  {
    product: "Ankara Wrap Dress",
    business: "Grace Fashion",
    clicks: 128,
    orders: 9,
    earned: 16650,
    token: "kb-r-8F2KQ9",
  },
  {
    product: "Amber Perfume 50ml",
    business: "Maison Belle",
    clicks: 74,
    orders: 4,
    earned: 8000,
    token: "kb-r-2M7XA4",
  },
  {
    product: "Shea Body Butter",
    business: "Kmer Cosmetics",
    clicks: 41,
    orders: 2,
    earned: 1000,
    token: "kb-r-5T1NB8",
  },
];

const commissions = [
  {
    order: "KB-2041",
    product: "Ankara Wrap Dress",
    business: "Grace Fashion",
    amount: 1850,
    status: "PAID",
    date: "24 Nov 2026",
  },
  {
    order: "KB-2018",
    product: "Amber Perfume 50ml",
    business: "Maison Belle",
    amount: 2000,
    status: "PAYABLE",
    date: "22 Nov 2026",
  },
  {
    order: "KB-1997",
    product: "Shea Body Butter",
    business: "Kmer Cosmetics",
    amount: 500,
    status: "PENDING",
    date: "20 Nov 2026",
  },
  {
    order: "KB-1974",
    product: "Ankara Wrap Dress",
    business: "Grace Fashion",
    amount: 1850,
    status: "PAYABLE",
    date: "18 Nov 2026",
  },
];

const copy = {
  en: {
    portal: "Agent portal",
    previewTitle: "Agent network preview",
    preview:
      "This screen is a UI preview. Discovery, referral links, attribution and commissions use sample data until the agent API is available.",
    navDiscover: "Discover products",
    navLinks: "My referral links",
    navCommissions: "Commissions",
    greeting: "Earn by sharing products you believe in.",
    intro:
      "Promote eligible products from KamerBiz businesses. Customers buy directly from the store; you earn the commission the vendor set.",
    available: "Available commission",
    pending: "Pending",
    payable: "Payable",
    paid: "Paid this month",
    search: "Search products or businesses",
    eligible: "Open for agents",
    closed: "Not open for agents",
    getLink: "Get referral link",
    linkReady: "Your referral link is ready",
    linkHelp:
      "Share this link anywhere. Attribution lasts 30 days for this product in the same browser.",
    copy: "Copy link",
    copied: "Link copied",
    commissionTerms: "Commission terms",
    price: "Product price",
    vendor: "Vendor",
    category: "Category",
    close: "Close",
    linksTitle: "My referral links",
    linksHelp: "Reusable links. The latest referral wins within the 30-day window.",
    clicks: "Clicks",
    orders: "Orders",
    earned: "Earned",
    noLinks: "No referral links yet. Find a product to promote.",
    commissionsTitle: "Commission records",
    commissionsHelp:
      "Commission becomes payable after payment is verified and fulfilment is completed.",
    order: "Order",
    product: "Product",
    status: "Status",
    amount: "Amount",
    date: "Date",
    statusPaid: "Paid",
    statusPayable: "Payable",
    statusPending: "Pending",
    payoutTitle: "Recorded payouts",
    payoutHelp: "Vendors pay agents outside KamerBiz and record the payout here.",
    noPayouts: "No payouts recorded yet.",
    previewFooter: "Sample data · Agent API not connected",
    backWorkspace: "Vendor workspace",
    searchEmpty: "No eligible products match your search.",
    viewStore: "View store",
    themeToggle: "Switch between light and dark mode",
  },
  fr: {
    portal: "Espace agent",
    previewTitle: "Aperçu du réseau agent",
    preview:
      "Cet écran est un aperçu. La découverte, les liens, l'attribution et les commissions utilisent des données d'exemple jusqu'à la disponibilité de l'API agent.",
    navDiscover: "Découvrir les produits",
    navLinks: "Mes liens de parrainage",
    navCommissions: "Commissions",
    greeting: "Gagnez en partageant des produits qui vous plaisent.",
    intro:
      "Promouvez les produits éligibles des entreprises KamerBiz. Les clients achètent directement en boutique ; vous gagnez la commission fixée par le vendeur.",
    available: "Commission disponible",
    pending: "En attente",
    payable: "À payer",
    paid: "Payé ce mois",
    search: "Rechercher un produit ou une entreprise",
    eligible: "Ouvert aux agents",
    closed: "Non ouvert aux agents",
    getLink: "Obtenir un lien",
    linkReady: "Votre lien de parrainage est prêt",
    linkHelp:
      "Partagez ce lien. L'attribution dure 30 jours pour ce produit dans le même navigateur.",
    copy: "Copier le lien",
    copied: "Lien copié",
    commissionTerms: "Conditions de commission",
    price: "Prix du produit",
    vendor: "Vendeur",
    category: "Catégorie",
    close: "Fermer",
    linksTitle: "Mes liens de parrainage",
    linksHelp: "Liens réutilisables. Le dernier parrainage gagne dans la fenêtre de 30 jours.",
    clicks: "Clics",
    orders: "Commandes",
    earned: "Gagné",
    noLinks: "Aucun lien pour le moment. Trouvez un produit à promouvoir.",
    commissionsTitle: "Commissions",
    commissionsHelp:
      "La commission devient payable après vérification du paiement et finalisation de la commande.",
    order: "Commande",
    product: "Produit",
    status: "Statut",
    amount: "Montant",
    date: "Date",
    statusPaid: "Payée",
    statusPayable: "À payer",
    statusPending: "En attente",
    payoutTitle: "Paiements enregistrés",
    payoutHelp: "Les vendeurs paient les agents en dehors de KamerBiz et enregistrent le paiement.",
    noPayouts: "Aucun paiement enregistré.",
    previewFooter: "Données d'exemple · API agent non connectée",
    backWorkspace: "Espace vendeur",
    searchEmpty: "Aucun produit éligible ne correspond à votre recherche.",
    viewStore: "Voir la boutique",
    themeToggle: "Passer en mode clair ou sombre",
  },
} as const;

const money = (value: number) => new Intl.NumberFormat("fr-CM").format(value) + " FCFA";

function commissionStatus(status: string, language: Language) {
  const t = copy[language];
  if (status === "PAID") return { label: t.statusPaid, variant: "success" as const };
  if (status === "PAYABLE") return { label: t.statusPayable, variant: "gold" as const };
  return { label: t.statusPending, variant: "warning" as const };
}

export default function AgentPortalPage() {
  const [language, setLanguage] = useState<Language>("en");
  const [tab, setTab] = useState<Tab>("discover");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<PromotedProduct | null>(null);
  const [copied, setCopied] = useState(false);
  const t = copy[language];

  const visible = promotedProducts.filter((product) =>
    [product.name, product.business, product.category].some((value) =>
      value.toLowerCase().includes(query.toLowerCase()),
    ),
  );

  const navItems = [
    { id: "discover" as const, label: t.navDiscover, icon: Compass },
    { id: "links" as const, label: t.navLinks, icon: Link2 },
    { id: "commissions" as const, label: t.navCommissions, icon: Wallet },
  ];

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      <aside className="on-forest relative hidden bg-[radial-gradient(130%_70%_at_0%_-8%,#26594a_0%,#173d32_42%,#102f28_100%)] p-5 text-primary-foreground shadow-[inset_-1px_0_0_rgb(255_255_255/0.06)] lg:flex lg:flex-col lg:gap-6">
        <a href="/" aria-label="KamerBiz home">
          <Logo inverted />
        </a>
        <div className="rounded-xl bg-white/[0.07] p-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] ring-1 ring-inset ring-white/10">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-full bg-[linear-gradient(180deg,#f1d07e,#e0af3f)] text-xs font-bold text-accent-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.5)]">
              A
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">Amina N.</p>
              <p className="text-[10px] text-primary-foreground/50">Independent agent</p>
            </div>
          </div>
        </div>
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                  tab === item.id
                    ? "bg-[linear-gradient(180deg,#f1d07e_0%,#e5b94f_58%,#d8a73a_100%)] text-accent-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_8px_18px_-10px_rgb(229_185_79/0.85)]"
                    : "text-primary-foreground/70 hover:bg-white/[0.07] hover:text-primary-foreground"
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto space-y-3 border-t border-white/10 pt-4">
          <a
            href="/"
            className="flex items-center gap-2 text-xs font-medium text-primary-foreground/65 hover:text-primary-foreground"
          >
            <Store className="size-3.5" aria-hidden="true" />
            {t.backWorkspace}
            <ArrowUpRight className="ml-auto size-3.5" aria-hidden="true" />
          </a>
          <div className="flex items-center gap-1.5">
            <div className="flex rounded-full bg-white/8 p-0.5">
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  language === "en"
                    ? "bg-accent text-accent-foreground"
                    : "text-primary-foreground/60"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage("fr")}
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  language === "fr"
                    ? "bg-accent text-accent-foreground"
                    : "text-primary-foreground/60"
                }`}
              >
                FR
              </button>
            </div>
            <ThemeToggle
              label={t.themeToggle}
              className="size-8 rounded-full text-primary-foreground/60 hover:bg-white/8 hover:text-primary-foreground"
            />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-background/75 px-4 py-3 shadow-[0_1px_0_rgb(255_255_255/0.6),0_10px_28px_-28px_rgb(23_61_50/0.8)] backdrop-blur-xl saturate-150 dark:shadow-none sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Logo compact className="lg:hidden" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                KamerBiz
              </p>
              <h1 className="text-sm font-semibold">{t.portal}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle label={t.themeToggle} />
            <Badge variant="gold">
              <Sparkles className="size-3" aria-hidden="true" />
              {t.previewFooter}
            </Badge>
            <a
              href="/"
              className="hidden text-xs font-semibold text-primary hover:underline sm:inline"
            >
              {t.backWorkspace}
            </a>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-xs leading-relaxed text-gold-ink">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              <strong className="font-semibold">{t.previewTitle}.</strong> {t.preview}
            </p>
          </div>

          <div className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-border bg-card p-1 lg:hidden">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold ${
                  tab === item.id ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <section className="mb-6">
            <h2 className="text-balance text-2xl font-bold tracking-tight sm:text-3xl">
              {t.greeting}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {t.intro}
            </p>
          </section>

          <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: t.available, value: money(34500), icon: Banknote },
              { label: t.pending, value: money(500), icon: Clock3 },
              { label: t.payable, value: money(3850), icon: Wallet },
              { label: t.paid, value: money(1850), icon: TrendingUp },
            ].map((metric) => {
              const Icon = metric.icon;
              return (
                <Card key={metric.label} className="card-interactive">
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        {metric.label}
                      </span>
                      <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-b from-secondary/80 to-card text-primary shadow-[inset_0_1px_0_rgb(255_255_255/0.7)] ring-1 ring-inset ring-border/60 dark:shadow-none">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                    </div>
                    <strong className="mt-3 block text-xl font-extrabold tracking-[-0.03em] tabular-nums">
                      {metric.value}
                    </strong>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {tab === "discover" && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-semibold">{t.navDiscover}</h3>
                <div className="relative w-full sm:w-80">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    className="pl-10"
                    placeholder={t.search}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </div>
              </div>

              {visible.length === 0 ? (
                <EmptyState
                  icon={<Search className="size-5" aria-hidden="true" />}
                  title={t.searchEmpty}
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {visible.map((product) => (
                    <Card key={product.id} className="card-interactive overflow-hidden">
                      <div
                        className={`relative flex aspect-[4/3] items-end bg-gradient-to-br ${product.accent} p-4`}
                      >
                        <span className="absolute right-3 top-3">
                          <Badge
                            variant={product.eligible ? "success" : "muted"}
                            className="bg-card/90 backdrop-blur"
                          >
                            {product.eligible ? t.eligible : t.closed}
                          </Badge>
                        </span>
                        <span className="text-3xl font-extrabold text-white/30">
                          {product.name.slice(0, 1)}
                        </span>
                      </div>
                      <CardContent className="space-y-3 p-4">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                            {product.business} · {product.category}
                          </p>
                          <h4 className="mt-1 truncate text-sm font-semibold">{product.name}</h4>
                        </div>
                        <div className="flex items-end justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold">{money(product.price)}</p>
                            <p className="mt-0.5 text-[10px] text-muted-foreground">
                              {t.commissionTerms}:{" "}
                              <span className="font-semibold text-success">
                                {product.commission}
                              </span>
                            </p>
                          </div>
                          <Button
                            size="sm"
                            disabled={!product.eligible}
                            onClick={() => {
                              setSelected(product);
                              setCopied(false);
                            }}
                          >
                            <Link2 className="size-3.5" aria-hidden="true" />
                            {t.getLink}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === "links" && (
            <section className="space-y-4">
              <div>
                <h3 className="text-base font-semibold">{t.linksTitle}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{t.linksHelp}</p>
              </div>
              {links.length === 0 ? (
                <EmptyState
                  icon={<Link2 className="size-5" aria-hidden="true" />}
                  title={t.noLinks}
                />
              ) : (
                <Card>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/70">
                          {[t.product, t.clicks, t.orders, t.earned, ""].map((head) => (
                            <th
                              key={head}
                              className="px-5 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground"
                            >
                              {head}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {links.map((link) => (
                          <tr key={link.token} className="border-b border-border/70 last:border-0">
                            <td className="px-5 py-4">
                              <p className="text-xs font-semibold">{link.product}</p>
                              <p className="text-[10px] text-muted-foreground">{link.business}</p>
                              <code className="mt-1 block text-[10px] text-muted-foreground">
                                kamerbiz.cm/r/{link.token}
                              </code>
                            </td>
                            <td className="px-5 py-4 text-xs tabular-nums">{link.clicks}</td>
                            <td className="px-5 py-4 text-xs tabular-nums">{link.orders}</td>
                            <td className="px-5 py-4 text-xs font-semibold">
                              {money(link.earned)}
                            </td>
                            <td className="px-5 py-4 text-right">
                              <Button variant="outline" size="sm">
                                <Copy className="size-3.5" aria-hidden="true" />
                                {t.copy}
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </section>
          )}

          {tab === "commissions" && (
            <section className="space-y-4">
              <div>
                <h3 className="text-base font-semibold">{t.commissionsTitle}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{t.commissionsHelp}</p>
              </div>
              <Card>
                <CardHeader className="pb-0">
                  <CardTitle className="text-sm">{t.commissionsTitle}</CardTitle>
                </CardHeader>
                <CardContent className="px-0 pb-0 pt-4">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/70">
                          {[t.order, t.product, t.date, t.amount, t.status].map((head) => (
                            <th
                              key={head}
                              className="px-5 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground"
                            >
                              {head}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {commissions.map((item) => {
                          const status = commissionStatus(item.status, language);
                          return (
                            <tr
                              key={item.order + item.product}
                              className="border-b border-border/70 last:border-0"
                            >
                              <td className="px-5 py-4 font-mono text-xs font-semibold">
                                {item.order}
                              </td>
                              <td className="px-5 py-4">
                                <p className="text-xs font-medium">{item.product}</p>
                                <p className="text-[10px] text-muted-foreground">{item.business}</p>
                              </td>
                              <td className="px-5 py-4 text-xs text-muted-foreground">
                                {item.date}
                              </td>
                              <td className="px-5 py-4 text-xs font-semibold">
                                {money(item.amount)}
                              </td>
                              <td className="px-5 py-4">
                                <Badge variant={status.variant}>{status.label}</Badge>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">{t.payoutTitle}</CardTitle>
                  <p className="text-xs text-muted-foreground">{t.payoutHelp}</p>
                </CardHeader>
                <CardContent>
                  <EmptyState
                    className="border-0 bg-transparent py-8"
                    icon={<Banknote className="size-5" aria-hidden="true" />}
                    title={t.noPayouts}
                  />
                </CardContent>
              </Card>
            </section>
          )}
        </main>
      </div>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent>
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{t.linkReady}</DialogTitle>
                <DialogDescription>{t.linkHelp}</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="rounded-xl border border-border/70 bg-secondary/30 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {selected.business}
                  </p>
                  <p className="mt-1 text-sm font-semibold">{selected.name}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-[10px] text-muted-foreground">{t.price}</p>
                      <p className="font-semibold">{money(selected.price)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">{t.commissionTerms}</p>
                      <p className="font-semibold text-success">{selected.commission}</p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-input bg-card px-3 py-2">
                  <code className="min-w-0 flex-1 truncate text-[11px]">
                    https://kamerbiz.cm/r/kb-r-8F2KQ9
                  </code>
                  <Button
                    size="sm"
                    variant={copied ? "secondary" : "default"}
                    onClick={() => {
                      void navigator.clipboard?.writeText("https://kamerbiz.cm/r/kb-r-8F2KQ9");
                      setCopied(true);
                    }}
                  >
                    {copied ? (
                      <Check className="size-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    {copied ? t.copied : t.copy}
                  </Button>
                </div>
                <div className="flex justify-end">
                  <Button variant="ghost" onClick={() => setSelected(null)}>
                    {t.close}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
