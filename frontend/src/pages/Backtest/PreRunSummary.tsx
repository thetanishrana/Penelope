import { Play, RotateCcw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui";
import { SETUP_TYPE_LABELS } from "@/lib/constants";
import { UNIVERSE_LABELS } from "./constants";
import type { BacktestFormState } from "./BacktestForm";

interface PreRunSummaryProps {
  state: BacktestFormState;
  isSubmitting: boolean;
  isValid: boolean;
  onSubmit: () => void;
  onReset: () => void;
}

export default function PreRunSummary({
  state,
  isSubmitting,
  isValid,
  onSubmit,
  onReset,
}: PreRunSummaryProps) {
  const pills = [
    state.setupTypes.length > 0
      ? state.setupTypes.length <= 2
        ? state.setupTypes.map((t) => SETUP_TYPE_LABELS[t]).join(", ")
        : `${state.setupTypes.length} setups`
      : null,
    UNIVERSE_LABELS[state.stockUniverseMode] || "S&P 500",
    `${state.startDate} \u2013 ${state.endDate}`,
    formatCurrency(state.initialCapital),
    `${state.minConfidence}%+ conf`,
    `${state.minRiskReward}:1+ R:R`,
  ].filter(Boolean);

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] px-5 py-4 shadow-lg backdrop-blur-sm">
      {/* Parameter pills */}
      <div className="flex flex-1 flex-wrap gap-1.5">
        <AnimatePresence mode="popLayout">
          {pills.map((pill) => (
            <motion.span
              key={String(pill)}
              layout
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.2 }}
              className="rounded-md bg-[var(--bg-tertiary)] px-2 py-1 font-data text-[11px] font-medium text-[var(--text-secondary)]"
            >
              {pill}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          icon={<RotateCcw className="h-3.5 w-3.5" />}
          onClick={onReset}
        >
          Reset
        </Button>
        <Button
          variant="primary"
          size="lg"
          icon={<Play className="h-4 w-4" />}
          loading={isSubmitting}
          disabled={!isValid}
          onClick={onSubmit}
          className="btn-shimmer"
        >
          Run Backtest
        </Button>
      </div>
    </div>
  );
}
