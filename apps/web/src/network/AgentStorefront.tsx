import { useEffect, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Copy, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Feedback, json, read, useMutation, useResource, Pager } from "./data";
import { displayAmount, minorUnits } from "@/storefront/checkoutAmounts.mjs";
import type { Language } from "@/lib/language";
type Product = {
  productId: string;
  name: string;
  businessName: string;
  price: string | number;
  imageUrl: string | null;
  eligible: boolean;
};
type Profile = {
  exists: boolean;
  name: string;
  slug: string;
  introduction: string;
  published: boolean;
  revision: number;
  hasPhoto: boolean;
  photoRevision: number;
  products: Product[];
};
type Offer = { productId: string; name: string; businessName: string; price: number };
const money = (value: string | number) => displayAmount(minorUnits(value));
function Photo({ profile, language }: { profile: Profile; language: Language }) {
  const api = useApi();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let current = true,
      objectUrl: string | undefined;
    const abort = new AbortController();
    setUrl(undefined);
    if (profile.hasPhoto)
      void api("/api/v1/agent/storefront/photo", { signal: abort.signal, cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error();
          const blob = await response.blob();
          if (current) {
            objectUrl = URL.createObjectURL(blob);
            setUrl(objectUrl);
          }
        })
        .catch(() => {});
    return () => {
      current = false;
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, profile.hasPhoto, profile.photoRevision]);
  return (
    <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border bg-white p-2 text-2xl font-semibold text-[#24523d]">
      {url ? (
        <img
          className="size-full object-contain"
          src={url}
          alt={language === "fr" ? "Photo de la vitrine" : "Storefront photo"}
        />
      ) : (
        profile.name.slice(0, 1).toUpperCase() || "K"
      )}
    </div>
  );
}
export default function AgentStorefront({ language }: { language: Language }) {
  const fr = language === "fr";
  const api = useApi();
  const mutation = useMutation();
  const resource = useResource<Profile>("/agent/storefront", mutation.revision, true);
  const profile = resource?.value;
  const busy = mutation.busy || Boolean(resource && resource.revision !== mutation.revision);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [offerRevision, setOfferRevision] = useState(0);
  const offers = useResource<Offer[]>(
    picking ? `/agent/offers?q=${encodeURIComponent(search)}&page=${page}` : null,
    offerRevision,
  );
  const path = "/agent/storefront";
  const link = profile?.exists ? window.location.origin + "/agents/" + profile.slug : "";
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    const form = new FormData(event.currentTarget);
    await mutation.run(async () => {
      await read(
        api,
        path,
        json("PUT", {
          name: form.get("name"),
          slug: String(form.get("slug")).trim().toLowerCase(),
          introduction: form.get("introduction"),
          expectedRevision: profile.revision,
        }),
      );
      setEditing(false);
    });
  }
  async function selection(ids: string[]) {
    if (!profile || busy) return;
    await mutation.run(async () => {
      await read(
        api,
        path + "/products",
        json("PUT", { productIds: ids, expectedRevision: profile.revision }),
      );
    });
  }
  function move(index: number, direction: number) {
    if (!profile) return;
    const ids = profile.products.map((p) => p.productId);
    [ids[index], ids[index + direction]] = [ids[index + direction], ids[index]];
    void selection(ids);
  }
  async function upload(file: File) {
    if (!profile) return;
    await mutation.run(async () => {
      const body = new FormData();
      body.append("file", file);
      await read(api, path + "/photo?expectedRevision=" + profile.revision, {
        method: "PUT",
        body,
      });
    });
  }
  async function visibility() {
    if (!profile) return;
    await mutation.run(async () => {
      await read(
        api,
        path + "/visibility",
        json("PATCH", { published: !profile.published, expectedRevision: profile.revision }),
      );
    });
  }
  async function copy() {
    setCopied(false);
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopyFailed(true);
    }
  }
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{fr ? "Votre vitrine" : "Your storefront"}</h2>
        <Button variant="outline" size="sm" disabled={busy} onClick={mutation.refresh}>
          {fr ? "Actualiser" : "Refresh storefront"}
        </Button>
      </div>
      <Feedback
        language={language}
        loading={!resource}
        status={resource?.status ?? mutation.status}
        retry={mutation.refresh}
      />
      {profile && !profile.exists && (
        <Card className="space-y-4 p-6">
          <h3 className="font-semibold">
            {fr ? "Une sélection, un seul lien" : "Your selection, one link"}
          </h3>
          <p className="max-w-xl text-sm text-muted-foreground">
            {fr
              ? "Présentez les produits de vos boutiques préférées. Les clients achètent auprès de chaque vendeur et les ventes admissibles vous rapportent une commission."
              : "Choose products from participating shops. Customers buy from each seller, and qualifying sales earn your commission."}
          </p>
          <Button onClick={() => setEditing(true)}>
            {fr ? "Créer ma vitrine" : "Create my storefront"}
          </Button>
        </Card>
      )}
      {profile?.exists && (
        <>
          <Card className="space-y-4 p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <Photo profile={profile} language={language} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="break-words text-xl font-semibold">{profile.name}</h3>
                  <Badge variant={profile.published ? "success" : "muted"}>
                    {profile.published
                      ? fr
                        ? "Publiée"
                        : "Published"
                      : fr
                        ? "Brouillon"
                        : "Draft"}
                  </Badge>
                </div>
                {profile.introduction && (
                  <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground [overflow-wrap:anywhere]">
                    {profile.introduction}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => setEditing(true)}>
                {fr ? "Modifier les informations" : "Edit details"}
              </Button>
              <Button
                size="sm"
                disabled={busy || (!profile.published && !profile.products.some((p) => p.eligible))}
                onClick={() => void visibility()}
              >
                {profile.published
                  ? fr
                    ? "Dépublier"
                    : "Unpublish storefront"
                  : fr
                    ? "Publier ma vitrine"
                    : "Publish storefront"}
              </Button>
              {profile.published && (
                <Button asChild size="sm" variant="ghost">
                  <a href={link} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-4" aria-hidden="true" />
                    {fr ? "Voir la vitrine" : "View storefront"}
                  </a>
                </Button>
              )}
            </div>
            {!profile.published && !profile.products.some((p) => p.eligible) && (
              <p className="text-xs text-muted-foreground">
                {fr
                  ? "Ajoutez un produit disponible pour publier votre vitrine."
                  : "Add an available product to publish your storefront."}
              </p>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <Label className="min-w-0 flex-1">
                {fr ? "Votre lien" : "Your storefront link"}
                <Input
                  readOnly
                  value={link}
                  className="text-xs"
                  onFocus={(e) => e.currentTarget.select()}
                />
              </Label>
              <Button
                size="sm"
                variant="outline"
                disabled={!profile.published}
                onClick={() => void copy()}
              >
                <Copy className="size-4" aria-hidden="true" />
                {fr ? "Copier le lien" : "Copy storefront link"}
              </Button>
            </div>
            {copied && (
              <p role="status" className="text-xs">
                {fr ? "Lien copié." : "Storefront link copied."}
              </p>
            )}
            {copyFailed && (
              <p role="status" className="text-xs">
                {fr
                  ? "Sélectionnez et copiez le lien ci-dessus."
                  : "Select and copy the link above."}
              </p>
            )}
            <details>
              <summary className="cursor-pointer text-sm font-medium">
                {fr ? "Photo (facultative)" : "Photo (optional)"}
              </summary>
              <div className="mt-3 space-y-3">
                <Label>
                  {fr ? "Photo de la vitrine" : "Storefront photo"}
                  <Input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      e.currentTarget.value = "";
                      if (file) void upload(file);
                    }}
                  />
                </Label>
                <p className="text-xs text-muted-foreground">
                  JPEG, PNG, WebP · {fr ? "5 Mo maximum" : "5 MB maximum"}
                </p>
                {profile.hasPhoto && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void mutation.run(async () => {
                        await read(api, path + "/photo?expectedRevision=" + profile.revision, {
                          method: "DELETE",
                        });
                      })
                    }
                  >
                    {fr ? "Retirer la photo" : "Remove photo"}
                  </Button>
                )}
              </div>
            </details>
          </Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">
              {fr ? "Produits sélectionnés" : "Selected products"}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                {profile.products.length}/100
              </span>
            </h3>
            <Button
              size="sm"
              disabled={busy || profile.products.length >= 100}
              onClick={() => setPicking(true)}
            >
              <Plus className="size-4" aria-hidden="true" />
              {fr ? "Ajouter des produits" : "Add products"}
            </Button>
          </div>
          {!profile.products.length ? (
            <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
              {fr
                ? "Choisissez les produits que vous souhaitez présenter."
                : "Choose the products you want to feature."}
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border bg-card">
              <Table aria-label={fr ? "Produits sélectionnés" : "Selected products"}>
                <TableHeader>
                  <TableRow>
                    <TableHead>{fr ? "Produit / vendeur" : "Product / seller"}</TableHead>
                    <TableHead className="text-right">{fr ? "Ordre" : "Order"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {profile.products.map((p, index) => (
                    <TableRow key={p.productId}>
                      <TableCell className="max-w-64 break-words">
                        <p className="font-medium">{p.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.businessName} · {money(p.price)}
                        </p>
                        {!p.eligible && (
                          <p className="mt-1 text-xs font-medium text-destructive">
                            {fr
                              ? "Indisponible · masqué au public"
                              : "Unavailable · hidden from visitors"}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy || index === 0}
                            aria-label={(fr ? "Monter " : "Move up ") + p.name}
                            onClick={() => move(index, -1)}
                          >
                            <ArrowUp className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy || index === profile.products.length - 1}
                            aria-label={(fr ? "Descendre " : "Move down ") + p.name}
                            onClick={() => move(index, 1)}
                          >
                            <ArrowDown className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            aria-label={(fr ? "Retirer " : "Remove ") + p.name}
                            onClick={() =>
                              void selection(
                                profile.products
                                  .filter((row) => row.productId !== p.productId)
                                  .map((row) => row.productId),
                              )
                            }
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
      <Dialog
        open={editing}
        onOpenChange={(open) => {
          if (!busy) setEditing(open);
        }}
      >
        {profile && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {profile.exists
                  ? fr
                    ? "Informations de la vitrine"
                    : "Storefront details"
                  : fr
                    ? "Créer ma vitrine"
                    : "Create my storefront"}
              </DialogTitle>
              <DialogDescription>
                {fr
                  ? "Un nom et une adresse pour votre sélection."
                  : "A name and address for your selection."}
              </DialogDescription>
            </DialogHeader>
            <Feedback language={language} status={mutation.status} retry={mutation.refresh} />
            <form onSubmit={save} className="grid gap-4">
              <Label>
                {fr ? "Nom de la vitrine" : "Storefront name"}
                <Input name="name" required maxLength={120} defaultValue={profile.name} />
              </Label>
              <Label>
                {fr ? "Adresse du lien" : "Link address"}
                <Input
                  name="slug"
                  required
                  minLength={3}
                  maxLength={60}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  readOnly={profile.exists}
                  defaultValue={profile.slug}
                />
              </Label>
              <p className="text-xs text-muted-foreground">
                /agents/{fr ? "votre-adresse" : "your-address"} ·{" "}
                {fr
                  ? "Cette adresse reste la même après la création."
                  : "This address stays the same after creation."}
              </p>
              <Label>
                {fr ? "Présentation (facultative)" : "Introduction (optional)"}
                <Textarea
                  rows={3}
                  name="introduction"
                  maxLength={500}
                  defaultValue={profile.introduction}
                />
              </Label>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setEditing(false)}
                >
                  {fr ? "Annuler" : "Cancel"}
                </Button>
                <Button disabled={busy}>
                  {fr ? "Enregistrer les informations" : "Save storefront details"}
                </Button>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
      <Dialog
        open={picking}
        onOpenChange={(open) => {
          if (!busy) setPicking(open);
        }}
      >
        {profile && (
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{fr ? "Ajouter des produits" : "Add products"}</DialogTitle>
              <DialogDescription>
                {fr
                  ? "Choisissez des produits de boutiques participantes."
                  : "Choose products from participating shops."}
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(0);
                setSearch(query);
                setOfferRevision((v) => v + 1);
              }}
              className="flex flex-wrap items-end gap-2"
            >
              <Label className="min-w-0 flex-1">
                {fr ? "Rechercher un produit ou un vendeur" : "Find products or businesses"}
                <Input value={query} maxLength={160} onChange={(e) => setQuery(e.target.value)} />
              </Label>
              <Button type="submit" variant="outline">
                {fr ? "Rechercher" : "Search"}
              </Button>
            </form>
            <Feedback
              language={language}
              loading={!offers}
              status={offers?.status ?? mutation.status}
              retry={() => {
                setOfferRevision((v) => v + 1);
                mutation.refresh();
              }}
            />
            <ul className="max-h-80 divide-y overflow-y-auto rounded-xl border">
              {offers?.value?.map((p) => (
                <li key={p.productId} className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.businessName} · {money(p.price)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      busy ||
                      profile.products.length >= 100 ||
                      profile.products.some((row) => row.productId === p.productId)
                    }
                    aria-label={(fr ? "Ajouter " : "Add ") + p.name}
                    onClick={() =>
                      void selection([...profile.products.map((row) => row.productId), p.productId])
                    }
                  >
                    <Plus className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
            {offers?.value?.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {fr
                  ? "Aucun produit admissible ne correspond à la recherche."
                  : "No eligible products match this search."}
              </p>
            )}
            {offers?.value && (
              <Pager
                language={language}
                page={page}
                count={offers.value.length}
                setPage={setPage}
              />
            )}
            <Button variant="outline" disabled={busy} onClick={() => setPicking(false)}>
              {fr ? "Terminé" : "Done"}
            </Button>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
