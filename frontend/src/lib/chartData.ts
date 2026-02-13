import type { DailyBar } from "@/types";
import type { EmaDataSet } from "@/components/charts/CandlestickChart";
import type { RsiData, MacdData } from "@/components/charts/IndicatorPanel";

type EmaKey = "ema_9" | "ema_20" | "ema_50" | "ema_200";

/**
 * Extract EMA overlay data from daily bars.
 * Only includes bars where the given EMA value is non-null.
 */
export function extractEmaData(
  bars: DailyBar[] | undefined,
  keys: EmaKey[] = ["ema_9", "ema_20", "ema_50"],
): EmaDataSet | undefined {
  if (!bars) return undefined;

  const result: EmaDataSet = {};
  for (const key of keys) {
    result[key] = bars
      .filter((b) => b[key] !== null)
      .map((b) => ({ time: b.time, value: b[key]! }));
  }
  return result;
}

/**
 * Extract RSI-14 data from daily bars.
 */
export function extractRsiData(bars: DailyBar[] | undefined): RsiData[] {
  return (bars ?? [])
    .filter((b) => b.rsi_14 !== null)
    .map((b) => ({ time: b.time, value: b.rsi_14! }));
}

/**
 * Extract MACD data (line, signal, histogram) from daily bars.
 */
export function extractMacdData(bars: DailyBar[] | undefined): MacdData[] {
  return (bars ?? [])
    .filter(
      (b) =>
        b.macd_line !== null &&
        b.macd_signal !== null &&
        b.macd_histogram !== null,
    )
    .map((b) => ({
      time: b.time,
      macd: b.macd_line!,
      signal: b.macd_signal!,
      histogram: b.macd_histogram!,
    }));
}
