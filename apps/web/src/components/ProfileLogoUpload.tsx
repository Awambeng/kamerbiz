import { useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Props = {
  businessId: string;
  language: "en" | "fr";
  /** The saved logo URL, or an empty string when the shop has no logo yet. */
  value: string;
  /** Called with the new URL (empty string removes the logo). */
  onChange: (url: string) => void;
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_LOGO_EDGE = 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

const words = {
  en: {
    label: "Logo",
    hint: "Upload a file, or paste a link",
    upload: "Upload logo",
    uploading: "Uploading logo",
    remove: "Remove",
    url: "Logo URL",
    failed: "That image could not be uploaded. Use a PNG, JPEG, WebP or SVG under 5 MB.",
    svgFailed: "That SVG could not be converted. Try exporting it as a PNG.",
    unsupported: "Use a PNG, JPEG, WebP or SVG image.",
    tooLarge: "That image is larger than 5 MB.",
  },
  fr: {
    label: "Logo",
    hint: "Importez un fichier, ou collez un lien",
    upload: "Importer un logo",
    uploading: "Import du logo",
    remove: "Retirer",
    url: "URL du logo",
    failed:
      "Impossible d'importer cette image. Utilisez un PNG, JPEG, WebP ou SVG de moins de 5 Mo.",
    svgFailed: "Impossible de convertir ce SVG. Essayez de l'exporter en PNG.",
    unsupported: "Utilisez une image PNG, JPEG, WebP ou SVG.",
    tooLarge: "Cette image dépasse 5 Mo.",
  },
} as const;

function svgSize(markup: string) {
  const viewBox = markup.match(/viewBox\s*=\s*["']([^"']+)["']/i)?.[1];
  if (!viewBox) return null;
  const [, , width, height] = viewBox
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

/**
 * The store only serves JPEG, PNG and WebP (SVG can carry script), so SVG logos
 * are rendered to a high-resolution transparent PNG in the browser first.
 */
async function rasterizeSvg(file: File): Promise<File> {
  const size = svgSize(await file.text());
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("SVG could not be loaded"));
      image.src = url;
    });

    const width = size?.width || image.naturalWidth || MAX_LOGO_EDGE;
    const height = size?.height || image.naturalHeight || MAX_LOGO_EDGE;
    const scale = MAX_LOGO_EDGE / Math.max(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("SVG could not be converted");
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "logo"}.png`, {
      type: "image/png",
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Business logo picker. A shop owner can pick a picture straight from their
 * device — the file is uploaded to the store and its public URL is handed back
 * — or keep using a plain link, and see the result before saving.
 */
export function ProfileLogoUpload({ businessId, language, value, onChange }: Props) {
  const apiFetch = useApi();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = words[language];

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset so picking the same file twice still fires a change event.
    event.target.value = "";
    if (!file) return;

    setError(null);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError(t.unsupported);
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError(t.tooLarge);
      return;
    }

    setBusy(true);
    try {
      let upload: File = file;
      if (file.type === "image/svg+xml") {
        try {
          upload = await rasterizeSvg(file);
        } catch {
          setError(t.svgFailed);
          return;
        }
        if (upload.size > MAX_FILE_SIZE) {
          setError(t.tooLarge);
          return;
        }
      }

      const body = new FormData();
      body.append("file", upload);
      const response = await apiFetch(`/api/v1/businesses/${businessId}/product-images`, {
        method: "POST",
        body,
      });
      if (!response.ok) throw new Error("upload failed");
      const uploaded = (await response.json()) as { imageUrl: string };
      onChange(uploaded.imageUrl);
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Label htmlFor="profile-logo">{t.label}</Label>
          <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">{t.hint}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="sr-only"
            onChange={handleFile}
            tabIndex={-1}
            aria-hidden="true"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            {busy ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Upload aria-hidden="true" />
            )}
            {busy ? t.uploading : t.upload}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => onChange("")}
            >
              <Trash2 aria-hidden="true" />
              {t.remove}
            </Button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3">
        {value ? (
          <img
            src={value}
            alt=""
            className="size-14 shrink-0 rounded-xl border border-border bg-secondary/60 object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid size-14 shrink-0 place-items-center rounded-xl border border-dashed border-border bg-secondary/40 text-muted-foreground"
          >
            <ImagePlus />
          </span>
        )}
        <Input
          id="profile-logo"
          type="url"
          maxLength={1000}
          value={value}
          placeholder="https://…"
          onChange={(event) => onChange(event.target.value)}
        />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
