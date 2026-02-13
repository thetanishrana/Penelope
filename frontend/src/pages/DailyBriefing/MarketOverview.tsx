import { motion } from "framer-motion";
import { TrendingUp, TrendingDown, Activity } from "lucide-react";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import type { MarketIndex } from "@/types";

interface MarketOverviewProps {
  indices: MarketIndex[];
  vix: number;
}

function IndexCard({ index }: { index: MarketIndex }) {
  const isVix = index.symbol === "VIX" || index.symbol === "^VIX";
  const price = Number(index.price) || 0;
  const change = Number(index.change) || 0;
  const changePct = Number(index.change_percent) || 0;
  const isPositive = change >= 0;

  // VIX logic: red if above 20, green if below
  const vixPositive = isVix ? price < 20 : isPositive;
  const colorClass = vixPositive ? "text-emerald-500" : "text-rose-500";
  const borderClass = vixPositive
    ? "border-emerald-500/30"
    : "border-rose-500/30";
  const bgGlow = vixPositive
    ? "shadow-emerald-500/5"
    : "shadow-rose-500/5";

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
      className={cn(
        "rounded-lg border bg-[var(--bg-card)] p-4 transition-colors hover:border-[var(--border-secondary)]",
        borderClass,
        bgGlow,
      )}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {isVix ? (
            <Activity className={cn("h-4 w-4", colorClass)} />
          ) : isPositive ? (
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          ) : (
            <TrendingDown className="h-4 w-4 text-rose-500" />
          )}
          <span className="text-sm font-medium text-[var(--text-secondary)]">
            {index.name}
          </span>
        </div>
        <span className="text-xs text-[var(--text-tertiary)]">
          {index.symbol}
        </span>
      </div>

      <div className="mt-3">
        <p className="text-2xl font-bold font-data text-[var(--text-primary)]">
          {isVix ? price.toFixed(2) : formatCurrency(price)}
        </p>
        <div className="mt-1 flex items-center gap-2">
          <span className={cn("text-sm font-medium font-data", colorClass)}>
            {isPositive ? "+" : ""}
            {change.toFixed(2)}
          </span>
          <span className={cn("text-sm font-data", colorClass)}>
            {formatPercent(changePct)}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

export default function MarketOverview({ indices, vix }: MarketOverviewProps) {
  if (indices.length === 0 && !vix) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-6 text-center">
        <Activity className="mx-auto mb-2 h-6 w-6 text-[var(--text-tertiary)]" />
        <p className="text-sm text-[var(--text-secondary)]">
          Market data unavailable
        </p>
        <p className="mt-1 text-xs text-[var(--text-tertiary)]">
          Data will appear when the market is open.
        </p>
      </div>
    );
  }

  // Build display indices: always show S&P 500, NASDAQ, VIX
  const displayIndices: MarketIndex[] =
    indices.length > 0
      ? indices
      : [
          {
            symbol: "SPY",
            name: "S&P 500",
            price: 0,
            change: 0,
            change_percent: 0,
          },
          {
            symbol: "QQQ",
            name: "NASDAQ",
            price: 0,
            change: 0,
            change_percent: 0,
          },
          {
            symbol: "VIX",
            name: "VIX",
            price: vix,
            change: 0,
            change_percent: 0,
          },
        ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {displayIndices.slice(0, 3).map((index) => (
        <IndexCard key={index.symbol} index={index} />
      ))}
    </div>
  );
}
