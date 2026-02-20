import type { SetupType, TradeStatus } from "@/types";

export const DISCOVER_PAGE_SIZE = 20;

export const SETUP_TYPE_LABELS: Record<SetupType, string> = {
  PULLBACK_MA: "Pullback MA",
  BREAKOUT: "Breakout",
  MEAN_REVERSION: "Mean Reversion",
  BULLISH_ENGULFING: "Bullish Engulfing",
  BEARISH_ENGULFING: "Bearish Engulfing",
  BREAKDOWN: "Breakdown",
  EPISODIC_PIVOT: "Episodic Pivot",
};

export const SETUP_TYPE_COLORS: Record<SetupType, string> = {
  PULLBACK_MA: "bg-cobalt/10 text-cobalt",
  BREAKOUT: "bg-cobalt/10 text-cobalt",
  MEAN_REVERSION: "bg-amber-500/10 text-amber-500",
  BULLISH_ENGULFING: "bg-emerald-500/10 text-emerald-500",
  BEARISH_ENGULFING: "bg-rose-500/10 text-rose-500",
  BREAKDOWN: "bg-rose-500/10 text-rose-500",
  EPISODIC_PIVOT: "bg-violet-500/10 text-violet-500",
};

export const STATUS_CONFIG: Record<
  TradeStatus,
  { label: string; bg: string; text: string }
> = {
  PLANNED: {
    label: "Planned",
    bg: "bg-cobalt/10",
    text: "text-cobalt",
  },
  ACTIVE: {
    label: "Active",
    bg: "bg-emerald-500/10",
    text: "text-emerald-500",
  },
  CLOSED_WIN: {
    label: "Win",
    bg: "bg-emerald-500/10",
    text: "text-emerald-500",
  },
  CLOSED_LOSS: {
    label: "Loss",
    bg: "bg-rose-500/10",
    text: "text-rose-500",
  },
  CANCELLED: {
    label: "Cancelled",
    bg: "bg-gray-500/10",
    text: "text-gray-500",
  },
};
