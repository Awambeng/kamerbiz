import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Language } from "@/lib/language";

export default function ProductGallery({
  images,
  name,
  language,
}: {
  images: string[];
  name: string;
  language: Language;
}) {
  const fr = language === "fr",
    track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0),
    [failed, setFailed] = useState(new Set<string>());
  const index = Math.min(active, Math.max(0, images.length - 1));
  function show(next: number) {
    track.current?.scrollTo({ left: next * track.current.clientWidth, behavior: "smooth" });
  }
  function photo(url: string, thumbnail = false) {
    return failed.has(url) ? (
      <span className="grid size-full place-items-center font-display text-5xl text-primary/30">
        {name.slice(0, 1)}
      </span>
    ) : (
      <img
        src={url}
        alt={thumbnail ? "" : name}
        loading={thumbnail || url !== images[0] ? "lazy" : "eager"}
        decoding="async"
        draggable={false}
        onError={() => setFailed((current) => new Set(current).add(url))}
        className="size-full object-contain"
      />
    );
  }
  return (
    <section aria-label={fr ? "Photos du produit" : "Product photos"} className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border bg-white">
        {images.length ? (
          <div
            ref={track}
            className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.clientWidth) setActive(Math.round(el.scrollLeft / el.clientWidth));
            }}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") {
                e.preventDefault();
                show(Math.min(images.length - 1, index + 1));
              }
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                show(Math.max(0, index - 1));
              }
            }}
          >
            {images.map((url, i) => (
              <div
                key={url}
                className="aspect-[4/3] w-full shrink-0 snap-center p-3 sm:p-5"
                role="group"
                aria-label={"Photo " + (i + 1) + (fr ? " sur " : " of ") + images.length}
              >
                {photo(url)}
              </div>
            ))}
          </div>
        ) : (
          <div className="grid aspect-[4/3] place-items-center bg-secondary font-display text-8xl text-primary/25">
            {name.slice(0, 1)}
          </div>
        )}
        {images.length > 1 && (
          <>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full bg-card"
              aria-label={fr ? "Photo précédente" : "Previous photo"}
              disabled={index === 0}
              onClick={() => show(index - 1)}
            >
              <ArrowLeft className="size-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full bg-card"
              aria-label={fr ? "Photo suivante" : "Next photo"}
              disabled={index === images.length - 1}
              onClick={() => show(index + 1)}
            >
              <ArrowRight className="size-4" />
            </Button>
            <span
              role="status"
              className="absolute right-3 bottom-3 rounded-full bg-card/95 px-3 py-1 text-xs tabular-nums"
            >
              {index + 1} / {images.length}
            </span>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div
          className="no-scrollbar flex gap-2 overflow-x-auto py-1"
          aria-label={fr ? "Choisir une photo" : "Choose a photo"}
        >
          {images.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => show(i)}
              aria-label={(fr ? "Voir la photo " : "View photo ") + (i + 1)}
              aria-pressed={index === i}
              className={
                "size-16 shrink-0 overflow-hidden rounded-xl border-2 bg-white p-1 focus-visible:outline-2 focus-visible:outline-ring " +
                (index === i ? "border-accent" : "border-border")
              }
            >
              {photo(url, true)}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
