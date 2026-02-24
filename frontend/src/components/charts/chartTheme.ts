import { TickMarkType, type Time } from "lightweight-charts";

/* ─── Shared Chart Theme (dark-only zinc) ─── */

export const CHART_BG = "#09090b";
export const CHART_TEXT = "#a1a1aa";
export const CHART_GRID = "#18181b";
export const CHART_BORDER = "#27272a";
export const CHART_FONT = '"Geist Mono", ui-monospace, SFMono-Regular, monospace';

/* ─── EMA Color Mapping ─── */

export const EMA_COLORS = {
  ema_9: "#f59e0b", // amber
  ema_20: "#2563EB", // cobalt
  ema_50: "#f97316", // orange
  ema_200: "#a855f7", // purple
} as const;

/* ─── Formatters ─── */

const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Parse a lightweight-charts Time value into a Date. */
function timeToDate(time: Time): Date {
  if (typeof time === "string") return new Date(time + "T00:00:00");
  if (typeof time === "number") return new Date(time * 1000);
  // BusinessDay object
  const t = time as { year: number; month: number; day: number };
  return new Date(t.year, t.month - 1, t.day);
}

/**
 * Tick mark formatter for daily swing-trade charts.
 * Year boundaries → "2025", month boundaries → "Feb", individual days → "Mon 15".
 */
export function swingTickMarkFormatter(
  time: Time,
  tickMarkType: TickMarkType,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _locale: string,
): string {
  const d = timeToDate(time);
  switch (tickMarkType) {
    case TickMarkType.Year:
      return String(d.getFullYear());
    case TickMarkType.Month:
      return SHORT_MONTHS[d.getMonth()]!;
    default:
      return `${SHORT_DAYS[d.getDay()]!} ${d.getDate()}`;
  }
}

/** Format volume for display: 1.2M, 350K, etc. */
export function formatVolumeLabel(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return String(value);
}
