import { TrendingUp, DollarSign, Check } from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { cn, formatCurrency } from "@/lib/utils";
import SettingsCard from "../components/SettingsCard";
import RiskSlider from "../components/RiskSlider";

const ACCOUNT_PRESETS = [5000, 10000, 25000, 50000, 100000];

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

interface TradingSectionProps {
  accountSize: number;
  riskPercent: number;
  selectedSectors: string[];
  onAccountSizeChange: (v: number) => void;
  onRiskChange: (v: number) => void;
  onSectorToggle: (sector: string) => void;
}

export default function TradingSection({
  accountSize,
  riskPercent,
  selectedSectors,
  onAccountSizeChange,
  onRiskChange,
  onSectorToggle,
}: TradingSectionProps) {
  return (
    <SettingsCard id="trading" title="Trading Preferences" icon={<TrendingUp className="h-4 w-4" />}>
      <div className="space-y-8">
        {/* Account Size */}
        <div>
          <label className="mb-2 block text-sm font-medium text-[var(--text-primary)]">
            Account Size
          </label>
          <div className="relative mb-3">
            <DollarSign className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              type="number"
              min={0}
              step={1000}
              value={accountSize}
              onChange={(e) => onAccountSizeChange(parseFloat(e.target.value) || 0)}
              className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] py-3 pl-10 pr-4 text-lg text-[var(--text-primary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              placeholder="10000"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {ACCOUNT_PRESETS.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => onAccountSizeChange(size)}
                className={cn(
                  "rounded-lg border px-4 py-2 text-sm font-medium transition-colors",
                  accountSize === size
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-[var(--border-primary)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]",
                )}
              >
                {formatCurrency(size)}
              </button>
            ))}
          </div>
        </div>

        {/* Divider */}
        <div className="border-t border-[var(--border-primary)]" />

        {/* Risk Slider */}
        <RiskSlider
          riskPercent={riskPercent}
          accountSize={accountSize}
          onChange={onRiskChange}
        />

        {/* Divider */}
        <div className="border-t border-[var(--border-primary)]" />

        {/* Preferred Sectors */}
        <div>
          <label className="mb-2 block text-sm font-medium text-[var(--text-primary)]">
            Preferred Sectors
          </label>
          <p className="mb-3 text-sm text-[var(--text-secondary)]">
            We'll prioritize setups from these sectors in your daily briefing.
          </p>
          <div className="flex flex-wrap gap-2">
            {SECTORS.map((sector) => {
              const isSelected = selectedSectors.includes(sector);
              return (
                <button
                  key={sector}
                  type="button"
                  onClick={() => onSectorToggle(sector)}
                  className={cn(
                    "rounded-full border px-4 py-2 text-sm font-medium transition-all",
                    isSelected
                      ? "border-accent bg-accent/10 text-accent"
                      : "border-[var(--border-primary)] text-[var(--text-secondary)] hover:border-accent/50 hover:bg-[var(--bg-tertiary)]",
                  )}
                >
                  <AnimatePresence mode="popLayout">
                    {isSelected && (
                      <m.span
                        key="check"
                        initial={{ scale: 0, width: 0 }}
                        animate={{ scale: 1, width: "auto" }}
                        exit={{ scale: 0, width: 0 }}
                        transition={{ duration: 0.15 }}
                        className="mr-1.5 inline-flex"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </m.span>
                    )}
                  </AnimatePresence>
                  {sector}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-[var(--text-tertiary)]">
            {selectedSectors.length === 0
              ? "No sectors selected \u2014 you'll see setups from all sectors."
              : `${selectedSectors.length} sector${selectedSectors.length > 1 ? "s" : ""} selected`}
          </p>
        </div>
      </div>
    </SettingsCard>
  );
}
