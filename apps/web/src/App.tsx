import WhatsApp from "./dashboard/WhatsApp";
import Customers from "./dashboard/Customers";
import Team, { JoinTeam } from "./dashboard/Team";
import { lazy, useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Bell,
  Check,
  MessageCircle,
  ShieldCheck,
  Users,
  ArrowUpRight,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  Package,
  Plus,
  Settings2,
  ShoppingBag,
  Store,
  Truck,
  Wallet,
} from "lucide-react";
import { KeycloakProvider, useAuth } from "./auth/KeycloakProvider";
import { useLanguage } from "./lib/language";
import { useApi } from "./auth/api";
import WorkspaceSidebar from "./components/workspace/WorkspaceSidebar";
import { BrandMark, Logo } from "./components/brand/logo";
import { ThemeToggle } from "./components/theme-toggle";
import { ShopVerification } from "./account/Verification";
import AccountSettings from "./account/AccountSettings";
import LandingContent from "./landing/LandingContent";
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
import { useResource } from "./network/data";
const AgentPage = lazy(() => import("./network/AgentPage"));
const VendorCommissions = lazy(() => import("./network/VendorCommissions"));
const Administration = lazy(() =>
  import("./account/AccountPages").then((m) => ({ default: m.Administration })),
);
const Notifications = lazy(() =>
  import("./account/AccountPages").then((m) => ({ default: m.Notifications })),
);
const ProductPage = lazy(() => import("./catalog/ProductPage"));
import SalesSummary from "./dashboard/SalesSummary";
import SetupChecklist from "./dashboard/SetupChecklist";
import WeeklySummary from "./dashboard/WeeklySummary";
import DashboardPage from "./dashboard/DashboardPage";
import OrdersPage from "./orders/OrdersPage";
const PaymentsPage = lazy(() => import("./orders/PaymentsPage"));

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
  canExport: boolean;
  canRefund: boolean;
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

type Section =
  | "whatsapp"
  | "customers"
  | "team"
  | "overview"
  | "settings"
  | "profile"
  | "products"
  | "orders"
  | "payments"
  | "agent"
  | "commissions"
  | "admin"
  | "notifications";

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
    agentTitle: "Earn as a sales agent",
    agentIntro:
      "Choose products, share a personal link and earn commission when the vendor completes a qualifying sale.",
    agentWorkspace: "Sales agent workspace",
    registerBusiness: "Register a business",
    registerAgent: "Register as a sales agent",
    account: "Manage account",
    deletion: "Request account deletion",
    confirmDeletion:
      "Request deletion of this account? Your access will be locked while the request is reviewed.",
    notifications: "Notifications",
    admin: "Administration",
    commissions: "Agent commissions",
    authError: "Could not connect to sign-in. Reload the page to try again.",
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
    manage: "Manage",
    channels: "Sales channels",
    collapseSidebar: "Collapse sidebar",
    expandSidebar: "Expand sidebar",
    openNotifications: "Open notifications",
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
    agentTitle: "Devenez agent commercial",
    agentIntro:
      "Choisissez des produits, partagez un lien personnel et gagnez une commission lorsque le vendeur finalise une vente admissible.",
    agentWorkspace: "Espace agent commercial",
    registerBusiness: "Inscrire une entreprise",
    registerAgent: "S’inscrire comme agent commercial",
    account: "Gérer le compte",
    deletion: "Demander la suppression du compte",
    confirmDeletion:
      "Demander la suppression de ce compte ? Votre accès sera bloqué pendant le traitement de la demande.",
    notifications: "Notifications",
    admin: "Administration",
    commissions: "Commissions des agents",
    authError: "Connexion au service d’identité impossible. Actualisez la page pour réessayer.",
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
    manage: "Gestion",
    channels: "Canaux de vente",
    collapseSidebar: "Réduire la navigation",
    expandSidebar: "Développer la navigation",
    openNotifications: "Ouvrir les notifications",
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
  return (
    <KeycloakProvider>
      {window.location.pathname === "/join-team" ? <JoinTeam /> : <BusinessWorkspace />}
    </KeycloakProvider>
  );
}

