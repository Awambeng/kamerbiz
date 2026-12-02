import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold tracking-[-0.01em] transition-[color,background-color,border-color,box-shadow,filter,transform] duration-200 ease-out-expo outline-none focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_1px_2px_rgb(26_63_48/0.28),0_10px_22px_-16px_rgb(26_63_48/0.55)] hover:bg-[#1d4635] active:translate-y-px dark:bg-[#8fc3a6] dark:text-primary-foreground dark:hover:bg-[#9ecfb3]",
        accent:
          "bg-accent text-accent-foreground shadow-accent hover:brightness-[0.94] active:translate-y-px dark:hover:brightness-110",
        secondary:
          "bg-secondary text-secondary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.55),0_1px_2px_rgb(23_61_50/0.05)] ring-1 ring-inset ring-primary/[0.06] hover:bg-secondary/80 dark:shadow-none",
        outline:
          "border border-input bg-card text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.7),0_1px_2px_rgb(23_61_50/0.04)] hover:border-primary/25 hover:bg-card hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.8),0_6px_16px_-12px_rgb(23_61_50/0.4)] dark:shadow-none dark:hover:border-primary/40 dark:hover:shadow-none",
        ghost: "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
        destructive:
          "bg-gradient-to-b from-[#c25a44] to-destructive text-destructive-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_8px_18px_-12px_rgb(184_81_60/0.8)] hover:brightness-[1.06] dark:from-[#f6a28e] dark:to-destructive",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-9 rounded-lg px-3 text-xs",
        lg: "h-12 rounded-xl px-7 text-base",
        icon: "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
