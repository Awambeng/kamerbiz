import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "flex min-h-24 w-full rounded-xl border border-input bg-card/80 px-3.5 py-2.5 text-sm leading-relaxed text-foreground shadow-[inset_0_1px_2px_rgb(23_61_50/0.05)] transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted-foreground/65 hover:border-primary/30 focus-visible:border-ring focus-visible:bg-card focus-visible:ring-[3px] dark:bg-background/60 dark:focus-visible:bg-background/80 focus-visible:ring-ring/20 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
