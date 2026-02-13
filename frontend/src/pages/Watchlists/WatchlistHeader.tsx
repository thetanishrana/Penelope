import { Pencil, Trash2 } from "lucide-react";
import type { Watchlist } from "@/types";

interface WatchlistHeaderProps {
  watchlist: Watchlist;
  onRename: () => void;
  onDelete: () => void;
}

export default function WatchlistHeader({
  watchlist,
  onRename,
  onDelete,
}: WatchlistHeaderProps) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">
          {watchlist.name}
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          {watchlist.items.length} {watchlist.items.length === 1 ? "stock" : "stocks"}
        </p>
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
  );
}
