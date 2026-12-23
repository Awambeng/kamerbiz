import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog";
export default function LogoPreview({
  src,
  name,
  language,
  onError,
}: {
  src: string;
  name: string;
  language: "en" | "fr";
  onError: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="size-full cursor-zoom-in"
        aria-label={(language === "fr" ? "Agrandir le logo de " : "View logo for ") + name}
        onClick={() => setOpen(true)}
      >
        <img
          src={src}
          alt={name}
          onError={onError}
          width={96}
          height={96}
          className="size-full object-contain"
        />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{name}</DialogTitle>
            <DialogDescription>
              {language === "fr" ? "Logo de la boutique" : "Store logo"}
            </DialogDescription>
          </DialogHeader>
          <img src={src} alt={name} className="max-h-[70svh] w-full object-contain" />
        </DialogContent>
      </Dialog>
    </>
  );
}
