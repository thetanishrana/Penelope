import { motion } from "framer-motion";
import { Card } from "@/components/ui";
import { SETUP_TYPE_LABELS } from "@/lib/constants";
import { UNIVERSE_LABELS } from "./constants";
import type { SetupType, StockUniverseMode } from "@/types";

interface ProgressBarProps {
  progress: number;
  status: string;
  setupTypes?: string[];
  stockUniverseMode?: StockUniverseMode;
}

export default function ProgressBar({
  progress,
  status,
  setupTypes,
  stockUniverseMode,
}: ProgressBarProps) {
  const setupLabel = setupTypes?.length
    ? setupTypes.map((t) => SETUP_TYPE_LABELS[t as SetupType] || t).join(", ")
    : "all";
  const universeLabel =
    UNIVERSE_LABELS[stockUniverseMode || "sp500"] || "S&P 500";

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
          </span>
          <span className="text-sm font-medium text-[var(--text-primary)]">
            {status === "PENDING" ? "Queued..." : "Running backtest..."}
          </span>
        </div>
        <span className="font-data text-sm text-[var(--text-secondary)]">
          {progress}%
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
        <motion.div
          className="h-full rounded-full bg-accent"
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.3 }}
        />
      </div>
      <p className="mt-2 text-xs text-[var(--text-tertiary)]">
        Scanning {setupLabel} patterns across {universeLabel} stocks...
      </p>
    </Card>
  );
}
