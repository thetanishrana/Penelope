import { format, parseISO } from "date-fns";
import { TrendingUp, TrendingDown, Trophy } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import type { WeeklyPerformanceSummary } from "@/types";

interface WeeklyPerformanceProps {
  summary: WeeklyPerformanceSummary;
}

export default function WeeklyPerformance({ summary }: WeeklyPerformanceProps) {
  if (summary.closed_trades_count === 0) {
    return null;
  }

  const weekLabel = `${format(parseISO(summary.week_start + "T12:00:00"), "MMM d")} – ${format(parseISO(summary.week_end + "T12:00:00"), "MMM d")}`;
  const pnlPositive = summary.total_pnl >= 0;

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-amber-500" />
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Weekly Performance
          </h3>
        </div>
        <span className="text-xs text-[var(--text-tertiary)]">{weekLabel}</span>
      </div>

      {/* Stats Row */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {/* Record */}
        <div className="rounded-lg bg-[var(--bg-tertiary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Record</p>
          <p className="mt-1 font-data text-lg font-bold text-[var(--text-primary)]">
            <span className="text-emerald-500">{summary.win_count}W</span>
            <span className="mx-1 text-[var(--text-tertiary)]">-</span>
            <span className="text-rose-500">{summary.loss_count}L</span>
          </p>
        </div>

        {/* Win Rate */}
        <div className="rounded-lg bg-[var(--bg-tertiary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Win Rate</p>
          <p
            className={cn(
              "mt-1 font-data text-lg font-bold",
              summary.win_rate_percent >= 50
                ? "text-emerald-500"
                : "text-rose-500",
            )}
          >
            {summary.win_rate_percent.toFixed(0)}%
          </p>
        </div>

        {/* Total P&L */}
        <div className="rounded-lg bg-[var(--bg-tertiary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Total P&L</p>
          <p
            className={cn(
              "mt-1 font-data text-lg font-bold",
              pnlPositive ? "text-emerald-500" : "text-rose-500",
            )}
          >
            {pnlPositive ? "+" : ""}
            {formatCurrency(summary.total_pnl)}
          </p>
        </div>

        {/* Avg R-Multiple */}
        <div className="rounded-lg bg-[var(--bg-tertiary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Avg R</p>
          <p
            className={cn(
              "mt-1 font-data text-lg font-bold",
              summary.avg_r_multiple !== null && summary.avg_r_multiple >= 0
                ? "text-emerald-500"
                : "text-rose-500",
            )}
          >
            {summary.avg_r_multiple !== null
              ? `${summary.avg_r_multiple >= 0 ? "+" : ""}${summary.avg_r_multiple.toFixed(2)}R`
              : "N/A"}
          </p>
        </div>
      </div>

      {/* Best & Worst Trades */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {summary.best_trade && (
          <div className="flex items-center gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
            <TrendingUp className="h-5 w-5 shrink-0 text-emerald-500" />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[var(--text-secondary)]">Best Trade</p>
              <div className="flex items-center gap-2">
                <span className="font-bold text-[var(--text-primary)]">
                  {summary.best_trade.ticker}
                </span>
                <span className="font-data text-sm font-semibold text-emerald-500">
                  {summary.best_trade.pnl >= 0 ? "+" : ""}{formatCurrency(summary.best_trade.pnl)}
                </span>
                {summary.best_trade.r_multiple !== null && (
                  <span className="font-data text-xs text-[var(--text-tertiary)]">
                    ({summary.best_trade.r_multiple.toFixed(1)}R)
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {summary.worst_trade && (
          <div className="flex items-center gap-3 rounded-lg border border-rose-500/20 bg-rose-500/5 p-3">
            <TrendingDown className="h-5 w-5 shrink-0 text-rose-500" />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[var(--text-secondary)]">Worst Trade</p>
              <div className="flex items-center gap-2">
                <span className="font-bold text-[var(--text-primary)]">
                  {summary.worst_trade.ticker}
                </span>
                <span className="font-data text-sm font-semibold text-rose-500">
                  {formatCurrency(summary.worst_trade.pnl)}
                </span>
                {summary.worst_trade.r_multiple !== null && (
                  <span className="font-data text-xs text-[var(--text-tertiary)]">
                    ({summary.worst_trade.r_multiple.toFixed(1)}R)
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
