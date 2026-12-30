import { rememberStore, rememberAgent, agentReturn } from "./recentStores.mjs";
import { request, requestErrorStatus } from "../network/request.mjs";
import { PublicVerificationBadge } from "./VerificationBadge";
import ProductGallery from "./ProductGallery";
import StockAlertForm from "./StockAlertForm";
import { decimalAmount, displayAmount, minorUnits } from "./checkoutAmounts.mjs";
import { useLanguage } from "../lib/language";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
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
import { PaymentMark } from "@/components/ui/payment-method";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { updateWithViewTransition } from "@/lib/view-transition";
import { type ShareableOrder } from "../orders/ShareOrder";
import CustomerReceipt from "./CustomerReceipt";
import LogoPreview from "../components/LogoPreview";
import CheckoutPayment, { type CheckoutReservation } from "./CheckoutPayment";

type Product = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  price: number;
  stockQuantity: number;
  imageUrl: string | null;
  imageUrls?: string[];
  stockAlertsAvailable?: boolean;
};

type PaymentMethod = { id: string; type: string; withdrawalFee?: number };

type Store = {
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  city: string | null;
  region: string | null;
  deliveryFee: number;
  phone: string | null;
  whatsapp: string | null;
  products: Product[];
};

type Sort = "default" | "price-asc" | "price-desc" | "name";

