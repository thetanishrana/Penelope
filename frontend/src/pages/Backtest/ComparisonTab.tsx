import { formatNumber } from "@/lib/utils";
import { Card } from "@/components/ui";
import type { BacktestRun } from "@/types";

interface ComparisonTabProps {
  run: BacktestRun;
}

export default function ComparisonTab({ run }: ComparisonTabProps) {
  const hasBenchmark = run.benchmark_curve && run.benchmark_curve.length > 0;

  // Calculate benchmark stats
  let benchmarkReturn = 0;
  if (hasBenchmark) {
    const first = run.benchmark_curve[0]?.equity ?? 0;
    const last = run.benchmark_curve[run.benchmark_curve.length - 1]?.equity ?? 0;
    if (first > 0) {
      benchmarkReturn = ((last - first) / first) * 100;
    }
  }

  const rows = [
    {
      label: "Total Return",
      strategy: run.total_return_pct != null ? `${run.total_return_pct >= 0 ? "+" : ""}${formatNumber(run.total_return_pct)}%` : "--",
      benchmark: hasBenchmark ? `${benchmarkReturn >= 0 ? "+" : ""}${formatNumber(benchmarkReturn)}%` : "--",
      better: run.total_return_pct != null ? run.total_return_pct > benchmarkReturn : false,
    },
    {
      label: "CAGR",
      strategy: run.cagr != null ? `${formatNumber(run.cagr)}%` : "--",
      benchmark: "--",
      better: true,
    },
    {
      label: "Sharpe Ratio",
      strategy: run.sharpe_ratio != null ? formatNumber(run.sharpe_ratio) : "--",
      benchmark: "--",
      better: true,
    },
    {
      label: "Max Drawdown",
      strategy: run.max_drawdown_pct != null ? `-${formatNumber(run.max_drawdown_pct)}%` : "--",
      benchmark: "--",
      better: true,
    },
    {
      label: "Alpha",
      strategy: run.alpha != null ? `${run.alpha >= 0 ? "+" : ""}${formatNumber(run.alpha)}%` : "--",
      benchmark: "0%",
      better: run.alpha != null ? run.alpha > 0 : false,
    },
    {
      label: "Beta",
      strategy: run.beta != null ? formatNumber(run.beta) : "--",
      benchmark: "1.00",
      better: true,
    },
    {
      label: "Win Rate",
      strategy: run.win_rate != null ? `${formatNumber(run.win_rate)}%` : "--",
      benchmark: "--",
      better: true,
    },
    {
      label: "Total Trades",
      strategy: run.total_trades != null ? `${run.total_trades}` : "--",
      benchmark: "1",
      better: true,
    },
  ];

  return (
    <div className="space-y-4">
      <Card title={`Strategy vs ${run.benchmark_ticker || "SPY"}`}>
        {!hasBenchmark ? (
          <div className="flex h-[200px] items-center justify-center text-sm text-[var(--text-tertiary)]">
            Benchmark data not available. Ensure {run.benchmark_ticker || "SPY"} exists in your stock universe.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-primary)]">
                  <th className="py-2 text-left text-xs font-medium text-[var(--text-tertiary)]">
                    Metric
                  </th>
                  <th className="py-2 text-right text-xs font-medium text-[var(--text-tertiary)]">
                    Strategy
                  </th>
                  <th className="py-2 text-right text-xs font-medium text-[var(--text-tertiary)]">
                    {run.benchmark_ticker || "SPY"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.label}
                    className="border-b border-[var(--border-primary)] last:border-0"
                  >
                    <td className="py-2.5 text-[var(--text-secondary)]">{row.label}</td>
                    <td className="py-2.5 text-right font-data font-semibold text-[var(--text-primary)]">
                      {row.strategy}
                    </td>
                    <td className="py-2.5 text-right font-data text-[var(--text-tertiary)]">
                      {row.benchmark}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Future: vs Other Runs comparison */}
      <Card title="Compare Runs">
        <div className="flex h-[120px] items-center justify-center text-sm text-[var(--text-tertiary)]">
          Run comparison feature coming soon
        </div>
      </Card>
    </div>
  );
}
