import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";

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

const words = {
  en: {
    loading: "Opening store...",
    search: "Search products",
    add: "Add to basket",
    basket: "Basket",
    checkout: "Checkout",
    name: "Your name",
    phone: "Phone number",
    method: "Delivery or pickup",
    delivery: "Delivery",
    pickup: "Pickup",
    address: "Delivery address",
    place: "Place order",
    back: "Back to store",
    empty: "No products found",
    success: "Your order has been sent",
    failed: "Something went wrong. Please try again.",
    tagline: "LOCAL BUSINESS, EASY SHOPPING",
    discover: "DISCOVER THE STORE",
    products: "products",
    soldOut: "Sold out",
    track: "Track your order",
    items: "items",
    footer: "KamerBiz · Stronger businesses. A stronger Cameroon.",
    paymentOptions: "Payment options",
    orderTotal: "Order total",
    unknownPaymentMethod: "Other payment method",
    paymentAfterOrder:
      "Place your order first. You can submit transfer evidence from the private tracking link.",
    noPaymentOptions: "The store has not configured payment methods yet.",
    call: "Call store",
    whatsapp: "WhatsApp",
    successHelp: "Keep this reference. The store will confirm your order and payment.",
    orderSummary: "Order summary",
    storeDetails: "Store details",
    themeToggle: "Switch between light and dark mode",
  },
  fr: {
    loading: "Ouverture de la boutique...",
    search: "Rechercher",
    add: "Ajouter au panier",
    basket: "Panier",
    checkout: "Commander",
    name: "Votre nom",
    phone: "Téléphone",
    method: "Livraison ou retrait",
    delivery: "Livraison",
    pickup: "Retrait",
    address: "Adresse de livraison",
    place: "Valider la commande",
    back: "Retour à la boutique",
    empty: "Aucun produit trouvé",
    success: "Votre commande a été envoyée",
    failed: "Une erreur est survenue. Veuillez réessayer.",
    tagline: "UNE ENTREPRISE LOCALE, FACILE À ACHETER",
    discover: "DÉCOUVRIR LA BOUTIQUE",
    products: "produits",
    soldOut: "Épuisé",
    track: "Suivre la commande",
    items: "articles",
    footer: "KamerBiz · Des entreprises plus fortes. Un Cameroun plus fort.",
    paymentOptions: "Moyens de paiement",
    orderTotal: "Montant total",
    unknownPaymentMethod: "Autre moyen de paiement",
    paymentAfterOrder:
      "Validez d’abord la commande. Vous pourrez envoyer la preuve du transfert depuis le lien privé de suivi.",
    noPaymentOptions: "La boutique n’a pas encore configuré de moyen de paiement.",
    call: "Appeler la boutique",
    whatsapp: "WhatsApp",
    successHelp: "Conservez cette référence. La boutique confirmera votre commande et le paiement.",
    orderSummary: "Récapitulatif",
    storeDetails: "Coordonnées de la boutique",
    themeToggle: "Passer en mode clair ou sombre",
  },
} as const;

const money = (price: number) => new Intl.NumberFormat("fr-CM").format(price) + " FCFA";

function paymentLabel(type: string, fallback: string) {
  if (type === "MTN_MOMO") return "MTN Mobile Money";
  if (type === "ORANGE_MONEY") return "Orange Money";
  return type || fallback;
}

