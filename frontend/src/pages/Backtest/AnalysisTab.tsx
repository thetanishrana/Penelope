import { useEffect, useRef, useState } from "react";
import {
  createChart,
  LineSeries,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import { Card, LoadingSkeleton } from "@/components/ui";
import { formatNumber } from "@/lib/utils";
import { useThemeStore } from "@/stores/themeStore";
import type { BacktestRun } from "@/types";

interface AnalysisTabProps {
  run: BacktestRun;
}

export default function AnalysisTab({ run }: AnalysisTabProps) {
  return (
    <div className="space-y-4">
      {/* Row 1: P&L Distribution + R-Multiple Distribution */}
      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionChart
          title="P&L Distribution"
          data={run.trade_distribution}
        />
        <RMultipleChart run={run} />
      </div>

      {/* Row 2: Rolling Sharpe + Yearly Returns */}
      <div className="grid gap-4 lg:grid-cols-2">
        <RollingSharpeChart data={run.rolling_sharpe} />
        <YearlyReturnsChart
          yearlyReturns={run.yearly_returns}
        />
      </div>

      {/* Row 3: Hold Period + Exit Reasons */}
      <div className="grid gap-4 lg:grid-cols-2">
        <HoldPeriodStats run={run} />
        <ExitReasonStats run={run} />
      </div>
    </div>
  );
}

/* ── P&L Distribution ── */

function DistributionChart({
  title,
  data,
}: {
  title: string;
  data: { bucket: string; count: number }[];
}) {
  if (!data || data.length === 0) {
    return (
      <Card title={title}>
        <div className="flex h-[250px] items-center justify-center text-sm text-[var(--text-tertiary)]">
          No data available
        </div>
      </Card>
    );
  }

  const maxCount = Math.max(...data.map((d) => d.count));

  return (
    <Card title={title}>
      <div className="flex h-[250px] items-end gap-1 px-2 pb-6 pt-4">
        {data.map((d, i) => {
          const height = maxCount > 0 ? (d.count / maxCount) * 100 : 0;
          const isNegative = parseFloat(d.bucket) < 0;
          return (
            <div key={i} className="group relative flex flex-1 flex-col items-center justify-end">
              <div
                className={`w-full min-w-[4px] rounded-t transition-opacity ${
                  isNegative ? "bg-rose-500" : "bg-emerald-500"
                } group-hover:opacity-80`}
                style={{ height: `${Math.max(height, 2)}%` }}
              />
              {/* Tooltip */}
              <div className="absolute -top-8 hidden rounded bg-[var(--bg-secondary)] px-2 py-1 text-[10px] text-[var(--text-primary)] shadow-lg group-hover:block">
                {d.count} trades
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between px-2 text-[10px] text-[var(--text-tertiary)]">
        <span>{data[0]?.bucket}</span>
        <span>{data[data.length - 1]?.bucket}</span>
      </div>
    </Card>
  );
}

/* ── R-Multiple Distribution (from trade_distribution) ── */

function RMultipleChart({ run }: { run: BacktestRun }) {
  // Build R-multiple buckets from the performance data
  const rValues = run.performance_by_setup;
  if (!rValues || Object.keys(rValues).length === 0) {
    return (
      <Card title="R-Multiple by Setup">
        <div className="flex h-[250px] items-center justify-center text-sm text-[var(--text-tertiary)]">
          No data available
        </div>
      </Card>
    );
  }

  const entries = Object.entries(rValues);
  const maxR = Math.max(...entries.map(([, v]) => Math.abs(v.avg_r)));

  return (
    <Card title="R-Multiple by Setup">
      <div className="space-y-3 py-2">
        {entries.map(([setup, perf]) => {
          const width = maxR > 0 ? (Math.abs(perf.avg_r) / maxR) * 100 : 0;
          return (
            <div key={setup} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">{setup.replace(/_/g, " ")}</span>
                <span className={`font-data font-semibold ${perf.avg_r >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                  {formatNumber(perf.avg_r)}R
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
                <div
                  className={`h-full rounded-full transition-all ${perf.avg_r >= 0 ? "bg-emerald-500" : "bg-rose-500"}`}
                  style={{ width: `${Math.max(width, 2)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ── Rolling Sharpe ── */

function RollingSharpeChart({ data }: { data: { date: string; sharpe: number }[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const { theme } = useThemeStore();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !data || data.length === 0) return;

    setReady(false);
    const isDark = theme === "dark";

    const chart = createChart(container, {
      width: container.clientWidth,
      height: 250,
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

    const series = chart.addSeries(LineSeries, {
      color: "#8b5cf6",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
    });

    series.setData(
      data.map((d) => ({ time: d.date as Time, value: d.sharpe })),
    );

    chart.timeScale().fitContent();
    setReady(true);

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

  if (!data || data.length === 0) {
    return (
      <Card title="Rolling Sharpe (6mo)">
        <div className="flex h-[250px] items-center justify-center text-sm text-[var(--text-tertiary)]">
          Insufficient data (need 6+ months)
        </div>
      </Card>
    );
  }

  return (
    <Card title="Rolling Sharpe (6mo)">
      {!ready && <LoadingSkeleton variant="chart" />}
      <div
        ref={containerRef}
        className="w-full"
        style={{ display: ready ? "block" : "none" }}
      />
    </Card>
  );
}

/* ── Yearly Returns Bar Chart ── */

function YearlyReturnsChart({ yearlyReturns }: { yearlyReturns: Record<string, number> }) {
  if (!yearlyReturns || Object.keys(yearlyReturns).length === 0) {
    return (
      <Card title="Yearly Returns">
        <div className="flex h-[250px] items-center justify-center text-sm text-[var(--text-tertiary)]">
          No yearly data
        </div>
      </Card>
    );
  }

  const entries = Object.entries(yearlyReturns).sort(([a], [b]) => a.localeCompare(b));
  const maxAbs = Math.max(...entries.map(([, v]) => Math.abs(v)), 1);

  return (
    <Card title="Yearly Returns">
      <div className="flex h-[250px] items-center gap-4 px-4">
        {entries.map(([year, pct]) => {
          const isPositive = pct >= 0;
          const barH = (Math.abs(pct) / maxAbs) * 45; // max 45% of container

          return (
            <div key={year} className="flex flex-1 flex-col items-center">
              {/* Positive bars grow up */}
              <div className="flex h-[100px] items-end">
                {isPositive && (
                  <div
                    className="w-full min-w-[24px] rounded-t bg-emerald-500"
                    style={{ height: `${barH}%` }}
                  />
                )}
              </div>
              {/* Divider */}
              <div className="my-1 h-px w-full bg-[var(--border-primary)]" />
              {/* Negative bars grow down */}
              <div className="flex h-[100px] items-start">
                {!isPositive && (
                  <div
                    className="w-full min-w-[24px] rounded-b bg-rose-500"
                    style={{ height: `${barH}%` }}
                  />
                )}
              </div>
              {/* Labels */}
              <p className="mt-1 text-[10px] text-[var(--text-tertiary)]">{year}</p>
              <p
                className={`font-data text-xs font-semibold ${isPositive ? "text-emerald-500" : "text-rose-500"}`}
              >
                {isPositive ? "+" : ""}{formatNumber(pct)}%
              </p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ── Hold Period Stats ── */

function HoldPeriodStats({ run }: { run: BacktestRun }) {
  const items = [
    {
      label: "Avg Hold (Winners)",
      value: run.avg_hold_winners != null ? `${formatNumber(run.avg_hold_winners)} days` : "--",
      color: "text-emerald-500",
    },
    {
      label: "Avg Hold (Losers)",
      value: run.avg_hold_losers != null ? `${formatNumber(run.avg_hold_losers)} days` : "--",
      color: "text-rose-500",
    },
    {
      label: "Max Consecutive Wins",
      value: run.max_consecutive_wins != null ? `${run.max_consecutive_wins}` : "--",
      color: "text-emerald-500",
    },
    {
      label: "Max Consecutive Losses",
      value: run.max_consecutive_losses != null ? `${run.max_consecutive_losses}` : "--",
      color: "text-rose-500",
    },
    {
      label: "Largest Win",
      value: run.largest_win != null ? `$${formatNumber(run.largest_win)}` : "--",
      color: "text-emerald-500",
    },
    {
      label: "Largest Loss",
      value: run.largest_loss != null ? `$${formatNumber(run.largest_loss)}` : "--",
      color: "text-rose-500",
    },
  ];

  return (
    <Card title="Trade Statistics">
      <div className="grid grid-cols-2 gap-3">
        {items.map((item) => (
          <div key={item.label} className="rounded-md bg-[var(--bg-tertiary)] p-3">
            <p className="text-[10px] text-[var(--text-tertiary)]">{item.label}</p>
            <p className={`font-data text-sm font-semibold ${item.color}`}>{item.value}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ── Exit Reason Breakdown ── */

function ExitReasonStats({ run }: { run: BacktestRun }) {
  // We'll compute exit reason breakdown from the performance_by_setup data
  // Since we don't have per-trade access here, show the cost summary instead
  const items = [
    { label: "Total Commissions", value: run.total_commissions, color: "text-amber-500" },
    { label: "Total Slippage", value: run.total_slippage_cost, color: "text-amber-500" },
    { label: "Gross Profit", value: run.gross_profit, color: "text-emerald-500" },
    { label: "Gross Loss", value: run.gross_loss, color: "text-rose-500" },
    { label: "SQN", value: run.sqn, color: run.sqn != null && run.sqn >= 2 ? "text-emerald-500" : "text-amber-500" },
    {
      label: "Max DD Duration",
      value: run.max_drawdown_duration_days != null ? `${run.max_drawdown_duration_days}d` : null,
      color: "text-rose-500",
    },
  ];

  return (
    <Card title="Cost & Risk Summary">
      <div className="grid grid-cols-2 gap-3">
        {items.map((item) => (
          <div key={item.label} className="rounded-md bg-[var(--bg-tertiary)] p-3">
            <p className="text-[10px] text-[var(--text-tertiary)]">{item.label}</p>
            <p className={`font-data text-sm font-semibold ${item.color}`}>
              {item.value != null
                ? typeof item.value === "string"
                  ? item.value
                  : `$${formatNumber(item.value)}`
                : "--"}
            </p>
          </div>
        ))}
      </div>
    </Card>
  );
}
