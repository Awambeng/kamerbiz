import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Presentational pieces for Mobile Money. The mark stands in for the operator
 * logo, so it is decorative and always paired with the written method name.
 */
type Brand = {
  name: string;
  monogram: string;
  monogramClass: string;
  tile: string;
  edge: string;
  wash: string;
};

const brands: Record<string, Brand> = {
  MTN_MOMO: {
    name: "MTN Mobile Money",
    monogram: "MTN",
    monogramClass: "text-[12px] font-black italic tracking-[-0.04em]",
    tile: "bg-[#FFCB05] text-[#0B1B33] ring-1 ring-inset ring-black/10",
    edge: "border-t-[#FFCB05]",
    wash: "bg-[#FFCB05]/10",
  },
  ORANGE_MONEY: {
    name: "Orange Money",
    monogram: "OM",
    monogramClass: "text-[11px] font-extrabold tracking-[-0.01em]",
    tile: "bg-[#FF7900] text-white ring-1 ring-inset ring-black/10",
    edge: "border-t-[#FF7900]",
    wash: "bg-[#FF7900]/10",
  },
};

const fallback: Brand = {
  name: "Mobile Money",
  monogram: "MM",
  monogramClass: "text-[10px] font-extrabold",
  tile: "bg-secondary text-foreground ring-1 ring-inset ring-border",
  edge: "border-t-border",
  wash: "bg-secondary",
};

function brandOf(type: string) {
  return (
    brands[type] ?? {
      ...fallback,
      name: type || fallback.name,
      monogram: (type || fallback.monogram).slice(0, 2).toUpperCase(),
    }
  );
}

export function paymentBrandName(type: string) {
  return brandOf(type).name;
}

export function PaymentMark({ type, className }: { type: string; className?: string }) {
  const brand = brandOf(type);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-grid h-8 w-11 shrink-0 place-items-center rounded-md shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]",
        brand.tile,
        className,
      )}
    >
      <span className={cn("leading-none", brand.monogramClass)}>{brand.monogram}</span>
    </span>
  );
}

export function PaymentMethodCard({
  type,
  recipientName,
  paymentNumber,
  selected = false,
  onSelect,
  copyLabel,
  onCopy,
  className,
  language,
}: {
  language?: "en" | "fr";
  type: string;
  recipientName: string;
  paymentNumber: string;
  selected?: boolean;
  onSelect?: () => void;
  copyLabel?: string;
  onCopy?: () => void;
  className?: string;
}) {
  const brand = brandOf(type);

  const dialCode = type === "MTN_MOMO" ? "*126#" : type === "ORANGE_MONEY" ? "#150#" : null;
  const content = (
    <>
      <div className="flex items-center gap-2.5 px-3.5 pt-3">
        <PaymentMark type={type} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
            Mobile Money
          </p>
          <p className="truncate text-[13px] font-semibold leading-tight">{brand.name}</p>
          {language && dialCode && (
            <p className="mt-1 text-xs">
              {language === "fr" ? "Composez" : "Dial"}{" "}
              <strong className="font-mono">{dialCode}</strong>
            </p>
          )}
        </div>
        {onSelect && (
          <span
            className={cn(
              "grid size-5 shrink-0 place-items-center rounded-full border transition-colors",
              selected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card text-transparent",
            )}
            aria-hidden="true"
          >
            <Check className="size-3" />
          </span>
        )}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3 border-t border-dashed border-border/70 px-3.5 pb-3 pt-2.5">
        <div className="min-w-0">
          <p className="truncate text-[10px] text-muted-foreground">{recipientName}</p>
          <p className="truncate font-mono text-sm font-bold tracking-[0.03em]">{paymentNumber}</p>
        </div>
        {onCopy && copyLabel && (
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-semibold text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground"
          >
            <Copy className="size-3" aria-hidden="true" />
            {copyLabel}
          </button>
        )}
      </div>
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={cn(
          "overflow-hidden rounded-xl border border-t-2 bg-card text-left transition-colors",
          brand.edge,
          selected
            ? "border-primary/40 ring-2 ring-primary/15"
            : "border-border/70 hover:border-primary/30",
          className,
        )}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-t-2 border-border/70 bg-card",
        brand.edge,
        className,
      )}
    >
      {content}
    </div>
  );
}
