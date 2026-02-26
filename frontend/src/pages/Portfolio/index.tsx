import { useState } from "react";
import { Briefcase, RefreshCw } from "lucide-react";
import { useTradePlans } from "@/api/endpoints";
import { Tabs, Pagination, PageHeader, Button } from "@/components/ui";
import RiskSummary from "./RiskSummary";
import PlanList from "./PlanList";
import AnalyticsDashboard from "./AnalyticsDashboard";

type TabValue = "all" | "PLANNED" | "ACTIVE" | "closed" | "analytics";

const PAGE_SIZE = 20;

const TABS: { value: string; label: string }[] = [
  { value: "all", label: "All" },
  { value: "PLANNED", label: "Planned" },
  { value: "ACTIVE", label: "Active" },
  { value: "closed", label: "Closed" },
  { value: "analytics", label: "Analytics" },
];

export default function Portfolio() {
  const [activeTab, setActiveTab] = useState<TabValue>("all");
  const [page, setPage] = useState(1);

  const { data, isLoading, error, refetch } = useTradePlans({ page });

  const allPlans = data?.results ?? [];
  const totalCount = data?.count ?? 0;
  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  const filteredPlans =
    activeTab === "all"
      ? allPlans
      : activeTab === "closed"
        ? allPlans.filter(
            (p) =>
              p.status === "CLOSED_WIN" ||
              p.status === "CLOSED_LOSS" ||
              p.status === "CANCELLED",
          )
        : activeTab === "analytics"
          ? allPlans
          : allPlans.filter((p) => p.status === activeTab);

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

  function handleTabChange(v: string) {
    setActiveTab(v as TabValue);
    setPage(1);
  }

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
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => refetch()}
            className="mt-3"
          >
            Retry
          </Button>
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
          onChange={handleTabChange}
        />
      </div>

      {activeTab === "analytics" ? (
        <AnalyticsDashboard />
      ) : (
        <>
          <PlanList plans={filteredPlans} isLoading={isLoading} />
          {totalPages > 1 && (
            <div className="mt-4">
              <Pagination
                page={page}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
