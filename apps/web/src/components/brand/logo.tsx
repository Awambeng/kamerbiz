import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label="KamerBiz"
      className={cn("size-10 shrink-0", className)}
    >
      <defs>
        <linearGradient
          id="kb-mark-bg"
          x1="4"
          y1="0"
          x2="44"
          y2="48"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#215345" />
          <stop offset="0.55" stopColor="#173D32" />
          <stop offset="1" stopColor="#0F2C25" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#kb-mark-bg)" />
      <rect
        x="0.5"
        y="0.5"
        width="47"
        height="47"
        rx="13.5"
        fill="none"
        stroke="rgb(255 255 255 / 0.14)"
      />
      <path d="M17 13v22" stroke="#FFFDF6" strokeWidth="5" strokeLinecap="round" />
      <path
        d="M31.5 13.5 20 24l11.5 10.5"
        stroke="#FFFDF6"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="34.5" cy="13.5" r="4" fill="#E5B94F" />
      <circle cx="34.5" cy="13.5" r="4" fill="none" stroke="rgb(255 255 255 / 0.35)" />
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
      <BrandMark className={compact ? "size-8" : undefined} />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "text-[1.05rem] font-bold tracking-[-0.035em]",
            inverted ? "text-primary-foreground" : "text-brand-forest",
          )}
        >
          KamerBiz
        </span>
        {!compact && (
          <span
            className={cn(
              "mt-1 text-[8px] font-semibold uppercase tracking-[0.2em]",
              inverted ? "text-primary-foreground/55" : "text-muted-foreground",
            )}
          >
            Sell · Manage · Grow
          </span>
        )}
      </span>
    </span>
  );
}
