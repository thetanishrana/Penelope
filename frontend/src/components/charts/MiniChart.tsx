import { useRef, useEffect } from "react";
import {
  createChart,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  type Time,
} from "lightweight-charts";
import { CHART_FONT, CHART_BORDER, swingTickMarkFormatter } from "./chartTheme";

/* ─── Types ─── */

export interface MiniBarData {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface MiniChartProps {
  bars: MiniBarData[];
  entry?: number;
  stop?: number;
  target?: number;
  height?: number;
}

/* ─── Component ─── */

export default function MiniChart({
  bars,
  entry,
  stop,
  target,
  height = 130,
}: MiniChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Clean up previous chart
    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
      seriesRef.current = null;
    }

    const chart = createChart(container, {
      width: container.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#71717a",
        fontFamily: CHART_FONT,
        fontSize: 9,
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { visible: false },
      },
      crosshair: {
        mode: CrosshairMode.Hidden,
        vertLine: { visible: false },
        horzLine: { visible: false },
      },
      rightPriceScale: {
        visible: true,
        borderColor: CHART_BORDER,
        scaleMargins: { top: 0.05, bottom: 0.05 },
      },
      timeScale: {
        visible: true,
        borderColor: CHART_BORDER,
        tickMarkFormatter: swingTickMarkFormatter,
      },
      handleScroll: false,
      handleScale: false,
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
      priceLineVisible: false,
      lastValueVisible: false,
    });
    seriesRef.current = candleSeries;

    /* ─── Set data (last 30 bars) ─── */
    const displayBars = bars.slice(-30);
    const candleData: CandlestickData[] = displayBars.map((bar) => ({
      time: bar.time as Time,
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
    }));

    candleSeries.setData(candleData);

    /* ─── Annotation price lines ─── */
    if (entry !== undefined) {
      candleSeries.createPriceLine({
        price: entry,
        color: "rgba(6, 182, 212, 0.6)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
        title: "",
      });
    }

    if (stop !== undefined) {
      candleSeries.createPriceLine({
        price: stop,
        color: "rgba(244, 63, 94, 0.6)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
        title: "",
      });
    }

    if (target !== undefined) {
      candleSeries.createPriceLine({
        price: target,
        color: "rgba(16, 185, 129, 0.6)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
        title: "",
      });
    }

    // Fit content to view
    chart.timeScale().fitContent();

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
        seriesRef.current = null;
      }
    };
  }, [bars, entry, stop, target, height]);

  return (
    <div
      ref={containerRef}
      className="w-full overflow-hidden"
      style={{ height }}
    />
  );
}
