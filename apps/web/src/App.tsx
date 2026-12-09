import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Check,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Settings2,
  ShoppingBag,
  Store,
  Truck,
  Wallet,
} from "lucide-react";
import { useAuth } from "./auth/KeycloakProvider";
import { useApi } from "./auth/api";
import { Logo } from "./components/brand/logo";
import { ThemeToggle } from "./components/theme-toggle";
import { ProfileLogoUpload } from "./components/ProfileLogoUpload";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { Card, CardContent } from "./components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./components/ui/dialog";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { Textarea } from "./components/ui/textarea";
import { updateWithViewTransition } from "./lib/view-transition";
import ProductPage from "./catalog/ProductPage";
import DashboardPage from "./dashboard/DashboardPage";
import OrdersPage from "./orders/OrdersPage";
import PaymentsPage from "./orders/PaymentsPage";
import OrderTrackingPage from "./storefront/OrderTrackingPage";
import StorefrontPage from "./storefront/StorefrontPage";

type Business = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  region: string | null;
  country: string;
  deliveryFee: number;
  role: "OWNER" | "MANAGER" | "STAFF";
};

type Profile = {
  name: string;
  slug: string;
  description: string;
  logoUrl: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  city: string;
  region: string;
  country: string;
  deliveryFee: string;
};

type Section = "overview" | "profile" | "products" | "orders" | "payments";

const emptyProfile: Profile = {
  name: "",
  slug: "",
  description: "",
  logoUrl: "",
  phone: "",
  whatsapp: "",
  email: "",
  address: "",
  city: "",
  region: "",
  country: "Cameroon",
  deliveryFee: "0",
};

