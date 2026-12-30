import { request } from "../network/request.mjs";
import { useEffect, useState, type MouseEvent } from "react";
import { ArrowRight, Search } from "lucide-react";
import LogoPreview from "@/components/LogoPreview";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { useLanguage } from "@/lib/language";
import { displayAmount, minorUnits } from "./checkoutAmounts.mjs";
import { rememberStore, rememberAgent } from "./recentStores.mjs";
type Product = {
  productId: string;
  name: string;
  businessName: string;
  city: string | null;
  category: string | null;
  price: string;
  imageUrl: string | null;
  referralUrl: string;
};
type Profile = {
  name: string;
  introduction: string;
  photoUrl: string | null;
  products: Product[];
  hasNext: boolean;
};
export default function AgentStorefrontPage() {
  const [language, setLanguage] = useLanguage();
  const fr = language === "fr";
  const slug = window.location.pathname.split("/")[2] ?? "";
  const [query, setQuery] = useState(
    () => new URLSearchParams(window.location.search).get("q") ?? "",
  );
  const [search, setSearch] = useState(query);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ value?: Profile; status?: number }>();
  const [broken, setBroken] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState<string>();
  const [visitFailed, setVisitFailed] = useState(false);
  useEffect(() => {
    let current = true;
    const abort = new AbortController();
    setResult(undefined);
    void request(
      `/api/v1/public/agents/${encodeURIComponent(slug)}?q=${encodeURIComponent(search)}&page=${page}`,
      { cache: "no-store", signal: abort.signal },
    )
      .then(async (response) => {
        if (!response.ok) {
          if (current) setResult({ status: response.status });
          return;
        }
        const value = (await response.json()) as Profile;
        if (current) {
          setResult({ value });
          document.title = value.name + " · KamerBiz";
          rememberStore(value.name, "/agents/" + slug);
        }
      })
      .catch(() => {
        if (current) setResult({ status: 0 });
      });
    return () => {
      current = false;
      abort.abort();
    };
  }, [slug, search, page, revision]);
  async function visit(event: MouseEvent<HTMLAnchorElement>, product: Product) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    event.preventDefault();
    if (busy) return;
    setBusy(product.productId);
    setVisitFailed(false);
    try {
      const response = await request(product.referralUrl, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const target = new URL(response.url);
      if (
        !response.ok ||
        target.origin !== window.location.origin ||
        !target.pathname.startsWith("/store/")
      )
        throw new Error();
      const storePath = target.pathname.split("/").slice(0, 3).join("/");
      rememberAgent(storePath, slug);
      window.location.assign(target.href);
    } catch {
      setVisitFailed(true);
      setRevision((v) => v + 1);
      setBusy(undefined);
    }
  }
  const profile = result?.value;
  return (
    <div className="agent-storefront min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <a href="/" aria-label={fr ? "Accueil KamerBiz" : "KamerBiz home"}>
            <Logo compact />
          </a>
          <div className="flex items-center gap-2">
            <div role="group" aria-label={fr ? "Langue" : "Language"} className="flex gap-1">
              {(["en", "fr"] as const).map((value) => (
                <Button
                  key={value}
                  size="sm"
                  variant={language === value ? "default" : "ghost"}
                  aria-pressed={language === value}
                  onClick={() => setLanguage(value)}
                >
                  {value.toUpperCase()}
                </Button>
              ))}
            </div>
            <ThemeToggle label={fr ? "Changer de thème" : "Switch theme"} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-7 px-4 py-6 sm:px-6 sm:py-10">
        {!result ? (
          <div role="status" className="h-48 animate-pulse rounded-2xl bg-secondary/60">
            <span className="sr-only">
              {fr ? "Chargement de la vitrine…" : "Loading storefront…"}
            </span>
          </div>
        ) : !profile ? (
          <Card className="space-y-4 p-8">
            <h1 className="text-2xl font-semibold">
              {result.status === 404
                ? fr
                  ? "Vitrine indisponible"
                  : "Storefront unavailable"
                : fr
                  ? "Impossible d’ouvrir cette vitrine"
                  : "Could not open this storefront"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {fr
                ? "Réessayez plus tard ou demandez un lien à jour à l’agent."
                : "Try again later or ask the agent for an updated link."}
            </p>
            <Button variant="outline" onClick={() => setRevision((v) => v + 1)}>
              {fr ? "Réessayer" : "Try again"}
            </Button>
          </Card>
        ) : (
          <>
            <section className="rounded-2xl border bg-card p-5 sm:p-7">
              <div className="flex items-start gap-4 sm:gap-5">
                <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border bg-white p-2 text-3xl font-semibold text-[#24523d] sm:size-24">
                  {profile.photoUrl && !broken.has(profile.photoUrl) ? (
                    <LogoPreview
                      src={profile.photoUrl}
                      name={profile.name}
                      language={language}
                      onError={() => setBroken((values) => new Set([...values, profile.photoUrl!]))}
                    />
                  ) : (
                    profile.name.slice(0, 1).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">
                    {fr ? "Agent commercial indépendant" : "Independent sales agent"}
                  </p>
                  <h1 className="mt-1 break-words font-display text-3xl font-semibold sm:text-4xl">
                    {profile.name}
                  </h1>
                  {profile.introduction && (
                    <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                      {profile.introduction}
                    </p>
                  )}
                </div>
              </div>
              <p className="mt-5 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
                {fr
                  ? "Chaque produit est vendu et livré par la boutique indiquée. Choisissez un produit pour acheter auprès de son vendeur."
                  : "Each product is sold and fulfilled by the business shown. Choose a product to buy from its seller."}
              </p>
            </section>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setSearch(query);
                setPage(0);
                const url = new URL(window.location.href);
                if (query) url.searchParams.set("q", query);
                else url.searchParams.delete("q");
                window.history.replaceState(null, "", url);
              }}
              className="flex flex-wrap items-end gap-2"
            >
              <Label className="min-w-0 flex-1">
                {fr ? "Rechercher dans la sélection" : "Search this selection"}
                <Input
                  value={query}
                  maxLength={160}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={fr ? "Produit, boutique ou ville" : "Product, business or city"}
                />
              </Label>
              <Button type="submit" variant="outline">
                <Search className="size-4" aria-hidden="true" />
                {fr ? "Rechercher" : "Search"}
              </Button>
            </form>
            {visitFailed && (
              <p role="alert" className="rounded-xl border p-3 text-sm">
                {fr
                  ? "Ce produit n’est plus disponible ou la connexion a échoué. La sélection a été actualisée."
                  : "This product is no longer available or the connection failed. The selection has been refreshed."}
              </p>
            )}
            {!profile.products.length ? (
              <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                {search
                  ? fr
                    ? "Aucun produit ne correspond à cette recherche."
                    : "No products match this search."
                  : fr
                    ? "Aucun produit disponible pour le moment. Revenez plus tard."
                    : "No products are available right now. Please check again later."}
              </p>
            ) : (
              <section
                aria-label={fr ? "Produits sélectionnés" : "Selected products"}
                className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4"
              >
                {profile.products.map((product) => (
                  <Card key={product.productId} className="flex min-w-0 flex-col overflow-hidden">
                    <div className="grid aspect-square place-items-center bg-white p-3">
                      {product.imageUrl && !broken.has(product.imageUrl) ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          loading="lazy"
                          className="size-full object-contain"
                          onError={() =>
                            setBroken((values) => new Set([...values, product.imageUrl!]))
                          }
                        />
                      ) : (
                        <span className="text-4xl font-semibold text-[#24523d]">
                          {product.name.slice(0, 1)}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
                      <h2 className="min-h-10 break-words text-sm font-semibold">{product.name}</h2>
                      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {fr ? "Vendu par" : "Sold by"} {product.businessName}
                        {product.city ? " · " + product.city : ""}
                      </p>
                      <p className="mt-auto pt-2 text-sm font-bold tabular-nums">
                        {displayAmount(minorUnits(product.price))}
                      </p>
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="mt-1 h-auto min-h-11 w-full whitespace-normal text-center"
                        disabled={Boolean(busy)}
                      >
                        <a
                          href={product.referralUrl}
                          onClick={(event) => void visit(event, product)}
                          aria-label={
                            (fr ? "Voir le produit" : "View product") + " · " + product.name
                          }
                          aria-disabled={Boolean(busy)}
                        >
                          {fr ? "Voir le produit" : "View product"}
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </a>
                      </Button>
                    </div>
                  </Card>
                ))}
              </section>
            )}
            {(page > 0 || profile.hasNext) && (
              <nav
                aria-label={fr ? "Pages de la sélection" : "Selection pages"}
                className="flex flex-wrap justify-center gap-2"
              >
                <Button
                  variant="outline"
                  disabled={!page}
                  onClick={() => setPage((value) => value - 1)}
                >
                  {fr ? "Précédent" : "Previous page"}
                </Button>
                <Button
                  variant="outline"
                  disabled={!profile.hasNext}
                  onClick={() => setPage((value) => value + 1)}
                >
                  {fr ? "Suivant" : "Next page"}
                </Button>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  );
}
