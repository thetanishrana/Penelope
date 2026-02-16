import { useState, useCallback, useRef, useEffect } from "react";
import { Search, X } from "lucide-react";
import { useStocks } from "@/api/endpoints";
import { useTradeFormStore } from "@/stores/tradeFormStore";
import type { Stock } from "@/types";

export default function StockSearch() {
  const { selectedStock, setSelectedStock } = useTradeFormStore();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const { data: stockResults } = useStocks(
    search.length >= 1 ? { search } : undefined,
  );

  const handleSelect = useCallback(
    (stock: Stock) => {
      setSelectedStock(stock);
      setSearch("");
      setOpen(false);
    },
    [setSelectedStock],
  );

  const handleClear = useCallback(() => {
    setSelectedStock(null);
    setSearch("");
  }, [setSelectedStock]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  if (selectedStock) {
    return (
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-2 rounded-lg bg-[var(--bg-tertiary)] px-3 py-1.5">
          <span className="text-sm font-bold text-[var(--text-primary)]">
            {selectedStock.ticker}
          </span>
          <span className="text-sm text-[var(--text-secondary)]">
            {selectedStock.name}
          </span>
          <button
            onClick={handleClear}
            className="ml-1 rounded p-0.5 text-[var(--text-tertiary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="relative w-64">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search ticker or name..."
          className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] py-1.5 pl-8 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </div>
      {open && stockResults?.results && stockResults.results.length > 0 && (
        <div className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] shadow-lg">
          {stockResults.results.slice(0, 10).map((stock) => (
            <button
              key={stock.id}
              type="button"
              onClick={() => handleSelect(stock)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--bg-tertiary)]"
            >
              <span className="font-semibold text-[var(--text-primary)]">
                {stock.ticker}
              </span>
              <span className="truncate text-[var(--text-secondary)]">
                {stock.name}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
