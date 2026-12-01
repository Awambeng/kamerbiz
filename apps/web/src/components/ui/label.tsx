import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      className={cn(
        "flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
