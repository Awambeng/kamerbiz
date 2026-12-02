import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-[radial-gradient(120%_100%_at_50%_0%,rgb(107_143_122_/_0.09),transparent_70%)] px-6 py-14 text-center",
        className,
      )}
    >
      {icon && (
        <div className="grid size-12 place-items-center rounded-2xl bg-gradient-to-b from-secondary/80 to-card text-primary shadow-card ring-1 ring-inset ring-border/70">
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {description && (
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
      )}
      {action}
    </div>
  );
}
