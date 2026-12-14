import { cn } from "@/lib/utils";

/**
 * The KamerBiz leaf-K: a forest-green K whose stem is a grass blade and whose
 * upper arm is a leaf, with a pumpkin-orange leaf nested underneath.
 */
export function BrandMark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 58 52"
      role="img"
      aria-label="KamerBiz"
      className={cn(
        "h-9 w-auto shrink-0",
        inverted ? "text-primary-foreground" : "text-brand-forest",
        className,
      )}
    >
      {/* Stem, tapering to a leaf point */}
      <path
        d="M0.2 0.1 H11.4 V20.6 C17 25.6 15 32 11.4 38.4 C8 45 4 49.6 0.2 50.8 Z"
        fill="currentColor"
      />
      {/* Upper leaf of the K */}
      <path
        d="M33.8 0.2 C40 0.2 47 0.2 52.2 0.4 C47.6 4 42.4 8.4 37 13.2 C32.6 17 29.6 19.2 27.4 20.4 C22 20.8 17 21 12.4 21.2 C16.6 17.8 22.6 12.6 27.4 8.4 C30.4 5.8 32.4 2.8 33.8 0.2 Z"
        fill="currentColor"
      />
      {/* Seedling leaf */}
      <path
        d="M14.2 34.1 C18 29.6 23 26.3 28.4 25.2 C34.6 23.9 41 26 45.6 30.2 C50.2 34.4 54.2 40.6 56.2 45.4 C56.8 47 57.2 49 57.4 50.9 C52.8 48.9 47.6 46.2 42.6 44.2 C37.6 42.2 33 39.2 30.6 35.4 C28.8 32.4 26.4 32.8 23.6 34 C20.6 35.3 17.2 34.9 14.2 34.1 Z"
        className="fill-accent"
      />
    </svg>
  );
}

export function Logo({
  className,
  compact = false,
  inverted = false,
}: {
  className?: string;
  compact?: boolean;
  inverted?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", inverted && "on-forest", className)}>
      <BrandMark className={compact ? "h-7" : "h-8"} inverted={inverted} />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-display text-[1.5rem] font-bold leading-[0.95] tracking-[-0.01em]",
            inverted ? "text-primary-foreground" : "text-brand-forest",
          )}
        >
          Kamer
          <span className="text-accent-ink">Biz</span>
        </span>
        {!compact && (
          <span
            className={cn(
              "mt-1.5 text-[8px] font-semibold tracking-[0.04em]",
              inverted ? "text-primary-foreground/60" : "text-brand-forest/65",
            )}
          >
            <span className="brand-tagline-en">Stronger businesses. A stronger Cameroon.</span>
            <span className="brand-tagline-fr">
              Des entreprises plus fortes. Un Cameroun plus fort.
            </span>
          </span>
        )}
      </span>
    </span>
  );
}
