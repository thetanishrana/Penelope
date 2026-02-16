import { useState, useRef, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { Star, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWatchlists, useAddWatchlistItem } from "@/api/endpoints";
import { useToastStore } from "@/stores/toastStore";

interface WatchlistPickerProps {
  stockId: number;
  buttonVariant: "icon" | "full";
}

export default function WatchlistPicker({
  stockId,
  buttonVariant,
}: WatchlistPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { data } = useWatchlists();
  const addItem = useAddWatchlistItem();

  const watchlists = data?.results ?? [];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleToggle(e: React.MouseEvent) {
    e.stopPropagation();
    setIsOpen((prev) => !prev);
  }

  function handleSelect(e: React.MouseEvent, watchlistId: number, name: string) {
    e.stopPropagation();
    addItem.mutate(
      { watchlist_id: watchlistId, stock_id: stockId },
      {
        onSuccess: () => {
          useToastStore.getState().addToast("success", `Added to ${name}`);
          setIsOpen(false);
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to add to watchlist");
        },
      },
    );
  }

  return (
    <div ref={wrapperRef} className="relative">
      {buttonVariant === "icon" ? (
        <button
          onClick={handleToggle}
          className="rounded-md p-1.5 text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-amber-500"
          title="Add to watchlist"
        >
          <Star className="h-4 w-4" />
        </button>
      ) : (
        <button
          onClick={handleToggle}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-tertiary)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-secondary)]",
            addItem.isPending && "opacity-60 pointer-events-none",
          )}
        >
          <Star className="h-4 w-4" />
          Watchlist
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isOpen && "rotate-180")} />
        </button>
      )}

      {isOpen && (
        <div className="absolute right-0 top-full z-30 mt-1 w-52 rounded-lg border border-[var(--border-secondary)] bg-[var(--bg-card)] py-1 shadow-lg">
          {watchlists.length === 0 ? (
            <div className="px-3 py-3 text-center text-sm text-[var(--text-secondary)]">
              <p>No watchlists yet</p>
              <Link
                to="/watchlists"
                onClick={(e) => e.stopPropagation()}
                className="mt-1 inline-block text-accent hover:underline"
              >
                Create a watchlist first
              </Link>
            </div>
          ) : (
            watchlists.map((wl) => (
              <button
                key={wl.id}
                onClick={(e) => handleSelect(e, wl.id, wl.name)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-tertiary)]"
              >
                <Star className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                <span className="truncate">{wl.name}</span>
                <span className="ml-auto text-xs text-[var(--text-tertiary)]">
                  {wl.items.length}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
