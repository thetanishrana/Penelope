import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface CardProps {
  children: ReactNode;
  title?: string;
  headerAction?: ReactNode;
  padding?: "none" | "sm" | "md";
  className?: string;
}

const paddingStyles = {
  none: "",
  sm: "p-3",
  md: "p-5",
};

export default function Card({ children, title, headerAction, padding = "md", className }: CardProps) {
  return (
    <div className={cn("rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]", className)}>
      {title && (
        <div className="flex items-center justify-between border-b border-[var(--border-primary)] px-5 py-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">{title}</h3>
          {headerAction}
        </div>
      )}
      <div className={paddingStyles[padding]}>{children}</div>
    </div>
  );
}
