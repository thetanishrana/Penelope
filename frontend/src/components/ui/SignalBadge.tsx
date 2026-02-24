import { cn } from "@/lib/utils";
import Tooltip from "./Tooltip";
import type { WatchlistItem } from "@/types";

export type SignalType = "rsi_high" | "rsi_low" | "above_ema50" | "below_ema50" | "high_rvol";

interface SignalConfig {
  label: string;
  dotColor: string;
  tooltip: string;
}

const SIGNAL_MAP: Record<SignalType, SignalConfig> = {
  rsi_high: {
    label: "OB",
    dotColor: "bg-rose-500",
    tooltip: "RSI > 70 — Overbought",
  },
  rsi_low: {
    label: "OS",
    dotColor: "bg-emerald-500",
    tooltip: "RSI < 30 — Oversold",
  },
  above_ema50: {
    label: "50\u25B2",
    dotColor: "bg-emerald-500",
    tooltip: "Price above 50 EMA",
  },
  below_ema50: {
    label: "50\u25BC",
    dotColor: "bg-rose-500",
    tooltip: "Price below 50 EMA",
  },
  high_rvol: {
    label: "Vol",
    dotColor: "bg-amber-500",
    tooltip: "Relative volume > 1.5x average",
  },
};

export function getSignals(item: WatchlistItem): SignalType[] {
  const signals: SignalType[] = [];

  if (item.rsi_14 !== null) {
    if (item.rsi_14 > 70) signals.push("rsi_high");
    if (item.rsi_14 < 30) signals.push("rsi_low");
  }

  if (item.ema_50 !== null && item.latest_close !== null) {
    if (item.latest_close > item.ema_50) {
      signals.push("above_ema50");
    } else {
      signals.push("below_ema50");
    }
  }

  if (item.relative_volume !== null && item.relative_volume > 1.5) {
    signals.push("high_rvol");
  }

  return signals;
}

interface SignalBadgeProps {
  signal: SignalType;
  className?: string;
}

export default function SignalBadge({ signal, className }: SignalBadgeProps) {
  const config = SIGNAL_MAP[signal];

  return (
    <Tooltip content={config.tooltip}>
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5",
          "bg-[var(--bg-tertiary)] text-[10px] font-semibold leading-none text-[var(--text-secondary)]",
          className,
        )}
      >
        <span className={cn("h-1.5 w-1.5 rounded-full", config.dotColor)} />
        {config.label}
      </span>
    </Tooltip>
  );
}
