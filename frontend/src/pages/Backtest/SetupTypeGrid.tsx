import { Check, ListChecks } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { SETUP_TYPE_LABELS } from "@/lib/constants";
import type { SetupType } from "@/types";

const SETUP_TYPES: SetupType[] = [
  "PULLBACK_MA",
  "BREAKOUT",
  "MEAN_REVERSION",
  "BULLISH_ENGULFING",
  "BEARISH_ENGULFING",
  "BREAKDOWN",
  "EPISODIC_PIVOT",
];

interface SetupTypeGridProps {
  selected: SetupType[];
  onToggle: (type: SetupType) => void;
  onSelectAll?: () => void;
}

export default function SetupTypeGrid({
  selected,
  onToggle,
  onSelectAll,
}: SetupTypeGridProps) {
  const allSelected = selected.length === SETUP_TYPES.length;

  return (
    <div className="grid grid-cols-2 gap-2">
      {/* Select All toggle */}
      {onSelectAll && (
        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          transition={{ type: "spring", stiffness: 400, damping: 25 }}
          onClick={onSelectAll}
          className={cn(
            "flex items-center justify-between rounded-lg border border-l-4 px-3 py-2.5 text-left text-xs font-medium transition-colors",
            allSelected
              ? "border-l-accent border-[var(--border-secondary)] bg-accent/5"
              : "border-l-[var(--text-tertiary)] border-[var(--border-primary)] bg-[var(--bg-primary)] hover:border-[var(--border-secondary)]",
          )}
        >
          <span
            className={cn(
              allSelected ? "text-accent" : "text-[var(--text-secondary)]",
            )}
          >
            Select All
          </span>
          <ListChecks
            className={cn(
              "h-3.5 w-3.5",
              allSelected ? "text-accent" : "text-[var(--text-tertiary)]",
            )}
          />
        </motion.button>
      )}

      {SETUP_TYPES.map((type) => {
        const isSelected = selected.includes(type);
        return (
          <motion.button
            key={type}
            type="button"
            whileHover={{ y: -1 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            onClick={() => onToggle(type)}
            className={cn(
              "flex items-center justify-between rounded-lg border border-l-4 px-3 py-2.5 text-left text-xs font-medium transition-colors",
              isSelected
                ? "border-l-accent border-[var(--border-secondary)] bg-accent/5"
                : "border-l-[var(--text-tertiary)] border-[var(--border-primary)] bg-[var(--bg-primary)] hover:border-[var(--border-secondary)]",
            )}
          >
            <span
              className={cn(
                isSelected
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)]",
              )}
            >
              {SETUP_TYPE_LABELS[type]}
            </span>
            <AnimatePresence>
              {isSelected && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  transition={{ type: "spring", stiffness: 500, damping: 25 }}
                >
                  <Check className="h-3.5 w-3.5 text-accent" />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        );
      })}
    </div>
  );
}
