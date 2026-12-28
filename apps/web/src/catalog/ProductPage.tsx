import ProductPhotos from "./ProductPhotos";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  Download,
  FileSpreadsheet,
  ImagePlus,
  Package,
  Pencil,
  Plus,
  Search,
  Upload,
} from "lucide-react";
import { useApi } from "../auth/api";
import ProductImageUploader from "./ProductImageUploader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Product = {
  id: string;
  productCode: string;
  name: string;
  description: string | null;
  category: string | null;
  price: number;
  stockQuantity: number;
  imageUrl: string | null;
  imageUrls?: string[];
  imageFilename: string | null;
  archived: boolean;
};

type UploadedImage = {
  filename: string;
  imageUrl: string;
};

type ImportPreview = {
  totalRows: number;
  validRows: number;
  rejectedRows: number;
  errors: string[];
};

type ImportResult = {
  createdCount: number;
  skippedCount: number;
  replayed: boolean;
  errors: string[];
};

type Props = {
  storeSlug?: string;
  onCommission?: (productId: string) => void;
  businessId: string;
  role: "OWNER" | "MANAGER" | "STAFF";
  language: "en" | "fr";
};

type Draft = {
  productCode: string;
  name: string;
  description: string;
  category: string;
  price: string;
  stockQuantity: string;
  imageUrl: string;
};

const empty: Draft = {
  productCode: "",
  name: "",
  description: "",
  category: "",
  price: "",
  stockQuantity: "0",
  imageUrl: "",
};

const words = {
  en: {
    title: "Products",
    intro: "Keep your products and stock organised.",
    add: "Add product",
    name: "Product name",
    code: "Product code (optional)",
    codeHelp: "KamerBiz creates a code automatically if you leave this blank.",
    category: "Category",
    price: "Price (FCFA)",
    stock: "Quantity in stock",
    description: "Description",
    image: "Product photo (optional)",
    imageTooLarge: "Each photo must be 5 MB or smaller. Use JPEG, PNG or WebP.",
    photoUploaded: "Photo uploaded",
    save: "Save product",
    cancel: "Cancel",
    search: "Search products",
    active: "Active products",
    archived: "Archived",
    empty: "No products yet. Add your first product to get started.",
    inStock: "In stock",
    out: "Out of stock",
    archive: "Archive",
    restore: "Restore",
    failed: "Something went wrong. Please try again.",
    permission: "You can view products, but only owners and managers can make changes.",
    required: "Enter a product name and a valid price.",
    importTitle: "Import multiple products",
    importHelp: "Upload a CSV file prepared with Excel or Google Sheets.",
    importAction: "Check file",
    confirmImport: "Import valid products",
    previewReady: "Review your file before importing",
    validRows: "valid rows",
    rejectedRows: "rows need correction",
    downloadErrors: "Download error report",
    created: "created",
    skipped: "skipped",
    edit: "Edit",
    template: "CSV template",
    units: "units",
  },
  fr: {
    title: "Produits",
    intro: "Organisez vos produits et votre stock.",
    add: "Ajouter un produit",
    name: "Nom du produit",
    code: "Code produit (facultatif)",
    codeHelp: "KamerBiz crée automatiquement un code si vous laissez ce champ vide.",
    category: "Catégorie",
    price: "Prix (FCFA)",
    stock: "Quantité en stock",
    description: "Description",
    image: "Photo du produit (facultatif)",
    imageTooLarge: "Chaque photo doit faire 5 Mo maximum. Utilisez JPEG, PNG ou WebP.",
    photoUploaded: "Photo importée",
    save: "Enregistrer",
    cancel: "Annuler",
    search: "Rechercher des produits",
    active: "Produits actifs",
    archived: "Archivés",
    empty: "Aucun produit. Ajoutez votre premier produit pour commencer.",
    inStock: "En stock",
    out: "Rupture de stock",
    archive: "Archiver",
    restore: "Restaurer",
    failed: "Une erreur est survenue. Veuillez réessayer.",
    permission: "Consultation autorisée. Modification réservée aux propriétaires et gestionnaires.",
    required: "Saisissez un nom et un prix valide.",
    importTitle: "Importer plusieurs produits",
    importHelp: "Importez un fichier CSV préparé avec Excel ou Google Sheets.",
    importAction: "Vérifier le fichier",
    confirmImport: "Importer les produits valides",
    previewReady: "Vérifiez votre fichier avant l'importation",
    validRows: "lignes valides",
    rejectedRows: "lignes à corriger",
    downloadErrors: "Télécharger le rapport d'erreurs",
    created: "créés",
    skipped: "ignorés",
    edit: "Modifier",
    template: "Modèle CSV",
    units: "unités",
  },
} as const;

