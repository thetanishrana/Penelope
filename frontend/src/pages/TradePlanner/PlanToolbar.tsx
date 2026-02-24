import { useEffect } from "react";
import { Check, Crosshair, ShieldOff, Target, Lightbulb } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { useTradeFormStore } from "@/stores/tradeFormStore";

export type PlacementMode = "entry" | "stop" | "target" | null;

interface PlanToolbarProps {
  activeMode: PlacementMode;
  onModeChange: (mode: PlacementMode) => void;
  onSuggestStop: () => void;
  onSuggestTarget: () => void;
  isSuggesting: boolean;
  disabled?: boolean;
}

const MODE_CONFIG = {
  entry: {
    label: "Entry",
    key: "1",
    icon: Crosshair,
    color: "text-blue-500",
    activeBg: "bg-blue-500/15 border-blue-500/40",
    hoverBg: "hover:bg-blue-500/10",
  },
  stop: {
    label: "Stop",
    key: "2",
    icon: ShieldOff,
    color: "text-rose-500",
    activeBg: "bg-rose-500/15 border-rose-500/40",
    hoverBg: "hover:bg-rose-500/10",
  },
  target: {
    label: "Target",
    key: "3",
    icon: Target,
    color: "text-emerald-500",
    activeBg: "bg-emerald-500/15 border-emerald-500/40",
    hoverBg: "hover:bg-emerald-500/10",
  },
} as const;

export default function PlanToolbar({
  activeMode,
  onModeChange,
  onSuggestStop,
  onSuggestTarget,
  isSuggesting,
  disabled = false,
}: PlanToolbarProps) {
  const { entryPrice, stopLoss, targetPrice } = useTradeFormStore();

  const prices = {
    entry: entryPrice,
    stop: stopLoss,
    target: targetPrice,
  };

  // Keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      switch (e.key) {
        case "1":
          onModeChange(activeMode === "entry" ? null : "entry");
          break;
        case "2":
          onModeChange(activeMode === "stop" ? null : "stop");
          break;
        case "3":
          onModeChange(activeMode === "target" ? null : "target");
          break;
        case "Escape":
          onModeChange(null);
          break;
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [activeMode, onModeChange]);

  return (
    <div className="flex items-center gap-2 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] px-3 py-2">
      {/* Mode buttons */}
      {(["entry", "stop", "target"] as const).map((mode) => {
        const config = MODE_CONFIG[mode];
        const Icon = config.icon;
        const isActive = activeMode === mode;
        const isSet = prices[mode] > 0;

        return (
          <button
            key={mode}
            onClick={() => onModeChange(isActive ? null : mode)}
            disabled={disabled}
            className={cn(
              "flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-all",
              isActive
                ? cn(config.activeBg, config.color)
                : "border-transparent text-[var(--text-secondary)]",
              !isActive && config.hoverBg,
              disabled && "cursor-not-allowed opacity-40",
            )}
          >
            {isSet ? (
              <Check className={cn("h-3.5 w-3.5", config.color)} />
            ) : (
              <Icon className="h-3.5 w-3.5" />
            )}
            <span>{config.label}</span>
            {isSet && (
              <span className={cn("font-data text-xs", config.color)}>
                {formatCurrency(prices[mode])}
              </span>
            )}
            <kbd className="ml-1 hidden rounded bg-[var(--bg-tertiary)] px-1 py-0.5 font-data text-[10px] text-[var(--text-tertiary)] sm:inline">
              {config.key}
            </kbd>
          </button>
        );
      })}

      {/* Divider */}
      <div className="mx-1 h-5 w-px bg-[var(--border-primary)]" />

      {/* Suggest buttons */}
      <button
        onClick={onSuggestStop}
        disabled={disabled || entryPrice <= 0 || isSuggesting}
        className="flex items-center gap-1 rounded-md border border-purple-500/30 px-2.5 py-1.5 text-xs font-medium text-purple-400 transition-colors hover:bg-purple-500/10 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Lightbulb className="h-3.5 w-3.5" />
        Suggest Stop
      </button>
      <button
        onClick={onSuggestTarget}
        disabled={disabled || entryPrice <= 0 || isSuggesting}
        className="flex items-center gap-1 rounded-md border border-purple-500/30 px-2.5 py-1.5 text-xs font-medium text-purple-400 transition-colors hover:bg-purple-500/10 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Lightbulb className="h-3.5 w-3.5" />
        Suggest Target
      </button>

      {/* Mode hint */}
      {activeMode && (
        <span className="ml-auto text-xs text-[var(--text-tertiary)]">
          Click chart to place {activeMode}. Press Esc to cancel.
        </span>
      )}
    </div>
  );
}
