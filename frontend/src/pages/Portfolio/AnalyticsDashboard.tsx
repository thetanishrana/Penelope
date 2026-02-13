import { BarChart3 } from "lucide-react";
import { usePortfolioAnalytics } from "@/api/endpoints";
import AnalyticsStats from "./AnalyticsStats";
import EquityCurve from "./EquityCurve";
import SetupPerformance from "./SetupPerformance";
import SectorPerformance from "./SectorPerformance";

export default function AnalyticsDashboard() {
  const { data: analytics, isLoading } = usePortfolioAnalytics();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]"
            />
          ))}
        </div>
        <div className="h-[300px] animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]" />
      </div>
    );
  }

  if (!analytics || analytics.total_trades === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-12 text-center">
        <BarChart3 className="mx-auto mb-3 h-10 w-10 text-[var(--text-tertiary)]" />
        <p className="font-medium text-[var(--text-primary)]">
          No closed trades yet
        </p>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Close some trades to see your performance analytics.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AnalyticsStats analytics={analytics} />
      <EquityCurve data={analytics.equity_curve} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SetupPerformance data={analytics.performance_by_setup} />
        <SectorPerformance data={analytics.performance_by_sector} />
      </div>
    </div>
  );
}
