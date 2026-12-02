import { useState } from "react";
import { ImagePlus, Upload } from "lucide-react";
import { useApi } from "../auth/api";
import { matchProductImages, type ProductImageTarget } from "./productImageMatching.mjs";
import {
  hasValidProductImageSelection,
  uploadAndAssignProductImages,
} from "./productImageUploadWorkflow.mjs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Props = {
  businessId: string;
  products: ProductImageTarget[];
  language: "en" | "fr";
  onAssigned: () => Promise<void>;
};

const words = {
  en: {
    title: "Upload product photos",
    help: "Match photos by product code or CSV image filename.",
    upload: "Upload matched photos",
    uploading: "Uploading photos",
    matched: "photos ready to match",
    unmatched: "Not matched",
    ambiguous: "Ambiguous match",
    failed: "Some photos could not be uploaded or matched:",
    assigned: "photos assigned",
    invalid: "Select up to 20 JPEG, PNG or WebP photos, each no larger than 5 MB.",
  },
  fr: {
    title: "Importer les photos des produits",
    help: "Associez les photos avec le code produit ou le nom du fichier CSV.",
    upload: "Importer les photos associées",
    uploading: "Import des photos",
    matched: "photos prêtes à associer",
    unmatched: "Non associée",
    ambiguous: "Association ambiguë",
    failed: "Certaines photos n'ont pas pu être importées ou associées :",
    assigned: "photos associées",
    invalid: "20 photos maximum, JPEG, PNG ou WebP, 5 Mo chacune.",
  },
} as const;

export default function ProductImageUploader({
  businessId,
  products,
  language,
  onAssigned,
}: Props) {
  const api = useApi();
  const t = words[language];
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const matches = matchProductImages(files, products);

  function selectFiles(selected: File[]) {
    if (!hasValidProductImageSelection(selected)) {
      setError(t.invalid);
      setFiles([]);
      return;
    }

    setError("");
    setMessage("");
    setFiles(selected);
  }

  async function upload() {
    const ready = matches.flatMap(({ file, product }) => (product ? [{ file, product }] : []));
    if (ready.length === 0) return;

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await uploadAndAssignProductImages({
        api,
        businessId,
        ready,
        unmatched: matches.filter((match) => !match.product).map((match) => match.file.name),
      });
      await onAssigned();
      setMessage(`${result.assignedCount} ${t.assigned}`);
      if (result.failed.length) setError(`${t.failed} ${result.failed.join(", ")}`);
      setFiles([]);
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
            <ImagePlus className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold">{t.title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t.help}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-input bg-card px-3 py-2 text-xs font-semibold transition-colors hover:border-primary/30">
            <Upload className="size-3.5" aria-hidden="true" />
            {t.title}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={busy}
              className="sr-only"
              onChange={(event) => selectFiles(Array.from(event.target.files ?? []))}
            />
          </label>
          <Button
            variant="secondary"
            size="sm"
            disabled={files.length === 0 || busy || !matches.some((match) => match.product)}
            onClick={() => void upload()}
          >
            {busy ? t.uploading : t.upload}
          </Button>
        </div>

        {files.length > 0 && (
          <div className="rounded-xl bg-secondary/40 p-3">
            <strong className="text-xs font-semibold">
              {matches.filter((match) => match.product).length} {t.matched}
            </strong>
            <ul className="mt-1.5 space-y-0.5 text-[11px] text-muted-foreground">
              {matches.map(({ file, product, ambiguous }) => (
                <li key={file.name} className="truncate">
                  {file.name} {"→"} {product?.name ?? (ambiguous ? t.ambiguous : t.unmatched)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {message && <p className="text-xs font-medium text-success">{message}</p>}
        {error && (
          <p className="text-xs text-destructive" role="alert">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
