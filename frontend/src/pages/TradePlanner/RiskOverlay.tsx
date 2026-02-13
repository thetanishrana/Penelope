import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, X, ShieldAlert } from "lucide-react";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import { useRiskSummary } from "@/api/endpoints";
import { useTradeFormStore } from "@/stores/tradeFormStore";

export default function RiskOverlay() {
  const { data: riskSummary, isLoading } = useRiskSummary();
  const { riskAmount, entryPrice, shares, accountSize, riskPercent } =
    useTradeFormStore();
  const [dismissedWarnings, setDismissedWarnings] = useState<Set<string>>(
    new Set(),
  );

  function dismiss(key: string) {
    setDismissedWarnings((prev) => new Set(prev).add(key));
  }

  if (isLoading) return null;

  // Build warnings list
  const warnings: {
    key: string;
    level: "critical" | "warning";
    message: string;
  }[] = [];

  const capitalDeployed = shares * entryPrice;
  const capitalPercent =
    accountSize > 0 ? (capitalDeployed / accountSize) * 100 : 0;

  // Check if position size exceeds risk budget
  if (riskSummary && riskAmount > 0) {
    const newTotalRisk =
      riskSummary.total_risk + riskAmount;
    const maxBudget = accountSize * 0.06; // 6% max portfolio risk

    if (newTotalRisk > maxBudget) {
      warnings.push({
        key: "risk_budget_exceeded",
        level: "critical",
        message: `This trade would put your total portfolio risk at ${formatCurrency(newTotalRisk)} (${formatPercent((newTotalRisk / accountSize) * 100)}), exceeding the 6% maximum.`,
      });
    } else if (newTotalRisk > maxBudget * 0.8) {
      warnings.push({
        key: "risk_budget_high",
        level: "warning",
        message: `Portfolio risk will be at ${formatPercent((newTotalRisk / accountSize) * 100)} of account, approaching the 6% limit.`,
      });
    }
  }

  // Check single trade risk
  if (riskPercent > 2) {
    warnings.push({
      key: "high_risk_per_trade",
      level: "warning",
      message: `Risk per trade is ${riskPercent.toFixed(1)}%. Most professionals risk 1-2% per trade.`,
    });
  }
  if (riskPercent > 3) {
    warnings.push({
      key: "very_high_risk",
      level: "critical",
      message: `Risk per trade of ${riskPercent.toFixed(1)}% is extremely high. Consider reducing position size.`,
    });
  }

  // Capital concentration
  if (capitalPercent > 25) {
    warnings.push({
      key: "capital_concentration",
      level: "warning",
      message: `This trade would deploy ${capitalPercent.toFixed(1)}% of your account in a single position.`,
    });
  }

  // Too many active positions
  if (riskSummary && riskSummary.active_count >= 5) {
    warnings.push({
      key: "many_positions",
      level: "warning",
      message: `You already have ${riskSummary.active_count} active positions. Consider managing existing trades before adding new ones.`,
    });
  }

  // Filter out dismissed
  const visibleWarnings = warnings.filter(
    (w) => !dismissedWarnings.has(w.key),
  );

  if (visibleWarnings.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="space-y-2"
    >
      <div className="flex items-center gap-1.5">
        <ShieldAlert className="h-4 w-4 text-[var(--text-secondary)]" />
        <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Risk Warnings
        </h4>
      </div>
      <AnimatePresence>
        {visibleWarnings.map((warning) => (
          <motion.div
            key={warning.key}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className={cn(
              "flex items-start gap-2 rounded-lg border p-3",
              warning.level === "critical"
                ? "border-rose-500/20 bg-rose-500/5"
                : "border-amber-500/20 bg-amber-500/5",
            )}
          >
            <AlertTriangle
              className={cn(
                "mt-0.5 h-4 w-4 shrink-0",
                warning.level === "critical"
                  ? "text-rose-500"
                  : "text-amber-500",
              )}
            />
            <p
              className={cn(
                "flex-1 text-xs",
                warning.level === "critical"
                  ? "text-rose-500"
                  : "text-amber-500",
              )}
            >
              {warning.message}
            </p>
            <button
              onClick={() => dismiss(warning.key)}
              className="shrink-0 rounded p-0.5 text-[var(--text-tertiary)] hover:bg-[var(--bg-tertiary)]"
            >
              <X className="h-3 w-3" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  );
}
