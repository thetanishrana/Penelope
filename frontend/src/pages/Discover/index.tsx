import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search, SlidersHorizontal, X, RefreshCw } from "lucide-react";
import { m } from "framer-motion";
import { Pagination, PageHeader, EmptyState, Button } from "@/components/ui";
import { useSetups } from "@/api/endpoints";
import { DISCOVER_PAGE_SIZE } from "@/lib/constants";
import { staggerContainer, staggerItem } from "@/components/motion";
import { Route } from "@/routes/_authenticated/discover/index";
import SetupFilters from "./SetupFilters";
import SetupCard from "./SetupCard";
import SectorHeatmap from "./SectorHeatmap";
import type { SetupType, SetupFilters as SetupFiltersType } from "@/types";

export default function Discover() {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();

  const page = search.page ?? 1;
  const setupTypeArr: SetupType[] = search.setupType
    ? (search.setupType.split(",") as SetupType[])
    : [];

  // Build filter params for API
  const filters: SetupFiltersType = {
    setup_type: setupTypeArr.length > 0 ? setupTypeArr : undefined,
    sector: search.sector || undefined,
    min_confidence: search.minConfidence && search.minConfidence > 0 ? search.minConfidence : undefined,
    min_price: search.minPrice && search.minPrice > 0 ? search.minPrice : undefined,
    max_price: search.maxPrice && search.maxPrice < 10000 ? search.maxPrice : undefined,
    market_cap: search.marketCap || undefined,
    scan_date: search.scanDate || undefined,
    ordering: search.ordering || undefined,
    page,
  };

  const scrollToTop = () =>
    document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });

  const { data, isLoading, isPlaceholderData, error, refetch } = useSetups(filters);

  const setups = data?.results ?? [];
  const totalCount = data?.count ?? 0;

  // Exclude page from filterKey so pagination doesn't trigger full grid remount/stagger
  const filterKey = JSON.stringify({ ...filters, page: undefined });

  function handlePageChange(newPage: number) {
    navigate({ search: (prev) => ({ ...prev, page: newPage === 1 ? undefined : newPage }) });
    scrollToTop();
  }

  return (
    <div>
      {/* Page Header */}
      <div className="mb-4 flex items-center justify-between">
        <PageHeader
          icon={<Search className="h-8 w-8" />}
          title="Discover Setups"
          subtitle={`${totalCount} setup${totalCount !== 1 ? "s" : ""} found`}
        />

        {/* Mobile filter toggle */}
        <button
          onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
          className="flex items-center gap-2 rounded-lg border border-[var(--border-primary)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] lg:hidden"
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filters
        </button>
      </div>

      {/* Main Layout: Sidebar + Grid */}
      <div className="flex gap-3">
        {/* Sidebar - Desktop */}
        <aside className="hidden w-[250px] shrink-0 lg:block">
          <div className="space-y-4">
            <SetupFilters />
            <SectorHeatmap />
          </div>
        </aside>

        {/* Mobile Filters Drawer */}
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="absolute inset-0 bg-black/50"
              role="button"
              tabIndex={0}
              onClick={() => setMobileFiltersOpen(false)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setMobileFiltersOpen(false); }}
              aria-label="Close filters"
            />
            <div className="absolute inset-y-0 left-0 w-80 overflow-y-auto bg-[var(--bg-primary)] p-4 border-r border-[var(--border-secondary)]">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                  Filters
                </h3>
                <button
                  onClick={() => setMobileFiltersOpen(false)}
                  className="rounded-md p-1.5 text-[var(--text-tertiary)] hover:bg-[var(--bg-tertiary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-4">
                <SetupFilters />
                <SectorHeatmap />
              </div>
            </div>
          </div>
        )}

        {/* Results Grid */}
        <div className="min-w-0 flex-1">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5"
                >
                  <div className="mb-3 flex justify-between">
                    <div className="h-6 w-16 rounded bg-[var(--bg-tertiary)]" />
                    <div className="h-5 w-20 rounded-full bg-[var(--bg-tertiary)]" />
                  </div>
                  <div className="mb-3 flex justify-between">
                    <div className="h-14 w-14 rounded-full bg-[var(--bg-tertiary)]" />
                    <div className="h-10 w-16 rounded bg-[var(--bg-tertiary)]" />
                  </div>
                  <div className="mb-3 h-[80px] rounded bg-[var(--bg-tertiary)]" />
                  <div className="mb-4 grid grid-cols-3 gap-2">
                    <div className="h-12 rounded bg-[var(--bg-tertiary)]" />
                    <div className="h-12 rounded bg-[var(--bg-tertiary)]" />
                    <div className="h-12 rounded bg-[var(--bg-tertiary)]" />
                  </div>
                  <div className="h-9 rounded-lg bg-[var(--bg-tertiary)]" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-8 text-center">
              <p className="font-medium text-rose-500">
                Failed to load setups
              </p>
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
          ) : setups.length === 0 ? (
            <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]">
              <EmptyState
                icon={Search}
                title="No setups match your filters"
                description="Try adjusting your filter criteria or resetting them."
                action={{ label: "Reset Filters", onClick: () => navigate({ search: {} }) }}
              />
            </div>
          ) : (
            <>
              <m.div
                key={filterKey}
                variants={staggerContainer}
                initial="initial"
                animate="animate"
                data-tour="setup-grid"
                className={`grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 transition-opacity ${isPlaceholderData ? "opacity-60 pointer-events-none" : ""}`}
              >
                {setups.map((setup) => (
                  <m.div key={setup.id} variants={staggerItem}>
                    <SetupCard setup={setup} />
                  </m.div>
                ))}
              </m.div>

              {/* Pagination */}
              {totalCount > setups.length && (
                <div className="mt-6">
                  <Pagination
                    page={page}
                    totalPages={Math.ceil(totalCount / DISCOVER_PAGE_SIZE)}
                    onPageChange={handlePageChange}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>

    </div>
  );
}
