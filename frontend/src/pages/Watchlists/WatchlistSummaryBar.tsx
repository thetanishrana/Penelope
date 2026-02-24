import { useMemo } from "react";
import { TrendingUp, TrendingDown, BarChart3, Trophy, Hash } from "lucide-react";
import { StatCard } from "@/components/ui";
import { formatPercent } from "@/lib/utils";
import type { WatchlistItem } from "@/types";

interface WatchlistSummaryBarProps {
  items: WatchlistItem[];
}

export default function WatchlistSummaryBar({ items }: WatchlistSummaryBarProps) {
  const stats = useMemo(() => {
    if (items.length === 0) return null;

    let gainers = 0;
    let losers = 0;
    let perfSum = 0;
    let perfCount = 0;
    let bestTicker = "";
    let bestChange = -Infinity;

    for (const item of items) {
      if (item.change_percent !== null) {
        if (item.change_percent > 0) gainers++;
        if (item.change_percent < 0) losers++;
        if (item.change_percent > bestChange) {
          bestChange = item.change_percent;
          bestTicker = item.stock.ticker;
        }
      }
      if (item.performance_since_added !== null) {
        perfSum += item.performance_since_added;
        perfCount++;
      }
    }

    return {
      total: items.length,
      gainers,
      losers,
      avgPerf: perfCount > 0 ? perfSum / perfCount : null,
      bestTicker,
      bestChange: bestChange === -Infinity ? null : bestChange,
    };
  }, [items]);

  if (!stats) return null;

  return (
    <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4 sm:grid-cols-3 lg:grid-cols-5">
      <StatCard
        label="Stocks"
        value={stats.total}
        icon={<Hash className="h-5 w-5" />}
        iconBg="bg-[var(--bg-tertiary)]"
        iconColor="text-[var(--text-secondary)]"
      />
      <StatCard
        label="Gainers"
        value={stats.gainers}
        icon={<TrendingUp className="h-5 w-5" />}
        iconBg="bg-emerald-500/10"
        iconColor="text-emerald-500"
        valueColor="text-emerald-500"
      />
      <StatCard
        label="Losers"
        value={stats.losers}
        icon={<TrendingDown className="h-5 w-5" />}
        iconBg="bg-rose-500/10"
        iconColor="text-rose-500"
        valueColor="text-rose-500"
      />
      <StatCard
        label="Avg Since Added"
        value={stats.avgPerf !== null ? formatPercent(stats.avgPerf) : "--"}
        icon={<BarChart3 className="h-5 w-5" />}
        iconBg="bg-[var(--bg-tertiary)]"
        iconColor="text-[var(--text-secondary)]"
        valueColor={
          stats.avgPerf !== null
            ? stats.avgPerf > 0
              ? "text-emerald-500"
              : stats.avgPerf < 0
                ? "text-rose-500"
                : "text-[var(--text-primary)]"
            : "text-[var(--text-primary)]"
        }
      />
      <StatCard
        label="Best Today"
        value={
          stats.bestTicker && stats.bestChange !== null
            ? `${stats.bestTicker} ${formatPercent(stats.bestChange)}`
            : "--"
        }
        icon={<Trophy className="h-5 w-5" />}
        iconBg="bg-amber-500/10"
        iconColor="text-amber-500"
      />
    </div>
  );
}
