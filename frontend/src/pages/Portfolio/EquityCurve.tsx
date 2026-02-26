import { useRef, useEffect } from "react";
import {
  createChart,
  AreaSeries,
  ColorType,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import type { EquityCurvePoint } from "@/types";

function getCSSVar(el: Element, name: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim();
}

interface EquityCurveProps {
  data: EquityCurvePoint[];
}

export default function EquityCurve({ data }: EquityCurveProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || data.length === 0) return;

    const bg = getCSSVar(container, "--bg-card") || (document.documentElement.dataset.theme === "light" ? "#ffffff" : "#09090b");
    const text = getCSSVar(container, "--text-secondary") || (document.documentElement.dataset.theme === "light" ? "#52525b" : "#a1a1aa");
    const border = getCSSVar(container, "--border-primary") || (document.documentElement.dataset.theme === "light" ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.06)");

    const chart = createChart(container, {
      width: container.clientWidth,
      height: 300,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: border },
        horzLines: { color: border },
      },
      rightPriceScale: {
        borderColor: border,
      },
      timeScale: {
        borderColor: border,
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
