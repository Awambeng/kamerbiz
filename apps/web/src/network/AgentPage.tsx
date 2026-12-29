import { useState, type FormEvent } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/utils";
import type { Language } from "@/lib/language";
import { Feedback, json, Pager, read, useMutation, useResource } from "./data";
import PerformanceReport from "./Performance";
import SharingKit from "./SharingKit";
import Ledger from "./Ledger";
import AgentStorefront from "./AgentStorefront";
import { AgentSettlements } from "./Settlement";

type Profile = {
  enrolled: boolean;
  payoutPhone: string | null;
  payoutName: string | null;
  canEnroll: boolean;
  salesCode?: string | null;
};
type Offer = {
  productId: string;
  name: string;
  description: string | null;
  category: string | null;
  price: number;
  imageUrl: string | null;
  businessName: string;
  storeSlug: string;
  kind: string;
  value: number;
  conditions: string | null;
  attributionDays: number;
};
type Metrics = {
  clicks: number;
  attributedOrders: number;
  pending: number;
  payable: number;
  paid: number;
};
const words = {
  en: {
    material: "Open product image",
    details: "Product details",
    title: "Sales agent workspace",
    enroll: "Become a sales agent",
    intro:
      "Promote products from participating stores. Vendors pay you directly for qualifying sales.",
    phone: "Payout phone number",
    save: "Save profile",
    profile: "Payout profile",
    payoutName: "Name registered on the Mobile Money account",
    separate: "Use a separate account to register as a sales agent.",
    back: "Go to business workspace",
    offers: "Products to promote",
    storefront: "My storefront",
    promotions: "My promotions",
    allCategories: "All categories",
    activity: "My activity",
    search: "Search products or vendors",
    category: "Category",
    filter: "Filter",
    none: "No eligible products match these filters.",
    commission: "Commission",
    perUnit: "per unit",
    sales: "of eligible item sales",
    generate: "Create referral link",
    link: "Your referral link",
    copy: "Copy link",
    copied: "Copied",
    share: "Share link",
    copyHelp: "Select and copy the link to share it.",
    clicks: "Referral clicks",
    attributedOrders: "Attributed orders",
    pending: "Pending commissions",
    payable: "Payable commissions",
    paid: "Paid commissions",
    view: "View product",
  },
  fr: {
    material: "Ouvrir la photo du produit",
    details: "Détails du produit",
    title: "Espace agent commercial",
    enroll: "Devenir agent commercial",
    intro:
      "Faites la promotion des produits des boutiques participantes. Les vendeurs vous versent directement les commissions sur les ventes admissibles.",
    phone: "Numéro de téléphone de versement",
    save: "Enregistrer le profil",
    profile: "Coordonnées de versement",
    payoutName: "Nom enregistré sur le compte Mobile Money",
    separate: "Utilisez un compte distinct pour vous inscrire comme agent commercial.",
    back: "Ouvrir l’espace entreprise",
    offers: "Produits à promouvoir",
    storefront: "Ma vitrine",
    promotions: "Mes promotions",
    allCategories: "Toutes les catégories",
    activity: "Mon activité",
    search: "Rechercher un produit ou un vendeur",
    category: "Catégorie",
    filter: "Filtrer",
    none: "Aucun produit admissible ne correspond à ces filtres.",
    commission: "Commission",
    perUnit: "par unité",
    sales: "des ventes d’articles admissibles",
    generate: "Créer un lien de parrainage",
    link: "Votre lien de parrainage",
    copy: "Copier le lien",
    copied: "Copié",
    share: "Partager le lien",
    copyHelp: "Sélectionnez et copiez le lien pour le partager.",
    clicks: "Clics sur les liens",
    attributedOrders: "Commandes attribuées",
    pending: "Commissions en attente",
    payable: "Commissions à verser",
    paid: "Commissions versées",
    view: "Voir le produit",
  },
};
function Offers({ language }: { language: Language }) {
  const t = words[language];
  const [sharing, setSharing] = useState<string | null>(null);
  const api = useApi();
  const [query, setQuery] = useState({ q: "", category: "" });
  const [page, setPage] = useState(0);
  const mutation = useMutation();
  const offers = useResource<Offer[]>(
    "/agent/offers?" + new URLSearchParams({ ...query, page: String(page) }),
    mutation.revision,
    true,
  );
  const categories = useResource<string[]>("/agent/offer-categories", mutation.revision);
  const [link, setLink] = useState<{ id: string; url: string } | null>(null);
  const [notice, setNotice] = useState("");
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setQuery({
      q: String(form.get("q") ?? "").trim(),
      category: String(form.get("category") ?? "").trim(),
    });
    setPage(0);
    setLink(null);
  }
  async function generate(offer: Offer) {
    await mutation.run(async () => {
      const result = await read<{ url: string }>(api, "/agent/links/" + offer.productId, {
        method: "POST",
      });
      const url = new URL(result.url, window.location.origin);
      if (
        url.origin !== window.location.origin ||
        !url.pathname.startsWith("/api/v1/public/referrals/")
      )
        throw new Error();
      setLink({ id: offer.productId, url: url.href });
      setNotice("");
    });
  }
  return (
    <section className="space-y-4">
      {sharing && (
        <SharingKit
          key={sharing}
          productId={sharing}
          language={language}
          onClose={() => setSharing(null)}
        />
      )}
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 rounded-xl border bg-card p-3 sm:grid-cols-[2fr_1fr_auto]"
        onSubmit={search}
        onReset={() => {
          setQuery({ q: "", category: "" });
          setPage(0);
          setLink(null);
        }}
      >
        <Label className="col-span-2 sm:col-span-1">
          {t.search}
          <Input name="q" type="search" maxLength={120} />
        </Label>
        <Label>
          {t.category}
          <select
            aria-label={t.category}
            name="category"
            className="h-10 w-full rounded-md border bg-background px-3 text-sm"
          >
            <option value="">{t.allCategories}</option>
            {categories?.value?.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </Label>
        <div className="flex gap-2">
          <Button>{t.filter}</Button>
          {(query.q || query.category) && (
            <Button type="reset" variant="ghost">
              {language === "fr" ? "Effacer" : "Clear filters"}
            </Button>
          )}
        </div>
      </form>
      <Feedback
        language={language}
        loading={!offers}
        status={offers?.status ?? categories?.status ?? mutation.status}
        retry={mutation.refresh}
      />
      {offers?.value?.length === 0 && (
        <EmptyState
          title={
            query.q || query.category
              ? t.none
              : language === "fr"
                ? "Aucun produit à promouvoir pour le moment."
                : "No products are available to promote yet."
          }
        />
      )}
      <div className="grid items-start gap-3 xl:grid-cols-2">
        {offers?.value?.map((o) => (
          <Card className="min-w-0 space-y-3 p-3 sm:p-4" key={o.productId} data-agent-offer>
            <div className="flex min-w-0 items-start gap-3">
              {o.imageUrl && (
                <a
                  href={o.imageUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${t.material}: ${o.name}`}
                  className="shrink-0"
                >
                  <img
                    src={o.imageUrl}
                    alt=""
                    loading="lazy"
                    className="size-16 rounded-lg object-cover sm:size-20"
                  />
                </a>
              )}
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-sm font-semibold">
                  <a
                    href={"/store/" + encodeURIComponent(o.storeSlug) + "/p/" + o.productId}
                    className="hover:underline"
                  >
                    {o.name}
                  </a>
                </h3>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {o.businessName} {o.category && "· " + o.category}
                </p>
                <p className="mt-1 text-sm font-semibold tabular-nums">{formatMoney(o.price)}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <p className="font-semibold text-primary">
                {t.commission} ·{" "}
                {o.kind === "PERCENT" ? o.value + "%" : formatMoney(o.value) + " " + t.perUnit}
              </p>
              <p className="text-muted-foreground">
                {language === "fr"
                  ? `Attribution · ${o.attributionDays} jours`
                  : `Attribution · ${o.attributionDays} days`}
              </p>
            </div>
            {(o.description || o.conditions) && (
              <details className="text-sm">
                <summary className="min-h-11 cursor-pointer py-3 font-medium">{t.details}</summary>
                <div className="space-y-2 pb-2 text-muted-foreground">
                  {o.description && <p className="break-words">{o.description}</p>}
                  {o.conditions && <p className="break-words">{o.conditions}</p>}
                </div>
              </details>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                className="h-auto min-h-11 min-w-0 flex-1 whitespace-normal px-3 py-2 text-xs leading-snug sm:text-sm"
                onClick={() => setSharing(o.productId)}
              >
                {language === "fr" ? "Kit de partage" : "Sharing kit"}
              </Button>
              {link?.id !== o.productId && (
                <Button
                  type="button"
                  disabled={mutation.busy}
                  className="h-auto min-h-11 min-w-0 flex-1 whitespace-normal px-3 py-2 text-xs leading-snug sm:text-sm"
                  onClick={() => void generate(o)}
                >
                  {t.generate}
                </Button>
              )}
            </div>
            {link?.id === o.productId ? (
              <div className="space-y-2">
                <Label>
                  {t.link}
                  <Input readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    className="min-h-11"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(link.url);
                        setNotice(t.copied);
                      } catch {
                        setNotice(t.copyHelp);
                      }
                    }}
                  >
                    {t.copy}
                  </Button>
                  <a
                    href={"https://wa.me/?text=" + encodeURIComponent(o.name + " " + link.url)}
                    rel="noreferrer"
                    target="_blank"
                    className="inline-flex min-h-11 items-center px-2 text-sm text-primary underline"
                  >
                    WhatsApp
                  </a>
                  <a
                    href={
                      "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(link.url)
                    }
                    rel="noreferrer"
                    target="_blank"
                    className="inline-flex min-h-11 items-center px-2 text-sm text-primary underline"
                  >
                    Facebook
                  </a>
                  {typeof navigator.share === "function" && (
                    <Button
                      size="sm"
                      className="min-h-11"
                      variant="ghost"
                      onClick={async () => {
                        try {
                          await navigator.share({ title: o.name, url: link.url });
                        } catch (e) {
                          if (!(e instanceof DOMException && e.name === "AbortError"))
                            setNotice(t.copyHelp);
                        }
                      }}
                    >
                      {t.share}
                    </Button>
                  )}
                </div>
                {notice && (
                  <p role="status" className="text-sm">
                    {notice}
                  </p>
                )}
              </div>
            ) : null}
          </Card>
        ))}
      </div>
      {offers?.value && (
        <Pager language={language} page={page} count={offers.value.length} setPage={setPage} />
      )}
    </section>
  );
}
function AgentSalesCode({ code, language }: { code: string; language: Language }) {
  const [message, setMessage] = useState("");
  const fr = language === "fr";
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage(fr ? "Code copié." : "Code copied.");
    } catch {
      setMessage(fr ? "Sélectionnez et copiez le code." : "Select and copy the code.");
    }
  }
  return (
    <Card className="max-w-xl space-y-2 p-4">
      <div className="flex flex-wrap items-end gap-2">
        <Label className="min-w-0 flex-1">
          {fr ? "Votre code agent" : "Your agent code"}
          <Input
            readOnly
            value={code}
            className="font-mono"
            onFocus={(event) => event.currentTarget.select()}
          />
        </Label>
        <Button variant="outline" onClick={() => void copy()}>
          {fr ? "Copier le code" : "Copy code"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {fr
          ? "Partagez ce code pour les achats effectués en boutique."
          : "Share this code for purchases made in a shop."}
      </p>
      {message && (
        <p role="status" className="text-xs">
          {message}
        </p>
      )}
    </Card>
  );
}

export default function AgentPage({
  language,
  focus,
  payout,
}: {
  language: Language;
  focus?: string | null;
  payout?: boolean;
}) {
  const t = words[language];
  const api = useApi();
  const mutation = useMutation();
  const profile = useResource<Profile>("/agent/profile", mutation.revision);
  const [tab, setTab] = useState<"offers" | "promotions" | "storefront" | "activity" | "profile">(
    () => {
      const view = new URLSearchParams(window.location.search).get("tab");
      return view === "profile" ||
        view === "activity" ||
        view === "storefront" ||
        view === "promotions"
        ? view
        : "offers";
    },
  );
  const [revision, setRevision] = useState(0);
  const metrics = useResource<Metrics>(
    profile?.value?.enrolled && tab === "activity" ? "/agent/metrics" : null,
    revision,
  );
  function selectTab(value: typeof tab) {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", value);
    window.history.replaceState(null, "", url);
    setTab(value);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payoutPhone = String(form.get("payoutPhone")).trim();
    const payoutName = String(form.get("payoutName")).trim();
    await mutation.run(async () => {
      await read(api, "/agent/profile", json("PUT", { payoutPhone, payoutName }));
      if (!profile?.value?.enrolled) selectTab("offers");
    });
  }
  return (
    <section className="min-w-0 space-y-4">
      <header>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h1>
        {!profile?.value?.enrolled && (
          <p className="mt-2 text-sm text-muted-foreground">{t.intro}</p>
        )}
      </header>
      <Feedback
        language={language}
        loading={!profile}
        status={profile?.status ?? mutation.status}
        retry={mutation.refresh}
      />
      {profile?.value?.enrolled && (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {(["offers", "promotions", "storefront", "activity", "profile"] as const).map((key) => (
            <Button
              key={key}
              className="h-auto min-h-11 min-w-0 whitespace-normal px-3 py-2 text-xs leading-snug sm:text-sm"
              aria-pressed={tab === key}
              variant={tab === key ? "default" : "outline"}
              onClick={() => selectTab(key)}
            >
              {t[key]}
            </Button>
          ))}
        </div>
      )}
      {profile?.value?.enrolled &&
        profile.value.salesCode &&
        (tab === "offers" || tab === "profile") && (
          <AgentSalesCode code={profile.value.salesCode} language={language} />
        )}
      {profile?.value && !profile.value.canEnroll && (
        <Card className="space-y-3 p-5">
          <p>{t.separate}</p>
          <Button asChild>
            <a href="/workspace/overview">{t.back}</a>
          </Button>
        </Card>
      )}
      {profile?.value?.canEnroll && (!profile.value.enrolled || tab === "profile") && (
        <Card className="max-w-md p-5">
          <form onSubmit={save} className="grid gap-4">
            <Label>
              {t.phone}
              <Input
                name="payoutPhone"
                type="tel"
                autoComplete="tel"
                pattern="(\+237)?6[0-9]{8}"
                placeholder="+2376XXXXXXXX"
                defaultValue={profile.value.payoutPhone ?? ""}
                required
              />
            </Label>
            <Label>
              {t.payoutName}
              <Input
                name="payoutName"
                autoComplete="name"
                maxLength={120}
                defaultValue={profile.value.payoutName ?? ""}
                required
              />
            </Label>
            <Button disabled={mutation.busy}>{profile.value.enrolled ? t.save : t.enroll}</Button>
          </form>
        </Card>
      )}
      {profile?.value?.enrolled && tab === "storefront" && <AgentStorefront language={language} />}
      {profile?.value?.enrolled && tab === "offers" && <Offers language={language} />}
      {profile?.value?.enrolled && tab === "promotions" && (
        <PerformanceReport language={language} revision={revision} />
      )}
      {profile?.value?.enrolled && tab === "activity" && (
        <>
          <Feedback
            language={language}
            loading={!metrics}
            status={metrics?.status}
            retry={() => setRevision((v) => v + 1)}
          />
          {metrics?.value && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {(["clicks", "attributedOrders", "pending", "payable", "paid"] as const).map(
                (key) => (
                  <Card className="min-w-0 p-3" key={key}>
                    <h3 className="text-xs text-muted-foreground">{t[key]}</h3>
                    <p className="mt-1 break-words font-bold tabular-nums">
                      {key === "clicks" || key === "attributedOrders"
                        ? metrics.value![key]
                        : formatMoney(metrics.value![key])}
                    </p>
                  </Card>
                ),
              )}
            </div>
          )}
          {!focus && <AgentSettlements language={language} revision={revision} />}
          <Ledger
            language={language}
            focus={focus}
            payout={payout}
            onChanged={() => setRevision((v) => v + 1)}
          />
          {!focus && (
            <details className="rounded-xl border border-border bg-card p-4">
              <summary className="cursor-pointer font-semibold">
                {language === "fr" ? "Performance des produits" : "Product performance"}
              </summary>
              <div className="mt-4">
                <PerformanceReport language={language} revision={revision} />
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}
