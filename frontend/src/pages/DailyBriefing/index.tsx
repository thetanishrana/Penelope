import { LayoutDashboard, AlertTriangle, Clock } from "lucide-react";
import { format, formatDistanceToNowStrict } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import { useBriefing, useMarketIndices } from "@/api/endpoints";
import { staggerContainer, staggerItem } from "@/components/motion";
import { PageHeader } from "@/components/ui";
import { useGuidanceStore } from "@/stores/guidanceStore";
import GettingStartedHero from "@/components/guidance/GettingStartedHero";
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
  const { heroDismissed } = useGuidanceStore();
  const {
    data: briefing,
    isLoading: briefingLoading,
    error: briefingError,
    dataUpdatedAt,
  } = useBriefing();

  const { data: marketIndices, isLoading: indicesLoading } = useMarketIndices();

  const isLoading = briefingLoading || indicesLoading;

  // Critical alerts (high-priority action items)
  const criticalAlerts =
    briefing?.action_items?.filter((item) => item.priority === "high") ?? [];

  const hasPositions = (briefing?.portfolio_status?.open_positions ?? 0) > 0;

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
        </div>
      </div>
    );
  }

  // Build header action: show P&L when positions exist, timestamp otherwise
  const headerAction = (() => {
    if (isLoading) return undefined;

    if (hasPositions && briefing?.portfolio_status) {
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

    // No positions — show last-updated timestamp
    if (dataUpdatedAt) {
      return (
        <div className="hidden items-center gap-1.5 text-xs text-[var(--text-tertiary)] sm:flex">
          <Clock className="h-3.5 w-3.5" />
          <span>Updated {formatDistanceToNowStrict(new Date(dataUpdatedAt), { addSuffix: true })}</span>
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

      {/* Last Updated (mobile — shown below header) */}
      {!isLoading && dataUpdatedAt && hasPositions && (
        <motion.div variants={staggerItem}>
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-tertiary)]">
            <Clock className="h-3.5 w-3.5" />
            <span>Updated {formatDistanceToNowStrict(new Date(dataUpdatedAt), { addSuffix: true })}</span>
          </div>
        </motion.div>
      )}

      {/* Getting Started Hero */}
      {!heroDismissed && !isLoading && !hasPositions && (
        <AnimatePresence>
          <motion.div variants={staggerItem}>
            <GettingStartedHero />
          </motion.div>
        </AnimatePresence>
      )}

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
        {isLoading ? (
          <SkeletonIndexCards />
        ) : (
          <MarketOverview
            indices={marketIndices ?? []}
            vix={briefing?.market_overview?.vix ?? 0}
            marketBreadth={briefing?.market_overview?.market_breadth}
            trendStatus={briefing?.market_overview?.trend_status}
          />
        )}
      </motion.div>

      {/* Two-column Layout: Portfolio Status + Action Items */}
      <motion.div variants={staggerItem}>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {isLoading ? (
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
      {!isLoading && briefing?.weekly_performance && briefing.weekly_performance.closed_trades_count > 0 && (
        <motion.div variants={staggerItem}>
          <WeeklyPerformance summary={briefing.weekly_performance} />
        </motion.div>
      )}

      {/* Top Setups Row */}
      <motion.div variants={staggerItem} data-tour="top-setups">
        {isLoading ? (
          <SkeletonCard className="h-64" />
        ) : (
          <TopSetups setups={briefing?.top_setups ?? []} />
        )}
      </motion.div>

      {/* Catalysts */}
      <motion.div variants={staggerItem}>
        {isLoading ? (
          <SkeletonCard />
        ) : (
          <CatalystCalendar catalysts={briefing?.catalysts ?? []} />
        )}
      </motion.div>
    </motion.div>
  );
}
