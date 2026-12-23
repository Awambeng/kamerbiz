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
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  if (!hasEvidence)
    return businessId && canUpload ? (
      <form
        className="mt-3 space-y-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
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
          <Input required name="evidence" type="file" accept="image/png,image/jpeg,image/webp" />
        </Label>
        <Button size="sm" disabled={busy}>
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
        onClick={async () => {
          setFailed(false);
          try {
            const response = await api(
              `/api/v1${businessId ? "/businesses/" + businessId : "/agent"}/payouts/${payoutId}/evidence`,
            );
            if (!response.ok) throw new Error();
            setUrl(URL.createObjectURL(await response.blob()));
          } catch {
            setFailed(true);
          }
        }}
      >
        {language === "fr" ? "Voir la preuve" : "View payment proof"}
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
