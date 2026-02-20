import { RotateCcw } from "lucide-react";

import { Select, InfoTip } from "@/components/ui";
import { useFilterStore } from "@/stores/filterStore";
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
  const {
    setupType,
    sector,
    minConfidence,
    priceRange,
    marketCapRange,
    scanDate,
    setFilter,
    resetFilters,
  } = useFilterStore();

  function handleSetupTypeToggle(type: string) {
    const current = [...setupType];
    const idx = current.indexOf(type);
    if (idx > -1) {
      current.splice(idx, 1);
    } else {
      current.push(type);
    }
    setFilter("setupType", current);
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
                checked={setupType.includes(type.value)}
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
        onChange={(e) => setFilter("sector", e.target.value)}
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
            setFilter("minConfidence", parseInt(e.target.value, 10))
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
            value={priceRange[0] || ""}
            onChange={(e) =>
              setFilter("priceRange", [
                parseFloat(e.target.value) || 0,
                priceRange[1],
              ])
            }
            className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <span className="text-sm text-[var(--text-tertiary)]">-</span>
          <input
            type="number"
            min={0}
            placeholder="Max"
            value={priceRange[1] === 10000 ? "" : priceRange[1]}
            onChange={(e) =>
              setFilter("priceRange", [
                priceRange[0],
                parseFloat(e.target.value) || 10000,
              ])
            }
            className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
      </div>

      {/* Market Cap */}
      <Select
        label="Market Cap"
        options={MARKET_CAP_OPTIONS}
        value={marketCapRange}
        onChange={(e) => setFilter("marketCapRange", e.target.value)}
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
          onChange={(e) => setFilter("scanDate", e.target.value)}
          className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </div>
    </div>
  );
}
