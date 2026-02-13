import { useState, useRef, useEffect } from "react";
import { Search, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStocks, useAddWatchlistItem } from "@/api/endpoints";
import { useToastStore } from "@/stores/toastStore";

interface AddStockSearchProps {
  watchlistId: number;
}

export default function AddStockSearch({ watchlistId }: AddStockSearchProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const addItem = useAddWatchlistItem();

  const { data } = useStocks(query.length >= 1 ? { search: query } : undefined);
  const stocks = data?.results ?? [];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleSelect(stockId: number) {
    addItem.mutate(
      { watchlist_id: watchlistId, stock_id: stockId },
      {
        onSuccess: () => {
          setQuery("");
          setIsOpen(false);
          useToastStore.getState().addToast("success", "Stock added to watchlist");
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to add stock");
        },
      },
    );
  }

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] px-3 py-2">
        <Search className="h-4 w-4 text-[var(--text-tertiary)]" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder="Search stocks to add..."
          className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
        />
        {addItem.isPending && (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        )}
      </div>

      {isOpen && query.length >= 1 && stocks.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border border-[var(--border-secondary)] bg-[var(--bg-card)] shadow-lg">
          {stocks.slice(0, 8).map((stock) => (
            <button
              key={stock.id}
              onClick={() => handleSelect(stock.id)}
              className={cn(
                "flex w-full items-center justify-between px-3 py-2.5 text-left text-sm transition-colors",
                "hover:bg-[var(--bg-tertiary)]",
              )}
            >
              <div>
                <span className="font-semibold text-[var(--text-primary)]">
                  {stock.ticker}
                </span>
                <span className="ml-2 text-[var(--text-secondary)]">
                  {stock.name}
                </span>
              </div>
              <Plus className="h-4 w-4 text-[var(--text-tertiary)]" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
