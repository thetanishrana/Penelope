import { useState, useRef, useEffect } from "react";
import { Search, X, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input, Tabs } from "@/components/ui";
import { useWatchlists, useStocks } from "@/api/endpoints";
import type { Tab } from "@/components/ui/Tabs";
import type { StockUniverseMode } from "@/types";

const MODE_TABS: Tab[] = [
  { value: "sp500", label: "S&P 500" },
  { value: "watchlist", label: "Watchlist" },
  { value: "custom", label: "Custom" },
];

interface StockUniverseSelectorProps {
  mode: StockUniverseMode;
  watchlistIds: number[];
  customTickers: string[];
  onModeChange: (mode: StockUniverseMode) => void;
  onWatchlistIdsChange: (ids: number[]) => void;
  onCustomTickersChange: (tickers: string[]) => void;
}

export default function StockUniverseSelector({
  mode,
  watchlistIds,
  customTickers,
  onModeChange,
  onWatchlistIdsChange,
  onCustomTickersChange,
}: StockUniverseSelectorProps) {
  return (
    <div>
      <Tabs
        tabs={MODE_TABS}
        value={mode}
        onChange={(v) => onModeChange(v as StockUniverseMode)}
      />

      {/* Conditional content */}
      {mode === "sp500" && (
        <p className="mt-3 text-xs text-[var(--text-tertiary)]">
          ~500 stocks in the S&P 500 index
        </p>
      )}

      {mode === "watchlist" && (
        <WatchlistPicker
          selectedIds={watchlistIds}
          onChange={onWatchlistIdsChange}
        />
      )}

      {mode === "custom" && (
        <TickerSearch
          tickers={customTickers}
          onChange={onCustomTickersChange}
        />
      )}
    </div>
  );
}

/* ─── Watchlist Picker ─── */

function WatchlistPicker({
  selectedIds,
  onChange,
}: {
  selectedIds: number[];
  onChange: (ids: number[]) => void;
}) {
  const { data: watchlistData, isLoading } = useWatchlists();
  const watchlists = watchlistData?.results ?? [];

  function toggle(id: number) {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((wid) => wid !== id)
        : [...selectedIds, id],
    );
  }

  if (isLoading) {
    return (
      <div className="mt-3 space-y-1.5">
        {[1, 2].map((i) => (
          <div key={i} className="h-9 animate-pulse rounded-lg bg-[var(--bg-tertiary)]" />
        ))}
      </div>
    );
  }

  if (watchlists.length === 0) {
    return (
      <p className="mt-3 text-xs text-[var(--text-tertiary)]">
        No watchlists yet. Create one from the Watchlists page.
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-1.5">
      {watchlists.map((wl) => {
        const isSelected = selectedIds.includes(wl.id);
        return (
          <button
            key={wl.id}
            type="button"
            onClick={() => toggle(wl.id)}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors",
              isSelected
                ? "border-accent bg-accent/5"
                : "border-[var(--border-primary)] hover:border-[var(--border-secondary)] hover:bg-[var(--bg-secondary)]",
            )}
          >
            <span
              className={cn(
                "flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition-colors",
                isSelected
                  ? "border-accent bg-accent text-white"
                  : "border-[var(--border-secondary)] bg-[var(--bg-primary)]",
              )}
            >
              {isSelected && <Check className="h-3 w-3" />}
            </span>
            <span className="text-sm text-[var(--text-primary)]">{wl.name}</span>
            <span className="ml-auto text-xs text-[var(--text-tertiary)]">
              {wl.items.length} stocks
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ─── Ticker Search ─── */

function TickerSearch({
  tickers,
  onChange,
}: {
  tickers: string[];
  onChange: (t: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const { data: stockResults } = useStocks(
    search.length >= 1 ? { search } : undefined,
  );

  function addTicker(ticker: string) {
    const upper = ticker.toUpperCase();
    if (!tickers.includes(upper)) {
      onChange([...tickers, upper]);
    }
    setSearch("");
    setOpen(false);
  }

  function removeTicker(ticker: string) {
    onChange(tickers.filter((t) => t !== ticker));
  }

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const results = stockResults?.results?.filter((s) => !tickers.includes(s.ticker)) ?? [];
  const hasSearch = search.length >= 1;
  const showDropdown = open && hasSearch;

  return (
    <div className="mt-3">
      {/* Selected ticker pills */}
      {tickers.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {tickers.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-1 rounded-md bg-accent/10 px-2 py-1 text-xs font-medium text-accent"
            >
              {t}
              <button
                type="button"
                onClick={() => removeTicker(t)}
                className="rounded p-0.5 hover:bg-accent/20"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search input */}
      <div ref={wrapperRef} className="relative">
        <Input
          size="sm"
          icon={<Search className="h-3.5 w-3.5" />}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search ticker or name..."
        />
        {showDropdown && (
          <div className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] shadow-lg">
            {results.length > 0 ? (
              results.slice(0, 10).map((stock) => (
                <button
                  key={stock.id}
                  type="button"
                  onClick={() => addTicker(stock.ticker)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--bg-tertiary)]"
                >
                  <span className="font-semibold text-[var(--text-primary)]">
                    {stock.ticker}
                  </span>
                  <span className="truncate text-[var(--text-secondary)]">
                    {stock.name}
                  </span>
                </button>
              ))
            ) : (
              <div className="px-3 py-4 text-center text-xs text-[var(--text-tertiary)]">
                No results found
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
