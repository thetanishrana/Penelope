import { useState } from "react";
import { Briefcase } from "lucide-react";
import { useTradePlans } from "@/api/endpoints";
import { Tabs, PageHeader } from "@/components/ui";
import RiskSummary from "./RiskSummary";
import PlanList from "./PlanList";
import AnalyticsDashboard from "./AnalyticsDashboard";
import type { TradeStatus } from "@/types";

type TabValue = "all" | "PLANNED" | "ACTIVE" | "closed" | "analytics";

const TABS: { value: string; label: string }[] = [
  { value: "all", label: "All" },
  { value: "PLANNED", label: "Planned" },
  { value: "ACTIVE", label: "Active" },
  { value: "closed", label: "Closed" },
  { value: "analytics", label: "Analytics" },
];

export default function Portfolio() {
  const [activeTab, setActiveTab] = useState<TabValue>("all");

  const statusFilter: TradeStatus | undefined =
    activeTab === "all"
      ? undefined
      : activeTab === "closed"
        ? undefined
        : activeTab === "analytics"
          ? undefined
          : (activeTab as TradeStatus);

  const { data, isLoading, error } = useTradePlans(
    statusFilter ? { status: statusFilter } : undefined,
  );

  const plans = data?.results ?? [];
  const filteredPlans =
    activeTab === "closed"
      ? plans.filter(
          (p) =>
            p.status === "CLOSED_WIN" ||
            p.status === "CLOSED_LOSS" ||
            p.status === "CANCELLED",
        )
      : plans;

  const allPlans = data?.results ?? [];
  const plannedCount = allPlans.filter((p) => p.status === "PLANNED").length;
  const activeCount = allPlans.filter((p) => p.status === "ACTIVE").length;
  const closedCount = allPlans.filter(
    (p) =>
      p.status === "CLOSED_WIN" ||
      p.status === "CLOSED_LOSS" ||
      p.status === "CANCELLED",
  ).length;

  const tabCounts: Record<string, number | undefined> = {
    all: allPlans.length,
    PLANNED: plannedCount,
    ACTIVE: activeCount,
    closed: closedCount,
  };

  const tabsWithCounts = TABS.map((tab) => ({
    ...tab,
    count: tabCounts[tab.value],
  }));

  if (isLoading) {
    return (
      <div className="space-y-4">
        <PageHeader
          icon={<Briefcase className="h-8 w-8" />}
          title="Portfolio"
          subtitle="Track your active trades and performance history"
        />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader
          icon={<Briefcase className="h-8 w-8" />}
          title="Portfolio"
          subtitle="Track your active trades and performance history"
        />
        <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-8 text-center">
          <p className="font-medium text-rose-500">Failed to load trade plans</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Please check your connection and try again.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <PageHeader
        icon={<Briefcase className="h-8 w-8" />}
        title="Portfolio"
        subtitle="Track your active trades and performance history"
      />

      <RiskSummary />

      <div data-tour="portfolio-tabs">
        <Tabs
          tabs={tabsWithCounts}
          value={activeTab}
          onChange={(v) => setActiveTab(v as TabValue)}
        />
      </div>

      {activeTab === "analytics" ? (
        <AnalyticsDashboard />
      ) : (
        <PlanList plans={filteredPlans} isLoading={isLoading} />
      )}
    </div>
  );
}