const translations = {
  en: {
    eyebrow: "YOUR BUSINESS, READY TO GROW",
    title: "Bring your business online.",
    titleLead: "Bring your business",
    titleAccent: "online.",
    intro:
      "Your storefront, orders and payments in one calm place, built for how business is done here.",
    createTitle: "Set up your business",
    createHelp: "Start with your business name. You can add the rest at any time.",
    businessName: "Business name",
    businessPlaceholder: "Example: Grace Fashion",
    create: "Create business",
    businesses: "Your businesses",
    addBusiness: "Add business",
    empty: "No business yet. Create one to open your storefront.",
    profile: "Business profile",
    description: "A short description",
    logo: "Logo URL",
    slug: "Store address",
    phone: "Phone number",
    whatsapp: "WhatsApp number",
    email: "Business email",
    address: "Street address",
    city: "City",
    region: "Region",
    country: "Country",
    deliveryFee: "Flat delivery fee (FCFA)",
    save: "Save changes",
    saving: "Saving...",
    signIn: "Sign in to KamerBiz",
    signOut: "Sign out",
    loading: "Loading your business space...",
    loadingAuth: "Preparing your workspace...",
    owner: "Owner",
    manager: "Manager",
    staff: "Staff",
    created: "Your business is ready.",
    saved: "Your changes have been saved.",
    required: "Please enter your business name.",
    error: "Something went wrong. Please try again.",
    storeConflict: "This store address is already in use.",
    validationError: "Please check the information you entered.",
    identityError: "Identity service is not configured. Check the VITE_KEYCLOAK settings in .env.",
    workspace: "Workspace",
    storefront: "Storefront",
    viewStore: "View store",
    overview: "Overview",
    products: "Products",
    orders: "Orders",
    payments: "Payments",
    newBusiness: "New business",
    menu: "Open menu",
    closeMenu: "Close menu",
    welcomePoints: [
      "A storefront you can share anywhere",
      "Manage orders and stock in one place",
      "Receive Mobile Money payments directly",
    ],
    welcomeTrust: "Built for small businesses in Cameroon",
    footerTagline: "Stronger businesses. A stronger Cameroon.",
    profileHelp: "These details appear on your public storefront.",
    themeToggle: "Switch between light and dark mode",
    language: "Language",
  },
  fr: {
    eyebrow: "VOTRE ENTREPRISE, PRÊTE À GRANDIR",
    title: "Mettez votre entreprise en ligne.",
    titleLead: "Mettez votre entreprise",
    titleAccent: "en ligne.",
    intro:
      "Votre boutique, vos commandes et vos paiements au même endroit, pensés pour la façon dont on travaille ici.",
    createTitle: "Configurez votre entreprise",
    createHelp: "Commencez par le nom. Vous pourrez compléter le reste plus tard.",
    businessName: "Nom de l'entreprise",
    businessPlaceholder: "Exemple : Grace Fashion",
    create: "Créer l'entreprise",
    businesses: "Vos entreprises",
    addBusiness: "Ajouter une entreprise",
    empty: "Aucune entreprise pour le moment. Créez-en une pour ouvrir votre boutique.",
    profile: "Profil de l'entreprise",
    description: "Une courte description",
    logo: "Adresse du logo",
    slug: "Adresse de la boutique",
    phone: "Numéro de téléphone",
    whatsapp: "Numéro WhatsApp",
    email: "E-mail professionnel",
    address: "Adresse",
    city: "Ville",
    region: "Région",
    country: "Pays",
    deliveryFee: "Frais fixes de livraison (FCFA)",
    save: "Enregistrer",
    saving: "Enregistrement...",
    signIn: "Se connecter à KamerBiz",
    signOut: "Se déconnecter",
    loading: "Chargement de votre espace...",
    loadingAuth: "Préparation de votre espace...",
    owner: "Propriétaire",
    manager: "Gestionnaire",
    staff: "Personnel",
    created: "Votre entreprise est prête.",
    saved: "Vos modifications ont été enregistrées.",
    required: "Veuillez saisir le nom de votre entreprise.",
    error: "Une erreur est survenue. Veuillez réessayer.",
    storeConflict: "Cette adresse de boutique est déjà utilisée.",
    validationError: "Veuillez vérifier les informations saisies.",
    identityError:
      "Le service d'identité n'est pas configuré. Vérifiez les paramètres VITE_KEYCLOAK dans .env.",
    workspace: "Espace de travail",
    storefront: "Boutique",
    viewStore: "Voir la boutique",
    overview: "Vue d'ensemble",
    products: "Produits",
    orders: "Commandes",
    payments: "Paiements",
    newBusiness: "Nouvelle entreprise",
    menu: "Ouvrir le menu",
    closeMenu: "Fermer le menu",
    welcomePoints: [
      "Une boutique à partager partout",
      "Gérez vos commandes et votre stock au même endroit",
      "Recevez directement vos paiements Mobile Money",
    ],
    welcomeTrust: "Conçu pour les petites entreprises du Cameroun",
    footerTagline: "Des entreprises plus fortes. Un Cameroun plus fort.",
    profileHelp: "Ces informations apparaissent sur votre boutique publique.",
    themeToggle: "Passer en mode clair ou sombre",
    language: "Langue",
  },
} as const;

type Language = keyof typeof translations;

type ErrorMessages = Pick<
  (typeof translations)[Language],
  "storeConflict" | "validationError" | "error"
>;

async function responseData<T>(response: Response, messages: ErrorMessages): Promise<T> {
  if (!response.ok) {
    if (response.status === 409) throw new Error(messages.storeConflict);
    if (response.status === 400) throw new Error(messages.validationError);
    throw new Error(messages.error);
  }
  return response.json() as Promise<T>;
}

export default function App() {
  if (window.location.pathname.startsWith("/store/")) {
    return <StorefrontPage />;
  }
  if (window.location.pathname.startsWith("/track/")) {
    return <OrderTrackingPage />;
  }
  return <BusinessWorkspace />;
}