const words = {
  en: {
    loading: "Opening store...",
    sell: "Sell on KamerBiz",
    browse: "Browse products",
    call: "Call the store",
    whatsapp: "WhatsApp",
    catalogue: "The catalogue",
    catalogueTitle: "Our products",
    breadcrumb: "Breadcrumb",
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
    noProducts: "This store has no products yet",
    clear: "Clear search",
    inStock: "In stock",
    lowStock: "Low stock",
    soldOut: "Sold out",
    stockLeft: "left",
    add: "Add",
    addLong: "Add to cart",
    buyNow: "Buy now",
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
    howTwo: "Pay the store directly and submit a reference or receipt during checkout.",
    howThree: "The store checks the transfer and updates your order.",
    payTitle: "Payment",
    payHelp: "You pay the store directly. They check the transfer before preparing your order.",
    visit: "Visit the store",
    checkout: "Checkout",
    basket: "Basket",
    name: "Your name",
    phone: "Phone number",
    method: "Delivery or pickup",
    delivery: "Delivery",
    pickup: "Pickup",
    fulfilment: "Fulfilment",
    address: "Delivery address",
    place: "Continue to payment",
    placing: "Reserving your items…",
    success: "Payment under review",
    stockChanged:
      "An item is sold out or has less stock. We refreshed the catalogue. Review your order before continuing.",
    totalChanged: "The price or delivery fee changed. Review the updated total before continuing.",
    checkoutClosed: "This checkout has closed. Review your order to start again.",
    pendingLimit:
      "You already have 3 orders waiting for payment. Finish or cancel one of them, then order again.",
    tooManyRequests: "Too many requests. Wait one minute, then try again.",
    deliveryFee: "Delivery fee",
    failed: "Could not open the store. Check your connection and try again.",
    retry: "Try again",
    checkoutFailed:
      "Confirmation did not arrive. Check your connection and retry with the same checkout details, or use your tracking link. Do not send money again.",
    items: "items",
    item: "item",
    track: "Track your order",
    resumeOrder: "Resume or track your last order",
    paymentOptions: "Payment options",
    orderTotal: "Order total",
    networkFees: "Mobile Money fees are paid separately.",
    unknownPaymentMethod: "Other payment method",
    noPaymentOptions:
      "The store has not added a Mobile Money number yet. Contact them to arrange payment.",
    successHelp:
      "Keep your tracking link. The store will prepare your order once it verifies your transfer.",
    orderSummary: "Order summary",
    subtotal: "Subtotal",
    continueShopping: "Continue shopping",
    decrease: "Decrease quantity",
    increase: "Increase quantity",
    secure: "Your order goes directly to the store",
    themeToggle: "Switch between light and dark mode",
    language: "Language",
  },
  fr: {
    loading: "Ouverture de la boutique...",
    sell: "Vendre sur KamerBiz",
    browse: "Voir les produits",
    call: "Appeler la boutique",
    whatsapp: "WhatsApp",
    catalogue: "Le catalogue",
    catalogueTitle: "Nos produits",
    breadcrumb: "Fil d’Ariane",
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
    noProducts: "Cette boutique n'a pas encore de produits",
    clear: "Effacer la recherche",
    inStock: "En stock",
    lowStock: "Stock limité",
    soldOut: "Épuisé",
    stockLeft: "restant",
    add: "Ajouter",
    addLong: "Ajouter au panier",
    buyNow: "Acheter",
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
    howTwo: "Payez directement la boutique et envoyez la référence ou le reçu pendant la commande.",
    howThree: "La boutique vérifie le transfert et met à jour votre commande.",
    payTitle: "Paiement",
    payHelp:
      "Payez la boutique directement après la commande. C'est la boutique qui confirme le paiement.",
    visit: "Coordonnées de la boutique",
    checkout: "Commander",
    basket: "Panier",
    name: "Votre nom",
    phone: "Téléphone",
    method: "Livraison ou retrait",
    delivery: "Livraison",
    pickup: "Retrait",
    fulfilment: "Remise",
    address: "Adresse de livraison",
    place: "Continuer vers le paiement",
    placing: "Réservation des articles…",
    success: "Paiement en cours de vérification",
    stockChanged:
      "Un article est épuisé ou le stock a diminué. Le catalogue a été actualisé. Vérifiez votre commande.",
    totalChanged: "Un prix ou les frais de livraison ont changé. Vérifiez le nouveau montant.",
    checkoutClosed: "Cette commande est fermée. Vérifiez vos articles pour recommencer.",
    pendingLimit:
      "Vous avez déjà 3 commandes en attente de paiement. Terminez ou annulez-en une, puis commandez à nouveau.",
    tooManyRequests: "Trop de demandes. Attendez une minute, puis réessayez.",
    deliveryFee: "Frais de livraison",
    failed: "Impossible d’ouvrir la boutique. Vérifiez votre connexion et réessayez.",
    retry: "Réessayer",
    checkoutFailed:
      "La confirmation n’est pas arrivée. Vérifiez votre connexion et réessayez avec les mêmes informations, ou ouvrez votre lien de suivi. Ne renvoyez pas d’argent.",
    items: "articles",
    item: "article",
    track: "Suivre la commande",
    resumeOrder: "Reprendre ou suivre votre dernière commande",
    paymentOptions: "Moyens de paiement",
    orderTotal: "Montant total",
    networkFees: "Les frais Mobile Money sont payés séparément.",
    unknownPaymentMethod: "Autre moyen de paiement",
    noPaymentOptions:
      "La boutique n'a pas encore ajouté de numéro Mobile Money. Contactez-la pour convenir du paiement.",
    successHelp:
      "Conservez le lien de suivi. La boutique préparera votre commande après avoir vérifié le transfert.",
    orderSummary: "Récapitulatif",
    subtotal: "Sous-total",
    continueShopping: "Continuer les achats",
    decrease: "Diminuer la quantité",
    increase: "Augmenter la quantité",
    secure: "Votre commande va directement à la boutique",
    themeToggle: "Passer en mode clair ou sombre",
    language: "Langue",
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
  const suppliedAgent = new URLSearchParams(window.location.search).get("agent");
  const validAgent = suppliedAgent && /^[a-zA-Z0-9_-]+$/.test(suppliedAgent) ? suppliedAgent : null;
  const agentSelection = validAgent ? "/agents/" + validAgent : agentReturn("/store/" + slug);
  const initialProductId = pathParts[2] === "p" ? (pathParts[3] ?? "") : "";
  const [lang, setLang] = useLanguage();
  const t = words[lang];
  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const cartKey = `kamerbiz-cart:${slug}`;
  const [cart, setCart] = useState<Record<string, number>>(() => {
    try {
      const entries = Object.entries(JSON.parse(localStorage.getItem(cartKey) ?? "{}"));
      return Object.fromEntries(
        entries
          .filter(([, value]) => Number.isInteger(value) && Number(value) > 0)
          .map(([id, value]) => [id, Number(value)]),
      );
    } catch {
      return {};
    }
  });
  useEffect(() => {
    if (store) {
      rememberStore(store.name, "/store/" + slug);
      if (validAgent) rememberAgent("/store/" + slug, validAgent);
    }
  }, [store, slug, validAgent]);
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
  const [checkoutMethod, setCheckoutMethod] = useState("");
  const [buyNow, setBuyNow] = useState<{ id: string; quantity: number } | null>(null);
  const [reservation, setReservation] = useState<CheckoutReservation | null>(null);
  const [resumeUrl, setResumeUrl] = useState("");
  const reservationRequest = useRef<{ payload: string; token: string } | null>(null);
  const [shareOrder, setShareOrder] = useState<ShareableOrder | null>(null);
  const [failedImages, setFailedImages] = useState(new Set<string>());
  const [directProduct, setDirectProduct] = useState<Product | null>(null);
  const [directLoading, setDirectLoading] = useState(false);
  const storeEndpoint = `/api/v1/public/stores/${encodeURIComponent(slug)}`;
  const resumeKey = `kamerbiz-checkout:${slug}`;

  async function fetchStore() {
    const response = await request(storeEndpoint, { cache: "no-store" });
    if (!response.ok) throw new Error();
    return (await response.json()) as Store;
  }

  async function fetchMethods() {
    const response = await request(storeEndpoint + "/payment-methods", { cache: "no-store" });
    if (!response.ok) throw new Error();
    return (await response.json()) as PaymentMethod[];
  }

  useEffect(() => {
    let active = true;
    fetchStore()
      .then((result) => {
        if (active) setStore(result);
      })
      .catch(() => {
        if (active) setError("failed");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    fetchMethods()
      .then((result) => {
        if (active) setPaymentMethods(result);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [storeEndpoint]);

  useEffect(() => {
    try {
      localStorage.setItem(cartKey, JSON.stringify(cart));
    } catch {
      // The basket remains available for the current page.
    }
  }, [cartKey, cart]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(resumeKey);
      setResumeUrl(saved && /^\/track\/[0-9a-f]{64}$/.test(saved) ? saved : "");
    } catch {
      // Checkout can still show the tracking link when storage is unavailable.
    }
  }, [resumeKey]);

  useEffect(() => {
    if (checkout || reservation) return;
    let active = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void fetchStore()
        .then((result) => {
          if (active) setStore(result);
        })
        .catch(() => {});
    };
    const interval = window.setInterval(refresh, 20000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [storeEndpoint, checkout, reservation]);

  useEffect(() => {
    function syncFromUrl() {
      const parts = window.location.pathname.split("/").filter(Boolean);
      setProductId(parts[2] === "p" ? (parts[3] ?? "") : "");
    }
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  const storeLoaded = Boolean(store);
  const productListed = store?.products.some((item) => item.id === productId) ?? false;
  useEffect(() => {
    let active = true;
    const abort = new AbortController();
    setDirectProduct(null);
    if (!productId || !storeLoaded || productListed) {
      setDirectLoading(false);
      return;
    }
    setDirectLoading(true);
    request(`${storeEndpoint}/products/${encodeURIComponent(productId)}`, {
      cache: "no-store",
      signal: abort.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return (await response.json()) as Product;
      })
      .then((result) => {
        if (active) setDirectProduct(result);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setDirectLoading(false);
      });
    return () => {
      active = false;
      abort.abort();
    };
  }, [productId, storeLoaded, productListed, storeEndpoint]);

  const products = (store?.products ?? []).filter((product) => product.stockQuantity > 0);
  const categories = products.reduce<{ name: string; count: number }[]>((list, product) => {
    const name = product.category?.trim();
    if (!name) return list;
    const existing = list.find((item) => item.name === name);
    if (existing) existing.count += 1;
    else list.push({ name, count: 1 });
    return list;
  }, []);
  const activeProduct =
    products.find((product) => product.id === productId) ??
    (directProduct?.id === productId ? directProduct : null);

  useEffect(() => {
    if (!store) return;
    if (activeProduct) {
      document.title = `${activeProduct.name} · ${store.name} · KamerBiz`;
    } else {
      document.title = `${store.name} · KamerBiz`;
    }
  }, [activeProduct, store]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const visibleProducts = products
    .filter((product) => {
      const text = [product.name, product.description ?? "", product.category ?? ""]
        .join(" ")
        .toLowerCase();
      const matchesQuery = text.includes(query.trim().toLowerCase());
      const matchesCategory = category === "all" || product.category?.trim() === category;
      return matchesQuery && matchesCategory;
    })
    .sort((left, right) => {
      if (sort === "price-asc") return left.price - right.price;
      if (sort === "price-desc") return right.price - left.price;
      if (sort === "name") return left.name.localeCompare(right.name);
      return 0;
    });

  const cartLines = products.filter((product) => cart[product.id]);
  const cartTotal = cartLines.reduce(
    (sum, product) =>
      sum +
      minorUnits(product.price) * BigInt(Math.min(cart[product.id], product.stockQuantity, 100)),
    0n,
  );
  const cartCount = cartLines.reduce(
    (count, product) => count + Math.min(cart[product.id], product.stockQuantity, 100),
    0,
  );
  const orderLines = buyNow ? products.filter((product) => product.id === buyNow.id) : cartLines;
  const lineQuantity = (product: Product) =>
    Math.min(buyNow?.quantity ?? cart[product.id], product.stockQuantity, 100);
  const subtotal = orderLines.reduce(
    (sum, product) => sum + minorUnits(product.price) * BigInt(lineQuantity(product)),
    0n,
  );
  const deliveryFee = method === "DELIVERY" ? (store?.deliveryFee ?? 0) : 0;
  const total = subtotal + minorUnits(deliveryFee);
  const paymentMethodId =
    paymentMethods.find((option) => option.id === checkoutMethod)?.id ?? paymentMethods[0]?.id;
  const location = store ? [store.city, store.region].filter(Boolean).join(", ") : "";
  const whatsappPhone = store?.whatsapp?.trim() ?? "";
  const whatsappDigits = whatsappPhone.replace(/\D/g, "");
  const whatsappNumber =
    !whatsappPhone.startsWith("+") && /^[26]\d{8}$/.test(whatsappDigits)
      ? `237${whatsappDigits}`
      : whatsappDigits.replace(/^00/, "");
  const whatsappHref = /^[1-9]\d{7,14}$/.test(whatsappNumber)
    ? `https://wa.me/${whatsappNumber}`
    : null;

  function addToCart(product: Product, amount = 1) {
    setCart((current) => ({
      ...current,
      [product.id]: Math.min(product.stockQuantity, 100, (current[product.id] ?? 0) + amount),
    }));
  }

  function openProduct(id: string, event?: MouseEvent<HTMLAnchorElement>) {
    if (event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
    }
    setProductId(id);
    setQuantity(1);
    window.history?.pushState?.({}, "", `/store/${slug}/p/${id}`);
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  }

  function openCheckout(item: { id: string; quantity: number } | null = null) {
    setBuyNow(item);
    setError("");
    setCheckout(true);
    window.scrollTo({ top: 0, behavior: "instant" });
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

  async function refreshCheckout() {
    await Promise.allSettled([fetchStore().then(setStore), fetchMethods().then(setPaymentMethods)]);
  }

  function rememberCheckout(url: string) {
    setResumeUrl(url);
    try {
      if (url) sessionStorage.setItem(resumeKey, url);
      else sessionStorage.removeItem(resumeKey);
    } catch {
      // The tracking link stays available on this page.
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!store || busy || !paymentMethodId || !orderLines.length) return;
    setBusy(true);
    setError("");
    try {
      const details = {
        customerName: name,
        phone,
        fulfilmentMethod: method,
        deliveryAddress: method === "DELIVERY" ? address : null,
        paymentMethodId,
        expectedTotal: decimalAmount(total),
        items: orderLines.map((product) => ({
          productId: product.id,
          quantity: lineQuantity(product),
        })),
      };
      const payload = JSON.stringify(details);
      if (reservationRequest.current?.payload !== payload) {
        const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("");
        reservationRequest.current = { payload, token };
      }
      const response = await request(storeEndpoint + "/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...details, checkoutToken: reservationRequest.current.token }),
      });
      if (response.status === 409 || response.status === 422) {
        const problem = (await response.json()) as { message?: string };
        reservationRequest.current = null;
        setError(
          problem.message === "TOTAL_CHANGED"
            ? t.totalChanged
            : problem.message === "CHECKOUT_CLOSED"
              ? t.checkoutClosed
              : response.status === 422
                ? t.noPaymentOptions
                : t.stockChanged,
        );
        await refreshCheckout();
        return;
      }
      if (response.status === 429) {
        const problem = (await response.json().catch(() => ({}))) as { message?: string };
        setError(
          problem.message === "TOO_MANY_PENDING_ORDERS" ? t.pendingLimit : t.tooManyRequests,
        );
        return;
      }
      if (!response.ok) throw new Error();
      rememberCheckout(`/track/${reservationRequest.current.token}`);
      const created = (await response.json()) as CheckoutReservation;
      setReservation(created);
      setShareOrder({
        ...created,
        createdAt: created.createdAt ?? created.serverTime,
        customerName: name,
        deliveryFee,
        withdrawalFee: created.withdrawalFee ?? 0,
        items: orderLines.map((product) => ({
          name: product.name,
          quantity: lineQuantity(product),
          unitPrice: product.price,
        })),
      });
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (error) {
      setError(
        requestErrorStatus(error) === -1
          ? (lang === "fr"
              ? "La réponse prend trop de temps. "
              : "The response is taking too long. ") + t.checkoutFailed
          : t.checkoutFailed,
      );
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
          <p role="alert" className="mt-2 text-sm text-muted-foreground">
            {t.failed}
          </p>
          <Button className="mt-6 mr-2" onClick={() => window.location.reload()}>
            {t.retry}
          </Button>
          <Button asChild className="mt-6" variant="outline">
            <a href="/">{t.back}</a>
          </Button>
        </div>
      </main>
    );
  }

  const header = (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-card/95 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 sm:gap-5 sm:px-6">
        <a href="/" aria-label="KamerBiz home" className="shrink-0 rounded-lg">
          <Logo compact className="max-[359px]:[&>span]:hidden" />
        </a>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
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

        {cartCount > 0 && !checkout && !reference && (
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => openCheckout()}
            className="relative size-11 rounded-full"
          >
            <ShoppingBag className="size-4" aria-hidden="true" />
            <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-accent px-1 py-0.5 text-[10px] font-bold text-accent-foreground tabular-nums ring-2 ring-card">
              {cartCount}
            </span>
            <span className="sr-only">{t.basket}</span>
          </Button>
        )}
      </div>
      {agentSelection && (
        <div className="mx-auto max-w-7xl px-4 py-2 text-sm">
          <a
            className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
            href={agentSelection!}
          >
            {lang === "fr"
              ? "Retour à la sélection de votre agent"
              : "Back to your agent’s selection"}
          </a>
        </div>
      )}
      {resumeUrl && !checkout && !reservation && !reference && (
        <div className="border-t border-border/60 bg-secondary/40">
          <div className="mx-auto w-full max-w-7xl px-4 py-2 sm:px-6">
            <a
              href={resumeUrl}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              {t.resumeOrder}
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      )}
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
            <Button asChild variant="accent">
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
                setCheckout(false);
                closeProduct();
              }}
            >
              {t.continueShopping}
            </Button>
          </div>
          {shareOrder?.statusUrl && (
            <div className="mt-4">
              <CustomerReceipt order={shareOrder} storeName={store.name} language={lang} />
            </div>
          )}
        </section>
      </main>
    );
  }

  if (reservation) {
    return (
      <main className="surface-paper flex min-h-screen flex-col">
        {header}
        <section className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
          <CheckoutPayment
            reservation={reservation}
            language={lang}
            onSubmitted={() => {
              setReference(reservation.reference);
              setTrackingUrl(reservation.trackingUrl);
              if (!buyNow) setCart({});
              reservationRequest.current = null;
              setReservation(null);
              setCheckout(false);
              setBuyNow(null);
              void refreshCheckout();
            }}
            onCancelled={() => {
              rememberCheckout("");
              reservationRequest.current = null;
              setReservation(null);
              setCheckout(false);
              setBuyNow(null);
              closeProduct();
              void refreshCheckout();
            }}
          />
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
            disabled={busy}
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
                        disabled={busy}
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
                        disabled={busy}
                        onChange={(event) => setPhone(event.target.value)}
                        maxLength={32}
                        autoComplete="tel"
                        inputMode="tel"
                      />
                    </Label>
                  </div>

                  <fieldset disabled={busy}>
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
                              name="fulfilment"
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
                        disabled={busy}
                        rows={2}
                        value={address}
                        onChange={(event) => setAddress(event.target.value)}
                        maxLength={1000}
                        autoComplete="street-address"
                      />
                    </Label>
                  )}

                  <fieldset disabled={busy} className="space-y-2">
                    <legend className="text-sm font-semibold">{t.paymentOptions}</legend>
                    {paymentMethods.length ? (
                      paymentMethods.map((option) => (
                        <label
                          key={option.id}
                          className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 text-sm"
                        >
                          <input
                            type="radio"
                            name="payment-method"
                            checked={option.id === paymentMethodId}
                            onChange={() => setCheckoutMethod(option.id)}
                          />
                          <PaymentMark type={option.type} />
                          {paymentLabel(option.type, t.unknownPaymentMethod)}
                        </label>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">{t.noPaymentOptions}</p>
                    )}
                  </fieldset>

                  {error && (
                    <p role="alert" className="text-xs text-destructive">
                      {error}
                    </p>
                  )}

                  <p className="flex items-center justify-between gap-3 border-t border-border/70 pt-4 font-semibold lg:hidden">
                    {t.orderTotal}
                    <span className="tabular-nums">{displayAmount(total)}</span>
                  </p>

                  <p className="text-xs text-muted-foreground">{t.networkFees}</p>
                  <Button
                    className="w-full rounded-full"
                    size="lg"
                    variant="accent"
                    disabled={busy || orderLines.length === 0 || !paymentMethodId}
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
                    {orderLines.map((product) => (
                      <li key={product.id} className="flex items-start gap-3">
                        <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-secondary">
                          {product.imageUrl && !failedImages.has(product.imageUrl) ? (
                            <img
                              src={product.imageUrl}
                              onError={() =>
                                setFailedImages((current) =>
                                  new Set(current).add(product.imageUrl!),
                                )
                              }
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
                            {money(product.price)} × {lineQuantity(product)}
                          </p>
                          {!buyNow && (
                            <div className="mt-2 flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                aria-label={t.decrease}
                                className="grid size-6 place-items-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
                                onClick={() =>
                                  setCart((current) => ({
                                    ...current,
                                    [product.id]: Math.max(0, lineQuantity(product) - 1),
                                  }))
                                }
                              >
                                <Minus className="size-3" aria-hidden="true" />
                              </button>
                              <span className="w-5 text-center text-xs font-semibold tabular-nums">
                                {lineQuantity(product)}
                              </span>
                              <button
                                type="button"
                                disabled={busy}
                                aria-label={t.increase}
                                className="grid size-6 place-items-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
                                onClick={() =>
                                  setCart((current) => ({
                                    ...current,
                                    [product.id]: Math.min(
                                      product.stockQuantity,
                                      100,
                                      lineQuantity(product) + 1,
                                    ),
                                  }))
                                }
                              >
                                <Plus className="size-3" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                        <strong className="shrink-0 text-xs font-bold tabular-nums">
                          {displayAmount(minorUnits(product.price) * BigInt(lineQuantity(product)))}
                        </strong>
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-5 space-y-2 border-t border-border/70 pt-4 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{t.subtotal}</dt>
                      <dd className="tabular-nums">{displayAmount(subtotal)}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{t.fulfilment}</dt>
                      <dd className="text-right">
                        {method === "DELIVERY" ? t.delivery : t.pickup}
                      </dd>
                    </div>
                    {method === "DELIVERY" && (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">{t.deliveryFee}</dt>
                        <dd className="tabular-nums">{money(deliveryFee)}</dd>
                      </div>
                    )}
                    <div className="hidden items-center justify-between gap-3 border-t border-border/70 pt-3 lg:flex">
                      <dt className="text-sm font-semibold">{t.orderTotal}</dt>
                      <dd className="text-base font-bold tabular-nums">{displayAmount(total)}</dd>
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
    if (directLoading)
      return (
        <main className="grid min-h-screen place-items-center bg-background">
          <p role="status">{t.loading}</p>
        </main>
      );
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
      <main className="surface-paper flex min-h-screen flex-col">
        {header}
        <section className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-9">
          <nav
            aria-label={t.breadcrumb}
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
                    setCategory(activeProduct.category?.trim() || "all");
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
              <ProductGallery
                key={activeProduct.id}
                images={
                  activeProduct.imageUrls ??
                  (activeProduct.imageUrl ? [activeProduct.imageUrl] : [])
                }
                name={activeProduct.name}
                language={lang}
              />
            </div>

            <div className="flex flex-col">
              <div className="flex flex-wrap items-center gap-2">
                {activeProduct.category && (
                  <Badge variant="outline">{activeProduct.category}</Badge>
                )}
                <Badge variant="outline">{stock.label}</Badge>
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

              {activeProduct.stockQuantity > 0 && (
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
                        disabled={quantity >= Math.min(activeProduct.stockQuantity, 100)}
                        onClick={() =>
                          setQuantity((current) =>
                            Math.min(activeProduct.stockQuantity, 100, current + 1),
                          )
                        }
                      >
                        <Plus className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <Button
                    size="lg"
                    variant="accent"
                    className="flex-1 rounded-full sm:flex-none"
                    disabled={activeProduct.stockQuantity < 1}
                    onClick={() => openCheckout({ id: activeProduct.id, quantity })}
                  >
                    {t.buyNow}
                    <ArrowRight aria-hidden="true" />
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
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
              )}

              {activeProduct.stockQuantity < 1 && activeProduct.stockAlertsAvailable && (
                <StockAlertForm slug={slug} productId={activeProduct.id} language={lang} />
              )}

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
                      onClick={(event) => openProduct(product.id, event)}
                      aria-label={product.name}
                      className="block aspect-[4/3] overflow-hidden bg-secondary"
                    >
                      {product.imageUrl && !failedImages.has(product.imageUrl) ? (
                        <img
                          src={product.imageUrl}
                          onError={() =>
                            setFailedImages((current) => new Set(current).add(product.imageUrl!))
                          }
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
                        onClick={(event) => openProduct(product.id, event)}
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
    <main className={`surface-paper flex min-h-screen flex-col ${cartCount ? "pb-20" : ""}`}>
      {header}

      <section aria-labelledby="store-name" className="border-b border-border/70 bg-card">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 px-4 py-6 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:gap-x-6 sm:px-6 sm:py-8">
          <div className="grid size-18 place-items-center overflow-hidden rounded-2xl border border-border/70 bg-white p-3 sm:size-24">
            {store.logoUrl && !failedImages.has(store.logoUrl) ? (
              <LogoPreview
                src={store.logoUrl}
                name={store.name}
                language={lang}
                onError={() => setFailedImages((current) => new Set(current).add(store.logoUrl!))}
              />
            ) : (
              <span className="font-display text-4xl font-semibold text-brand-forest">
                {store.name.slice(0, 1)}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <h1
              id="store-name"
              className="display-title text-3xl leading-tight break-words text-brand-forest sm:text-4xl"
            >
              {store.name}
            </h1>
            <PublicVerificationBadge slug={store.slug} language={lang} />
            {location && (
              <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="size-4 shrink-0" aria-hidden="true" />
                {location}
              </p>
            )}
          </div>
          {store.description && (
            <p className="col-span-2 max-w-2xl text-sm leading-relaxed break-words text-muted-foreground sm:col-start-2">
              {store.description}
            </p>
          )}
          {(whatsappHref || store.phone) && (
            <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1 sm:col-start-3 sm:row-start-1">
              {whatsappHref && (
                <Button asChild variant="outline" className="rounded-full">
                  <a href={whatsappHref} target="_blank" rel="noreferrer">
                    <MessageCircle aria-hidden="true" />
                    {t.whatsapp}
                  </a>
                </Button>
              )}
              {store.phone && (
                <Button asChild variant="outline" className="rounded-full">
                  <a href={"tel:" + store.phone}>
                    <Phone aria-hidden="true" />
                    {t.call}
                  </a>
                </Button>
              )}
            </div>
          )}
        </div>
      </section>

      <section
        id="products"
        aria-labelledby="catalogue-title"
        className="mx-auto w-full max-w-7xl scroll-mt-24 px-4 py-6 sm:px-6 sm:py-8"
      >
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="catalogue-title" className="display-title text-3xl text-brand-forest sm:text-4xl">
            {t.catalogueTitle}
          </h2>
          <p role="status" className="text-sm text-muted-foreground">
            {visibleProducts.length} {visibleProducts.length === 1 ? t.product : t.products}
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-6">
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
            </div>
          </aside>

          <div className="min-w-0">
            <div role="search" className="mb-3 flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  className="h-11 rounded-full pl-10"
                  placeholder={t.search}
                  aria-label={t.search}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <label className="relative block">
                <span className="sr-only">{t.sort}</span>
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as Sort)}
                  className="h-11 w-full appearance-none rounded-full border border-input bg-card pl-4 pr-9 text-sm font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <option value="default">{t.sortDefault}</option>
                  <option value="price-asc">{t.sortPriceAsc}</option>
                  <option value="price-desc">{t.sortPriceDesc}</option>
                  <option value="name">{t.sortName}</option>
                </select>
                <ChevronDownMark />
              </label>
            </div>

            <div
              role="group"
              aria-label={t.categories}
              className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:hidden"
            >
              <button
                type="button"
                aria-pressed={category === "all"}
                onClick={() => setCategory("all")}
                className={`min-h-11 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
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
                  aria-pressed={category === item.name}
                  onClick={() => setCategory(item.name)}
                  className={`min-h-11 max-w-[16rem] shrink-0 truncate rounded-full border px-3.5 text-xs font-semibold transition-colors ${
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
              <div className="grid gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {visibleProducts.map((product) => {
                  const stock = stockState(product, t);
                  const inCart = cart[product.id] ?? 0;
                  return (
                    <article
                      key={product.id}
                      className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card transition-shadow hover:shadow-card"
                    >
                      <a
                        href={`/store/${store.slug}/p/${product.id}`}
                        onClick={(event) => openProduct(product.id, event)}
                        aria-label={product.name}
                        className="relative block aspect-[5/4] overflow-hidden bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                      >
                        {product.imageUrl && !failedImages.has(product.imageUrl) ? (
                          <img
                            src={product.imageUrl}
                            onError={() =>
                              setFailedImages((current) => new Set(current).add(product.imageUrl!))
                            }
                            alt={product.name}
                            loading="lazy"
                            decoding="async"
                            className="size-full object-cover transition-transform duration-500 ease-out-expo group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="grid size-full place-items-center font-display text-5xl text-brand-forest/35">
                            {product.name.slice(0, 1)}
                          </div>
                        )}
                        {(product.imageUrls?.length ?? 0) > 1 && (
                          <span className="absolute bottom-2 left-2 rounded-full bg-card/95 px-2 py-1 text-xs">
                            {product.imageUrls!.length} photos
                          </span>
                        )}
                        <span
                          className={`absolute right-2 top-2 rounded-full px-2 py-1 text-[11px] font-semibold ${stock.tone}`}
                        >
                          {stock.label}
                        </span>
                      </a>
                      <div className="flex flex-1 flex-col gap-1.5 p-2.5 sm:p-3.5">
                        {product.category && (
                          <p className="truncate text-xs text-muted-foreground">
                            {product.category}
                          </p>
                        )}
                        <a
                          href={`/store/${store.slug}/p/${product.id}`}
                          onClick={(event) => openProduct(product.id, event)}
                          className="line-clamp-2 block min-h-10 text-sm font-semibold leading-5 break-words hover:underline"
                        >
                          {product.name}
                        </a>
                        <p className="mb-1 text-base font-bold tracking-tight text-brand-forest tabular-nums">
                          {money(product.price)}
                        </p>
                        <Button
                          variant="default"
                          className="mt-auto h-auto min-h-11 w-full gap-1.5 rounded-lg px-2 py-2 text-xs whitespace-normal"
                          onClick={() => openCheckout({ id: product.id, quantity: 1 })}
                          aria-label={`${t.buyNow}: ${product.name}`}
                        >
                          {t.buyNow}
                        </Button>
                        <Button
                          variant="outline"
                          className="h-auto min-h-11 w-full gap-1.5 rounded-lg px-2 py-2 text-xs whitespace-normal"
                          disabled={inCart >= Math.min(product.stockQuantity, 100)}
                          onClick={() => addToCart(product)}
                          aria-label={`${t.addLong}: ${product.name}`}
                        >
                          <ShoppingBag className="size-3.5" aria-hidden="true" />
                          {t.addLong}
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
                title={products.length ? t.empty : t.noProducts}
                description={products.length ? t.emptyHelp : undefined}
                action={
                  products.length ? (
                    <Button variant="outline" onClick={clearFilters}>
                      {t.clear}
                    </Button>
                  ) : undefined
                }
              />
            )}
          </div>
        </div>
      </section>

      <footer className="mt-auto border-t border-border/60 px-4 py-4 text-xs text-muted-foreground">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span>{store.name}</span>
            {store.phone && (
              <a href={`tel:${store.phone}`} className="underline underline-offset-4">
                {store.phone}
              </a>
            )}
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-4"
              >
                {t.whatsapp}
              </a>
            )}
          </div>
          <a href="/" className="rounded underline-offset-4 hover:underline">
            {lang === "fr" ? "Propulsé par KamerBiz" : "Powered by KamerBiz"}
          </a>
        </div>
      </footer>

      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/92 px-4 py-3 shadow-[0_-10px_30px_-24px_rgb(23_61_50/0.6)] backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4">
            <div className="min-w-0">
              <p role="status" className="text-xs text-muted-foreground">
                {cartCount} {cartCount === 1 ? t.item : t.items}
              </p>
              <p className="text-sm font-bold tabular-nums">{displayAmount(cartTotal)}</p>
            </div>
            <Button className="rounded-full" variant="accent" onClick={() => openCheckout()}>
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
      aria-pressed={active}
      className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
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
      <span className="min-w-0 flex-1 break-words">{label}</span>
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
