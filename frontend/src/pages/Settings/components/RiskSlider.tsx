import { m, AnimatePresence } from "framer-motion";
import AnimatedNumber from "@/components/ui/AnimatedNumber";
import { formatCurrency } from "@/lib/utils";

interface RiskSliderProps {
  riskPercent: number;
  accountSize: number;
  onChange: (value: number) => void;
}

export default function RiskSlider({
  riskPercent,
  accountSize,
  onChange,
}: RiskSliderProps) {
  const riskAmount = accountSize * (riskPercent / 100);
  const tradesToRuin = riskPercent > 0 ? Math.round(100 / riskPercent) : 0;

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <label className="text-sm font-medium text-[var(--text-primary)]">
            Risk Per Trade
          </label>
          <span className="text-2xl font-bold text-accent">
            {riskPercent.toFixed(1)}%
          </span>
        </div>
        <input
          type="range"
          min={0.5}
          max={20}
          step={0.1}
          value={riskPercent}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="w-full accent-accent"
        />
        <div className="mt-1 flex justify-between text-xs text-[var(--text-tertiary)]">
          <span>0.5% Conservative</span>
          <span>10%</span>
          <span>20% Aggressive</span>
        </div>
      </div>

      <div className="rounded-lg bg-[var(--bg-tertiary)] p-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          What this means
        </p>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Max risk per trade</p>
            <AnimatedNumber
              value={riskAmount}
              format={(n) => formatCurrency(n)}
              className="text-lg font-bold text-[var(--text-primary)]"
            />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Consecutive losses to ruin</p>
            <AnimatedNumber
              value={tradesToRuin}
              format={(n) => `${Math.round(n)} trades`}
              className="text-lg font-bold text-[var(--text-primary)]"
            />
          </div>
        </div>
      </div>

      <AnimatePresence>
        {riskPercent > 2 && (
          <m.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-600">
              Risk above 2% per trade is considered aggressive. Make sure you
              are comfortable with the potential drawdowns.
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
