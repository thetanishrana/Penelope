import { useEffect, useRef, useState } from "react";
import {
  createChart,
  AreaSeries,
  LineSeries,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import { Card, LoadingSkeleton } from "@/components/ui";
import { useThemeStore } from "@/stores/themeStore";

interface EquityCurveChartProps {
  data: { date: string; equity: number }[];
  benchmarkData?: { date: string; equity: number }[];
  initialCapital: number;
  benchmarkTicker?: string;
}

export default function EquityCurveChart({
  data,
  benchmarkData,
  initialCapital,
  benchmarkTicker = "SPY",
}: EquityCurveChartProps) {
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
      height: 300,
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
      rightPriceScale: {
        borderVisible: false,
      },
      timeScale: {
        borderVisible: false,
      },
      crosshair: {
        horzLine: {
          color: isDark ? "#334155" : "#cbd5e1",
          labelBackgroundColor: isDark ? "#1e293b" : "#f1f5f9",
        },
        vertLine: {
          color: isDark ? "#334155" : "#cbd5e1",
          labelBackgroundColor: isDark ? "#1e293b" : "#f1f5f9",
        },
      },
    });

    chartRef.current = chart;

    const finalEquity = data[data.length - 1]?.equity ?? initialCapital;
    const isPositive = finalEquity >= initialCapital;

    // Strategy equity curve
    const strategySeries = chart.addSeries(AreaSeries, {
      lineColor: isPositive ? "#10b981" : "#f43f5e",
      topColor: isPositive
        ? "rgba(16,185,129,0.3)"
        : "rgba(244,63,94,0.3)",
      bottomColor: isPositive
        ? "rgba(16,185,129,0.02)"
        : "rgba(244,63,94,0.02)",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      title: "Strategy",
    });

    strategySeries.setData(
      data.map((d) => ({
        time: d.date as Time,
        value: d.equity,
      })),
    );

    // Benchmark overlay
    if (benchmarkData && benchmarkData.length > 0) {
      const bmSeries = chart.addSeries(LineSeries, {
        color: isDark ? "#64748b" : "#94a3b8",
        lineWidth: 1,
        lineStyle: 2, // dashed
        priceLineVisible: false,
        lastValueVisible: true,
        title: benchmarkTicker,
      });

      bmSeries.setData(
        benchmarkData.map((d) => ({
          time: d.date as Time,
          value: d.equity,
        })),
      );
    }

    chart.timeScale().fitContent();
    setChartReady(true);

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
  }, [data, benchmarkData, theme, initialCapital, benchmarkTicker]);

  if (data.length === 0) {
    return (
      <Card title="Equity Curve">
        <div className="flex h-[300px] items-center justify-center text-sm text-[var(--text-tertiary)]">
          No equity data
        </div>
      </Card>
    );
  }

  return (
    <Card title="Equity Curve">
      {!chartReady && <LoadingSkeleton variant="chart" />}
      <div
        ref={containerRef}
        className="w-full"
        style={{ display: chartReady ? "block" : "none" }}
      />
    </Card>
  );
}
