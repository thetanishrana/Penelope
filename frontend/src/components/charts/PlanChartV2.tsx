import { useRef, useEffect, useCallback, useState } from "react";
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
import type { PlacementMode } from "@/pages/TradePlanner/PlanToolbar";
import { formatCurrency } from "@/lib/utils";
import {
  CHART_BG,
  CHART_TEXT,
  CHART_GRID,
  CHART_BORDER,
  CHART_FONT,
  EMA_COLORS,
  swingTickMarkFormatter,
} from "./chartTheme";

export interface PlanChartV2Props {
  bars: BarData[];
  emaData?: EmaDataSet;
  entryPrice: number;
  stopLoss: number;
  targetPrice: number;
  activeMode: PlacementMode;
  onPricePlace: (mode: "entry" | "stop" | "target", price: number) => void;
  suggestedStop?: number;
  suggestedTarget?: number;
  stopReasoning?: string;
  targetReasoning?: string;
  onAcceptSuggestedStop?: () => void;
  onAcceptSuggestedTarget?: () => void;
}

export default function PlanChartV2({
  bars,
  emaData,
  entryPrice,
  stopLoss,
  targetPrice,
  activeMode,
  onPricePlace,
  suggestedStop,
  suggestedTarget,
  stopReasoning,
  targetReasoning,
  onAcceptSuggestedStop,
  onAcceptSuggestedTarget,
}: PlanChartV2Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const emaSeriesRefs = useRef<Map<string, ISeriesApi<"Line">>>(new Map());

  const entryLineRef = useRef<IPriceLine | null>(null);
  const stopLineRef = useRef<IPriceLine | null>(null);
  const targetLineRef = useRef<IPriceLine | null>(null);
  const suggestedStopLineRef = useRef<IPriceLine | null>(null);
  const suggestedTargetLineRef = useRef<IPriceLine | null>(null);

  // Stable ref for prop callback to avoid re-subscribing chart events
  const onPricePlaceRef = useRef(onPricePlace);
  useEffect(() => {
    onPricePlaceRef.current = onPricePlace;
  });

  const [hoveredSuggest, setHoveredSuggest] = useState<"stop" | "target" | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [containerWidth, setContainerWidth] = useState(0);

  /* ─── Coordinate conversion ─── */
  const priceFromY = useCallback((y: number): number | null => {
    if (!candleSeriesRef.current) return null;
    try {
      const price = candleSeriesRef.current.coordinateToPrice(y);
      if (price === null || !isFinite(price as number)) return null;
      return Math.round((price as number) * 100) / 100;
    } catch {
      return null;
    }
  }, []);

  /* ─── Draw shading overlay ─── */
  const drawOverlay = useCallback(() => {
    const canvas = overlayRef.current;
    const series = candleSeriesRef.current;
    if (!canvas || !series) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    if (entryPrice <= 0) return;

    // Right margin for price scale (approximate)
    const rightMargin = 60;
    const drawWidth = rect.width - rightMargin;

    // Draw target zone (green)
    if (targetPrice > entryPrice) {
      try {
        const entryY = series.priceToCoordinate(entryPrice) as number | null;
        const targetY = series.priceToCoordinate(targetPrice) as number | null;
        if (entryY !== null && targetY !== null) {
          ctx.fillStyle = "rgba(16, 185, 129, 0.06)";
          const top = Math.min(entryY, targetY);
          const height = Math.abs(targetY - entryY);
          ctx.fillRect(0, top, drawWidth, height);
        }
      } catch { /* noop */ }
    }

    // Draw stop zone (red)
    if (stopLoss > 0 && stopLoss < entryPrice) {
      try {
        const entryY = series.priceToCoordinate(entryPrice) as number | null;
        const stopY = series.priceToCoordinate(stopLoss) as number | null;
        if (entryY !== null && stopY !== null) {
          ctx.fillStyle = "rgba(244, 63, 94, 0.06)";
          const top = Math.min(entryY, stopY);
          const height = Math.abs(stopY - entryY);
          ctx.fillRect(0, top, drawWidth, height);
        }
      } catch { /* noop */ }
    }
  }, [entryPrice, stopLoss, targetPrice]);

  /* ─── Build chart ─── */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      emaSeriesRefs.current.clear();
      entryLineRef.current = null;
      stopLineRef.current = null;
      targetLineRef.current = null;
      suggestedStopLineRef.current = null;
      suggestedTargetLineRef.current = null;
    }

    const chart = createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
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
      crosshair: { mode: CrosshairMode.Normal },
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

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981",
      downColor: "#f43f5e",
      borderDownColor: "#f43f5e",
      borderUpColor: "#10b981",
      wickDownColor: "#f43f5e",
      wickUpColor: "#10b981",
    });
    candleSeriesRef.current = candleSeries;

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    volumeSeriesRef.current = volumeSeries;

    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    // Redraw overlay on zoom/scroll
    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      drawOverlay();
    });

    const resizeObserver = new ResizeObserver(() => {
      if (containerRef.current && chartRef.current) {
        const w = containerRef.current.clientWidth;
        chartRef.current.applyOptions({
          width: w,
          height: containerRef.current.clientHeight,
        });
        setContainerWidth(w);
        drawOverlay();
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      emaSeriesRefs.current.clear();
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
        candleSeriesRef.current = null;
        volumeSeriesRef.current = null;
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ─── Set bar data ─── */
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current || bars.length === 0)
      return;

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
      color:
        bar.close >= bar.open
          ? "rgba(16, 185, 129, 0.4)"
          : "rgba(244, 63, 94, 0.4)",
    }));

    candleSeriesRef.current.setData(candleData);
    volumeSeriesRef.current.setData(volumeData);
    chartRef.current?.timeScale().fitContent();
  }, [bars]);

  /* ─── Set EMA data ─── */
  useEffect(() => {
    if (!chartRef.current) return;

    emaSeriesRefs.current.forEach((series) => {
      try { chartRef.current?.removeSeries(series); } catch { /* stale ref */ }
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

    // Remove old
    if (entryLineRef.current) {
      try { series.removePriceLine(entryLineRef.current); } catch { /* noop */ }
    }
    if (stopLineRef.current) {
      try { series.removePriceLine(stopLineRef.current); } catch { /* noop */ }
    }
    if (targetLineRef.current) {
      try { series.removePriceLine(targetLineRef.current); } catch { /* noop */ }
    }

    if (entryPrice > 0) {
      entryLineRef.current = series.createPriceLine({
        price: entryPrice,
        color: "#2563EB",
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `Entry ${formatCurrency(entryPrice)}`,
      });
    } else {
      entryLineRef.current = null;
    }

    if (stopLoss > 0) {
      stopLineRef.current = series.createPriceLine({
        price: stopLoss,
        color: "#f43f5e",
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `Stop ${formatCurrency(stopLoss)}`,
      });
    } else {
      stopLineRef.current = null;
    }

    if (targetPrice > 0) {
      targetLineRef.current = series.createPriceLine({
        price: targetPrice,
        color: "#10b981",
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `Target ${formatCurrency(targetPrice)}`,
      });
    } else {
      targetLineRef.current = null;
    }

    drawOverlay();
  }, [entryPrice, stopLoss, targetPrice, drawOverlay]);

  /* ─── Suggested price lines ─── */
  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;

    if (suggestedStopLineRef.current) {
      try { series.removePriceLine(suggestedStopLineRef.current); } catch { /* noop */ }
      suggestedStopLineRef.current = null;
    }
    if (suggestedTargetLineRef.current) {
      try { series.removePriceLine(suggestedTargetLineRef.current); } catch { /* noop */ }
      suggestedTargetLineRef.current = null;
    }

    if (suggestedStop && suggestedStop > 0) {
      suggestedStopLineRef.current = series.createPriceLine({
        price: suggestedStop,
        color: "#a855f7",
        lineWidth: 1,
        lineStyle: LineStyle.SparseDotted,
        axisLabelVisible: true,
        title: "Suggested Stop",
      });
    }

    if (suggestedTarget && suggestedTarget > 0) {
      suggestedTargetLineRef.current = series.createPriceLine({
        price: suggestedTarget,
        color: "#a855f7",
        lineWidth: 1,
        lineStyle: LineStyle.SparseDotted,
        axisLabelVisible: true,
        title: "Suggested Target",
      });
    }
  }, [suggestedStop, suggestedTarget]);

  /* ─── Mode-based click placement ─── */
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const handleClick = (param: MouseEventParams) => {
      if (!activeMode || !param.point) return;

      const price = priceFromY(param.point.y);
      if (price === null) return;

      onPricePlaceRef.current(activeMode, price);
    };

    chart.subscribeClick(handleClick);
    return () => {
      chart.unsubscribeClick(handleClick);
    };
  }, [activeMode, priceFromY]);

  /* ─── Cursor style based on mode ─── */
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.style.cursor = activeMode ? "crosshair" : "default";
    }
  }, [activeMode]);

  /* ─── Tooltip for suggested lines ─── */
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const handleMove = (param: MouseEventParams) => {
      if (!param.point || !candleSeriesRef.current) {
        setHoveredSuggest(null);
        return;
      }

      const y = param.point.y;
      const threshold = 8;

      if (suggestedStop && suggestedStop > 0) {
        try {
          const lineY = candleSeriesRef.current.priceToCoordinate(suggestedStop);
          if (lineY !== null && Math.abs(y - (lineY as number)) < threshold) {
            setHoveredSuggest("stop");
            setTooltipPos({ x: param.point.x, y: param.point.y });
            return;
          }
        } catch { /* noop */ }
      }

      if (suggestedTarget && suggestedTarget > 0) {
        try {
          const lineY = candleSeriesRef.current.priceToCoordinate(suggestedTarget);
          if (lineY !== null && Math.abs(y - (lineY as number)) < threshold) {
            setHoveredSuggest("target");
            setTooltipPos({ x: param.point.x, y: param.point.y });
            return;
          }
        } catch { /* noop */ }
      }

      setHoveredSuggest(null);
    };

    chart.subscribeCrosshairMove(handleMove);
    return () => {
      chart.unsubscribeCrosshairMove(handleMove);
    };
  }, [suggestedStop, suggestedTarget]);

  /* ─── Thermometer bar computation ─── */
  const risk = entryPrice > 0 && stopLoss > 0 ? entryPrice - stopLoss : 0;
  const reward = entryPrice > 0 && targetPrice > entryPrice ? targetPrice - entryPrice : 0;
  const total = risk + reward;
  const riskPct = total > 0 ? (risk / total) * 100 : 50;
  const rewardPct = total > 0 ? (reward / total) * 100 : 50;
  const rr = risk > 0 ? reward / risk : 0;
  const showThermometer = entryPrice > 0 && stopLoss > 0 && targetPrice > entryPrice;

  return (
    <div className="relative h-full w-full">
      {/* Chart container */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Shading overlay canvas */}
      <canvas
        ref={overlayRef}
        className="pointer-events-none absolute inset-0"
        style={{ width: "100%", height: "100%" }}
      />

      {/* R:R overlay */}
      {entryPrice > 0 && stopLoss > 0 && (
        <div className="absolute right-14 top-3 rounded-md border border-[var(--border-primary)] bg-[var(--bg-card)]/90 px-3 py-1.5 font-data text-sm font-semibold text-[var(--text-primary)]">
          R:R {rr > 0 ? `1:${rr.toFixed(2)}` : "N/A"}
        </div>
      )}

      {/* Thermometer bar */}
      {showThermometer && (
        <div className="absolute bottom-10 right-3 flex h-[40%] w-3 flex-col overflow-hidden rounded-full border border-[var(--border-primary)]">
          <div
            className="bg-emerald-500/60"
            style={{ height: `${rewardPct}%` }}
          />
          <div
            className="bg-rose-500/60"
            style={{ height: `${riskPct}%` }}
          />
        </div>
      )}

      {/* Suggested line tooltip */}
      {hoveredSuggest && (
        <div
          className="pointer-events-none absolute z-20 max-w-xs rounded-lg border border-purple-500/30 bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-secondary)] shadow-lg"
          style={{
            left: Math.min(tooltipPos.x + 12, (containerWidth || 300) - 200),
            top: tooltipPos.y - 40,
          }}
        >
          <div className="mb-1 font-semibold text-purple-400">
            {hoveredSuggest === "stop" ? "Suggested Stop" : "Suggested Target"}
          </div>
          <div>{hoveredSuggest === "stop" ? stopReasoning : targetReasoning}</div>
        </div>
      )}

      {/* Accept suggested buttons */}
      {suggestedStop && suggestedStop > 0 && onAcceptSuggestedStop && (
        <button
          onClick={onAcceptSuggestedStop}
          className="absolute left-3 top-3 rounded-md border border-purple-500/30 bg-[var(--bg-card)]/90 px-2 py-1 text-xs font-medium text-purple-400 transition-colors hover:bg-purple-500/10"
        >
          Accept Stop {formatCurrency(suggestedStop)}
        </button>
      )}
      {suggestedTarget && suggestedTarget > 0 && onAcceptSuggestedTarget && (
        <button
          onClick={onAcceptSuggestedTarget}
          className="absolute left-3 top-10 rounded-md border border-purple-500/30 bg-[var(--bg-card)]/90 px-2 py-1 text-xs font-medium text-purple-400 transition-colors hover:bg-purple-500/10"
          style={{ top: suggestedStop && suggestedStop > 0 ? 44 : 12 }}
        >
          Accept Target {formatCurrency(suggestedTarget)}
        </button>
      )}
    </div>
  );
}
