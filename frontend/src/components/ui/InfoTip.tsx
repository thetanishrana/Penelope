import { HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import glossary from "@/lib/glossary";
import Tooltip from "./Tooltip";

export interface InfoTipProps {
  term: string;
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
}

export default function InfoTip({ term, side = "top", className }: InfoTipProps) {
  const entry = glossary[term];
  if (!entry) return null;

  return (
    <Tooltip
      side={side}
      trigger="click"
      content={
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-[var(--text-primary)]">{entry.title}</p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {entry.description}
          </p>
        </div>
      }
    >
      <HelpCircle
        className={cn(
          "inline h-3.5 w-3.5 text-[var(--text-tertiary)] transition-colors hover:text-accent cursor-pointer",
          className,
        )}
      />
    </Tooltip>
  );
}
