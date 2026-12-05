import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronRight,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PaymentMark, PaymentMethodCard } from "@/components/ui/payment-method";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { updateWithViewTransition } from "@/lib/view-transition";

type Product = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  price: number;
  stockQuantity: number;
  imageUrl: string | null;
};

type PaymentMethod = { id: string; type: string; recipientName: string; paymentNumber: string };

type Store = {
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  city: string | null;
  region: string | null;
  phone: string | null;
  whatsapp: string | null;
  products: Product[];
};

type Sort = "default" | "price-asc" | "price-desc" | "name";

const words = {
  en: {
    loading: "Opening store...",
    tagline: "Shop local. Grow together.",
    sell: "Sell on KamerBiz",
    browse: "Browse products",
    call: "Call the store",
    whatsapp: "WhatsApp",
    catalogue: "The catalogue",
    catalogueTitle: "Our products",
    search: "Search this store",
    all: "All products",
    categories: "Shop by category",
    sort: "Sort by",
    sortDefault: "Default order",
    sortPriceAsc: "Price: low to high",
    sortPriceDesc: "Price: high to low",
    sortName: "Name A–Z",
    products: "products",
    product: "product",
    empty: "No products match your search",
    emptyHelp: "Try another category or clear your search.",
    clear: "Clear search",
    inStock: "In stock",
    lowStock: "Low stock",
    soldOut: "Sold out",
    stockLeft: "left",
    add: "Add",
    addLong: "Add to cart",
    view: "View product",
    back: "Back to store",
    unavailable: "This product is not available",
    unavailableHelp: "It may have been removed. Browse the rest of the store.",
    quantity: "Quantity",
    details: "Product details",
    noDescription: "The store has not added a description for this product yet.",
    contactStore: "Questions before you order?",
    contactHelp: "Message the store directly. They will help with sizing, delivery or pickup.",
    moreFrom: "More from this store",
    howTitle: "How ordering works",
    howOne: "Pick your products and place the order.",
    howTwo: "The store confirms your order and the delivery or pickup.",
    howThree: "Send the payment to the store and upload the receipt.",
    payTitle: "Payment",
    payHelp: "You pay the store directly. They confirm the transfer before preparing your order.",
    visit: "Visit the store",
    footerHelp: "Order directly from independent Cameroonian businesses.",
    checkout: "Checkout",
    basket: "Basket",
    name: "Your name",
    phone: "Phone number",
    method: "Delivery or pickup",
    delivery: "Delivery",
    pickup: "Pickup",
    fulfilment: "Fulfilment",
    address: "Delivery address",
    place: "Place order",
    placing: "Placing order…",
    success: "Your order has been sent",
    failed: "Something went wrong. Please try again.",
    items: "items",
    item: "item",
    track: "Track your order",
    paymentOptions: "Payment options",
    orderTotal: "Order total",
    copyNumber: "Copy",
    copiedNumber: "Copied",
    copyNumberDone: "Number copied. Paste it in your Mobile Money app.",
    copyFailed: "Could not copy automatically. Select the number to copy it manually.",
    unknownPaymentMethod: "Other payment method",
    paymentAfterOrder:
      "Place your order, then send the total to the store on Mobile Money. Upload the receipt from your tracking link.",
    noPaymentOptions:
      "The store has not added a Mobile Money number yet. Contact them to arrange payment.",
    successHelp: "Keep this reference. The store will confirm your order and payment.",
    orderSummary: "Order summary",
    subtotal: "Subtotal",
    continueShopping: "Continue shopping",
    decrease: "Decrease quantity",
    increase: "Increase quantity",
    secure: "Your order goes directly to the store",
    themeToggle: "Switch between light and dark mode",
    language: "Language",
    footerTagline: "Stronger businesses. A stronger Cameroon.",
  },
  fr: {
    loading: "Ouverture de la boutique...",
    tagline: "Achetez local. Grandissons ensemble.",
    sell: "Vendre sur KamerBiz",
    browse: "Voir les produits",
    call: "Appeler la boutique",
    whatsapp: "WhatsApp",
    catalogue: "Le catalogue",
    catalogueTitle: "Nos produits",
    search: "Rechercher dans cette boutique",
    all: "Tous les produits",
    categories: "Parcourir par catégorie",
    sort: "Trier par",
    sortDefault: "Ordre par défaut",
    sortPriceAsc: "Prix : croissant",
    sortPriceDesc: "Prix : décroissant",
    sortName: "Nom A–Z",
    products: "produits",
    product: "produit",
    empty: "Aucun produit ne correspond",
    emptyHelp: "Essayez une autre catégorie ou effacez la recherche.",
    clear: "Effacer la recherche",
    inStock: "En stock",
    lowStock: "Stock limité",
    soldOut: "Épuisé",
    stockLeft: "restant",
    add: "Ajouter",
    addLong: "Ajouter au panier",
    view: "Voir le produit",
    back: "Retour à la boutique",
    unavailable: "Ce produit n'est pas disponible",
    unavailableHelp: "Il a peut-être été retiré. Parcourez le reste de la boutique.",
    quantity: "Quantité",
    details: "Détails du produit",
    noDescription: "La boutique n'a pas encore ajouté de description pour ce produit.",
    contactStore: "Une question avant de commander ?",
    contactHelp: "Écrivez directement à la boutique pour la taille, la livraison ou le retrait.",
    moreFrom: "Autres produits de la boutique",
    howTitle: "Comment commander",
    howOne: "Choisissez vos produits et validez la commande.",
    howTwo: "La boutique confirme la commande et la livraison ou le retrait.",
    howThree: "Payez la boutique et envoyez la preuve de paiement.",
    payTitle: "Paiement",
    payHelp:
      "Payez la boutique directement après la commande. C'est la boutique qui confirme le paiement.",
    visit: "Coordonnées de la boutique",
    footerHelp: "Commandez directement auprès d'entreprises camerounaises indépendantes.",
    checkout: "Commander",
    basket: "Panier",
    name: "Votre nom",
    phone: "Téléphone",
    method: "Livraison ou retrait",
    delivery: "Livraison",
    pickup: "Retrait",
    fulfilment: "Remise",
    address: "Adresse de livraison",
    place: "Valider la commande",
    placing: "Envoi en cours…",
    success: "Votre commande a été envoyée",
    failed: "Une erreur est survenue. Veuillez réessayer.",
    items: "articles",
    item: "article",
    track: "Suivre la commande",
    paymentOptions: "Moyens de paiement",
    orderTotal: "Montant total",
    copyNumber: "Copier",
    copiedNumber: "Copié",
    copyNumberDone: "Numéro copié. Collez-le dans votre application Mobile Money.",
    copyFailed: "Copie impossible. Sélectionnez le numéro pour le copier manuellement.",
    unknownPaymentMethod: "Autre moyen de paiement",
    paymentAfterOrder:
      "Passez votre commande, puis envoyez le total à la boutique par Mobile Money. Téléversez le reçu depuis votre lien de suivi.",
    noPaymentOptions:
      "La boutique n'a pas encore ajouté de numéro Mobile Money. Contactez-la pour convenir du paiement.",
    successHelp: "Conservez cette référence. La boutique confirmera votre commande et le paiement.",
    orderSummary: "Récapitulatif",
    subtotal: "Sous-total",
    continueShopping: "Continuer les achats",
    decrease: "Diminuer la quantité",
    increase: "Augmenter la quantité",
    secure: "Votre commande va directement à la boutique",
    themeToggle: "Passer en mode clair ou sombre",
    language: "Langue",
    footerTagline: "Des entreprises plus fortes. Un Cameroun plus fort.",
  },
} as const;

