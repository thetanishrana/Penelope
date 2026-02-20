import { useRef, useEffect, useCallback, useMemo } from "react";
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type HistogramData,
  type LineData,
  type IPriceLine,
  type Time,
  type MouseEventParams,
} from "lightweight-charts";
import type { BarData, EmaDataSet } from "./CandlestickChart";
import { formatCurrency } from "../../lib/utils";

/* ─── Types ─── */

type DragTarget = "entry" | "stop" | "target" | null;

export interface PlanChartProps {
  bars: BarData[];
  emaData?: EmaDataSet;
  entryPrice: number;
  stopLoss: number;
  targetPrice: number;
  onEntryChange: (price: number) => void;
  onStopChange: (price: number) => void;
  onTargetChange: (price: number) => void;
}

import { CHART_BG, CHART_TEXT, CHART_GRID, CHART_BORDER, CHART_FONT, EMA_COLORS, swingTickMarkFormatter } from "./chartTheme";

/* ─── Helpers ─── */

const DRAG_THRESHOLD_PX = 10; // pixels proximity to start a drag

function computeRiskReward(entry: number, stop: number, target: number): string {
  const risk = Math.abs(entry - stop);
  const reward = Math.abs(target - entry);
  if (risk === 0) return "N/A";
  return `1:${(reward / risk).toFixed(2)}`;
}

/* ─── Component ─── */

