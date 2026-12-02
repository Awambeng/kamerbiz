import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[0.22rem] text-[11px] font-semibold tracking-[0.01em] shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] dark:shadow-none",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary/10 text-primary ring-1 ring-inset ring-primary/10",
        accent: "border-transparent bg-accent/12 text-accent-ink ring-1 ring-inset ring-accent/25",
        success: "border-transparent bg-success/12 text-success ring-1 ring-inset ring-success/15",
        warning: "border-transparent bg-warning/15 text-warning ring-1 ring-inset ring-warning/20",
        destructive:
          "border-transparent bg-destructive/12 text-destructive ring-1 ring-inset ring-destructive/15",
        muted: "border-transparent bg-muted text-muted-foreground ring-1 ring-inset ring-border/60",
        outline: "border-border bg-card/60 text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type BadgeProps = ComponentProps<"span"> & VariantProps<typeof badgeVariants>;

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
