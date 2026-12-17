import { useEffect, useRef, useState } from "react";
import { useApi } from "@/auth/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { Language } from "@/lib/language";

export default function ProductPhotos({
  businessId,
  product,
  language,
  onClose,
  onSaved,
}: {
  businessId: string;
  product: { id: string; name: string; imageUrl: string | null; imageUrls?: string[] };
  language: Language;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const api = useApi(),
    fr = language === "fr";
  const original = useRef(product.imageUrls ?? (product.imageUrl ? [product.imageUrl] : []));
  const [urls, setUrls] = useState(original.current),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const uploaded = useRef(new Set<string>());
  const saving = useRef(false);
  const mounted = useRef(true);
  async function discard(url: string) {
    try {
      await api(
        "/api/v1/businesses/" +
          businessId +
          "/product-images/uploads?imageUrl=" +
          encodeURIComponent(url),
        { method: "DELETE" },
      );
    } catch {
      /* The upload can be removed after recovery. */
    }
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (!saving.current) uploaded.current.forEach((url) => void discard(url));
    };
  }, []);
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const selected = Array.from(files);
    if (
      urls.length + selected.length > 10 ||
      selected.some(
        (file) =>
          file.size === 0 ||
          file.size > 5 * 1024 * 1024 ||
          !["image/jpeg", "image/png", "image/webp"].includes(file.type),
      )
    ) {
      setError(
        fr
          ? "10 photos maximum, JPG, PNG ou WebP, 5 Mo par photo."
          : "Up to 10 photos, JPG, PNG or WebP, 5 MB each.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      selected.forEach((file) => form.append("files", file));
      const response = await api("/api/v1/businesses/" + businessId + "/product-images/bulk", {
        method: "POST",
        body: form,
      });
      if (!response.ok) throw new Error();
      const images = (await response.json()) as { imageUrl: string }[];
      if (!mounted.current) {
        images.forEach((image) => void discard(image.imageUrl));
        return;
      }
      images.forEach((image) => uploaded.current.add(image.imageUrl));
      setUrls((current) => [...current, ...images.map((image) => image.imageUrl)]);
    } catch {
      setError(fr ? "Import impossible. Réessayez." : "Upload failed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    saving.current = true;
    try {
      const response = await api(
        "/api/v1/businesses/" + businessId + "/product-images/" + product.id + "/gallery",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageUrls: urls, expectedImageUrls: original.current }),
        },
      );
      if (!response.ok) {
        if (response.status === 409) throw new Error("conflict");
        throw new Error();
      }
      uploaded.current.forEach((url) => {
        if (!urls.includes(url)) void discard(url);
      });
      uploaded.current.clear();
      await onSaved();
      onClose();
    } catch (e) {
      await onSaved();
      // A lost response may have committed. The delete endpoint retains all referenced photos.
      setError(
        e instanceof Error && e.message === "conflict"
          ? fr
            ? "Les photos ont changé. Fermez puis rouvrez ce produit."
            : "Photos changed. Close and reopen this product."
          : fr
            ? "Enregistrement impossible. Réessayez ou rouvrez le produit pour vérifier."
            : "Could not save. Retry or reopen the product to check.",
      );
    } finally {
      saving.current = false;
      if (!mounted.current) uploaded.current.forEach((url) => void discard(url));
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{fr ? "Photos du produit" : "Product photos"}</DialogTitle>
          <DialogDescription>{product.name}</DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {fr
            ? "La première photo est la couverture. Jusqu’à 10 photos, 5 Mo chacune."
            : "The first photo is the cover. Up to 10 photos, 5 MB each."}
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {urls.map((url, index) => (
            <div key={url} className="space-y-2 rounded-xl border bg-card p-2">
              <img
                src={url}
                alt={(fr ? "Photo " : "Photo ") + (index + 1)}
                className="aspect-square w-full rounded-lg bg-white object-contain"
              />
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant={index === 0 ? "secondary" : "ghost"}
                  disabled={busy || index === 0}
                  onClick={() => setUrls([url, ...urls.filter((value) => value !== url)])}
                >
                  {index === 0
                    ? fr
                      ? "Couverture"
                      : "Cover"
                    : fr
                      ? "En couverture"
                      : "Make cover"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setUrls(urls.filter((value) => value !== url))}
                >
                  {fr ? "Retirer" : "Remove"}
                </Button>
              </div>
            </div>
          ))}
        </div>
        {urls.length < 10 && (
          <label className="block cursor-pointer rounded-xl border border-dashed p-4 text-center text-sm font-medium">
            {fr ? "Ajouter des photos" : "Add photos"}
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                void upload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t pt-4">
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
            {fr ? "Annuler" : "Cancel"}
          </Button>
          <Button type="button" variant="accent" disabled={busy} onClick={() => void save()}>
            {busy
              ? fr
                ? "Veuillez patienter…"
                : "Please wait…"
              : fr
                ? "Enregistrer les photos"
                : "Save photos"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
