import { type ReactNode } from "react";
import { cn } from "../../lib/utils";

/* ─── Types ─── */

export type BadgeVariant = "default" | "success" | "warning" | "danger" | "info";

export interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

/* ─── Variant Styles ─── */

const variantStyles: Record<BadgeVariant, string> = {
  default:
    "bg-surface-800 text-surface-300",
  success:
    "bg-emerald-500/12 text-emerald-500",
  warning:
    "bg-amber-500/12 text-amber-500",
  danger:
    "bg-rose-500/12 text-rose-500",
  info:
    "bg-cobalt/12 text-cobalt",
};

/* ─── Component ─── */

export default function Badge({
  variant = "default",
  children,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium leading-5 whitespace-nowrap",
        variantStyles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