export default function ProductPage({
  businessId,
  role,
  language,
  onCommission,
  storeSlug,
}: Props) {
  const api = useApi();
  const t = words[language];
  const canEdit = role !== "STAFF";
  const [items, setItems] = useState<Product[]>([]);
  const [archived, setArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<Draft>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importKey, setImportKey] = useState("");
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [pendingImageUrl, setPendingImageUrl] = useState<string | null>(null);
  const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);

  const [photoProduct, setPhotoProduct] = useState<Product | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api(`/api/v1/businesses/${businessId}/products?includeArchived=true`);
      if (!response.ok) throw new Error();
      setItems((await response.json()) as Product[]);
    } catch {
      setError(t.failed);
    } finally {
      setLoading(false);
    }
  }, [api, businessId, t.failed]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = items.filter(
    (product) =>
      product.archived === archived &&
      [product.name, product.productCode, product.category ?? ""].some((value) =>
        value.toLowerCase().includes(search.toLowerCase()),
      ),
  );

  function edit(product: Product) {
    setEditing(product.id);
    setOriginalImageUrl(product.imageUrl);
    setDraft({
      productCode: product.productCode,
      name: product.name,
      description: product.description ?? "",
      category: product.category ?? "",
      price: String(product.price),
      stockQuantity: String(product.stockQuantity),
      imageUrl: product.imageUrl ?? "",
    });
    setFormOpen(true);
  }

  function closeForm() {
    if (pendingImageUrl) void deleteUploadedImage(pendingImageUrl);
    setPendingImageUrl(null);
    setOriginalImageUrl(null);
    setDraft(empty);
    setEditing(null);
    setFormOpen(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !draft.name.trim() ||
      !Number.isFinite(Number(draft.price)) ||
      Number(draft.price) <= 0 ||
      Number(draft.stockQuantity) < 0
    ) {
      setError(t.required);
      return;
    }

    setBusy(true);
    setError("");
    try {
      const response = await api(
        `/api/v1/businesses/${businessId}/products${editing ? `/${editing}` : ""}`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...draft,
            price: Number(draft.price),
            stockQuantity: Number(draft.stockQuantity),
            expectedStockQuantity: items.find((item) => item.id === editing)?.stockQuantity,
          }),
        },
      );
      if (!response.ok) throw new Error();
      const product = (await response.json()) as Product;
      setItems((current) =>
        editing
          ? current.map((item) => (item.id === product.id ? product : item))
          : [product, ...current],
      );
      setDraft(empty);
      setEditing(null);
      setFormOpen(false);
      setPendingImageUrl(null);
      setOriginalImageUrl(null);
    } catch {
      if (pendingImageUrl) {
        await deleteUploadedImage(pendingImageUrl);
        setPendingImageUrl(null);
        setDraft((current) => ({ ...current, imageUrl: originalImageUrl ?? "" }));
      }
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  async function toggleArchive(product: Product) {
    if (
      !product.archived &&
      !window.confirm(language === "fr" ? "Archiver ce produit ?" : "Archive this product?")
    )
      return;
    try {
      const action = product.archived ? "restore" : "archive";
      const response = await api(
        `/api/v1/businesses/${businessId}/products/${product.id}/${action}`,
        { method: "POST" },
      );
      if (!response.ok) throw new Error();
      const updated = (await response.json()) as Product;
      setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch {
      setError(t.failed);
    }
  }

  async function deleteUploadedImage(imageUrl: string) {
    try {
      await api(
        `/api/v1/businesses/${businessId}/product-images/uploads?imageUrl=${encodeURIComponent(imageUrl)}`,
        { method: "DELETE" },
      );
    } catch {
      // A failed cleanup is safe to retry and must not hide the original operation result.
    }
  }

  async function uploadSingleImage(file: File) {
    if (
      file.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setError(t.imageTooLarge);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data = new FormData();
      data.append("file", file);
      const uploadRequest: RequestInit = {
        method: "POST",
        body: data,
      };
      const response = await api(`/api/v1/businesses/${businessId}/product-images`, uploadRequest);
      if (!response.ok) throw new Error();
      const uploaded = (await response.json()) as UploadedImage;
      if (pendingImageUrl) await deleteUploadedImage(pendingImageUrl);
      setPendingImageUrl(uploaded.imageUrl);
      setDraft((current) => ({ ...current, imageUrl: uploaded.imageUrl }));
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  async function previewCsv() {
    if (!importFile) return;
    setBusy(true);
    setError("");
    setImportResult(null);
    try {
      const previewRequest: RequestInit = {
        method: "POST",
        headers: { "Content-Type": "text/csv" },
        body: await importFile.text(),
      };
      const response = await api(
        `/api/v1/businesses/${businessId}/products/import/preview`,
        previewRequest,
      );
      if (!response.ok) throw new Error();
      setImportPreview((await response.json()) as ImportPreview);
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  async function importCsv() {
    if (!importFile || !importPreview || importPreview.validRows === 0) return;
    setBusy(true);
    setError("");
    try {
      const importRequest: RequestInit = {
        method: "POST",
        headers: {
          "Content-Type": "text/csv",
          "X-Import-Key": importKey,
        },
        body: await importFile.text(),
      };
      const response = await api(`/api/v1/businesses/${businessId}/products/import`, importRequest);
      if (!response.ok) throw new Error();
      setImportResult((await response.json()) as ImportResult);
      setImportFile(null);
      setImportPreview(null);
      setImportKey("");
      await load();
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  function downloadImportErrors() {
    if (!importPreview?.errors.length) return;
    const csv = ["error", ...importPreview.errors]
      .map((value) => `"${value.replaceAll('"', '""')}"`)
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "kamerbiz-import-errors.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function downloadTemplate() {
    const data = [
      "product_code,name,description,category,price,stock_quantity,image_filename",
      ",Blue Jeans,Classic blue jeans,Fashion,12000,15,jeans-blue.jpg",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([data], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "kamerbiz-products-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h1>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">{t.intro}</p>
        </div>
        {canEdit && (
          <Button
            disabled={busy || formOpen}
            onClick={() => {
              setDraft(empty);
              setEditing(null);
              setPendingImageUrl(null);
              setOriginalImageUrl(null);
              setFormOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t.add}
          </Button>
        )}
      </header>

      {!canEdit && (
        <div className="rounded-xl border border-border bg-secondary/50 px-4 py-3 text-sm text-muted-foreground">
          {t.permission}
        </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            className="pl-10"
            placeholder={t.search}
            aria-label={t.search}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-card p-1">
            <button
              type="button"
              onClick={() => setArchived(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                !archived
                  ? "on-forest bg-[linear-gradient(180deg,#2a5b45,#24523d)] text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_4px_10px_-8px_rgb(16_47_40/0.8)]"
                  : "text-muted-foreground"
              }`}
            >
              {t.active}
            </button>
            <button
              type="button"
              onClick={() => setArchived(true)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                archived
                  ? "on-forest bg-[linear-gradient(180deg,#2a5b45,#24523d)] text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_4px_10px_-8px_rgb(16_47_40/0.8)]"
                  : "text-muted-foreground"
              }`}
            >
              {t.archived}
            </button>
          </div>
          {canEdit && (
            <Button variant="outline" size="sm" onClick={downloadTemplate}>
              <Download className="size-3.5" aria-hidden="true" />
              {t.template}
            </Button>
          )}
        </div>
      </div>

      {canEdit && (
        <div className="grid gap-3 xl:grid-cols-2">
          <Card>
            <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
              <div className="flex flex-1 items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-secondary/80 to-card text-primary shadow-[inset_0_1px_0_rgb(255_255_255/0.7)] ring-1 ring-inset ring-border/60 dark:shadow-none">
                  <FileSpreadsheet className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{t.importTitle}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {t.importHelp}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-input bg-card px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/30">
                  <Upload className="size-3.5" aria-hidden="true" />
                  <span className="max-w-40 truncate">{importFile?.name ?? "CSV"}</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only"
                    onChange={(event) => {
                      setImportFile(event.target.files?.[0] ?? null);
                      setImportKey(crypto.randomUUID());
                      setImportResult(null);
                      setImportPreview(null);
                    }}
                  />
                </label>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!importFile || busy}
                  onClick={() => void previewCsv()}
                >
                  {busy ? "…" : t.importAction}
                </Button>
              </div>
            </CardContent>
          </Card>

          <ProductImageUploader
            businessId={businessId}
            products={items}
            language={language}
            onAssigned={load}
          />
        </div>
      )}

      {importPreview && (
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{t.previewReady}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {importPreview.validRows} {t.validRows}, {importPreview.rejectedRows}{" "}
                  {t.rejectedRows}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {importPreview.errors.length > 0 && (
                  <Button variant="outline" size="sm" onClick={downloadImportErrors}>
                    <Download className="size-3.5" aria-hidden="true" />
                    {t.downloadErrors}
                  </Button>
                )}
                <Button
                  size="sm"
                  disabled={busy || importPreview.validRows === 0}
                  onClick={() => void importCsv()}
                >
                  {t.confirmImport}
                </Button>
              </div>
            </div>
            {importPreview.errors.length > 0 && (
              <ul className="space-y-1 rounded-xl bg-destructive/6 p-3 text-xs text-destructive">
                {importPreview.errors.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {importResult && (
        <div className="rounded-xl border border-success/25 bg-success/8 px-4 py-3 text-sm text-success">
          <strong className="font-semibold">
            {importResult.createdCount} {t.created}, {importResult.skippedCount} {t.skipped}
          </strong>
          {importResult.errors.map((item, index) => (
            <p key={index} className="mt-1 text-xs">
              {item}
            </p>
          ))}
        </div>
      )}

      {error && (
        <p
          className="rounded-xl border border-destructive/25 bg-destructive/8 px-4 py-3 text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="h-56 animate-pulse rounded-2xl bg-secondary/60" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Package className="size-5" aria-hidden="true" />}
          title={t.empty}
          action={
            canEdit ? (
              <Button variant="secondary" size="sm" onClick={() => setFormOpen(true)}>
                <Plus className="size-3.5" aria-hidden="true" />
                {t.add}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((product) => (
            <Card key={product.id} className="min-w-0 overflow-hidden">
              <CardContent className="space-y-3 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-secondary/50 text-lg font-semibold text-primary/60">
                    {product.imageUrl ? (
                      <img
                        loading="lazy"
                        src={product.imageUrl}
                        alt={product.name}
                        className="size-full object-cover"
                      />
                    ) : (
                      product.name.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold">
                      {storeSlug ? (
                        <a
                          href={`/store/${encodeURIComponent(storeSlug)}/p/${product.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline"
                        >
                          {product.name}
                        </a>
                      ) : (
                        product.name
                      )}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {product.category ?? "—"}
                    </p>
                    <p
                      className="mt-1 truncate font-mono text-[10px] text-muted-foreground"
                      title={product.productCode}
                    >
                      {product.productCode}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-base font-bold tracking-tight tabular-nums">
                    {product.price.toLocaleString(language === "fr" ? "fr-FR" : "en-US")} FCFA
                  </p>
                  <Badge variant={product.stockQuantity ? "success" : "destructive"}>
                    {product.stockQuantity} {t.units} · {product.stockQuantity ? t.inStock : t.out}
                  </Badge>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-2 border-t border-border/70 pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => edit(product)}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                      {t.edit}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="flex-1"
                      onClick={() => void toggleArchive(product)}
                    >
                      {product.archived ? (
                        <ArchiveRestore className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Archive className="size-3.5" aria-hidden="true" />
                      )}
                      {product.archived ? t.restore : t.archive}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setPhotoProduct(product)}>
                      {language === "fr" ? "Photos" : "Photos"}
                      {product.imageUrls?.length ? " (" + product.imageUrls.length + ")" : ""}
                    </Button>
                    {!product.archived && onCommission && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => onCommission(product.id)}
                      >
                        {language === "fr" ? "Configurer la commission" : "Set agent commission"}
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {photoProduct && (
        <ProductPhotos
          key={photoProduct.id}
          businessId={businessId}
          product={photoProduct}
          language={language}
          onClose={() => setPhotoProduct(null)}
          onSaved={load}
        />
      )}
      <p className="text-xs text-muted-foreground">
        {visible.length} {language === "fr" ? "produits" : "products"}
      </p>

      <Dialog
        open={formOpen && canEdit}
        onOpenChange={(open) => {
          if (!open) closeForm();
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? t.edit : t.add}</DialogTitle>
            <DialogDescription>{t.intro}</DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <Label className="sm:col-span-2">
              {t.name}
              <Input
                required
                maxLength={255}
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </Label>
            <Label>
              {t.code}
              <Input
                maxLength={64}
                disabled={Boolean(editing)}
                value={draft.productCode}
                onChange={(event) => setDraft({ ...draft, productCode: event.target.value })}
              />
              {!editing && (
                <small className="text-[10px] font-normal normal-case tracking-normal text-muted-foreground">
                  {t.codeHelp}
                </small>
              )}
            </Label>
            <Label>
              {t.category}
              <Input
                maxLength={120}
                value={draft.category}
                onChange={(event) => setDraft({ ...draft, category: event.target.value })}
              />
            </Label>
            <Label>
              {t.price}
              <Input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={draft.price}
                onChange={(event) => setDraft({ ...draft, price: event.target.value })}
              />
            </Label>
            <Label>
              {t.stock}
              <Input
                required
                type="number"
                min="0"
                step="1"
                value={draft.stockQuantity}
                onChange={(event) => setDraft({ ...draft, stockQuantity: event.target.value })}
              />
            </Label>
            <Label className="sm:col-span-2">
              {t.description}
              <Textarea
                rows={3}
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              />
            </Label>
            <div className="sm:col-span-2">
              <Label>
                {t.image}
                <span className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-input bg-card/60 px-3.5 py-3 text-xs font-medium normal-case tracking-normal text-muted-foreground transition-colors hover:border-primary/40">
                  <ImagePlus className="size-4" aria-hidden="true" />
                  {draft.imageUrl ? t.photoUploaded : t.image}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void uploadSingleImage(file);
                    }}
                  />
                </span>
              </Label>
            </div>
            <div className="flex justify-end gap-2 border-t border-border/70 pt-4 sm:col-span-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={closeForm}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "…" : t.save}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