const money = (price: number) =>
  new Intl.NumberFormat("fr-CM").format(price).replace(/[\u202f\u00a0]/g, " ") + " FCFA";

function paymentLabel(type: string, fallback: string) {
  if (type === "MTN_MOMO") return "MTN Mobile Money";
  if (type === "ORANGE_MONEY") return "Orange Money";
  return type || fallback;
}

function stockState(product: Product, t: { soldOut: string; lowStock: string; inStock: string }) {
  if (product.stockQuantity < 1)
    return { label: t.soldOut, tone: "bg-secondary text-muted-foreground" };
  if (product.stockQuantity <= 5)
    return {
      label: t.lowStock,
      tone: "bg-[#fbeed2] text-[#8a5f1e] dark:bg-[#3a3122] dark:text-[#e8c789]",
    };
  return {
    label: t.inStock,
    tone: "bg-[#e3efe4] text-[#2c5f43] dark:bg-[#26382c] dark:text-[#a9d4b6]",
  };
}

export default function StorefrontPage() {
  const pathParts = window.location.pathname.split("/").filter(Boolean);
  const slug = pathParts[1] ?? "";
  const initialProductId = pathParts[2] === "p" ? (pathParts[3] ?? "") : "";
  const [lang, setLang] = useState<"en" | "fr">("en");
  const t = words[lang];
  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkout, setCheckout] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [method, setMethod] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [productId, setProductId] = useState(initialProductId);
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<Sort>("default");
  const [quantity, setQuantity] = useState(1);
  const [copiedMethod, setCopiedMethod] = useState("");
  const [copyFailed, setCopyFailed] = useState(false);

  useEffect(() => {
    fetch(`/api/v1/public/stores/${encodeURIComponent(slug)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<Store>;
      })
      .then(setStore)
      .catch(() => setError("failed"))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    fetch(`/api/v1/public/stores/${encodeURIComponent(slug)}/payment-methods`)
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setPaymentMethods((await response.json()) as PaymentMethod[]);
      })
      .catch(() => setPaymentMethods([]));
  }, [slug]);

  useEffect(() => {
    function syncFromUrl() {
      const parts = window.location.pathname.split("/").filter(Boolean);
      setProductId(parts[2] === "p" ? (parts[3] ?? "") : "");
    }
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  useEffect(() => {
    if (!copiedMethod && !copyFailed) return;
    const timeout = window.setTimeout(() => {
      setCopiedMethod("");
      setCopyFailed(false);
    }, 3000);
    return () => window.clearTimeout(timeout);
  }, [copiedMethod, copyFailed]);

  const products = store?.products ?? [];
  const categories = products.reduce<{ name: string; count: number }[]>((list, product) => {
    const name = product.category?.trim();
    if (!name) return list;
    const existing = list.find((item) => item.name === name);
    if (existing) existing.count += 1;
    else list.push({ name, count: 1 });
    return list;
  }, []);
  const activeProduct = products.find((product) => product.id === productId) ?? null;

  useEffect(() => {
    if (!store) return;
    if (activeProduct) {
      document.title = `${activeProduct.name} · ${store.name} · KamerBiz`;
    } else {
      document.title = `${store.name} · KamerBiz`;
    }
  }, [activeProduct, store]);

  const visibleProducts = products
    .filter((product) => {
      const text = [product.name, product.description ?? "", product.category ?? ""]
        .join(" ")
        .toLowerCase();
      const matchesQuery = text.includes(query.trim().toLowerCase());
      const matchesCategory = category === "all" || product.category === category;
      return matchesQuery && matchesCategory;
    })
    .sort((left, right) => {
      if (sort === "price-asc") return left.price - right.price;
      if (sort === "price-desc") return right.price - left.price;
      if (sort === "name") return left.name.localeCompare(right.name);
      return 0;
    });

  const lines = products.filter((product) => cart[product.id]);
  const total = lines.reduce((sum, product) => sum + product.price * cart[product.id], 0);
  const cartCount = lines.reduce((count, product) => count + cart[product.id], 0);
  const location = store ? [store.city, store.region].filter(Boolean).join(", ") : "";
  const whatsappHref = store?.whatsapp
    ? `https://wa.me/${store.whatsapp.replace(/[^\d]/g, "")}`
    : null;

  function addToCart(product: Product, amount = 1) {
    setCart((current) => ({
      ...current,
      [product.id]: Math.min(product.stockQuantity, (current[product.id] ?? 0) + amount),
    }));
  }

  function openProduct(id: string) {
    setProductId(id);
    setQuantity(1);
    window.history?.pushState?.({}, "", `/store/${slug}/p/${id}`);
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  }

  function closeProduct() {
    setProductId("");
    window.history?.pushState?.({}, "", `/store/${slug}`);
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  }

  function clearFilters() {
    setQuery("");
    setCategory("all");
  }

  async function copyPaymentNumber(number: string) {
    setCopyFailed(false);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(number);
      setCopiedMethod(number);
    } catch {
      setCopiedMethod("");
      setCopyFailed(true);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!store) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/v1/public/stores/${encodeURIComponent(store.slug)}/orders`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerName: name,
            phone,
            fulfilmentMethod: method,
            deliveryAddress: method === "DELIVERY" ? address : null,
            items: lines.map((product) => ({
              productId: product.id,
              quantity: cart[product.id],
            })),
          }),
        },
      );
      if (!response.ok) throw new Error();
      const result = (await response.json()) as {
        reference: string;
        trackingUrl: string;
      };
      setReference(result.reference);
      setTrackingUrl(result.trackingUrl);
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="surface-paper min-h-screen">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          <div className="h-[3.25rem] animate-pulse rounded-full bg-secondary/60" />
          <div className="mt-6 h-56 animate-pulse rounded-[2rem] bg-secondary/70 sm:h-72" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-72 animate-pulse rounded-2xl bg-secondary/60" />
            ))}
          </div>
          <p className="sr-only">{t.loading}</p>
        </div>
      </main>
    );
  }

  if (!store) {
    return (
      <main className="surface-paper grid min-h-screen place-items-center px-6 text-center">
        <div>
          <Logo className="mx-auto" />
          <h1 className="display-title mt-6 text-3xl text-brand-forest">KamerBiz</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t.failed}</p>
          <Button asChild className="mt-6" variant="outline">
            <a href="/">{t.back}</a>
          </Button>
        </div>
      </main>
    );
  }

  const header = (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-[#fffdf9]/92 backdrop-blur-xl dark:bg-card/92">
      <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 sm:gap-5 sm:px-6">
        <a href="/" aria-label="KamerBiz home" className="shrink-0 rounded-lg">
          <Logo compact />
        </a>

        <div className="relative mx-auto hidden w-full max-w-xl md:block">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            className="h-11 rounded-full border-border bg-secondary/45 pl-11 pr-4"
            placeholder={t.search}
            aria-label={t.search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {location && (
            <span className="mr-1 hidden items-center gap-1.5 text-xs font-medium text-muted-foreground lg:inline-flex">
              <MapPin className="size-3.5" aria-hidden="true" />
              {location}
            </span>
          )}
          <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
          <div className="flex items-center gap-1.5">
            <span
              role="group"
              aria-label={t.language}
              className="flex h-10 items-center gap-0.5 rounded-full border border-border bg-card p-0.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.7)] dark:shadow-none"
            >
              {(["en", "fr"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => updateWithViewTransition(() => setLang(code))}
                  aria-pressed={lang === code}
                  title={code === "en" ? "English" : "Français"}
                  className={`flex h-9 items-center rounded-full px-2.5 text-[10px] font-bold tracking-wide transition-colors sm:px-3 sm:text-[11px] ${
                    lang === code
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </span>
            <ThemeToggle label={t.themeToggle} />
          </div>
        </div>

        {lines.length > 0 && !checkout && !reference && (
          <button
            type="button"
            onClick={() => setCheckout(true)}
            className="relative grid size-11 place-items-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <ShoppingBag className="size-4" aria-hidden="true" />
            <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-brand-terracotta px-1 py-0.5 text-[10px] font-bold tabular-nums text-white ring-2 ring-[#fffdf9] dark:ring-card">
              {cartCount}
            </span>
            <span className="sr-only">{t.basket}</span>
          </button>
        )}
      </div>

      <div className="px-4 pb-3 md:hidden">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            className="h-11 rounded-full border-border bg-secondary/45 pl-11 pr-4"
            placeholder={t.search}
            aria-label={t.search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>
    </header>
  );

  if (reference) {
    return (
      <main className="surface-paper flex min-h-screen flex-col">
        {header}
        <section className="mx-auto w-full max-w-xl flex-1 px-4 py-14 text-center sm:px-6 sm:py-20">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-success/12 text-success ring-1 ring-inset ring-success/15">
            <Check className="size-7" aria-hidden="true" />
          </div>
          <p className="eyebrow mt-6">{store.name}</p>
          <h1 className="display-title mt-2 text-4xl text-brand-forest sm:text-5xl">{t.success}</h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {t.successHelp}
          </p>
          <div className="mx-auto mt-7 inline-flex rounded-xl border border-border bg-card px-5 py-3 font-mono text-sm font-semibold tracking-wide shadow-card">
            {reference}
          </div>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button asChild>
              <a href={trackingUrl}>
                {t.track}
                <ArrowRight className="size-4" aria-hidden="true" />
              </a>
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setReference("");
                setTrackingUrl("");
                setCart({});
                setCheckout(false);
                closeProduct();
              }}
            >
              {t.continueShopping}
            </Button>
          </div>
        </section>
      </main>
    );
  }

  if (checkout) {
    return (
      <main className="surface-paper flex min-h-screen flex-col">
        {header}
        <section className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
          <button
            type="button"
            onClick={() => setCheckout(false)}
            className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {t.back}
          </button>

          <div className="grid gap-6 lg:grid-cols-[1.12fr_0.88fr] lg:gap-8">
            <Card className="overflow-hidden">
              <div className="relative border-b border-border/70 bg-secondary/30 px-5 py-6 sm:px-7">
                <p className="eyebrow">{store.name}</p>
                <h1 className="display-title mt-2 text-4xl text-brand-forest">{t.checkout}</h1>
              </div>
              <CardContent className="p-5 sm:p-7">
                <form onSubmit={submit} className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Label>
                      {t.name}
                      <Input
                        required
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        maxLength={160}
                        autoComplete="name"
                      />
                    </Label>
                    <Label>
                      {t.phone}
                      <Input
                        required
                        type="tel"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        maxLength={32}
                        autoComplete="tel"
                        inputMode="tel"
                      />
                    </Label>
                  </div>

                  <fieldset>
                    <legend className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t.method}
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { value: "DELIVERY", label: t.delivery, icon: Truck },
                          { value: "PICKUP", label: t.pickup, icon: Store },
                        ] as const
                      ).map((option) => {
                        const Icon = option.icon;
                        const active = method === option.value;
                        return (
                          <label
                            key={option.value}
                            className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-medium transition-colors ${
                              active
                                ? "border-primary bg-primary/[0.06] text-primary shadow-[inset_0_0_0_1px_rgb(23_61_50/0.12)]"
                                : "border-input bg-card text-muted-foreground hover:border-primary/25"
                            }`}
                          >
                            <input
                              type="radio"
                              className="sr-only"
                              checked={active}
                              onChange={() => setMethod(option.value)}
                            />
                            <Icon className="size-4" aria-hidden="true" />
                            {option.label}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {method === "DELIVERY" && (
                    <Label>
                      {t.address}
                      <Textarea
                        required
                        rows={2}
                        value={address}
                        onChange={(event) => setAddress(event.target.value)}
                        maxLength={1000}
                        autoComplete="street-address"
                      />
                    </Label>
                  )}

                  <section aria-labelledby="checkout-payment-heading" className="space-y-2.5">
                    <div className="on-forest relative overflow-hidden rounded-2xl bg-[linear-gradient(140deg,#2a5b45_0%,#24523d_50%,#1a3f30_100%)] p-4 text-primary-foreground">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2
                            id="checkout-payment-heading"
                            className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary-foreground/65"
                          >
                            {t.paymentOptions}
                          </h2>
                          <p className="mt-1 font-display text-3xl font-semibold tabular-nums">
                            {money(total)}
                          </p>
                          <p className="text-[10px] text-primary-foreground/60">{t.orderTotal}</p>
                        </div>
                        {paymentMethods.length > 0 && (
                          <span className="flex shrink-0 gap-1.5">
                            {paymentMethods.slice(0, 2).map((method) => (
                              <PaymentMark key={method.id} type={method.type} />
                            ))}
                          </span>
                        )}
                      </div>
                      <p className="mt-3 border-t border-white/10 pt-2.5 text-[11px] leading-relaxed text-primary-foreground/70">
                        {t.paymentAfterOrder}
                      </p>
                    </div>

                    {paymentMethods.length ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {paymentMethods.map((item) => (
                          <PaymentMethodCard
                            key={item.id}
                            type={item.type}
                            recipientName={item.recipientName}
                            paymentNumber={item.paymentNumber}
                            copyLabel={
                              copiedMethod === item.paymentNumber ? t.copiedNumber : t.copyNumber
                            }
                            onCopy={() => void copyPaymentNumber(item.paymentNumber)}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-border/70 bg-card px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                        {t.noPaymentOptions}
                      </p>
                    )}
                    {copiedMethod && (
                      <p role="status" className="text-[11px] font-medium text-success">
                        {t.copyNumberDone}
                      </p>
                    )}
                    {copyFailed && (
                      <p role="alert" className="text-[11px] font-medium text-destructive">
                        {t.copyFailed}
                      </p>
                    )}
                  </section>

                  {error && (
                    <p role="alert" className="text-xs text-destructive">
                      {t.failed}
                    </p>
                  )}

                  <Button
                    className="w-full rounded-full"
                    size="lg"
                    disabled={busy || lines.length === 0}
                  >
                    {busy ? t.placing : t.place}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </form>
              </CardContent>
            </Card>

            <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
              <Card className="overflow-hidden">
                <div className="border-b border-border/70 px-5 py-4">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <ShoppingBag className="size-4 text-muted-foreground" aria-hidden="true" />
                    {t.orderSummary}
                  </h2>
                </div>
                <CardContent className="p-5">
                  <ul className="space-y-4">
                    {lines.map((product) => (
                      <li key={product.id} className="flex items-start gap-3">
                        <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-secondary">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              className="size-full object-cover"
                            />
                          ) : (
                            <div className="grid size-full place-items-center text-sm font-bold text-primary/30">
                              {product.name.slice(0, 1)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold">{product.name}</p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {money(product.price)} × {cart[product.id]}
                          </p>
                          <div className="mt-2 flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={t.decrease}
                              className="grid size-6 place-items-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
                              onClick={() =>
                                setCart((current) => ({
                                  ...current,
                                  [product.id]: Math.max(0, current[product.id] - 1),
                                }))
                              }
                            >
                              <Minus className="size-3" aria-hidden="true" />
                            </button>
                            <span className="w-5 text-center text-xs font-semibold tabular-nums">
                              {cart[product.id]}
                            </span>
                            <button
                              type="button"
                              aria-label={t.increase}
                              className="grid size-6 place-items-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
                              onClick={() =>
                                setCart((current) => ({
                                  ...current,
                                  [product.id]: Math.min(
                                    product.stockQuantity,
                                    current[product.id] + 1,
                                  ),
                                }))
                              }
                            >
                              <Plus className="size-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        <strong className="shrink-0 text-xs font-bold tabular-nums">
                          {money(product.price * cart[product.id])}
                        </strong>
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-5 space-y-2 border-t border-border/70 pt-4 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{t.subtotal}</dt>
                      <dd className="tabular-nums">{money(total)}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{t.fulfilment}</dt>
                      <dd className="text-right">
                        {method === "DELIVERY" ? t.delivery : t.pickup}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-3">
                      <dt className="text-sm font-semibold">{t.orderTotal}</dt>
                      <dd className="text-base font-bold tabular-nums">{money(total)}</dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>

              <div className="flex items-start gap-2.5 rounded-2xl border border-border/70 bg-card/70 px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                <p>{t.secure}</p>
              </div>
            </aside>
          </div>
        </section>
      </main>
    );
  }

  if (productId) {
    if (!activeProduct) {
      return (
        <main className="surface-paper flex min-h-screen flex-col">
          {header}
          <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6">
            <EmptyState
              icon={<Search className="size-5" aria-hidden="true" />}
              title={t.unavailable}
              description={t.unavailableHelp}
              action={
                <Button variant="outline" onClick={closeProduct}>
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  {t.back}
                </Button>
              }
            />
          </div>
        </main>
      );
    }

    const related = products
      .filter(
        (product) =>
          product.id !== activeProduct.id &&
          (!activeProduct.category || product.category === activeProduct.category),
      )
      .slice(0, 4);
    const alternatives =
      related.length > 0
        ? related
        : products.filter((product) => product.id !== activeProduct.id).slice(0, 4);
    const stock = stockState(activeProduct, t);

    return (
      <main className="surface-paper flex min-h-screen flex-col pb-20">
        {header}
        <section className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-9">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground"
          >
            <button
              type="button"
              onClick={closeProduct}
              className="font-semibold text-primary transition-colors hover:text-brand-forest"
            >
              {store.name}
            </button>
            {activeProduct.category && (
              <>
                <ChevronRight className="size-3" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => {
                    closeProduct();
                    setCategory(activeProduct.category ?? "all");
                  }}
                  className="transition-colors hover:text-foreground"
                >
                  {activeProduct.category}
                </button>
              </>
            )}
            <ChevronRight className="size-3" aria-hidden="true" />
            <span className="truncate text-foreground/70">{activeProduct.name}</span>
          </nav>

          <div className="mt-5 grid gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-border/70 bg-[#f1ece0] shadow-card dark:bg-secondary">
                {activeProduct.imageUrl ? (
                  <img
                    src={activeProduct.imageUrl}
                    alt={activeProduct.name}
                    decoding="async"
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="grid size-full place-items-baseline bg-[linear-gradient(160deg,#f3eee2,#ebe4d5)] p-10 dark:bg-secondary dark:bg-none">
                    <span className="self-center font-display text-[22vw] leading-none text-primary/15 lg:text-[10rem]">
                      {activeProduct.name.slice(0, 1)}
                    </span>
                  </div>
                )}
                <span
                  className={`absolute left-4 top-4 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.1em] shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] ${stock.tone}`}
                >
                  {stock.label}
                </span>
              </div>
            </div>

            <div className="flex flex-col">
              <div className="flex flex-wrap items-center gap-2">
                {activeProduct.category && (
                  <Badge variant="outline">{activeProduct.category}</Badge>
                )}
                <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Store className="size-3" aria-hidden="true" />
                  {store.name}
                </span>
              </div>
              <h1 className="display-title mt-3 text-4xl text-brand-forest sm:text-5xl">
                {activeProduct.name}
              </h1>
              <p className="mt-4 text-3xl font-bold tracking-[-0.02em] text-brand-forest tabular-nums dark:text-primary">
                {money(activeProduct.price)}
              </p>
              {activeProduct.stockQuantity > 0 && activeProduct.stockQuantity <= 5 && (
                <p className="mt-1.5 text-xs font-medium text-warning">
                  {activeProduct.stockQuantity} {t.stockLeft}
                </p>
              )}

              <div className="mt-6 border-t border-border/70 pt-5">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  {t.details}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-foreground/80">
                  {activeProduct.description || t.noDescription}
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-end gap-3 border-t border-border/70 pt-5">
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
                    {t.quantity}
                  </p>
                  <div className="flex h-11 items-center rounded-full border border-input bg-card">
                    <button
                      type="button"
                      aria-label={t.decrease}
                      className="grid h-full w-10 place-items-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
                      disabled={quantity <= 1}
                      onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                    >
                      <Minus className="size-4" aria-hidden="true" />
                    </button>
                    <span className="w-8 text-center text-sm font-semibold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={t.increase}
                      className="grid h-full w-10 place-items-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
                      disabled={quantity >= activeProduct.stockQuantity}
                      onClick={() =>
                        setQuantity((current) => Math.min(activeProduct.stockQuantity, current + 1))
                      }
                    >
                      <Plus className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <Button
                  size="lg"
                  className="min-w-[12rem] flex-1 rounded-full sm:flex-none"
                  disabled={
                    activeProduct.stockQuantity < 1 ||
                    (cart[activeProduct.id] ?? 0) + quantity > activeProduct.stockQuantity
                  }
                  onClick={() => addToCart(activeProduct, quantity)}
                >
                  <ShoppingBag className="size-4" aria-hidden="true" />
                  {activeProduct.stockQuantity < 1 ? t.soldOut : t.addLong}
                </Button>
              </div>

              <div className="mt-6 rounded-2xl border border-border/70 bg-card/70 p-4">
                <p className="text-sm font-semibold">{t.contactStore}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  {t.contactHelp}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {store.phone && (
                    <Button asChild variant="outline" size="sm">
                      <a href={`tel:${store.phone}`}>
                        <Phone className="size-3.5" aria-hidden="true" />
                        {store.phone}
                      </a>
                    </Button>
                  )}
                  {whatsappHref && (
                    <Button asChild variant="secondary" size="sm">
                      <a href={whatsappHref} target="_blank" rel="noreferrer">
                        <MessageCircle className="size-3.5" aria-hidden="true" />
                        {t.whatsapp}
                      </a>
                    </Button>
                  )}
                </div>
              </div>

              <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                {t.payHelp}
              </p>
            </div>
          </div>

          {alternatives.length > 0 && (
            <section className="mt-12 border-t border-border/70 pt-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">{t.catalogue}</p>
                  <h2 className="display-title mt-1.5 text-3xl text-brand-forest">{t.moreFrom}</h2>
                </div>
                <button
                  type="button"
                  onClick={closeProduct}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  {t.back}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {alternatives.map((product) => (
                  <article
                    key={product.id}
                    className="group overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card transition-[transform,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-lifted"
                  >
                    <a
                      href={`/store/${store.slug}/p/${product.id}`}
                      onClick={(event) => {
                        event.preventDefault();
                        openProduct(product.id);
                      }}
                      className="block aspect-[4/3] overflow-hidden bg-secondary"
                    >
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          loading="lazy"
                          decoding="async"
                          className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="grid size-full place-items-center font-display text-5xl text-primary/20">
                          {product.name.slice(0, 1)}
                        </div>
                      )}
                    </a>
                    <div className="p-3.5">
                      <a
                        href={`/store/${store.slug}/p/${product.id}`}
                        onClick={(event) => {
                          event.preventDefault();
                          openProduct(product.id);
                        }}
                        className="line-clamp-1 text-sm font-semibold hover:text-primary"
                      >
                        {product.name}
                      </a>
                      <p className="mt-1 text-sm font-bold tabular-nums">{money(product.price)}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className="surface-paper flex min-h-screen flex-col pb-24">
      {header}

      <section className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 sm:pt-6">
        <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
          <div className="relative min-h-[240px] overflow-hidden sm:min-h-[300px] lg:min-h-[340px]">
            <div className="absolute inset-0 bg-[linear-gradient(125deg,#2f6549_0%,#24523d_45%,#173b2c_100%)]" />
            <div className="absolute inset-0 bg-[radial-gradient(70%_120%_at_88%_10%,rgb(185_111_80/0.35),transparent_62%),radial-gradient(60%_100%_at_10%_100%,rgb(107_143_122/0.28),transparent_65%)]" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px hairline-sage" />
            <div className="on-forest relative z-10 flex min-h-[240px] flex-col justify-center px-6 py-9 text-primary-foreground sm:min-h-[300px] sm:px-10 lg:min-h-[340px] lg:px-12">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary-foreground/70">
                {t.visit}
                {location ? ` · ${location}` : ""}
              </p>
              <h1 className="display-title mt-2.5 max-w-xl text-balance text-4xl leading-[1.02] sm:text-5xl lg:text-6xl">
                {store.name}
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-primary-foreground/80">
                {store.description || t.tagline}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Button
                  asChild
                  className="rounded-full bg-primary-foreground text-[#24523d] hover:bg-primary-foreground/90"
                >
                  <a href="#products">
                    {t.browse}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </a>
                </Button>
                {whatsappHref && (
                  <Button
                    asChild
                    variant="outline"
                    className="rounded-full border-white/35 bg-white/10 text-primary-foreground hover:border-white/60 hover:bg-white/15 hover:text-primary-foreground dark:hover:text-primary-foreground"
                  >
                    <a href={whatsappHref} target="_blank" rel="noreferrer">
                      <MessageCircle className="size-4" aria-hidden="true" />
                      {t.whatsapp}
                    </a>
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 border-t border-border/60 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div className="flex min-w-0 items-center gap-4">
              <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-border/70 bg-[linear-gradient(160deg,#efe9db,#e4dcc9)] shadow-[inset_0_1px_0_rgb(255_255_255/0.7)] dark:bg-secondary dark:bg-none">
                {store.logoUrl ? (
                  <img src={store.logoUrl} alt="" className="size-full object-cover" />
                ) : (
                  <span className="font-display text-3xl font-semibold text-brand-forest">
                    {store.name.slice(0, 1)}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate font-display text-xl font-semibold text-brand-forest">
                  {store.name}
                  <BadgeCheck className="size-4 shrink-0 text-brand-sage" aria-hidden="true" />
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                  {location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-3.5" aria-hidden="true" />
                      {location}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    {t.secure}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {store.phone && (
                <Button asChild variant="outline" size="sm" className="rounded-full">
                  <a href={`tel:${store.phone}`}>
                    <Phone className="size-3.5" aria-hidden="true" />
                    {store.phone}
                  </a>
                </Button>
              )}
              {whatsappHref && (
                <Button asChild variant="secondary" size="sm" className="rounded-full">
                  <a href={whatsappHref} target="_blank" rel="noreferrer">
                    <MessageCircle className="size-3.5" aria-hidden="true" />
                    {t.whatsapp}
                  </a>
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section
        id="products"
        className="mx-auto w-full max-w-7xl scroll-mt-24 px-4 py-9 sm:px-6 sm:py-12"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">{t.catalogue}</p>
            <h2 className="display-title mt-2 text-3xl text-brand-forest sm:text-4xl">
              {t.catalogueTitle}
            </h2>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {visibleProducts.length} {visibleProducts.length === 1 ? t.product : t.products}
            </p>
          </div>
          <label className="relative block w-full sm:w-auto">
            <span className="sr-only">{t.sort}</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              className="h-10 w-full cursor-pointer appearance-none rounded-full border border-border bg-card pl-4 pr-9 text-xs font-semibold text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 focus-visible:outline-none sm:w-auto"
            >
              <option value="default">{t.sortDefault}</option>
              <option value="price-asc">{t.sortPriceAsc}</option>
              <option value="price-desc">{t.sortPriceDesc}</option>
              <option value="name">{t.sortName}</option>
            </select>
            <ChevronDownMark />
          </label>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[232px_1fr] lg:gap-8">
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-4">
              <Card className="overflow-hidden border-border/70 shadow-none">
                <div className="border-b border-border/60 px-4 py-3">
                  <h2 className="font-display text-lg font-semibold text-brand-forest">
                    {t.categories}
                  </h2>
                </div>
                <nav className="p-2" aria-label={t.categories}>
                  <CategoryButton
                    active={category === "all"}
                    label={t.all}
                    count={products.length}
                    onClick={() => setCategory("all")}
                  />
                  {categories.map((item) => (
                    <CategoryButton
                      key={item.name}
                      active={category === item.name}
                      label={item.name}
                      count={item.count}
                      onClick={() => setCategory(item.name)}
                    />
                  ))}
                </nav>
              </Card>

              <Card className="overflow-hidden border-border/70 bg-[linear-gradient(160deg,#efe9dc,#eae2d1)] shadow-none dark:bg-secondary/50 dark:bg-none">
                <CardContent className="p-4">
                  <h2 className="text-sm font-semibold">{t.howTitle}</h2>
                  <ol className="mt-3 space-y-2.5 text-[11px] leading-relaxed text-muted-foreground">
                    {[t.howOne, t.howTwo, t.howThree].map((step, index) => (
                      <li key={step} className="flex gap-2.5">
                        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-card text-[10px] font-bold text-primary ring-1 ring-border/70">
                          {index + 1}
                        </span>
                        {step}
                      </li>
                    ))}
                  </ol>
                </CardContent>
              </Card>
            </div>
          </aside>

          <div className="min-w-0">
            <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
              <button
                type="button"
                onClick={() => setCategory("all")}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  category === "all"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                {t.all}
              </button>
              {categories.map((item) => (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setCategory(item.name)}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    category === item.name
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {item.name}
                </button>
              ))}
            </div>

            {visibleProducts.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleProducts.map((product) => {
                  const stock = stockState(product, t);
                  const inCart = cart[product.id] ?? 0;
                  return (
                    <article
                      key={product.id}
                      className="group flex flex-col overflow-hidden rounded-xl border border-border/70 bg-card transition-[transform,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-lifted"
                    >
                      <a
                        href={`/store/${store.slug}/p/${product.id}`}
                        onClick={(event) => {
                          event.preventDefault();
                          openProduct(product.id);
                        }}
                        className="relative block aspect-square overflow-hidden bg-[#f1ece0] dark:bg-secondary/50"
                      >
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            loading="lazy"
                            decoding="async"
                            className="size-full object-cover transition-transform duration-500 ease-out-expo group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="grid size-full place-items-center font-display text-6xl text-brand-forest/15">
                            {product.name.slice(0, 1)}
                          </div>
                        )}
                        <span
                          className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.08em] ${stock.tone}`}
                        >
                          {stock.label}
                        </span>
                      </a>
                      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
                        {product.category && (
                          <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                            {product.category}
                          </p>
                        )}
                        <a
                          href={`/store/${store.slug}/p/${product.id}`}
                          onClick={(event) => {
                            event.preventDefault();
                            openProduct(product.id);
                          }}
                          className="line-clamp-2 block text-sm font-semibold leading-snug transition-colors hover:text-brand-forest"
                        >
                          {product.name}
                        </a>
                        <p className="text-[15px] font-bold tracking-[-0.01em] text-brand-forest tabular-nums">
                          {money(product.price)}
                        </p>
                        <Button
                          size="sm"
                          variant={product.stockQuantity < 1 ? "secondary" : "default"}
                          className="mt-auto w-full rounded-full"
                          disabled={product.stockQuantity < 1 || inCart >= product.stockQuantity}
                          onClick={() => addToCart(product)}
                          aria-label={`${t.addLong}: ${product.name}`}
                        >
                          <ShoppingBag className="size-3.5" aria-hidden="true" />
                          {product.stockQuantity < 1 ? t.soldOut : t.addLong}
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                className="bg-card/60"
                icon={<Search className="size-5" aria-hidden="true" />}
                title={t.empty}
                description={t.emptyHelp}
                action={
                  <Button variant="outline" onClick={clearFilters}>
                    {t.clear}
                  </Button>
                }
              />
            )}
          </div>
        </div>
      </section>

      <footer className="on-forest mt-auto bg-[linear-gradient(160deg,#24523d_0%,#1e4534_60%,#193b2c_100%)] text-primary-foreground">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <a href="/" aria-label="KamerBiz home" className="inline-block rounded-lg">
              <Logo inverted compact />
            </a>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-primary-foreground/85">
              <span className="inline-flex items-center gap-1.5 font-semibold text-primary-foreground">
                <Store className="size-4" aria-hidden="true" />
                {store.name}
              </span>
              {location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4" aria-hidden="true" />
                  {location}
                </span>
              )}
              {store.phone && (
                <a
                  href={`tel:${store.phone}`}
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-primary-foreground"
                >
                  <Phone className="size-4" aria-hidden="true" />
                  {store.phone}
                </a>
              )}
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-primary-foreground"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  {t.whatsapp}
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {paymentMethods.length > 0 && (
              <div className="flex items-center gap-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary-foreground/70">
                  {t.payTitle}
                </span>
                <ul className="flex items-center gap-1.5">
                  {paymentMethods.slice(0, 3).map((item) => (
                    <li key={item.id} title={paymentLabel(item.type, t.unknownPaymentMethod)}>
                      <PaymentMark type={item.type} className="h-6 w-9 rounded" />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <a
              href="/"
              className="text-xs font-semibold text-primary-foreground/85 transition-colors hover:text-primary-foreground"
            >
              {t.sell}
            </a>
          </div>
        </div>
        <div className="border-t border-white/12">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 py-3 text-[11.5px] text-primary-foreground/80 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span>
              © {new Date().getFullYear()} KamerBiz · {t.footerHelp}
            </span>
            <span className="text-primary-foreground/70">{t.footerTagline}</span>
          </div>
        </div>
      </footer>

      {lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/92 px-4 py-3 shadow-[0_-10px_30px_-24px_rgb(23_61_50/0.6)] backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">
                {cartCount} {cartCount === 1 ? t.item : t.items}
              </p>
              <p className="text-sm font-bold tabular-nums">{money(total)}</p>
            </div>
            <Button className="rounded-full" onClick={() => setCheckout(true)}>
              {t.checkout}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}

function CategoryButton({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "true" : undefined}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
        active
          ? "bg-secondary/70 font-semibold text-brand-forest"
          : "font-medium text-foreground/75 hover:bg-secondary/50 hover:text-foreground"
      }`}
    >
      <span
        className={`grid size-4 shrink-0 place-items-center rounded-full border ${
          active ? "border-primary bg-primary text-primary-foreground" : "border-input"
        }`}
        aria-hidden="true"
      >
        {active && <Check className="size-2.5" />}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-[10px] tabular-nums text-muted-foreground">{count}</span>
    </button>
  );
}

function ChevronDownMark() {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5 8 5 5 5-5" />
    </svg>
  );
}