export default function StorefrontPage() {
  const slug = window.location.pathname.split("/").filter(Boolean)[1] ?? "";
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

  const products = (store?.products ?? []).filter((product) =>
    [product.name, product.description ?? "", product.category ?? ""].some((value) =>
      value.toLowerCase().includes(query.toLowerCase()),
    ),
  );
  const lines = (store?.products ?? []).filter((product) => cart[product.id]);
  const total = lines.reduce((sum, product) => sum + product.price * cart[product.id], 0);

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
      <main className="grid min-h-screen place-items-center px-6">
        <div className="flex flex-col items-center gap-4">
          <Logo />
          <p className="text-sm text-muted-foreground">{t.loading}</p>
        </div>
      </main>
    );
  }

  if (!store) {
    return (
      <main className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <Logo className="mx-auto" />
          <h1 className="mt-6 text-2xl font-bold">KamerBiz</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t.failed}</p>
        </div>
      </main>
    );
  }

  const cartCount = lines.reduce((count, product) => count + cart[product.id], 0);

  return (
    <main className="min-h-screen pb-24">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/75 shadow-[0_1px_0_rgb(255_255_255/0.6),0_10px_28px_-28px_rgb(23_61_50/0.8)] backdrop-blur-xl saturate-150 dark:shadow-none">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <a href="/" aria-label="KamerBiz home">
            <Logo compact />
          </a>
          <div className="flex items-center gap-2">
            <ThemeToggle label={t.themeToggle} />
            <div className="flex rounded-full border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setLang("en")}
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  lang === "en" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang("fr")}
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  lang === "fr" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                FR
              </button>
            </div>
            {lines.length > 0 && !checkout && !reference && (
              <Button size="sm" variant="secondary" onClick={() => setCheckout(true)}>
                <ShoppingBag className="size-3.5" aria-hidden="true" />
                {cartCount}
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        {reference ? (
          <section className="mx-auto max-w-xl py-16 text-center sm:py-24">
            <div className="mx-auto grid size-16 place-items-center rounded-full bg-success/12 text-success">
              <Check className="size-7" aria-hidden="true" />
            </div>
            <p className="eyebrow mt-5">{store.name}</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{t.success}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t.successHelp}</p>
            <div className="mx-auto mt-6 inline-flex rounded-xl border border-border bg-card px-5 py-3 font-mono text-sm font-semibold tracking-wide">
              {reference}
            </div>
            <div className="mt-6">
              <Button asChild>
                <a href={trackingUrl}>
                  {t.track}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </a>
              </Button>
            </div>
          </section>
        ) : checkout ? (
          <section className="py-6 sm:py-10">
            <button
              type="button"
              onClick={() => setCheckout(false)}
              className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              {t.back}
            </button>

            <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
              <Card>
                <CardContent className="p-5 sm:p-7">
                  <p className="eyebrow">{store.name}</p>
                  <h1 className="mt-2 text-2xl font-bold tracking-tight">{t.checkout}</h1>

                  <form onSubmit={submit} className="mt-6 space-y-4">
                    <Label>
                      {t.name}
                      <Input
                        required
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        maxLength={160}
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
                      />
                    </Label>

                    <fieldset>
                      <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.09em] text-muted-foreground">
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
                                  ? "border-primary bg-primary/5 text-primary"
                                  : "border-input bg-card text-muted-foreground"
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
                        />
                      </Label>
                    )}

                    <section
                      aria-labelledby="checkout-payment-heading"
                      className="rounded-xl border border-border/70 bg-secondary/25 p-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <h2 id="checkout-payment-heading" className="text-sm font-semibold">
                          {t.paymentOptions}
                        </h2>
                        <span className="text-xs text-muted-foreground">{t.orderTotal}</span>
                      </div>
                      <p className="mt-2 text-xl font-bold tracking-tight">{money(total)}</p>
                      <div className="mt-3 space-y-2">
                        {paymentMethods.length ? (
                          paymentMethods.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-center gap-x-2 rounded-lg bg-card px-3 py-2 text-xs"
                            >
                              <strong className="font-semibold">
                                {paymentLabel(item.type, t.unknownPaymentMethod)}
                              </strong>
                              <span className="text-muted-foreground">{item.recipientName}</span>
                              <code className="ml-auto rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px]">
                                {item.paymentNumber}
                              </code>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-muted-foreground">{t.noPaymentOptions}</p>
                        )}
                      </div>
                      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                        {t.paymentAfterOrder}
                      </p>
                    </section>

                    {error && (
                      <p role="alert" className="text-xs text-destructive">
                        {t.failed}
                      </p>
                    )}

                    <Button className="w-full" size="lg" disabled={busy || lines.length === 0}>
                      {busy ? "…" : t.place}
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <aside className="space-y-4">
                <Card>
                  <CardContent className="p-5">
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      <ShoppingBag className="size-4 text-muted-foreground" aria-hidden="true" />
                      {t.basket}
                    </h2>
                    <div className="mt-4 space-y-3">
                      {lines.map((product) => (
                        <div key={product.id} className="flex items-start gap-3">
                          <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-secondary">
                            {product.imageUrl ? (
                              <img
                                src={product.imageUrl}
                                alt=""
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
                              {money(product.price)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              className="grid size-6 place-items-center rounded-md border border-border bg-card text-muted-foreground"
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
                              aria-label="Increase quantity"
                              className="grid size-6 place-items-center rounded-md border border-border bg-card text-muted-foreground"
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
                      ))}
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3">
                      <span className="text-xs text-muted-foreground">{t.orderTotal}</span>
                      <strong className="text-base font-bold">{money(total)}</strong>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-5 text-xs text-muted-foreground">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-foreground/70">
                      {t.storeDetails}
                    </p>
                    <p className="font-semibold text-foreground">{store.name}</p>
                    <p className="mt-1">{[store.city, store.region].filter(Boolean).join(", ")}</p>
                    {store.phone && (
                      <a
                        href={`tel:${store.phone}`}
                        className="mt-1.5 inline-flex items-center gap-1.5 text-primary hover:underline"
                      >
                        <Phone className="size-3" aria-hidden="true" />
                        {store.phone}
                      </a>
                    )}
                  </CardContent>
                </Card>
              </aside>
            </div>
          </section>
        ) : (
          <>
            <section className="relative mt-5 overflow-hidden rounded-[2rem] border border-border/70 bg-[linear-gradient(160deg,#fffefa_0%,#fbf8ef_55%,#f6f1e3_100%)] px-5 py-10 shadow-card dark:bg-[linear-gradient(160deg,#15261f_0%,#122019_55%,#101b16_100%)] sm:mt-8 sm:px-10 sm:py-14">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px hairline-gold" />
              <div
                className="pointer-events-none absolute inset-0 opacity-70 dark:opacity-40"
                style={{
                  backgroundImage:
                    "radial-gradient(ellipse 30rem 20rem at 88% 0%, rgba(229,185,79,0.35), transparent 65%), radial-gradient(ellipse 24rem 18rem at 6% 100%, rgba(228,119,92,0.14), transparent 65%)",
                }}
                aria-hidden="true"
              />
              <div className="relative flex flex-col gap-8 sm:flex-row sm:items-center">
                <div className="shrink-0">
                  <div className="grid size-20 place-items-center overflow-hidden rounded-2xl border border-white/70 bg-[linear-gradient(160deg,#fffefa,#f0e9d7)] text-2xl font-extrabold text-primary shadow-[inset_0_1px_0_rgb(255_255_255/0.85),0_18px_36px_-22px_rgb(23_61_50/0.55)] ring-1 ring-border/60 dark:border-white/10 dark:bg-[linear-gradient(160deg,#1b2e26,#13231e)] dark:shadow-none sm:size-24">
                    {store.logoUrl ? (
                      <img src={store.logoUrl} alt="" className="size-full object-cover" />
                    ) : (
                      store.name.slice(0, 1)
                    )}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="eyebrow">{t.tagline}</p>
                  <h1 className="mt-2 text-balance text-3xl font-extrabold tracking-[-0.04em] text-brand-forest sm:text-4xl">
                    {store.name}
                  </h1>
                  {store.description && (
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                      {store.description}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {(store.city || store.region) && (
                      <Badge variant="outline">
                        {[store.city, store.region].filter(Boolean).join(", ")}
                      </Badge>
                    )}
                    {store.phone && (
                      <a
                        href={`tel:${store.phone}`}
                        className="on-forest inline-flex items-center gap-1.5 rounded-full bg-[linear-gradient(180deg,#204f42,#173d32)] px-3 py-1.5 text-[11px] font-semibold text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_6px_14px_-10px_rgb(16_47_40/0.9)]"
                      >
                        <Phone className="size-3" aria-hidden="true" />
                        {t.call}: {store.phone}
                      </a>
                    )}
                    {store.whatsapp && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1.5 text-[11px] font-semibold text-success">
                        <MessageCircle className="size-3" aria-hidden="true" />
                        {t.whatsapp}: {store.whatsapp}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <section className="py-8 sm:py-10">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="eyebrow">{t.discover}</p>
                  <h2 className="mt-1.5 text-xl font-bold tracking-tight">
                    {store.products.length} {t.products}
                  </h2>
                </div>
                <div className="relative w-full sm:w-72">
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

              {products.length ? (
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {products.map((product) => {
                    const inCart = cart[product.id] ?? 0;
                    return (
                      <article
                        key={product.id}
                        className="group card-interactive overflow-hidden rounded-2xl border border-border/70 bg-card"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              loading="lazy"
                              className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <div className="grid size-full place-items-center text-4xl font-extrabold text-primary/20">
                              {product.name.slice(0, 1)}
                            </div>
                          )}
                          {product.stockQuantity < 1 && (
                            <span className="absolute left-3 top-3 rounded-full bg-foreground/80 px-2.5 py-1 text-[10px] font-semibold text-background">
                              {t.soldOut}
                            </span>
                          )}
                        </div>
                        <div className="space-y-2 p-4">
                          {product.category && (
                            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                              {product.category}
                            </p>
                          )}
                          <h3 className="text-sm font-semibold">{product.name}</h3>
                          {product.description && (
                            <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                              {product.description}
                            </p>
                          )}
                          <div className="flex items-center justify-between gap-3 pt-1">
                            <strong className="text-sm font-bold">{money(product.price)}</strong>
                            <Button
                              size="sm"
                              disabled={
                                product.stockQuantity < 1 || inCart >= product.stockQuantity
                              }
                              onClick={() =>
                                setCart((current) => ({
                                  ...current,
                                  [product.id]: Math.min(
                                    product.stockQuantity,
                                    (current[product.id] ?? 0) + 1,
                                  ),
                                }))
                              }
                            >
                              <Plus className="size-3.5" aria-hidden="true" />
                              {product.stockQuantity < 1 ? t.soldOut : t.add}
                            </Button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  className="mt-5"
                  icon={<Search className="size-5" aria-hidden="true" />}
                  title={t.empty}
                />
              )}
            </section>
          </>
        )}
      </div>

      {lines.length > 0 && !checkout && !reference && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/90 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
            <div>
              <p className="text-[11px] text-muted-foreground">
                {cartCount} {t.items}
              </p>
              <p className="text-sm font-bold">{money(total)}</p>
            </div>
            <Button onClick={() => setCheckout(true)}>
              {t.checkout}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      <footer className="border-t border-border/70 py-6">
        <p className="mx-auto w-full max-w-6xl px-4 text-center text-[11px] text-muted-foreground sm:px-6">
          {t.footer}
        </p>
      </footer>
    </main>
  );
}
