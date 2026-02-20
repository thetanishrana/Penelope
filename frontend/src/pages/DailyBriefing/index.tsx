import { LayoutDashboard, AlertTriangle, RefreshCw } from "lucide-react";
import { format } from "date-fns";
import { motion } from "framer-motion";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import { useBriefing, useMarketIndices } from "@/api/endpoints";
import { staggerContainer, staggerItem } from "@/components/motion";
import { PageHeader, Button } from "@/components/ui";

import MarketOverview from "./MarketOverview";
import PortfolioStatus from "./PortfolioStatus";
import ActionItems from "./ActionItems";
import WeeklyPerformance from "./WeeklyPerformance";
import TopSetups from "./TopSetups";
import CatalystCalendar from "./CatalystCalendar";

function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4",
        className,
      )}
    >
      <div className="mb-4 h-5 w-32 rounded bg-[var(--bg-tertiary)]" />
      <div className="space-y-3">
        <div className="h-4 w-full rounded bg-[var(--bg-tertiary)]" />
        <div className="h-4 w-3/4 rounded bg-[var(--bg-tertiary)]" />
        <div className="h-4 w-1/2 rounded bg-[var(--bg-tertiary)]" />
      </div>
    </div>
  );
}

function SkeletonIndexCards() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4"
        >
          <div className="mb-3 h-4 w-20 rounded bg-[var(--bg-tertiary)]" />
          <div className="h-8 w-28 rounded bg-[var(--bg-tertiary)]" />
          <div className="mt-2 h-4 w-24 rounded bg-[var(--bg-tertiary)]" />
        </div>
      ))}
    </div>
  );
}

export default function DailyBriefing() {
  const {
    data: briefing,
    isLoading: briefingLoading,
    error: briefingError,
    refetch: refetchBriefing,
  } = useBriefing();

  const {
    data: marketIndices,
    isLoading: indicesLoading,
  } = useMarketIndices();

  // Build index display data: prefer live indices, fall back to briefing's cached market overview
  const BRIEFING_INDEX_NAMES: Record<string, { symbol: string; name: string }> = {
    sp500: { symbol: "^GSPC", name: "S&P 500" },
    nasdaq: { symbol: "^IXIC", name: "NASDAQ Composite" },
    vix: { symbol: "^VIX", name: "VIX" },
  };

  const displayIndices = (() => {
    if (marketIndices && marketIndices.length > 0) return marketIndices;

    const briefingIndices = briefing?.market_overview?.indices;
    if (!briefingIndices) return [];

    return Object.entries(briefingIndices)
      .filter(([, data]) => data.current_price != null)
      .map(([key, data]) => ({
        symbol: BRIEFING_INDEX_NAMES[key]?.symbol ?? key,
        name: BRIEFING_INDEX_NAMES[key]?.name ?? key,
        price: data.current_price ?? 0,
        change: data.daily_change ?? 0,
        change_percent: data.daily_change_percent ?? 0,
      }));
  })();

  // Critical alerts (high-priority action items)
  const criticalAlerts =
    briefing?.action_items?.filter((item) => item.priority === "high") ?? [];

  if (briefingError) {
    return (
      <div className="space-y-4">
        <PageHeader
          icon={<LayoutDashboard className="h-8 w-8" />}
          title="Daily Briefing"
          subtitle={format(new Date(), "EEEE, MMMM d, yyyy")}
        />
        <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-8 text-center">
          <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-rose-500" />
          <p className="font-medium text-rose-500">
            Unable to load briefing data
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Please check your connection and try again.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => refetchBriefing()}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  // Header action: always show P&L when portfolio_status exists
  const headerAction = (() => {
    if (briefingLoading) return undefined;

    if (briefing?.portfolio_status) {
      return (
        <div className="hidden text-right sm:block">
          <p className="text-sm text-[var(--text-secondary)]">Daily P&L</p>
          <p
            className={cn(
              "text-xl font-bold font-data",
              (briefing.portfolio_status.daily_pnl ?? 0) >= 0
                ? "text-emerald-500"
                : "text-rose-500",
            )}
          >
            {formatCurrency(briefing.portfolio_status.daily_pnl)}{" "}
            <span className="text-sm font-data">
              ({formatPercent(briefing.portfolio_status.daily_pnl_percent)})
            </span>
          </p>
        </div>
      );
    }

    return undefined;
  })();

  return (
    <motion.div variants={staggerContainer} initial="initial" animate="animate" className="space-y-4">
      {/* Page Header */}
      <motion.div variants={staggerItem}>
        <PageHeader
          icon={<LayoutDashboard className="h-8 w-8" />}
          title="Daily Briefing"
          subtitle={format(new Date(), "EEEE, MMMM d, yyyy")}
          action={headerAction}
        />
      </motion.div>

      {/* Critical Alerts Banner */}
      {criticalAlerts.length > 0 && (
        <motion.div variants={staggerItem}>
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 px-4 py-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-500" />
              <span className="text-sm font-semibold text-rose-500">
                {criticalAlerts.length} Critical Alert
                {criticalAlerts.length > 1 ? "s" : ""}
              </span>
            </div>
            <div className="mt-2 space-y-1">
              {criticalAlerts.map((alert, idx) => (
                <p
                  key={idx}
                  className="text-sm text-[var(--text-primary)]"
                >
                  {alert.ticker && (
                    <span className="mr-1 font-bold">{alert.ticker}:</span>
                  )}
                  {alert.message}
                </p>
              ))}
            </div>
          </div>
        </motion.div>
      )}

      {/* Market Overview Row */}
      <motion.div variants={staggerItem} data-tour="market-overview">
        {indicesLoading && briefingLoading ? (
          <SkeletonIndexCards />
        ) : (
          <MarketOverview
            indices={displayIndices}
            marketBreadth={briefing?.market_overview?.market_breadth}
            trendStatus={briefing?.market_overview?.trend_status}
          />
        )}
      </motion.div>

      {/* Two-column Layout: Portfolio Status + Action Items */}
      <motion.div variants={staggerItem}>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {briefingLoading ? (
            <>
              <SkeletonCard />
              <SkeletonCard />
            </>
          ) : (
            <>
              <PortfolioStatus />
              <ActionItems items={briefing?.action_items ?? []} />
            </>
          )}
        </div>
      </motion.div>

      {/* Weekly Performance Summary */}
      {!briefingLoading && briefing?.weekly_performance && briefing.weekly_performance.closed_trades_count > 0 && (
        <motion.div variants={staggerItem}>
          <WeeklyPerformance summary={briefing.weekly_performance} />
        </motion.div>
      )}

      {/* Top Setups Row */}
      <motion.div variants={staggerItem} data-tour="top-setups">
        {briefingLoading ? (
          <SkeletonCard className="h-64" />
        ) : (
          <TopSetups setups={briefing?.top_setups ?? []} />
        )}
      </motion.div>

      {/* Catalysts */}
      <motion.div variants={staggerItem}>
        {briefingLoading ? (
          <SkeletonCard />
        ) : (
          <CatalystCalendar catalysts={briefing?.catalysts ?? []} />
        )}
      </motion.div>
    </motion.div>
  );
}
