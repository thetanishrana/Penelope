import { useRef, useEffect } from "react";
import {
  createChart,
  AreaSeries,
  ColorType,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import type { EquityCurvePoint } from "@/types";

const CHART_BG = "#09090b";
const CHART_TEXT = "#a1a1aa";
const CHART_GRID = "#18181b";
const CHART_BORDER = "#27272a";

interface EquityCurveProps {
  data: EquityCurvePoint[];
}

export default function EquityCurve({ data }: EquityCurveProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || data.length === 0) return;

    const chart = createChart(container, {
      width: container.clientWidth,
      height: 300,
      layout: {
        background: { type: ColorType.Solid, color: CHART_BG },
        textColor: CHART_TEXT,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: CHART_GRID },
        horzLines: { color: CHART_GRID },
      },
      rightPriceScale: {
        borderColor: CHART_BORDER,
      },
      timeScale: {
        borderColor: CHART_BORDER,
        timeVisible: false,
      },
    });

    chartRef.current = chart;

    const finalPnl = data[data.length - 1]?.cumulative_pnl ?? 0;
    const isPositive = finalPnl >= 0;

    const series = chart.addSeries(AreaSeries, {
      lineColor: isPositive ? "#10b981" : "#f43f5e",
      topColor: isPositive ? "rgba(16,185,129,0.3)" : "rgba(244,63,94,0.3)",
      bottomColor: isPositive ? "rgba(16,185,129,0.02)" : "rgba(244,63,94,0.02)",
      lineWidth: 2,
    });

    series.setData(
      data.map((d) => ({
        time: d.date as Time,
        value: d.cumulative_pnl,
      })),
    );

    chart.timeScale().fitContent();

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
      chart.remove();
      chartRef.current = null;
    };
  }, [data]);

  if (data.length === 0) return null;

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
      <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
        Equity Curve
      </h3>
      <div ref={containerRef} className="w-full" />
    </div>
  );
}