function BusinessWorkspace() {
  const auth = useAuth();
  const apiFetch = useApi();
  const [language, setLanguage] = useState<Language>("en");
  const changeLanguage = useCallback((next: Language) => {
    updateWithViewTransition(() => setLanguage(next));
  }, []);
  const t = translations[language];
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selected, setSelected] = useState<Business | null>(null);
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [newBusinessName, setNewBusinessName] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingBusinesses, setLoadingBusinesses] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeSection, setActiveSection] = useState<Section>("overview");
  const [createOpen, setCreateOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const loadBusinesses = useCallback(async () => {
    setLoadingBusinesses(true);
    setError("");
    try {
      const response = await apiFetch("/api/v1/businesses");
      const result = await responseData<Business[]>(response, t);
      setBusinesses(result);
      setSelected((current) => result.find((item) => item.id === current?.id) ?? result[0] ?? null);
    } catch {
      setError(t.error);
    } finally {
      setLoadingBusinesses(false);
    }
  }, [apiFetch, t.error]);

  useEffect(() => {
    if (auth.authenticated) void loadBusinesses();
  }, [auth.authenticated, loadBusinesses]);

  useEffect(() => {
    if (!selected) {
      setProfile(emptyProfile);
      return;
    }
    setProfile({
      name: selected.name,
      slug: selected.slug,
      description: selected.description ?? "",
      logoUrl: selected.logoUrl ?? "",
      phone: selected.phone ?? "",
      whatsapp: selected.whatsapp ?? "",
      email: selected.email ?? "",
      address: selected.address ?? "",
      city: selected.city ?? "",
      region: selected.region ?? "",
      country: selected.country,
      deliveryFee: String(selected.deliveryFee ?? 0),
    });
  }, [selected]);

  async function createBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newBusinessName.trim()) {
      setError(t.required);
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await apiFetch("/api/v1/businesses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newBusinessName.trim() }),
      });
      const created = await responseData<Business>(response, t);
      setBusinesses((current) => [...current, created]);
      setSelected(created);
      setNewBusinessName("");
      setCreateOpen(false);
      setActiveSection("overview");
      setNotice(t.created);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await apiFetch(`/api/v1/businesses/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...profile, deliveryFee: Number(profile.deliveryFee) }),
      });
      const updated = await responseData<Business>(response, t);
      setBusinesses((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setSelected(updated);
      setNotice(t.saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  function updateField(field: keyof Profile, value: string) {
    setProfile((current) => ({ ...current, [field]: value }));
  }

  function navigate(section: Section) {
    setActiveSection(section);
    setMenuOpen(false);
  }

  const navItems: Array<{ id: Section; label: string; icon: typeof LayoutDashboard }> = [
    { id: "overview", label: t.overview, icon: LayoutDashboard },
    { id: "products", label: t.products, icon: Package },
    { id: "orders", label: t.orders, icon: Truck },
    { id: "payments", label: t.payments, icon: Wallet },
    { id: "profile", label: t.profile, icon: Settings2 },
  ];

  const roleLabel = selected ? t[selected.role.toLowerCase() as "owner" | "manager" | "staff"] : "";

  const sidebar = (
    <div className="on-forest flex h-full flex-col overflow-hidden bg-[linear-gradient(180deg,#24523d_0%,#1e4534_55%,#193b2c_100%)] text-primary-foreground shadow-[inset_-1px_0_0_rgb(255_255_255/0.06)]">
      <div className="shrink-0 px-5 pb-3 pt-5">
        <div className="flex items-center justify-between gap-2">
          <a href="/" className="rounded-lg focus-visible:outline-none" aria-label="KamerBiz home">
            <Logo inverted />
          </a>
          <Button
            variant="ghost"
            size="icon"
            className="text-primary-foreground/70 hover:bg-white/10 hover:text-primary-foreground lg:hidden"
            onClick={() => setMenuOpen(false)}
            aria-label={t.closeMenu}
          >
            <span aria-hidden="true" className="text-xl leading-none">
              ×
            </span>
          </Button>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-foreground/45">
            {t.language}
          </span>
          <div className="flex items-center gap-1.5">
            <div
              role="group"
              aria-label={t.language}
              className="flex h-8 items-center gap-0.5 rounded-full bg-white/10 p-0.5"
            >
              <button
                type="button"
                onClick={() => changeLanguage("en")}
                aria-pressed={language === "en"}
                title="English"
                className={`flex h-7 items-center rounded-full px-2.5 text-[10px] font-bold transition-colors ${
                  language === "en"
                    ? "bg-accent text-accent-foreground"
                    : "text-primary-foreground/60 hover:text-primary-foreground"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => changeLanguage("fr")}
                aria-pressed={language === "fr"}
                title="Français"
                className={`flex h-7 items-center rounded-full px-2.5 text-[10px] font-bold transition-colors ${
                  language === "fr"
                    ? "bg-accent text-accent-foreground"
                    : "text-primary-foreground/60 hover:text-primary-foreground"
                }`}
              >
                FR
              </button>
            </div>
            <ThemeToggle
              label={t.themeToggle}
              className="size-8 rounded-full text-primary-foreground/70 hover:bg-white/10 hover:text-primary-foreground"
            />
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 pb-5 pt-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-foreground/45">
              {t.businesses}
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-primary-foreground/70 tabular-nums">
              {businesses.length}
            </span>
          </div>
          <div className="space-y-1">
            {businesses.map((business) => {
              const active = selected?.id === business.id;
              return (
                <button
                  key={business.id}
                  type="button"
                  onClick={() => {
                    setSelected(business);
                    setActiveSection("overview");
                    setNotice("");
                    setMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                    active
                      ? "bg-white/12 shadow-[inset_0_1px_0_rgb(255_255_255/0.09)] ring-1 ring-inset ring-white/10"
                      : "hover:bg-white/[0.07]"
                  }`}
                  aria-current={active ? "true" : undefined}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-xs font-bold text-accent-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.2)]">
                    {business.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold leading-tight">
                      {business.name}
                    </span>
                  </span>
                  {active && (
                    <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              setCreateOpen(true);
              setMenuOpen(false);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 px-2.5 py-2 text-xs font-semibold text-primary-foreground/65 transition-colors hover:border-accent/60 hover:bg-white/[0.04] hover:text-primary-foreground"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            {t.addBusiness}
          </button>
        </div>

        <div className="space-y-1">
          <span className="block px-1.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-foreground/45">
            {t.workspace}
          </span>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!selected}
                onClick={() => navigate(item.id)}
                aria-current={active ? "page" : undefined}
                className={`group relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors disabled:opacity-40 ${
                  active
                    ? "bg-white/12 text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.1)] ring-1 ring-inset ring-white/10"
                    : "text-primary-foreground/70 hover:bg-white/[0.07] hover:text-primary-foreground"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-brand-sage"
                  />
                )}
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="shrink-0 space-y-3 border-t border-white/10 bg-black/10 px-4 py-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#3a6b52,#264d3b)] text-xs font-bold shadow-[inset_0_1px_0_rgb(255_255_255/0.16)] ring-1 ring-white/10">
            {(auth.displayName ?? "K").slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold leading-tight">
              {auth.displayName ?? "KamerBiz user"}
            </span>
            {selected && (
              <span className="mt-0.5 block truncate text-[10px] text-primary-foreground/45">
                {roleLabel}
              </span>
            )}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={auth.signOut}
          className="h-8 w-full justify-start gap-2 px-2 text-[11px] text-primary-foreground/60 hover:bg-white/8 hover:text-primary-foreground"
        >
          <LogOut className="size-3.5" aria-hidden="true" />
          {t.signOut}
        </Button>
      </div>
    </div>
  );

  if (auth.loading) {
    return (
      <div className="grid min-h-screen place-items-center px-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <Logo />
          <p className="text-sm text-muted-foreground">{t.loadingAuth}</p>
        </div>
      </div>
    );
  }

  if (!auth.configured) {
    return (
      <main className="grid min-h-screen place-items-center px-6 py-16">
        <Card className="w-full max-w-xl p-8 text-center">
          <div className="mx-auto mb-5 flex justify-center">
            <Logo />
          </div>
          <p className="eyebrow">{t.eyebrow}</p>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-balance">{t.title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t.identityError}</p>
        </Card>
      </main>
    );
  }

  if (!auth.authenticated) {
    return (
      <div className="landing-surface flex min-h-screen flex-col">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Logo compact className="sm:hidden" />
          <Logo className="hidden sm:inline-flex" />
          <div className="flex shrink-0 items-center gap-2">
            <div
              role="group"
              aria-label={t.language}
              className="flex h-9 items-center gap-0.5 rounded-full border border-border bg-card/80 p-0.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.7),0_4px_12px_-8px_rgb(23_61_50/0.4)] dark:shadow-none"
            >
              {(["en", "fr"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => changeLanguage(code)}
                  aria-pressed={language === code}
                  title={code === "en" ? "English" : "Français"}
                  className={`flex h-8 items-center rounded-full px-2.5 text-[11px] font-semibold tracking-wide transition-colors sm:px-3 ${
                    language === code
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
            <ThemeToggle
              label={t.themeToggle}
              className="size-9 rounded-full border border-border bg-card/80 text-muted-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.7)] hover:bg-secondary/60 dark:shadow-none"
            />
          </div>
        </header>

        <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-5 py-12 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-20">
          <section className="min-w-0 animate-rise">
            <p className="inline-flex items-center gap-2.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-accent-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] dark:shadow-none">
              <span className="size-1.5 rounded-full bg-accent ring-4 ring-accent/15" />
              {t.eyebrow}
            </p>
            <h1 className="display-title mt-5 text-balance text-[2.75rem] leading-[0.98] text-brand-forest sm:text-6xl lg:text-[4.25rem]">
              {t.titleLead} <span className="italic text-accent-ink">{t.titleAccent}</span>
            </h1>
            <p className="mt-5 max-w-[34rem] text-[17px] leading-[1.65] text-foreground/75">
              {t.intro}
            </p>
            <ul className="mt-7 space-y-3">
              {t.welcomePoints.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2.5 text-[15px] leading-relaxed text-foreground/90"
                >
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <Check className="size-3" aria-hidden="true" />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Button size="lg" variant="accent" onClick={auth.signIn}>
                {t.signIn}
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
            <p className="mt-5 text-[12.5px] text-foreground/65">{t.welcomeTrust}</p>
          </section>

          <section className="scene-3d relative min-w-0 animate-rise" aria-hidden="true">
            <div className="absolute -inset-8 rounded-[3rem] bg-[radial-gradient(60%_60%_at_25%_15%,rgb(107_143_122/0.24),transparent_70%)] blur-2xl dark:opacity-50" />
            <div className="animate-tilt relative">
              <div className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-[linear-gradient(165deg,#fffdf9_0%,#faf6ec_52%,#f3ede0_100%)] p-5 shadow-float ring-1 ring-primary/[0.04] dark:border-white/10 dark:bg-[linear-gradient(165deg,#16281f_0%,#122019_52%,#101b16_100%)]">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px hairline-sage" />
                <div className="flex items-center justify-between border-b border-border/60 pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-9 place-items-center rounded-xl bg-[linear-gradient(180deg,#2a5b45,#1e4534)] text-xs font-bold text-primary-foreground on-forest shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_4px_12px_-8px_rgb(23_61_50/0.8)]">
                      G
                    </span>
                    <div>
                      <p className="text-xs font-semibold tracking-[-0.01em]">Grace Fashion</p>
                      <p className="text-[10px] text-muted-foreground">kamerbiz.cm/grace-fashion</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success/20 bg-success/[0.08] px-2.5 py-1 text-[10px] font-semibold text-success shadow-[inset_0_1px_0_rgb(255_255_255/0.5)] dark:shadow-none">
                    <span className="relative flex size-1.5">
                      <span className="absolute inline-flex size-full animate-pulse-soft rounded-full bg-success/60" />
                      <span className="relative inline-flex size-1.5 rounded-full bg-success" />
                    </span>
                    Live
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 py-4">
                  {[
                    {
                      label: "New orders",
                      value: "12",
                      dot: "bg-primary",
                      tone: "from-secondary/80",
                    },
                    {
                      label: "To verify",
                      value: "4",
                      dot: "bg-accent",
                      tone: "from-accent/[0.16]",
                    },
                    {
                      label: "30-day sales",
                      value: "284 500",
                      dot: "bg-success",
                      tone: "from-success/[0.12]",
                    },
                    {
                      label: "Pickup orders",
                      value: "7",
                      dot: "bg-primary",
                      tone: "from-secondary/80",
                    },
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className={`rounded-xl border border-border/50 bg-gradient-to-br ${metric.tone} to-card p-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.7)] dark:shadow-none`}
                    >
                      <p className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
                        <span className={`size-1.5 rounded-full ${metric.dot}`} />
                        {metric.label}
                      </p>
                      <p className="mt-1 text-lg font-bold tracking-tight text-foreground tabular-nums">
                        {metric.value}
                        {metric.label === "30-day sales" && (
                          <span className="ml-1 text-[9px] font-semibold text-muted-foreground">
                            FCFA
                          </span>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-border/60 bg-card/70 p-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.8)] dark:shadow-none">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      Last 30 days
                    </p>
                    <span className="text-[10px] font-semibold text-muted-foreground">May</span>
                  </div>
                  <div className="flex h-14 items-end gap-1.5">
                    {[38, 52, 44, 68, 58, 82, 74, 96, 88, 100, 92, 100].map((height, index) => (
                      <span
                        key={index}
                        className="flex-1 rounded-t-[3px] bg-primary/75"
                        style={{ height: `${height * 0.55}px` }}
                      />
                    ))}
                  </div>
                </div>
                <div className="on-forest mt-4 flex items-center justify-between rounded-xl bg-[linear-gradient(120deg,#24523d,#1e4534_60%,#193b2c)] px-4 py-3 text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_10px_24px_-18px_rgb(16_47_40/0.9)] ring-1 ring-white/10">
                  <div>
                    <p className="text-[10px] text-primary-foreground/75">Order KB-2401</p>
                    <p className="text-sm font-semibold">Blue jeans × 2</p>
                  </div>
                  <span className="rounded-full bg-[#dcebdd] px-2.5 py-1 text-[10px] font-bold text-[#24523d] shadow-[inset_0_1px_0_rgb(255_255_255/0.5)]">
                    Verified
                  </span>
                </div>
              </div>

              <div className="absolute -bottom-6 -left-5 hidden items-center gap-2.5 rounded-2xl border border-white/70 bg-card/95 px-3.5 py-2.5 shadow-lifted backdrop-blur dark:border-white/10 sm:flex">
                <span className="grid size-8 place-items-center rounded-full bg-success/12 text-success ring-1 ring-inset ring-success/15">
                  <Check className="size-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-[10px] text-muted-foreground">Payment verified</span>
                  <span className="block text-xs font-bold tabular-nums">18 500 FCFA</span>
                </span>
              </div>
            </div>
          </section>
        </main>

        <footer className="on-forest bg-[linear-gradient(120deg,#24523d_0%,#1e4534_55%,#193b2c_100%)] text-primary-foreground">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <a href="/" aria-label="KamerBiz home" className="inline-block rounded-lg">
                <Logo inverted compact />
              </a>
              <span className="hidden h-4 w-px bg-white/20 sm:block" aria-hidden="true" />
              <span className="text-[12.5px] font-medium text-primary-foreground/90">
                {t.footerTagline}
              </span>
            </div>
            <span className="text-[12px] text-primary-foreground/80">
              © {new Date().getFullYear()} KamerBiz
            </span>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[280px] lg:block">{sidebar}</aside>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent showClose={false} className="max-w-[300px] border-0 bg-primary p-0">
          <DialogTitle className="sr-only">{t.menu}</DialogTitle>
          <DialogDescription className="sr-only">{t.businesses}</DialogDescription>
          {sidebar}
        </DialogContent>
      </Dialog>

      <div className="lg:pl-[280px]">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border/60 bg-background/75 px-4 py-3 shadow-[0_1px_0_rgb(255_255_255/0.6),0_10px_28px_-28px_rgb(23_61_50/0.8)] backdrop-blur-xl saturate-150 dark:shadow-none lg:hidden">
          <Logo compact />
          <div className="flex items-center gap-2">
            <ThemeToggle label={t.themeToggle} />
            {selected && (
              <a
                href={`/store/${selected.slug}`}
                target="_blank"
                rel="noreferrer"
                className="grid size-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground"
                aria-label={t.viewStore}
              >
                <Store className="size-4" aria-hidden="true" />
              </a>
            )}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setMenuOpen(true)}
              aria-label={t.menu}
            >
              <Menu className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-7 sm:py-9 lg:px-10">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
              <a href="/" className="font-semibold text-primary hover:underline">
                KamerBiz
              </a>
              {selected && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="truncate font-medium text-foreground/70">{selected.name}</span>
                  <Badge variant="accent" className="ml-1">
                    {roleLabel}
                  </Badge>
                </>
              )}
            </div>
            {selected && activeSection !== "profile" && (
              <Button variant="secondary" size="sm" onClick={() => navigate("profile")}>
                <Settings2 className="size-3.5" aria-hidden="true" />
                {t.profile}
              </Button>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/8 px-4 py-3 text-sm text-destructive shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]"
            >
              {error}
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="mb-5 rounded-xl border border-success/25 bg-success/8 px-4 py-3 text-sm text-success shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]"
            >
              {notice}
            </div>
          )}

          {loadingBusinesses ? (
            <div className="grid gap-3 sm:grid-cols-3">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-32 animate-pulse rounded-2xl bg-secondary/60" />
              ))}
              <p className="sr-only">{t.loading}</p>
            </div>
          ) : !selected ? (
            <Card className="mx-auto max-w-xl px-8 py-14 text-center">
              <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent/20 text-primary">
                <Store className="size-6" aria-hidden="true" />
              </div>
              <h1 className="mt-5 text-2xl font-bold tracking-tight">{t.createTitle}</h1>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                {t.empty}
              </p>
              <Button className="mt-6" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" aria-hidden="true" />
                {t.newBusiness}
              </Button>
            </Card>
          ) : (
            <>
              {activeSection === "overview" && (
                <DashboardPage
                  key={selected.id}
                  businessId={selected.id}
                  language={language}
                  onNavigate={setActiveSection}
                />
              )}
              {activeSection === "payments" && (
                <PaymentsPage
                  key={selected.id}
                  businessId={selected.id}
                  language={language}
                  role={selected.role}
                />
              )}
              {activeSection === "orders" && (
                <OrdersPage key={selected.id} businessId={selected.id} language={language} />
              )}
              {activeSection === "products" && (
                <ProductPage
                  key={selected.id}
                  businessId={selected.id}
                  role={selected.role}
                  language={language}
                />
              )}
              {activeSection === "profile" && (
                <section className="animate-fade">
                  <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="eyebrow">{t.profile}</p>
                      <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                        {selected.name}
                      </h1>
                      <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
                        {t.profileHelp}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="accent">{roleLabel}</Badge>
                      <a
                        href={`/store/${selected.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary underline decoration-accent decoration-2 underline-offset-4"
                      >
                        {t.viewStore}
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </header>

                  <Card>
                    <CardContent className="p-5 sm:p-7">
                      <form onSubmit={saveProfile} className="space-y-6">
                        <fieldset
                          disabled={selected.role === "STAFF"}
                          className="grid gap-5 sm:grid-cols-2"
                        >
                          <Label className="sm:col-span-2" htmlFor="profile-name">
                            {t.businessName}
                            <Input
                              id="profile-name"
                              required
                              maxLength={255}
                              value={profile.name}
                              onChange={(event) => updateField("name", event.target.value)}
                            />
                          </Label>
                          <Label htmlFor="profile-slug">
                            {t.slug}
                            <Input
                              id="profile-slug"
                              maxLength={100}
                              value={profile.slug}
                              onChange={(event) => updateField("slug", event.target.value)}
                            />
                          </Label>
                          <div className="sm:col-span-2">
                            <ProfileLogoUpload
                              businessId={selected.id}
                              language={language}
                              value={profile.logoUrl}
                              onChange={(url) => updateField("logoUrl", url)}
                            />
                          </div>
                          <Label className="sm:col-span-2" htmlFor="profile-description">
                            {t.description}
                            <Textarea
                              id="profile-description"
                              rows={3}
                              maxLength={2000}
                              value={profile.description}
                              onChange={(event) => updateField("description", event.target.value)}
                            />
                          </Label>
                          <Label htmlFor="profile-phone">
                            {t.phone}
                            <Input
                              id="profile-phone"
                              maxLength={32}
                              value={profile.phone}
                              onChange={(event) => updateField("phone", event.target.value)}
                            />
                          </Label>
                          <Label htmlFor="profile-whatsapp">
                            {t.whatsapp}
                            <Input
                              id="profile-whatsapp"
                              maxLength={32}
                              value={profile.whatsapp}
                              onChange={(event) => updateField("whatsapp", event.target.value)}
                            />
                          </Label>
                          <Label className="sm:col-span-2" htmlFor="profile-email">
                            {t.email}
                            <Input
                              id="profile-email"
                              type="email"
                              maxLength={320}
                              value={profile.email}
                              onChange={(event) => updateField("email", event.target.value)}
                            />
                          </Label>
                          <Label className="sm:col-span-2" htmlFor="profile-address">
                            {t.address}
                            <Input
                              id="profile-address"
                              maxLength={500}
                              value={profile.address}
                              onChange={(event) => updateField("address", event.target.value)}
                            />
                          </Label>
                          <Label htmlFor="profile-city">
                            {t.city}
                            <Input
                              id="profile-city"
                              maxLength={120}
                              value={profile.city}
                              onChange={(event) => updateField("city", event.target.value)}
                            />
                          </Label>
                          <Label htmlFor="profile-region">
                            {t.region}
                            <Input
                              id="profile-region"
                              maxLength={120}
                              value={profile.region}
                              onChange={(event) => updateField("region", event.target.value)}
                            />
                          </Label>
                          <Label htmlFor="profile-delivery-fee">
                            {t.deliveryFee}
                            <Input
                              id="profile-delivery-fee"
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={999999999999}
                              step={1}
                              required
                              value={profile.deliveryFee}
                              onChange={(event) => updateField("deliveryFee", event.target.value)}
                            />
                          </Label>
                          <Label htmlFor="profile-country">
                            {t.country}
                            <Input
                              id="profile-country"
                              maxLength={80}
                              value={profile.country}
                              onChange={(event) => updateField("country", event.target.value)}
                            />
                          </Label>
                        </fieldset>
                        <div className="flex items-center justify-end border-t border-border/70 pt-5">
                          <Button type="submit" disabled={busy || selected.role === "STAFF"}>
                            {busy ? t.saving : t.save}
                          </Button>
                        </div>
                      </form>
                    </CardContent>
                  </Card>
                </section>
              )}
            </>
          )}
        </main>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <div className="mb-2 grid size-11 place-items-center rounded-xl bg-accent/20 text-primary">
              <ShoppingBag className="size-5" aria-hidden="true" />
            </div>
            <DialogTitle>{t.createTitle}</DialogTitle>
            <DialogDescription>{t.createHelp}</DialogDescription>
          </DialogHeader>
          <form onSubmit={createBusiness} className="space-y-4">
            <Label htmlFor="new-business-name">
              {t.businessName}
              <Input
                id="new-business-name"
                autoFocus
                required
                maxLength={255}
                placeholder={t.businessPlaceholder}
                value={newBusinessName}
                onChange={(event) => setNewBusinessName(event.target.value)}
              />
            </Label>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? t.saving : t.create}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
