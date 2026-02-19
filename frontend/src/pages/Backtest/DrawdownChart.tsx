import { useEffect, useRef, useState } from "react";
import {
  createChart,
  AreaSeries,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import { Card, LoadingSkeleton } from "@/components/ui";
import { useThemeStore } from "@/stores/themeStore";

interface DrawdownChartProps {
  data: { date: string; drawdown_pct: number }[];
}

export default function DrawdownChart({ data }: DrawdownChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const { theme } = useThemeStore();
  const [chartReady, setChartReady] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || data.length === 0) return;

    setChartReady(false);
    const isDark = theme === "dark";

    const chart = createChart(container, {
      width: container.clientWidth,
      height: 200,
      layout: {
        background: { color: "transparent" },
        textColor: isDark ? "#94a3b8" : "#64748b",
        fontFamily: "'Inter', sans-serif",
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: isDark ? "#1e293b" : "#e2e8f0" },
        horzLines: { color: isDark ? "#1e293b" : "#e2e8f0" },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
    });

    chartRef.current = chart;

    const series = chart.addSeries(AreaSeries, {
      lineColor: "#f43f5e",
      topColor: "rgba(244,63,94,0.02)",
      bottomColor: "rgba(244,63,94,0.3)",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    series.setData(
      data.map((d) => ({
        time: d.date as Time,
        value: d.drawdown_pct,
      })),
    );

    chart.timeScale().fitContent();
    setChartReady(true);

    const ro = new ResizeObserver(() => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.applyOptions({ width: containerRef.current.clientWidth });
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [data, theme]);

  if (data.length === 0) {
    return (
      <Card title="Drawdown">
        <div className="flex h-[200px] items-center justify-center text-sm text-[var(--text-tertiary)]">
          No drawdown data
        </div>
      </Card>
    );
  }

  return (
    <Card title="Drawdown">
      {!chartReady && <LoadingSkeleton variant="chart" />}
      <div
        ref={containerRef}
        className="w-full"
        style={{ display: chartReady ? "block" : "none" }}
      />
    </Card>
  );
}