export default function PlanChart({
  bars,
  emaData,
  entryPrice,
  stopLoss,
  targetPrice,
  onEntryChange,
  onStopChange,
  onTargetChange,
}: PlanChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const emaSeriesRefs = useRef<Map<string, ISeriesApi<"Line">>>(new Map());

  const entryLineRef = useRef<IPriceLine | null>(null);
  const stopLineRef = useRef<IPriceLine | null>(null);
  const targetLineRef = useRef<IPriceLine | null>(null);

  const dragTargetRef = useRef<DragTarget>(null);
  const isDraggingRef = useRef(false);

  // Stable refs for prop callbacks to avoid re-subscribing chart events
  const onEntryChangeRef = useRef(onEntryChange);
  const onStopChangeRef = useRef(onStopChange);
  const onTargetChangeRef = useRef(onTargetChange);
  useEffect(() => {
    onEntryChangeRef.current = onEntryChange;
    onStopChangeRef.current = onStopChange;
    onTargetChangeRef.current = onTargetChange;
  });

  const rrLabel = useMemo(
    () => computeRiskReward(entryPrice, stopLoss, targetPrice),
    [entryPrice, stopLoss, targetPrice],
  );

  const HEIGHT = 600;

  /* ─── Coordinate conversion helper ─── */
  const priceFromY = useCallback(
    (y: number): number | null => {
      if (!candleSeriesRef.current) return null;
      try {
        const price = candleSeriesRef.current.coordinateToPrice(y);
        if (price === null || !isFinite(price as number)) return null;
        return Math.round((price as number) * 100) / 100;
      } catch {
        return null;
      }
    },
    []
  );

  /* ─── Determine which line is closest to a Y coordinate ─── */
  const findClosestLine = useCallback(
    (y: number): DragTarget => {
      if (!candleSeriesRef.current) return null;

      const lines: { target: DragTarget; price: number }[] = [
        { target: "entry", price: entryPrice },
        { target: "stop", price: stopLoss },
        { target: "target", price: targetPrice },
      ];

      let closest: DragTarget = null;
      let minDist = Infinity;

      for (const line of lines) {
        try {
          const lineY = candleSeriesRef.current.priceToCoordinate(line.price);
          if (lineY === null) continue;
          const dist = Math.abs(y - (lineY as number));
          if (dist < minDist && dist < DRAG_THRESHOLD_PX) {
            minDist = dist;
            closest = line.target;
          }
        } catch {
          continue;
        }
      }

      return closest;
    },
    [entryPrice, stopLoss, targetPrice]
  );

  /* ─── Build chart ─── */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Clean up
    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      emaSeriesRefs.current.clear();
      entryLineRef.current = null;
      stopLineRef.current = null;
      targetLineRef.current = null;
    }

    const chart = createChart(container, {
      width: container.clientWidth,
      height: HEIGHT,
      layout: {
        background: { type: ColorType.Solid, color: CHART_BG },
        textColor: CHART_TEXT,
        fontFamily: CHART_FONT,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: CHART_GRID },
        horzLines: { color: CHART_GRID },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
      rightPriceScale: {
        borderColor: CHART_BORDER,
        scaleMargins: { top: 0.05, bottom: 0.25 },
      },
      timeScale: {
        borderColor: CHART_BORDER,
        timeVisible: false,
        tickMarkFormatter: swingTickMarkFormatter,
        enableConflation: true,
      },
    });

    chartRef.current = chart;

    /* ─── Candlestick Series ─── */
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981",
      downColor: "#f43f5e",
      borderDownColor: "#f43f5e",
      borderUpColor: "#10b981",
      wickDownColor: "#f43f5e",
      wickUpColor: "#10b981",
    });
    candleSeriesRef.current = candleSeries;

    /* ─── Volume ─── */
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    volumeSeriesRef.current = volumeSeries;

    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    /* ─── Responsive resize ─── */
    const resizeObserver = new ResizeObserver(() => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: containerRef.current.clientWidth,
        });
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
        candleSeriesRef.current = null;
        volumeSeriesRef.current = null;
      }
    };
  }, []);

  /* ─── Set bar data ─── */
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current || bars.length === 0) return;

    const candleData: CandlestickData[] = bars.map((bar) => ({
      time: bar.time as Time,
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
    }));

    const volumeData: HistogramData[] = bars.map((bar) => ({
      time: bar.time as Time,
      value: bar.volume,
      color: bar.close >= bar.open ? "rgba(16, 185, 129, 0.4)" : "rgba(244, 63, 94, 0.4)",
    }));

    candleSeriesRef.current.setData(candleData);
    volumeSeriesRef.current.setData(volumeData);
    chartRef.current?.timeScale().fitContent();
  }, [bars]);

  /* ─── Set EMA data ─── */
  useEffect(() => {
    if (!chartRef.current) return;

    // Remove old EMA series
    emaSeriesRefs.current.forEach((series) => {
      chartRef.current?.removeSeries(series);
    });
    emaSeriesRefs.current.clear();

    if (!emaData) return;

    const keys = ["ema_9", "ema_20", "ema_50", "ema_200"] as const;

    for (const key of keys) {
      const data = emaData[key];
      if (!data || data.length === 0) continue;

      const lineSeries = chartRef.current.addSeries(LineSeries, {
        color: EMA_COLORS[key],
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });

      const lineData: LineData[] = data.map((d) => ({
        time: d.time as Time,
        value: d.value,
      }));

      lineSeries.setData(lineData);
      emaSeriesRefs.current.set(key, lineSeries);
    }
  }, [emaData]);

  /* ─── Price lines (entry/stop/target) ─── */
  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;

    // Remove old price lines
    if (entryLineRef.current) {
      try { series.removePriceLine(entryLineRef.current); } catch { /* noop */ }
    }
    if (stopLineRef.current) {
      try { series.removePriceLine(stopLineRef.current); } catch { /* noop */ }
    }
    if (targetLineRef.current) {
      try { series.removePriceLine(targetLineRef.current); } catch { /* noop */ }
    }

    entryLineRef.current = series.createPriceLine({
      price: entryPrice,
      color: "#2563EB",
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: `Entry ${formatCurrency(entryPrice)}`,
    });

    stopLineRef.current = series.createPriceLine({
      price: stopLoss,
      color: "#f43f5e",
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: `Stop ${formatCurrency(stopLoss)}`,
    });

    targetLineRef.current = series.createPriceLine({
      price: targetPrice,
      color: "#10b981",
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: `Target ${formatCurrency(targetPrice)}`,
    });

  }, [entryPrice, stopLoss, targetPrice]);

  /* ─── Drag interaction via crosshair + click ─── */
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const handleCrosshairMove = (param: MouseEventParams) => {
      if (!isDraggingRef.current || !dragTargetRef.current) return;
      if (!param.point) return;

      const price = priceFromY(param.point.y);
      if (price === null) return;

      // Live-update the price line position during drag
      const series = candleSeriesRef.current;
      if (!series) return;

      switch (dragTargetRef.current) {
        case "entry":
          if (entryLineRef.current) {
            entryLineRef.current.applyOptions({
              price,
              title: `Entry ${formatCurrency(price)}`,
            });
          }
          break;
        case "stop":
          if (stopLineRef.current) {
            stopLineRef.current.applyOptions({
              price,
              title: `Stop ${formatCurrency(price)}`,
            });
          }
          break;
        case "target":
          if (targetLineRef.current) {
            targetLineRef.current.applyOptions({
              price,
              title: `Target ${formatCurrency(price)}`,
            });
          }
          break;
      }
    };

    const handleClick = (param: MouseEventParams) => {
      if (!param.point) return;

      if (isDraggingRef.current && dragTargetRef.current) {
        // Finalize the drag
        const price = priceFromY(param.point.y);
        if (price !== null) {
          switch (dragTargetRef.current) {
            case "entry":
              onEntryChangeRef.current(price);
              break;
            case "stop":
              onStopChangeRef.current(price);
              break;
            case "target":
              onTargetChangeRef.current(price);
              break;
          }
        }
        isDraggingRef.current = false;
        dragTargetRef.current = null;
        // Restore normal cursor
        if (containerRef.current) {
          containerRef.current.style.cursor = "default";
        }
      } else {
        // Start drag if close to a line
        const closest = findClosestLine(param.point.y);
        if (closest) {
          isDraggingRef.current = true;
          dragTargetRef.current = closest;
          if (containerRef.current) {
            containerRef.current.style.cursor = "ns-resize";
          }
        }
      }
    };

    chart.subscribeCrosshairMove(handleCrosshairMove);
    chart.subscribeClick(handleClick);

    // Escape key to cancel drag
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isDraggingRef.current) {
        isDraggingRef.current = false;
        dragTargetRef.current = null;
        if (containerRef.current) {
          containerRef.current.style.cursor = "default";
        }
        // Reset lines to original positions
        if (entryLineRef.current) {
          entryLineRef.current.applyOptions({
            price: entryPrice,
            title: `Entry ${formatCurrency(entryPrice)}`,
          });
        }
        if (stopLineRef.current) {
          stopLineRef.current.applyOptions({
            price: stopLoss,
            title: `Stop ${formatCurrency(stopLoss)}`,
          });
        }
        if (targetLineRef.current) {
          targetLineRef.current.applyOptions({
            price: targetPrice,
            title: `Target ${formatCurrency(targetPrice)}`,
          });
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      chart.unsubscribeClick(handleClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    entryPrice,
    stopLoss,
    targetPrice,
    findClosestLine,
    priceFromY,
  ]);

  return (
    <div className="relative w-full">
      <div
        ref={containerRef}
        className="w-full rounded-lg overflow-hidden"
        style={{ height: HEIGHT }}
      />

      {/* R:R ratio overlay */}
      <div className="absolute top-3 right-14 rounded-md border border-[var(--border-primary)] bg-[var(--bg-card)]/90 px-3 py-1.5 font-data text-sm font-semibold text-[var(--text-primary)]">
        R:R {rrLabel}
      </div>

      {/* Drag instruction hint */}
      <div className="absolute bottom-2 left-2 rounded px-2 py-1 text-xs text-[var(--text-tertiary)]">
        Click near a line to drag. Click again to set price. Esc to cancel.
      </div>
    </div>
  );
}