const vendorSections: Section[] = [
  "whatsapp",
  "customers",
  "team",
  "overview",
  "products",
  "orders",
  "payments",
  "commissions",
  "profile",
  "settings",
  "notifications",
  "admin",
];

function readWorkspaceLocation() {
  const url = new URL(window.location.href);
  const [, workspace, slug] = url.pathname.split("/");
  const agent = workspace === "agent";
  const section = agent
    ? slug === "settings"
      ? "settings"
      : slug === "notifications"
        ? "notifications"
        : "agent"
    : vendorSections.includes(slug as Section)
      ? (slug as Section)
      : "overview";
  return {
    agent,
    section: section as Section,
    business: url.searchParams.get("business"),
    product: url.searchParams.get("product"),
    focus: url.searchParams.get("focus"),
    payout: url.searchParams.get("ledger") === "payouts",
  };
}

function BusinessWorkspace() {
  const auth = useAuth();
  const apiFetch = useApi();
  const [language, setLanguage] = useLanguage();
  const changeLanguage = useCallback((next: Language) => {
    updateWithViewTransition(() => setLanguage(next));
  }, []);
  const t = translations[language];
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selected, setSelected] = useState<Business | null>(null);
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [newBusinessName, setNewBusinessName] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingBusinesses, setLoadingBusinesses] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [location, setLocation] = useState(readWorkspaceLocation);
  const account = useResource<{ platformAdmin: boolean; agent: boolean }>(
    auth.authenticated ? "/account" : null,
  );
  const agentScope =
    location.agent ||
    Boolean(account?.value?.agent && !loadingBusinesses && businesses.length === 0);
  const activeSection =
    agentScope && location.section !== "notifications" && location.section !== "settings"
      ? "agent"
      : location.section;
  const [countRevision, setCountRevision] = useState(0);
  const refreshCounts = useCallback(() => setCountRevision((revision) => revision + 1), []);
  const unread = useResource<{ count: number }>(
    auth.authenticated ? "/account/notifications/unread" : null,
    countRevision,
    true,
  );
  const pending = useResource<{ count: number }>(
    auth.authenticated && !agentScope && selected
      ? "/businesses/" + selected.id + "/payments/pending-count"
      : null,
    countRevision,
    true,
  );

  useEffect(() => {
    const synchronize = () => setLocation(readWorkspaceLocation());
    window.addEventListener("popstate", synchronize);
    return () => window.removeEventListener("popstate", synchronize);
  }, []);

  useEffect(() => {
    if (!auth.authenticated) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) refreshCounts();
    }, 30_000);
    window.addEventListener("focus", refreshCounts);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshCounts);
    };
  }, [auth.authenticated, refreshCounts]);

  const globalSection =
    activeSection === "agent" ||
    activeSection === "admin" ||
    activeSection === "notifications" ||
    activeSection === "settings";
  const [createOpen, setCreateOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("kamerbiz-sidebar-collapsed") === "true";
    } catch {
      return false;
    }
  });
  function toggleSidebar() {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    try {
      localStorage.setItem("kamerbiz-sidebar-collapsed", String(next));
    } catch {
      /* Layout remains usable without storage. */
    }
  }

  const loadBusinesses = useCallback(async () => {
    setLoadingBusinesses(true);
    setError("");
    try {
      const response = await apiFetch("/api/v1/businesses");
      const result = await responseData<Business[]>(response, t);
      setBusinesses(result);
      setSelected(
        (current) =>
          result.find((item) => item.id === readWorkspaceLocation().business) ??
          result.find((item) => item.id === current?.id) ??
          result[0] ??
          null,
      );
    } catch {
      setError(t.error);
    } finally {
      setLoadingBusinesses(false);
    }
  }, [apiFetch, t.error]);

  useEffect(() => {
    if (auth.authenticated && (!location.agent || account?.value?.agent)) void loadBusinesses();
  }, [auth.authenticated, location.agent, account?.value?.agent, loadBusinesses]);

  useEffect(() => {
    if (location.business) {
      const requested = businesses.find((item) => item.id === location.business);
      if (requested) setSelected(requested);
    }
  }, [businesses, location.business]);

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
      navigate("overview", created.id);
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

  function navigate(section: Section, businessId = selected?.id, product?: string, focus?: string) {
    const path = agentScope
      ? section === "settings"
        ? "/agent/settings"
        : section === "notifications"
          ? "/agent/notifications"
          : "/agent"
      : "/workspace/" + section;
    const search = new URLSearchParams();
    if (businessId && !agentScope) search.set("business", businessId);
    if (product) search.set("product", product);
    if (focus) search.set("focus", focus);
    const next = path + (search.size ? "?" + search : "");
    if (next !== window.location.pathname + window.location.search)
      window.history.pushState(null, "", next);
    setLocation(readWorkspaceLocation());
    setMenuOpen(false);
    refreshCounts();
  }

  const businessNav: Array<{ id: Section; label: string; icon: typeof LayoutDashboard }> = [
    { id: "overview", label: t.overview, icon: LayoutDashboard },
    { id: "products", label: t.products, icon: Package },
    { id: "orders", label: t.orders, icon: Truck },
    { id: "payments", label: t.payments, icon: Wallet },
    ...(selected?.role === "OWNER"
      ? [{ id: "whatsapp" as const, label: "WhatsApp", icon: MessageCircle }]
      : []),
    ...(selected?.role === "OWNER"
      ? [
          {
            id: "customers" as const,
            label: language === "fr" ? "Clients" : "Customers",
            icon: Users,
          },
        ]
      : []),
    ...(selected?.role === "OWNER"
      ? [{ id: "team" as const, label: language === "fr" ? "Équipe" : "Team", icon: Users }]
      : []),
    ...(selected?.role === "OWNER"
      ? [{ id: "commissions" as const, label: t.commissions, icon: Wallet }]
      : []),
    { id: "profile", label: t.profile, icon: Settings2 },
    { id: "notifications", label: t.notifications, icon: Bell },
    ...(account?.value?.platformAdmin
      ? [{ id: "admin" as const, label: t.admin, icon: ShieldCheck }]
      : []),
  ];

  const navItems = agentScope
    ? ([
        { id: "agent", label: t.agentWorkspace, icon: Users },
        { id: "notifications", label: t.notifications, icon: Bell },
      ] as const)
    : businessNav;
  const counts: Partial<Record<Section, number>> = {
    payments: pending?.value?.count,
    notifications: unread?.value?.count,
  };

  const roleLabel = selected ? t[selected.role.toLowerCase() as "owner" | "manager" | "staff"] : "";

  const navGroups = agentScope
    ? [{ label: t.workspace, items: [...navItems] }]
    : [
        {
          label: t.workspace,
          items: navItems.filter((item) =>
            ["overview", "products", "orders", "payments"].includes(item.id),
          ),
        },
        {
          label: t.channels,
          items: navItems.filter((item) => ["whatsapp", "commissions"].includes(item.id)),
        },
        {
          label: t.manage,
          items: navItems.filter((item) =>
            ["customers", "team", "profile", "notifications", "admin"].includes(item.id),
          ),
        },
      ];
  const sectionLabel =
    activeSection === "settings"
      ? language === "fr"
        ? "Paramètres"
        : "Settings"
      : (navItems.find((item) => item.id === activeSection)?.label ?? t.workspace);
  const sidebar = (mobile = false) => (
    <WorkspaceSidebar
      language={language}
      collapsed={!mobile && sidebarCollapsed}
      mobile={mobile}
      groups={navGroups}
      active={activeSection}
      counts={counts}
      businesses={businesses}
      selected={selected}
      agent={agentScope}
      name={auth.displayName ?? undefined}
      role={roleLabel}
      onNavigate={navigate}
      onSelectBusiness={(id) => {
        const business = businesses.find((item) => item.id === id);
        if (business) {
          setSelected(business);
          navigate("overview", business.id);
          setNotice("");
        }
      }}
      onAddBusiness={() => {
        setCreateOpen(true);
        setMenuOpen(false);
      }}
      onClose={() => setMenuOpen(false)}
      onSignOut={auth.signOut}
      onSettings={() => navigate("settings")}
    />
  );

  if (auth.loading || (auth.authenticated && !account)) {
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
      <div className="landing-surface flex min-h-svh flex-col">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Logo compact className="sm:hidden" />
          <Logo className="hidden sm:inline-flex" />
          <nav
            aria-label={language === "fr" ? "Navigation de la page" : "Page navigation"}
            className="hidden items-center gap-6 text-sm text-muted-foreground lg:flex"
          >
            <a
              className="rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              href="#features"
            >
              {language === "fr" ? "Fonctionnalités" : "Features"}
            </a>
            <a
              className="rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              href="#how-it-works"
            >
              {language === "fr" ? "Comment ça marche" : "How it works"}
            </a>
            <a
              className="rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              href="#questions"
            >
              Questions
            </a>
          </nav>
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

        <main className="flex-1">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-12 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-20">
            <section className="min-w-0 animate-rise">
              <p className="inline-flex items-center gap-2.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-accent-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] dark:shadow-none">
                <span className="size-1.5 rounded-full bg-accent ring-4 ring-accent/15" />
                {t.eyebrow}
              </p>
              <h1 className="display-title mt-5 text-balance text-[2.75rem] leading-[0.98] text-brand-forest sm:text-6xl lg:text-[4.25rem]">
                {location.agent ? (
                  t.agentTitle
                ) : (
                  <>
                    {t.titleLead} <span className="italic text-accent-ink">{t.titleAccent}</span>
                  </>
                )}
              </h1>
              <p className="mt-5 max-w-[34rem] text-[17px] leading-[1.65] text-foreground/75">
                {location.agent ? t.agentIntro : t.intro}
              </p>
              <ul className="mt-7 space-y-3">
                {!location.agent &&
                  t.welcomePoints.map((point) => (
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
                <Button size="lg" variant="accent" onClick={() => auth.signIn(language)}>
                  {t.signIn}
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Button>
                {!location.agent && (
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => auth.register(language, "/workspace/overview")}
                  >
                    {t.registerBusiness}
                  </Button>
                )}
                {location.agent && (
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => auth.register(language, "/agent")}
                  >
                    {t.registerAgent}
                  </Button>
                )}
              </div>
              {auth.error && (
                <p role="alert" className="mt-3 text-destructive">
                  {t.authError}
                </p>
              )}
              <p className="mt-5 text-[12.5px] text-foreground/65">{t.welcomeTrust}</p>
            </section>

            <section className="on-forest rounded-3xl bg-brand-forest-deep p-8 text-primary-foreground sm:p-12">
              <ShoppingBag className="mb-6 size-10 text-accent" aria-hidden="true" />
              <h2 className="display-title text-4xl">
                {location.agent
                  ? language === "fr"
                    ? "Vous gérez une entreprise ?"
                    : "Running a business?"
                  : t.agentTitle}
              </h2>
              <p className="my-5 max-w-md text-base leading-relaxed">
                {location.agent ? t.intro : t.agentIntro}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                {!location.agent && (
                  <Button
                    variant="accent"
                    className="h-auto min-h-11 max-w-full whitespace-normal py-2.5 text-left"
                    onClick={() => auth.register(language, "/agent")}
                  >
                    {t.registerAgent}
                    <ArrowUpRight aria-hidden="true" />
                  </Button>
                )}
                <a
                  href={location.agent ? "/" : "/agent"}
                  className="inline-flex shrink-0 whitespace-nowrap text-sm underline underline-offset-4"
                >
                  {location.agent ? t.registerBusiness : t.agentWorkspace}
                </a>
              </div>
            </section>
          </div>
          <LandingContent language={language} agent={location.agent} register={auth.register} />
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
    <div className="workspace min-h-screen" data-sidebar-collapsed={sidebarCollapsed}>
      <a href="#workspace-main" className="workspace-skip-link">
        {language === "fr" ? "Aller au contenu" : "Skip to content"}
      </a>
      <aside className="workspace-rail fixed inset-y-0 left-0 z-30 hidden lg:block">
        {sidebar()}
      </aside>
      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent
          showClose={false}
          className="workspace-drawer left-0 top-0 flex h-dvh max-h-none w-[min(300px,90vw)] max-w-none translate-x-0 translate-y-0 overflow-hidden rounded-none border-0 p-0"
        >
          <DialogTitle className="sr-only">{t.menu}</DialogTitle>
          <DialogDescription className="sr-only">{t.businesses}</DialogDescription>
          {sidebar(true)}
        </DialogContent>
      </Dialog>
      <div className="workspace-body min-w-0">
        <header className="workspace-topbar sticky top-0 z-20 flex h-16 min-w-0 items-center justify-between gap-3 border-b px-4 sm:px-6 lg:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              className="hidden shrink-0 lg:inline-flex"
              aria-label={sidebarCollapsed ? t.expandSidebar : t.collapseSidebar}
              aria-expanded={!sidebarCollapsed}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="size-[18px]" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-[18px]" aria-hidden="true" />
              )}
            </Button>
            <BrandMark className="h-7 sm:hidden" />
            <Logo compact className="hidden sm:inline-flex lg:hidden" />
            <div className="hidden min-w-0 items-center gap-2 text-xs lg:flex">
              <span className="max-w-48 truncate text-muted-foreground">
                {selected && !globalSection ? selected.name : "KamerBiz"}
              </span>
              <ChevronRight
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="truncate font-medium">{sectionLabel}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div
              role="group"
              aria-label={t.language}
              className="flex items-center rounded-lg border bg-card p-0.5"
            >
              {(["en", "fr"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => changeLanguage(value)}
                  aria-pressed={language === value}
                  title={value === "en" ? "English" : "Français"}
                  className={`min-h-8 rounded-md px-2 text-[11px] font-semibold ${language === value ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {value.toUpperCase()}
                </button>
              ))}
            </div>
            <ThemeToggle label={t.themeToggle} />
            <Button
              variant="ghost"
              size="icon"
              className="relative hidden sm:inline-flex"
              aria-label={t.openNotifications}
              onClick={() => navigate("notifications")}
            >
              <Bell className="size-[18px]" aria-hidden="true" />
              {(counts.notifications ?? 0) > 0 && (
                <span
                  className="absolute right-2 top-2 size-1.5 rounded-full bg-accent"
                  aria-hidden="true"
                />
              )}
            </Button>
            {selected && !agentScope && (
              <a
                href={`/store/${selected.slug}`}
                target="_blank"
                rel="noreferrer"
                className="hidden min-h-9 items-center gap-2 rounded-lg border bg-card px-3 text-xs font-medium sm:inline-flex"
                aria-label={t.viewStore}
              >
                <Store className="size-3.5" aria-hidden="true" />
                {t.viewStore}
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </a>
            )}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setMenuOpen(true)}
              aria-label={
                t.menu +
                ((counts.notifications ?? 0) > 0
                  ? " · " + t.notifications + " " + counts.notifications
                  : "")
              }
              className="relative lg:hidden"
            >
              {(counts.notifications ?? 0) > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 size-2 rounded-full bg-primary"
                />
              )}
              <Menu className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </header>
        <main
          id="workspace-main"
          tabIndex={-1}
          className="workspace-content min-w-0 px-4 py-5 outline-none sm:px-6 sm:py-6 lg:px-7"
        >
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

          {activeSection === "settings" ? (
            <AccountSettings language={language} />
          ) : activeSection === "agent" ? (
            <AgentPage language={language} focus={location.focus} payout={location.payout} />
          ) : activeSection === "notifications" ? (
            <Notifications language={language} onChanged={refreshCounts} />
          ) : activeSection === "admin" && account?.value?.platformAdmin ? (
            <Administration language={language} />
          ) : loadingBusinesses ? (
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
                <div className="space-y-5">
                  <DashboardPage
                    key={selected.id}
                    businessId={selected.id}
                    language={language}
                    onNavigate={navigate}
                  />
                  {selected.role === "OWNER" && (
                    <SetupChecklist
                      key={selected.id}
                      businessId={selected.id}
                      slug={selected.slug}
                      language={language}
                      onNavigate={navigate}
                    />
                  )}
                  {selected.role === "OWNER" && (
                    <WeeklySummary key={selected.id} businessId={selected.id} language={language} />
                  )}
                  <SalesSummary
                    canExport={selected.canExport}
                    businessId={selected.id}
                    language={language}
                  />
                </div>
              )}
              {activeSection === "payments" && (
                <PaymentsPage
                  key={selected.id + ":" + (location.focus ?? "")}
                  businessId={selected.id}
                  language={language}
                  focus={location.focus}
                  role={selected.role}
                  onReviewed={refreshCounts}
                />
              )}
              {activeSection === "orders" && (
                <OrdersPage
                  storeName={selected.name}
                  key={selected.id + ":" + (location.focus ?? "")}
                  businessId={selected.id}
                  language={language}
                  focus={location.focus}
                  canRefund={selected.canRefund}
                  canRecord={selected.role === "OWNER" || selected.role === "MANAGER"}
                  onRecorded={(orderId) => {
                    setNotice(language === "fr" ? "Vente enregistrée." : "Sale recorded.");
                    refreshCounts();
                    navigate("orders", selected.id, undefined, orderId);
                  }}
                />
              )}
              {activeSection === "whatsapp" && selected.role === "OWNER" && (
                <WhatsApp
                  key={selected.id}
                  businessId={selected.id}
                  shop={selected.name}
                  language={language}
                />
              )}
              {activeSection === "customers" && selected.role === "OWNER" && (
                <Customers
                  key={selected.id}
                  businessId={selected.id}
                  shop={selected.name}
                  language={language}
                />
              )}
              {activeSection === "team" && selected.role === "OWNER" && (
                <Team key={selected.id} businessId={selected.id} language={language} />
              )}
              {activeSection === "commissions" && selected.role === "OWNER" && (
                <VendorCommissions
                  key={
                    selected.id +
                    ":" +
                    (location.product ?? "") +
                    ":" +
                    (location.focus ?? "") +
                    ":" +
                    location.payout
                  }
                  businessId={selected.id}
                  manage={true}
                  payout={location.payout}
                  initialProductId={location.product ?? ""}
                  language={language}
                  focus={location.focus}
                />
              )}
              {activeSection === "products" && (
                <ProductPage
                  key={selected.id}
                  businessId={selected.id}
                  storeSlug={selected.slug}
                  role={selected.role}
                  language={language}
                  onCommission={
                    selected.role === "OWNER"
                      ? (product) => navigate("commissions", selected.id, product)
                      : undefined
                  }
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

                  {selected.role === "OWNER" && (
                    <ShopVerification
                      key={selected.id}
                      business={selected.id}
                      language={language}
                    />
                  )}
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
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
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
