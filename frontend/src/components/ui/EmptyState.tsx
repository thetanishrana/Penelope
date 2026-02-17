import { type ElementType } from "react";
import { Inbox } from "lucide-react";
import { cn } from "../../lib/utils";
import Button from "./Button";

/* ─── Types ─── */

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

export interface EmptyStateProps {
  icon?: ElementType;
  title: string;
  description?: string;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  className?: string;
  /** Compact mode reduces padding — ideal for inline card empty states */
  compact?: boolean;
  /** Accent tint applied to icon background: "emerald" for positive, "rose" for negative */
  accent?: "emerald" | "rose" | "amber" | "cobalt";
}

const ACCENT_STYLES = {
  emerald: {
    bg: "bg-emerald-500/10",
    icon: "text-emerald-500",
  },
  rose: {
    bg: "bg-rose-500/10",
    icon: "text-rose-500",
  },
  amber: {
    bg: "bg-amber-500/10",
    icon: "text-amber-500",
  },
  cobalt: {
    bg: "bg-cobalt/10",
    icon: "text-cobalt",
  },
};

/* ─── Component ─── */

export default function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  secondaryAction,
  className,
  compact = false,
  accent,
}: EmptyStateProps) {
  const accentStyle = accent ? ACCENT_STYLES[accent] : null;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "py-6 px-4" : "py-16 px-6",
        className,
      )}
    >
      <div
        className={cn(
          "rounded-full p-3",
          compact ? "mb-3" : "mb-4",
          accentStyle ? accentStyle.bg : "bg-[var(--bg-tertiary)]",
        )}
      >
        <Icon
          className={cn(
            compact ? "h-6 w-6" : "h-8 w-8",
            accentStyle ? accentStyle.icon : "text-[var(--text-tertiary)]",
          )}
          strokeWidth={1.5}
        />
      </div>

      <h3
        className={cn(
          "font-semibold text-[var(--text-primary)]",
          compact ? "text-sm" : "text-lg",
        )}
      >
        {title}
      </h3>

      {description && (
        <p
          className={cn(
            "mt-1.5 max-w-sm text-[var(--text-secondary)]",
            compact ? "text-xs" : "text-sm",
          )}
        >
          {description}
        </p>
      )}

      {(action || secondaryAction) && (
        <div className={cn("flex items-center gap-3", compact ? "mt-3" : "mt-5")}>
          {action && (
            <Button size={compact ? "sm" : "md"} onClick={action.onClick}>
              {action.label}
            </Button>
          )}
          {secondaryAction && (
            <Button
              variant="secondary"
              size={compact ? "sm" : "md"}
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
