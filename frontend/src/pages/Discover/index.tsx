import { useEffect, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { motion } from "framer-motion";
import { Pagination, PageHeader, EmptyState } from "@/components/ui";
import { useSetups } from "@/api/endpoints";
import { useFilterStore } from "@/stores/filterStore";
import { staggerContainer, staggerItem } from "@/components/motion";
import SetupFilters from "./SetupFilters";
import SetupCard from "./SetupCard";
import SectorHeatmap from "./SectorHeatmap";
import type { SetupType } from "@/types";

export default function Discover() {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);

  const {
    setupType,
    sector,
    minConfidence,
    priceRange,
    marketCapRange,
    scanDate,
  } = useFilterStore();

  // Build filter params for API
  const filters = {
    setup_type:
      setupType.length > 0 ? (setupType as SetupType[]) : undefined,
    sector: sector || undefined,
    min_confidence: minConfidence > 0 ? minConfidence : undefined,
    min_price: priceRange[0] > 0 ? priceRange[0] : undefined,
    max_price: priceRange[1] < 10000 ? priceRange[1] : undefined,
    market_cap: marketCapRange || undefined,
    scan_date: scanDate || undefined,
    page,
  };

  const scrollToTop = () =>
    document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });

  // Reset to page 1 and scroll up whenever any filter value changes
  useEffect(() => {
    setPage(1);
    scrollToTop();
  }, [setupType, sector, minConfidence, priceRange, marketCapRange, scanDate]);

  const { data, isLoading, error } = useSetups(filters);

  const setups = data?.results ?? [];
  const totalCount = data?.count ?? 0;

  // Force grid remount on filter change so Framer Motion re-runs stagger animation
  const filterKey = JSON.stringify(filters);

  function handlePageChange(newPage: number) {
    setPage(newPage);
    scrollToTop();
  }

  return (
    <div>
      {/* Page Header */}
      <div className="sticky top-0 z-10 -mx-6 bg-[var(--bg-primary)] px-6 pb-4 flex items-center justify-between">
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
          <div className="sticky top-14 space-y-4 max-h-[calc(100vh-5rem)] overflow-y-auto">
            <SetupFilters />
            <SectorHeatmap />
          </div>
        </aside>

        {/* Mobile Filters Drawer */}
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="absolute inset-0 bg-black/50"
              onClick={() => setMobileFiltersOpen(false)}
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
            </div>
          ) : setups.length === 0 ? (
            <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]">
              <EmptyState
                icon={Search}
                title="No setups match your filters"
                description="Try adjusting your filter criteria or resetting them."
                action={{ label: "Reset Filters", onClick: () => useFilterStore.getState().resetFilters() }}
              />
            </div>
          ) : (
            <>
              <motion.div
                key={filterKey}
                variants={staggerContainer}
                initial="initial"
                animate="animate"
                data-tour="setup-grid"
                className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
              >
                {setups.map((setup) => (
                  <motion.div key={setup.id} variants={staggerItem}>
                    <SetupCard setup={setup} />
                  </motion.div>
                ))}
              </motion.div>

              {/* Pagination */}
              {totalCount > setups.length && (
                <div className="mt-6">
                  <Pagination
                    page={page}
                    totalPages={Math.ceil(totalCount / 20)}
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
