import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpDown, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { staggerContainer, staggerItem } from "@/components/motion";
import WatchlistItemRow from "./WatchlistItemRow";
import type { WatchlistItem } from "@/types";

interface WatchlistItemListProps {
  items: WatchlistItem[];
  watchlistId: number;
  isLoading: boolean;
}

type SortField = "ticker" | "sector" | "latest_close" | "change_percent" | "latest_volume";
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
      setSortDir(field === "ticker" || field === "sector" ? "asc" : "desc");
    }
  }

  const sortedItems = [...items].sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "ticker":
        cmp = a.stock.ticker.localeCompare(b.stock.ticker);
        break;
      case "sector":
        cmp = (a.stock.sector || "").localeCompare(b.stock.sector || "");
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
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-12 text-center">
        <Inbox className="mx-auto mb-3 h-10 w-10 text-[var(--text-tertiary)]" />
        <p className="font-medium text-[var(--text-primary)]">
          No stocks in this watchlist
        </p>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Search above to add stocks.
        </p>
      </div>
    );
  }

  const columns: { field: SortField | null; label: string }[] = [
    { field: "ticker", label: "Ticker" },
    { field: null, label: "Name" },
    { field: "latest_close", label: "Last Close" },
    { field: "change_percent", label: "Change %" },
    { field: "latest_volume", label: "Volume" },
    { field: null, label: "Alerts" },
    { field: null, label: "" },
  ];

  return (
    <>
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border-primary)]">
              {columns.map((col, idx) => (
                <th
                  key={idx}
                  className={cn(
                    "px-4 py-3 text-left font-medium text-[var(--text-secondary)]",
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
      <motion.div
        variants={staggerContainer}
        initial="initial"
        animate="animate"
        className="space-y-3 md:hidden"
      >
        {sortedItems.map((item) => (
          <motion.div key={item.id} variants={staggerItem}>
            <WatchlistItemRow
              item={item}
              watchlistId={watchlistId}
              view="card"
            />
          </motion.div>
        ))}
      </motion.div>
    </>
  );
}
