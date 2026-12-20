import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium tracking-tight transition-[transform,box-shadow,background-color] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:transition-transform [&_svg]:duration-300 hover:[&_svg]:translate-x-0.5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_10px_24px_-12px_rgba(0,0,0,.55)] hover:-translate-y-px hover:bg-primary/90 hover:shadow-[inset_0_1px_0_rgba(255,255,255,.22),0_14px_28px_-12px_rgba(0,0,0,.6)]",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        outline: "bg-card shadow-[inset_0_0_0_1px_hsl(var(--input)),0_6px_18px_-12px_rgba(40,35,25,.25)] hover:-translate-y-px hover:bg-accent",
      },
      size: { default: "h-11 px-6 py-2", icon: "h-10 w-10" },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />
  )
);
Button.displayName = "Button";
