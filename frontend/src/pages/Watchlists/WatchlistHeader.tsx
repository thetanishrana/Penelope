import { Pencil, Trash2 } from "lucide-react";
import type { Watchlist } from "@/types";
import AddStockSearch from "./AddStockSearch";

interface WatchlistHeaderProps {
  watchlist: Watchlist;
  watchlistId: number;
  onRename: () => void;
  onDelete: () => void;
}

export default function WatchlistHeader({
  watchlist,
  watchlistId,
  onRename,
  onDelete,
}: WatchlistHeaderProps) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            {watchlist.name}
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {watchlist.items.length} {watchlist.items.length === 1 ? "stock" : "stocks"}
          </p>
        </div>

        <div className="hidden flex-1 md:block" style={{ maxWidth: "280px" }}>
          <AddStockSearch watchlistId={watchlistId} />
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={onRename}
            title="Rename"
            className="rounded-md p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            onClick={onDelete}
            title="Delete"
            className="rounded-md p-2 text-rose-500 transition-colors hover:bg-rose-500/10"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-2 md:hidden">
        <AddStockSearch watchlistId={watchlistId} />
      </div>
    </div>
  );
}
