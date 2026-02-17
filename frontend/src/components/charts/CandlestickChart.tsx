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
  type Time,
  type MouseEventParams,
} from "lightweight-charts";

/* ─── Types ─── */

export interface BarData {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface EmaDataSet {
  ema_9?: { time: string; value: number }[];
  ema_20?: { time: string; value: number }[];
  ema_50?: { time: string; value: number }[];
  ema_200?: { time: string; value: number }[];
}

export interface ChartAnnotations {
  entry?: number;
  stop?: number;
  target?: number;
}

export interface CandlestickChartProps {
  bars: BarData[];
  height?: number;
  annotations?: ChartAnnotations;
  indicators?: {
    ema9?: boolean;
    ema20?: boolean;
    ema50?: boolean;
    ema200?: boolean;
  };
  emaData?: EmaDataSet;
  onCrosshairMove?: (param: unknown) => void;
}

import { CHART_BG, CHART_TEXT, CHART_GRID, CHART_BORDER, CHART_FONT, EMA_COLORS, swingTickMarkFormatter, formatVolumeLabel } from "./chartTheme";

/* ─── Component ─── */

export default function CandlestickChart({
  bars,
  height = 500,
  annotations,
  indicators,
  emaData,
  onCrosshairMove,
}: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const emaSeriesRefs = useRef<Map<string, ISeriesApi<"Line">>>(new Map());
  const [volumeLabel, setVolumeLabel] = useState<string | null>(null);

  /* ─── Build chart on mount ─── */
  const buildChart = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    // Clean up previous chart instance
    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      emaSeriesRefs.current.clear();
    }

    const chart = createChart(container, {
      width: container.clientWidth,
      height,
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
        secondsVisible: false,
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

    /* ─── Volume Histogram Series ─── */
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    volumeSeriesRef.current = volumeSeries;

    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    /* ─── Subscribe crosshair ─── */
    if (onCrosshairMove) {
      chart.subscribeCrosshairMove(onCrosshairMove);
    }

    /* ─── Volume hover label ─── */
    chart.subscribeCrosshairMove((param: MouseEventParams) => {
      if (!param.time || !volumeSeriesRef.current) {
        setVolumeLabel(null);
        return;
      }
      const volData = param.seriesData.get(volumeSeriesRef.current) as
        | { value?: number }
        | undefined;
      if (volData?.value != null) {
        setVolumeLabel(formatVolumeLabel(volData.value));
      } else {
        setVolumeLabel(null);
      }
    });

    /* ─── Responsive resize ─── */
    const handleResize = () => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: containerRef.current.clientWidth,
        });
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Store observer reference for cleanup
    (container as HTMLDivElement & { __resizeObserver?: ResizeObserver }).__resizeObserver = resizeObserver;

    return chart;
  }, [height, onCrosshairMove]);

  /* ─── Create chart ─── */
  useEffect(() => {
    buildChart();

    return () => {
      const container = containerRef.current;
      if (container) {
        const observer = (container as HTMLDivElement & { __resizeObserver?: ResizeObserver }).__resizeObserver;
        if (observer) {
          observer.disconnect();
        }
      }
      // Null out ref before remove() so other cleanup effects skip their work
      const chart = chartRef.current;
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      emaSeriesRefs.current.clear();
      chart?.remove();
    };
  }, [buildChart]);

  /* ─── Update bar data ─── */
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

    // Fit content to view
    chartRef.current?.timeScale().fitContent();
  }, [bars]);

  /* ─── Update EMA overlays ─── */
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !candleSeriesRef.current) return;

    // Remove old EMA series
    emaSeriesRefs.current.forEach((series) => {
      try {
        chart.removeSeries(series);
      } catch {
        // Series may belong to a destroyed chart instance
      }
    });
    emaSeriesRefs.current.clear();

    if (!emaData || !indicators) return;

    const emaKeys = [
      { key: "ema_9", enabled: indicators.ema9 },
      { key: "ema_20", enabled: indicators.ema20 },
      { key: "ema_50", enabled: indicators.ema50 },
      { key: "ema_200", enabled: indicators.ema200 },
    ] as const;

    for (const { key, enabled } of emaKeys) {
      if (!enabled || !emaData[key] || emaData[key]!.length === 0) continue;

      const lineSeries = chart.addSeries(LineSeries, {
        color: EMA_COLORS[key],
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });

      const lineData: LineData[] = emaData[key]!.map((d) => ({
        time: d.time as Time,
        value: d.value,
      }));

      lineSeries.setData(lineData);
      emaSeriesRefs.current.set(key, lineSeries);
    }
  }, [emaData, indicators]);

  /* ─── Update annotation price lines ─── */
  useEffect(() => {
    if (!candleSeriesRef.current) return;

    const series = candleSeriesRef.current;
    const priceLineRefs: ReturnType<typeof series.createPriceLine>[] = [];

    if (annotations?.entry !== undefined) {
      const priceLine = series.createPriceLine({
        price: annotations.entry,
        color: "#2563EB",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Entry",
      });
      priceLineRefs.push(priceLine);
    }

    if (annotations?.stop !== undefined) {
      const priceLine = series.createPriceLine({
        price: annotations.stop,
        color: "#f43f5e",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Stop",
      });
      priceLineRefs.push(priceLine);
    }

    if (annotations?.target !== undefined) {
      const priceLine = series.createPriceLine({
        price: annotations.target,
        color: "#10b981",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Target",
      });
      priceLineRefs.push(priceLine);
    }

    return () => {
      // Skip cleanup if the chart is being destroyed — removing price lines
      // from a disposed chart triggers a repaint on a dead canvas.
      if (!chartRef.current) return;
      priceLineRefs.forEach((pl) => {
        try {
          series.removePriceLine(pl);
        } catch {
          // Series may have been removed already
        }
      });
    };
  }, [annotations]);

  return (
    <div className="relative w-full" style={{ height }}>
      <div
        ref={containerRef}
        className="w-full rounded-lg overflow-hidden"
        style={{ height }}
      />
      {volumeLabel && (
        <div className="pointer-events-none absolute bottom-7 left-2 rounded bg-[var(--bg-card)]/80 px-1.5 py-0.5 font-data text-[11px] text-[var(--text-secondary)]">
          Vol {volumeLabel}
        </div>
      )}
    </div>
  );
}
