import { useNavigate } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";

import { Select, InfoTip } from "@/components/ui";
import { Route } from "@/routes/_authenticated/discover/index";
import type { DiscoverSearch } from "@/routes/_authenticated/discover/index";
import type { SetupType } from "@/types";

const SETUP_TYPES: { value: SetupType; label: string }[] = [
  { value: "PULLBACK_MA", label: "Pullback MA" },
  { value: "BREAKOUT", label: "Breakout" },
  { value: "MEAN_REVERSION", label: "Mean Reversion" },
  { value: "BULLISH_ENGULFING", label: "Bullish Engulfing" },
  { value: "BEARISH_ENGULFING", label: "Bearish Engulfing" },
  { value: "BREAKDOWN", label: "Breakdown" },
  { value: "EPISODIC_PIVOT", label: "Episodic Pivot" },
];

const SECTORS = [
  "Communication Services",
  "Consumer Discretionary",
  "Consumer Staples",
  "Energy",
  "Financials",
  "Health Care",
  "Industrials",
  "Information Technology",
  "Materials",
  "Real Estate",
  "Utilities",
];

const MARKET_CAP_OPTIONS = [
  { value: "", label: "All Cap Sizes" },
  { value: "small", label: "Small Cap (<$2B)" },
  { value: "mid", label: "Mid Cap ($2-10B)" },
  { value: "large", label: "Large Cap (>$10B)" },
];

export default function SetupFilters() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const setupTypeArr: SetupType[] = search.setupType
    ? (search.setupType.split(",") as SetupType[])
    : [];
  const sector = search.sector ?? "";
  const minConfidence = search.minConfidence ?? 0;
  const minPrice = search.minPrice ?? 0;
  const maxPrice = search.maxPrice ?? 10000;
  const marketCap = search.marketCap ?? "";
  const scanDate = search.scanDate ?? "";

  function updateFilter(updates: Partial<DiscoverSearch>) {
    navigate({ search: (prev) => ({ ...prev, ...updates, page: undefined }) });
  }

  function resetFilters() {
    navigate({ search: {} });
  }

  function handleSetupTypeToggle(type: string) {
    const current = [...setupTypeArr];
    const idx = current.indexOf(type as SetupType);
    if (idx > -1) {
      current.splice(idx, 1);
    } else {
      current.push(type as SetupType);
    }
    updateFilter({ setupType: current.length > 0 ? current.join(",") : undefined });
  }

  return (
    <div className="space-y-4 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Filters
        </h3>
        <button
          onClick={resetFilters}
          className="flex items-center gap-1 text-xs font-medium text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      {/* Setup Type Multi-select */}
      <div>
        <span className="mb-2 flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
          Setup Type <InfoTip term="setup_type_pullback_ma" side="right" />
        </span>
        <div className="space-y-2">
          {SETUP_TYPES.map((type) => (
            <label
              key={type.value}
              className="flex cursor-pointer items-center gap-2"
            >
              <input
                type="checkbox"
                checked={setupTypeArr.includes(type.value)}
                onChange={() => handleSetupTypeToggle(type.value)}
                className="h-4 w-4 rounded border-[var(--border-primary)] bg-[var(--bg-primary)] text-accent focus:ring-accent focus:ring-offset-0"
              />
              <span className="text-sm text-[var(--text-primary)]">
                {type.label}
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* Sector Dropdown */}
      <Select
        label="Sector"
        options={[
          { value: "", label: "All Sectors" },
          ...SECTORS.map((s) => ({ value: s, label: s })),
        ]}
        value={sector}
        onChange={(e) => updateFilter({ sector: e.target.value || undefined })}
      />

      {/* Min Confidence Slider */}
      <div>
        <label className="mb-2 flex items-center justify-between text-sm font-medium text-[var(--text-primary)]">
          <span className="flex items-center gap-1.5">Min Confidence <InfoTip term="confidence_score" /></span>
          <span className="text-xs text-[var(--text-secondary)]">
            {minConfidence}%
          </span>
        </label>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={minConfidence}
          onChange={(e) =>
            updateFilter({ minConfidence: parseInt(e.target.value, 10) || undefined })
          }
          className="w-full accent-accent"
        />
        <div className="mt-1 flex justify-between text-xs text-[var(--text-tertiary)]">
          <span>0</span>
          <span>50</span>
          <span>100</span>
        </div>
      </div>

      {/* Price Range */}
      <div>
        <span className="mb-2 block text-sm font-medium text-[var(--text-primary)]">
          Price Range
        </span>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            placeholder="Min"
            value={minPrice || ""}
            onChange={(e) =>
              updateFilter({ minPrice: parseFloat(e.target.value) || undefined })
            }
            className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <span className="text-sm text-[var(--text-tertiary)]">-</span>
          <input
            type="number"
            min={0}
            placeholder="Max"
            value={maxPrice === 10000 ? "" : maxPrice}
            onChange={(e) =>
              updateFilter({ maxPrice: parseFloat(e.target.value) || undefined })
            }
            className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
      </div>

      {/* Market Cap */}
      <Select
        label="Market Cap"
        options={MARKET_CAP_OPTIONS}
        value={marketCap}
        onChange={(e) => updateFilter({ marketCap: e.target.value || undefined })}
      />

      {/* Scan Date */}
      <div>
        <label htmlFor="scan-date" className="mb-2 block text-sm font-medium text-[var(--text-primary)]">
          Scan Date
        </label>
        <input
          id="scan-date"
          type="date"
          value={scanDate}
          onChange={(e) => updateFilter({ scanDate: e.target.value || undefined })}
          className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </div>
    </div>
  );
}
