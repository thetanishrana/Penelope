import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Watchlist } from "@/types";

interface WatchlistSelectorProps {
  watchlists: Watchlist[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onCreateNew: () => void;
}

export default function WatchlistSelector({
  watchlists,
  selectedId,
  onSelect,
  onCreateNew,
}: WatchlistSelectorProps) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1">
      {watchlists.map((wl) => (
        <button
          key={wl.id}
          onClick={() => onSelect(wl.id)}
          className={cn(
            "shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
            selectedId === wl.id
              ? "bg-accent text-white"
              : "border border-[var(--border-primary)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]",
          )}
        >
          {wl.name}
          <span className="ml-1.5 text-xs opacity-70">{wl.items.length}</span>
        </button>
      ))}
      <button
        onClick={onCreateNew}
        className="flex shrink-0 items-center gap-1 rounded-full border border-dashed border-[var(--border-primary)] px-3 py-1.5 text-sm text-[var(--text-tertiary)] transition-colors hover:border-accent hover:text-accent"
      >
        <Plus className="h-3.5 w-3.5" />
        New
      </button>
    </div>
  );
}
