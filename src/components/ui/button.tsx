import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

// Quanta-style pill buttons with a circular ink-wipe on hover (see globals.css).
const base = "btn";

const variants = {
  primary: "btn-primary",
  secondary: "btn-navy",
  outline: "btn-ghost",
  ghost: "btn-quiet",
  danger: "btn-danger",
  soft: "btn-soft",
} as const;

const sizes = {
  sm: "h-9 px-4 text-[13px] gap-1.5",
  md: "h-11 px-6 text-[14px]",
  lg: "h-12 px-7 text-[15px]",
  icon: "h-10 w-10 p-0",
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", className, type = "button", ...props },
  ref
) {
  return <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...props} />;
});

export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  prefetch,
}: {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: React.ReactNode;
  prefetch?: boolean;
}) {
  return (
    <Link href={href} prefetch={prefetch} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}
