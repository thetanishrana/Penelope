import { motion } from "framer-motion";
import { ShieldCheck, Activity, Layers, AlertTriangle } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { AnimatedNumber } from "@/components/ui";
import { useRiskSummary } from "@/api/endpoints";
import { useAuthStore } from "@/stores/authStore";

export default function RiskSummary() {
  const { data: risk, isLoading } = useRiskSummary();
  const { user } = useAuthStore();

  if (isLoading) {
    return (
      <div className="animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-3">
        <div className="flex gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex-1">
              <div className="mb-2 h-4 w-20 rounded bg-[var(--bg-tertiary)]" />
              <div className="h-6 w-16 rounded bg-[var(--bg-tertiary)]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!risk) return null;

  const accountSize = user?.account_size ?? 25000;
  const riskPercent = risk.total_risk_percent;

  // Heat gauge: percentage of max risk used (6% threshold)
  const maxRiskBudget = accountSize * 0.06;
  const heatPercent =
    maxRiskBudget > 0
      ? Math.min((risk.total_risk / maxRiskBudget) * 100, 100)
      : 0;
  const remainingRiskBudget = Math.max(maxRiskBudget - risk.total_risk, 0);

  const heatColor =
    heatPercent >= 80
      ? "bg-rose-500"
      : heatPercent >= 50
        ? "bg-amber-500"
        : "bg-emerald-500";

  const heatTextColor =
    heatPercent >= 80
      ? "text-rose-500"
      : heatPercent >= 50
        ? "text-amber-500"
        : "text-emerald-500";

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3">
        {/* Capital at Risk */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-500/10">
            <AlertTriangle className="h-5 w-5 text-rose-500" />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">
              Capital at Risk
            </p>
            <p className="font-data text-lg font-bold text-[var(--text-primary)]">
              <AnimatedNumber value={risk.total_risk} format={(n) => formatCurrency(n)} />
              <span className="ml-1 text-sm font-normal text-[var(--text-secondary)]">
                (<AnimatedNumber value={Number(riskPercent)} format={(n) => `${n.toFixed(1)}%`} />)
              </span>
            </p>
          </div>
        </div>

        {/* Active Positions */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cobalt/10">
            <Layers className="h-5 w-5 text-cobalt" />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">
              Active Positions
            </p>
            <p className="font-data text-lg font-bold text-[var(--text-primary)]">
              <AnimatedNumber value={risk.total_active_positions} format={(n) => String(Math.round(n))} />
            </p>
          </div>
        </div>

        {/* Risk Budget Remaining */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10">
            <ShieldCheck className="h-5 w-5 text-emerald-500" />
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">
              Risk Budget Left
            </p>
            <p className="font-data text-lg font-bold text-[var(--text-primary)]">
              <AnimatedNumber value={remainingRiskBudget} format={(n) => formatCurrency(n)} />
            </p>
          </div>
        </div>

        {/* Portfolio Heat Gauge */}
        <div className="flex flex-1 items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10">
            <Activity className="h-5 w-5 text-amber-500" />
          </div>
          <div className="flex-1">
            <div className="mb-1 flex items-center justify-between">
              <p className="text-xs text-[var(--text-secondary)]">
                Portfolio Heat
              </p>
              <AnimatedNumber
                value={heatPercent}
                format={(n) => `${n.toFixed(0)}%`}
                className={cn("font-data text-xs font-semibold", heatTextColor)}
              />
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
              <motion.div
                className={cn("h-full rounded-full", heatColor)}
                initial={{ width: 0 }}
                animate={{ width: `${heatPercent}%` }}
                transition={{ duration: 0.8, ease: "easeOut" }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
