import { useState } from "react";
import { m } from "framer-motion";
import { ArrowUpDown, LineChart } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui";
import { staggerContainer, staggerItem } from "@/components/motion";
import WatchlistItemRow from "./WatchlistItemRow";
import WatchlistSummaryBar from "./WatchlistSummaryBar";
import type { WatchlistItem } from "@/types";

interface WatchlistItemListProps {
  items: WatchlistItem[];
  watchlistId: number;
  isLoading: boolean;
}

type SortField = "ticker" | "latest_close" | "change_percent" | "latest_volume" | "performance_since_added";
type SortDir = "asc" | "desc";

export default function WatchlistItemList({
  items,
  watchlistId,
  isLoading,
}: WatchlistItemListProps) {
  const [sortField, setSortField] = useState<SortField>("ticker");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  function handleSort(field: SortField) {
    if (field === sortField) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir(field === "ticker" ? "asc" : "desc");
    }
  }

  const sortedItems = [...items].sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "ticker":
        cmp = a.stock.ticker.localeCompare(b.stock.ticker);
        break;
      case "latest_close":
        cmp = (a.latest_close ?? 0) - (b.latest_close ?? 0);
        break;
      case "change_percent":
        cmp = (a.change_percent ?? 0) - (b.change_percent ?? 0);
        break;
      case "latest_volume":
        cmp = (a.latest_volume ?? 0) - (b.latest_volume ?? 0);
        break;
      case "performance_since_added":
        cmp = (a.performance_since_added ?? 0) - (b.performance_since_added ?? 0);
        break;
    }
    return sortDir === "asc" ? cmp : -cmp;
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-16 animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]"
          />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]">
        <EmptyState
          icon={LineChart}
          title="Your watchlist is empty"
          description="Search above to add stocks and start tracking."
        />
      </div>
    );
  }

  const columns: { field: SortField | null; label: string }[] = [
    { field: "ticker", label: "Stock" },
    { field: null, label: "20D Chart" },
    { field: "latest_close", label: "Price" },
    { field: "latest_volume", label: "Volume" },
    { field: null, label: "Signals" },
    { field: "performance_since_added", label: "Since Added" },
    { field: null, label: "" },
  ];

  return (
    <div className="space-y-3">
      {/* Summary Bar */}
      <WatchlistSummaryBar items={items} />

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border-primary)]">
              {columns.map((col) => (
                <th
                  key={col.label || "actions"}
                  className={cn(
                    "px-4 py-2.5 text-left text-xs font-medium text-[var(--text-secondary)]",
                    col.field &&
                      "cursor-pointer select-none hover:text-[var(--text-primary)]",
                  )}
                  onClick={col.field ? () => handleSort(col.field!) : undefined}
                >
                  <div className="flex items-center gap-1">
                    {col.label}
                    {col.field && col.field === sortField && (
                      <ArrowUpDown className="h-3 w-3" />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedItems.map((item) => (
              <WatchlistItemRow
                key={item.id}
                item={item}
                watchlistId={watchlistId}
                view="table"
              />
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <m.div
        variants={staggerContainer}
        initial="initial"
        animate="animate"
        className="space-y-2 md:hidden"
      >
        {sortedItems.map((item) => (
          <m.div key={item.id} variants={staggerItem}>
            <WatchlistItemRow
              item={item}
              watchlistId={watchlistId}
              view="card"
            />
          </m.div>
        ))}
      </m.div>
    </div>
  );
}
