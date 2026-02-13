import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import type { PortfolioAnalytics, TradePerformance } from "@/types";

interface AnalyticsStatsProps {
  analytics: PortfolioAnalytics;
}

export default function AnalyticsStats({ analytics }: AnalyticsStatsProps) {
  const pnlPositive = analytics.total_pnl >= 0;

  return (
    <div className="space-y-4">
      {/* Top stats row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Total P&L</p>
          <p
            className={cn(
              "mt-1 font-data text-lg font-bold",
              pnlPositive ? "text-emerald-500" : "text-rose-500",
            )}
          >
            {pnlPositive ? "+" : ""}
            {formatCurrency(analytics.total_pnl)}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Win Rate</p>
          <p
            className={cn(
              "mt-1 font-data text-lg font-bold",
              analytics.win_rate >= 50 ? "text-emerald-500" : "text-rose-500",
            )}
          >
            {analytics.win_rate.toFixed(1)}%
          </p>
          <p className="text-xs text-[var(--text-tertiary)]">
            {analytics.win_count}W / {analytics.loss_count}L
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Avg R-Multiple</p>
          <p
            className={cn(
              "mt-1 font-data text-lg font-bold",
              (analytics.avg_r_multiple ?? 0) >= 0
                ? "text-emerald-500"
                : "text-rose-500",
            )}
          >
            {analytics.avg_r_multiple !== null
              ? `${analytics.avg_r_multiple >= 0 ? "+" : ""}${formatNumber(analytics.avg_r_multiple)}R`
              : "--"}
          </p>
        </div>
        <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-primary)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">Profit Factor</p>
          <p
            className={cn(
              "mt-1 font-data text-lg font-bold",
              (analytics.profit_factor ?? 0) >= 1
                ? "text-emerald-500"
                : "text-rose-500",
            )}
          >
            {analytics.profit_factor !== null
              ? formatNumber(analytics.profit_factor)
              : "--"}
          </p>
          {analytics.avg_holding_days !== null && (
            <p className="text-xs text-[var(--text-tertiary)]">
              ~{formatNumber(analytics.avg_holding_days, 0)}d avg hold
            </p>
          )}
        </div>
      </div>

      {/* Best / Worst trades */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TradeCard label="Best Trade" trade={analytics.best_trade} positive />
        <TradeCard label="Worst Trade" trade={analytics.worst_trade} positive={false} />
      </div>
    </div>
  );
}

function TradeCard({
  label,
  trade,
  positive,
}: {
  label: string;
  trade: TradePerformance | null;
  positive: boolean;
}) {
  if (!trade) return null;

  const borderColor = positive ? "border-emerald-500/20" : "border-rose-500/20";
  const bgColor = positive ? "bg-emerald-500/5" : "bg-rose-500/5";
  const pnlColor = positive ? "text-emerald-500" : "text-rose-500";

  return (
    <div
      className={cn(
        "rounded-lg border p-3",
        borderColor,
        bgColor,
      )}
    >
      <p className="text-xs font-medium text-[var(--text-secondary)]">{label}</p>
      <div className="mt-1 flex items-center justify-between">
        <div>
          <span className="font-semibold text-[var(--text-primary)]">
            {trade.ticker}
          </span>
          <span className="ml-2 text-xs text-[var(--text-secondary)]">
            {trade.stock_name}
          </span>
        </div>
        <div className="text-right">
          <p className={cn("font-data font-bold", pnlColor)}>
            {trade.pnl >= 0 ? "+" : ""}
            {formatCurrency(trade.pnl)}
          </p>
          {trade.r_multiple !== null && (
            <p className="text-xs text-[var(--text-tertiary)]">
              {trade.r_multiple >= 0 ? "+" : ""}
              {formatNumber(trade.r_multiple)}R
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
