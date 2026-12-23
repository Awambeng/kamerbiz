import { useEffect, useState } from "react";
import { useApi } from "@/auth/api";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
export default function PayoutEvidence({
  payoutId,
  hasEvidence,
  businessId,
  language,
  canUpload = false,
  onChanged,
}: {
  payoutId: string;
  hasEvidence?: boolean;
  businessId?: string;
  language: "en" | "fr";
  canUpload?: boolean;
  onChanged?: () => void;
}) {
  const api = useApi();
  const [preview, setPreview] = useState("");
  const [fileError, setFileError] = useState(false);
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  if (!hasEvidence)
    return businessId && canUpload ? (
      <form
        className="mt-3 space-y-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || fileError || !preview) return;
          const body = new FormData(event.currentTarget);
          setBusy(true);
          setFailed(false);
          try {
            const response = await api(
              `/api/v1/businesses/${businessId}/payouts/${payoutId}/evidence`,
              { method: "POST", body },
            );
            if (!response.ok) throw new Error();
            onChanged?.();
          } catch {
            setFailed(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Label>
          {language === "fr"
            ? "Ajouter la preuve (2 Mo maximum)"
            : "Attach payment proof (up to 2 MB)"}
          <Input
            required
            name="evidence"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              setFailed(false);
              const invalid = Boolean(
                file &&
                (!["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
                  file.size === 0 ||
                  file.size > 2097152),
              );
              setFileError(invalid);
              setPreview(file && !invalid ? URL.createObjectURL(file) : "");
            }}
          />
        </Label>
        {preview && (
          <img
            src={preview}
            alt={language === "fr" ? "Aperçu de la preuve" : "Payment proof preview"}
            className="max-h-48 w-full rounded-lg object-contain"
          />
        )}
        {fileError && (
          <p role="alert" className="text-sm text-destructive">
            {language === "fr"
              ? "Choisissez une image JPEG, PNG ou WebP de 2 Mo maximum."
              : "Choose a JPEG, PNG or WebP image up to 2 MB."}
          </p>
        )}
        {busy && (
          <p role="status" className="text-sm">
            {language === "fr" ? "Envoi de la preuve…" : "Uploading proof…"}
          </p>
        )}
        <Button size="sm" disabled={busy || fileError || !preview}>
          {language === "fr" ? "Enregistrer la preuve" : "Save proof"}
        </Button>
        {failed && (
          <p role="alert">
            {language === "fr"
              ? "Envoi impossible. Vérifiez l’image et réessayez."
              : "Could not upload proof. Check the image and try again."}
          </p>
        )}
      </form>
    ) : null;
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          setFailed(false);
          try {
            const response = await api(
              `/api/v1${businessId ? "/businesses/" + businessId : "/agent"}/payouts/${payoutId}/evidence`,
            );
            if (!response.ok) throw new Error();
            setUrl(URL.createObjectURL(await response.blob()));
          } catch {
            setFailed(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy
          ? language === "fr"
            ? "Chargement…"
            : "Loading…"
          : language === "fr"
            ? "Voir la preuve"
            : "View payment proof"}
      </Button>
      {failed && (
        <p role="alert">
          {language === "fr"
            ? "Preuve indisponible. Réessayez."
            : "Could not load proof. Try again."}
        </p>
      )}
      <Dialog
        open={Boolean(url)}
        onOpenChange={(open) => {
          if (!open) setUrl("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{language === "fr" ? "Preuve du versement" : "Payout proof"}</DialogTitle>
            <DialogDescription>
              {language === "fr"
                ? "Vérifiez la réception dans votre compte Mobile Money avant de confirmer."
                : "Check your Mobile Money balance before confirming receipt."}
            </DialogDescription>
          </DialogHeader>
          {url && (
            <img
              src={url}
              alt={language === "fr" ? "Preuve du versement" : "Payout proof"}
              className="max-h-[65svh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
