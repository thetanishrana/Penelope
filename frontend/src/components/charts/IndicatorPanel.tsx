import { useRef, useEffect } from "react";
import {
  createChart,
  HistogramSeries,
  LineSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type LineData,
  type HistogramData,
  type Time,
} from "lightweight-charts";

/* ─── Types ─── */

export interface RsiData {
  time: string;
  value: number;
}

export interface MacdData {
  time: string;
  macd: number;
  signal: number;
  histogram: number;
}

interface RsiPanelProps {
  type: "rsi";
  data: RsiData[];
  height?: number;
  showTimeAxis?: boolean;
}

interface MacdPanelProps {
  type: "macd";
  data: MacdData[];
  height?: number;
  showTimeAxis?: boolean;
}

export type IndicatorPanelProps = RsiPanelProps | MacdPanelProps;

import { CHART_BG, CHART_TEXT, CHART_GRID, CHART_BORDER, CHART_FONT, swingTickMarkFormatter } from "./chartTheme";

/* ─── Component ─── */

export default function IndicatorPanel(props: IndicatorPanelProps) {
  const { type, height = 120, showTimeAxis = false } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRefs = useRef<ISeriesApi<"Line" | "Histogram">[]>([]);

  /* ─── Create chart on mount ─── */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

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
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: CHART_BORDER,
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
      timeScale: {
        borderColor: CHART_BORDER,
        timeVisible: false,
        secondsVisible: false,
        visible: showTimeAxis,
        tickMarkFormatter: swingTickMarkFormatter,
        enableConflation: true,
      },
    });

    chartRef.current = chart;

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
      chartRef.current?.remove();
      chartRef.current = null;
      seriesRefs.current = [];
    };
  }, [height, showTimeAxis]);

  const data = props.type === "rsi" ? (props as RsiPanelProps).data : (props as MacdPanelProps).data;

  /* ─── Update data ─── */
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    // Remove old series
    for (const s of seriesRefs.current) {
      try {
        chart.removeSeries(s);
      } catch {
        /* already removed */
      }
    }
    seriesRefs.current = [];

    if (type === "rsi") {
      const rsiRows = data as RsiData[];
      if (rsiRows.length === 0) return;

      const rsiSeries = chart.addSeries(LineSeries, {
        color: "#8b5cf6",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: true,
        priceFormat: { type: "price", precision: 0, minMove: 1 },
      });

      rsiSeries.setData(
        rsiRows.map((d) => ({ time: d.time as Time, value: d.value }) as LineData),
      );

      // Reference lines at 70, 50, 30
      rsiSeries.createPriceLine({
        price: 70,
        color: "rgba(244, 63, 94, 0.3)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "",
      });
      rsiSeries.createPriceLine({
        price: 50,
        color: "rgba(161, 161, 170, 0.15)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "",
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: "rgba(16, 185, 129, 0.3)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "",
      });

      seriesRefs.current.push(rsiSeries);
    } else {
      const macdRows = data as MacdData[];
      if (macdRows.length === 0) return;

      // Histogram
      const histSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "price", precision: 2, minMove: 0.01 },
        priceScaleId: "right",
        priceLineVisible: false,
        lastValueVisible: false,
      });
      histSeries.setData(
        macdRows.map(
          (d) =>
            ({
              time: d.time as Time,
              value: d.histogram,
              color:
                d.histogram >= 0
                  ? "rgba(16, 185, 129, 0.5)"
                  : "rgba(244, 63, 94, 0.5)",
            }) as HistogramData,
        ),
      );

      // MACD line
      const macdLine = chart.addSeries(LineSeries, {
        color: "#2563EB",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: true,
      });
      macdLine.setData(
        macdRows.map(
          (d) => ({ time: d.time as Time, value: d.macd }) as LineData,
        ),
      );

      // Signal line
      const signalLine = chart.addSeries(LineSeries, {
        color: "#f59e0b",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: true,
      });
      signalLine.setData(
        macdRows.map(
          (d) => ({ time: d.time as Time, value: d.signal }) as LineData,
        ),
      );

      // Zero reference line
      macdLine.createPriceLine({
        price: 0,
        color: "rgba(161, 161, 170, 0.2)",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "",
      });

      seriesRefs.current.push(histSeries, macdLine, signalLine);
    }

    chart.timeScale().fitContent();
  }, [type, data]);

  const label = type === "rsi" ? "RSI 14" : "MACD (12, 26, 9)";

  return (
    <div className="relative w-full">
      <div className="absolute left-2 top-1 z-10 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
        {label}
      </div>
      <div
        ref={containerRef}
        className="w-full overflow-hidden"
        style={{ height }}
      />
    </div>
  );
}
