import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Language } from "@/lib/language";
import { Feedback, useResource } from "./data";

type Kit = {
  details: { name: string; caption: string };
  imageBase64: string;
  photoIncluded: boolean;
};
export default function SharingKit({
  productId,
  language,
  onClose,
}: {
  productId: string;
  language: Language;
  onClose: () => void;
}) {
  const fr = language === "fr";
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [image, setImage] = useState("");
  const resource = useResource<Kit>(
    `/agent/products/${productId}/sharing-kit?language=${language}`,
    revision,
  );
  const kit = resource?.value;
  useEffect(() => {
    if (!kit) {
      setImage("");
      return;
    }
    const bytes = Uint8Array.from(atob(kit.imageBase64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    setImage(url);
    return () => URL.revokeObjectURL(url);
  }, [kit]);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{fr ? "Kit de partage" : "Sharing kit"}</DialogTitle>
          <DialogDescription>
            {fr
              ? "Téléchargez la carte et copiez le texte pour partager ce produit."
              : "Download the card and copy the caption to share this product."}
          </DialogDescription>
        </DialogHeader>
        <Feedback
          language={language}
          loading={!resource}
          status={resource?.status}
          retry={() => setRevision((v) => v + 1)}
        />
        {kit && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="rounded-xl border bg-secondary/30 p-3">
              {image && (
                <img
                  src={image}
                  alt={kit.details.name}
                  className="mx-auto max-h-[48vh] w-full object-contain"
                />
              )}
            </div>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="sharing-caption">{fr ? "Texte à partager" : "Caption"}</Label>
                <Textarea
                  id="sharing-caption"
                  readOnly
                  rows={9}
                  value={kit.details.caption}
                  onFocus={(e) => e.currentTarget.select()}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(kit.details.caption);
                      setNotice(fr ? "Texte copié." : "Caption copied.");
                    } catch {
                      setNotice(
                        fr
                          ? "Sélectionnez et copiez le texte ci-dessus."
                          : "Select and copy the caption above.",
                      );
                    }
                  }}
                >
                  {fr ? "Copier le texte" : "Copy caption"}
                </Button>
                {image && (
                  <Button asChild variant="outline">
                    <a href={image} download={`kamerbiz-product-${productId}.png`}>
                      {fr ? "Télécharger PNG" : "Download PNG"}
                    </a>
                  </Button>
                )}
              </div>
              {!kit.photoIncluded && (
                <p className="text-sm text-muted-foreground">
                  {fr
                    ? "Carte préparée sans photo du produit."
                    : "Card prepared without a product photo."}
                </p>
              )}
              <p role="status" className="text-sm">
                {notice}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setNotice("");
                  setRevision((v) => v + 1);
                }}
              >
                {fr ? "Actualiser le kit" : "Refresh kit"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
