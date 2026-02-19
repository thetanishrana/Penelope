import { motion, AnimatePresence } from "framer-motion";
import { cn, formatCurrency } from "@/lib/utils";
import { useTradeFormStore } from "@/stores/tradeFormStore";
import { StatCard, InfoTip } from "@/components/ui";

export default function PositionSizer() {
  const { shares, riskAmount, riskReward, entryPrice, accountSize } =
    useTradeFormStore();

  const capitalDeployed = shares * entryPrice;
  const capitalPercent =
    accountSize > 0 ? (capitalDeployed / accountSize) * 100 : 0;

  const rrColor =
    riskReward >= 2
      ? "text-emerald-500"
      : riskReward >= 1
        ? "text-amber-500"
        : "text-rose-500";

  const rrBg =
    riskReward >= 2
      ? "bg-emerald-500/10 border-emerald-500/20"
      : riskReward >= 1
        ? "bg-amber-500/10 border-amber-500/20"
        : "bg-rose-500/10 border-rose-500/20";

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
      <h3 className="mb-4 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
        Position Size <InfoTip term="position_sizing" />
      </h3>

      {shares === 0 && entryPrice === 0 ? (
        <p className="py-4 text-center text-sm text-[var(--text-tertiary)]">
          Enter entry and stop loss prices to calculate position size.
        </p>
      ) : (
        <div className="space-y-4">
          {/* R:R Ratio - Featured */}
          <div
            className={cn(
              "flex items-center justify-between rounded-lg border p-4",
              rrBg,
            )}
          >
            <span className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
              Risk/Reward Ratio <InfoTip term="rr_ratio" />
            </span>
            <AnimatePresence mode="wait">
              <motion.span
                key={riskReward.toFixed(2)}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.15 }}
                className={cn("font-data text-2xl font-bold", rrColor)}
              >
                {riskReward > 0 ? `${riskReward.toFixed(2)}:1` : "--"}
              </motion.span>
            </AnimatePresence>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-[var(--bg-tertiary)] p-3">
              <StatCard
                label="Shares"
                value={shares}
                animatedValue={shares}
                formatValue={(n) => String(Math.round(n))}
              />
            </div>
            <div className="rounded-lg bg-[var(--bg-tertiary)] p-3">
              <StatCard
                label="Risk Amount"
                value={formatCurrency(riskAmount)}
                valueColor="text-rose-500"
                animatedValue={riskAmount}
                formatValue={(n) => formatCurrency(n)}
              />
            </div>
            <div className="rounded-lg bg-[var(--bg-tertiary)] p-3">
              <StatCard
                label="Capital Deployed"
                value={formatCurrency(capitalDeployed)}
                animatedValue={capitalDeployed}
                formatValue={(n) => formatCurrency(n)}
              />
            </div>
            <div className="rounded-lg bg-[var(--bg-tertiary)] p-3">
              <StatCard
                label="Capital %"
                value={`${capitalPercent.toFixed(1)}%`}
                valueColor={
                  capitalPercent > 25
                    ? "text-rose-500"
                    : capitalPercent > 15
                      ? "text-amber-500"
                      : undefined
                }
                animatedValue={capitalPercent}
                formatValue={(n) => `${n.toFixed(1)}%`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
