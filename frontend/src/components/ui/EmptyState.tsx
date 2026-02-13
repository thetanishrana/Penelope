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
}

/* ─── Component ─── */

export default function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  secondaryAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center py-16 px-6 text-center",
        className
      )}
    >
      <div className="mb-4 rounded-full bg-[var(--bg-tertiary)] p-4">
        <Icon
          className="h-8 w-8 text-[var(--text-tertiary)]"
          strokeWidth={1.5}
        />
      </div>

      <h3 className="text-lg font-semibold text-[var(--text-primary)]">
        {title}
      </h3>

      {description && (
        <p className="mt-1.5 max-w-sm text-sm text-[var(--text-secondary)]">
          {description}
        </p>
      )}

      {(action || secondaryAction) && (
        <div className="mt-5 flex items-center gap-3">
          {action && (
            <Button onClick={action.onClick}>
              {action.label}
            </Button>
          )}
          {secondaryAction && (
            <Button variant="secondary" onClick={secondaryAction.onClick}>
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
