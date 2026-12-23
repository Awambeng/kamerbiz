import { useEffect, useRef, useState } from "react";
import { validateProofImage } from "./proofImage.mjs";

/** Draw decoded pixels only; never give uploaded file bytes a document URL. */
export default function PaymentProofPreview({
  file,
  language,
  onInvalid,
}: {
  file: File;
  language: "en" | "fr";
  onInvalid: (invalid: boolean | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setReady(false);
    onInvalid(null);
    validateProofImage(file)
      .then(() => {
        if (!active) return null;
        return createImageBitmap(file);
      })
      .then((bitmap) => {
        if (!bitmap) return;
        try {
          if (!active) return;
          if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 16_000_000)
            throw new Error("Image dimensions are not supported");
          const target = canvas.current;
          if (!target) return;
          const context = target.getContext("2d");
          if (!context) throw new Error("Image preview is unavailable");
          const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
          target.width = Math.max(1, Math.round(bitmap.width * scale));
          target.height = Math.max(1, Math.round(bitmap.height * scale));
          context.drawImage(bitmap, 0, 0, target.width, target.height);
          setReady(true);
          onInvalid(false);
        } finally {
          bitmap.close();
        }
      })
      .catch(() => {
        if (active) onInvalid(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [file, onInvalid]);
  return (
    <div className="flex justify-center">
      {loading && (
        <p role="status" className="text-sm">
          {language === "fr" ? "Vérification de l’image…" : "Checking image…"}
        </p>
      )}
      <canvas
        ref={canvas}
        role="img"
        aria-label={language === "fr" ? "Aperçu de la preuve" : "Payment proof preview"}
        hidden={!ready}
        className="max-h-48 max-w-full rounded-lg object-contain"
      />
    </div>
  );
}
