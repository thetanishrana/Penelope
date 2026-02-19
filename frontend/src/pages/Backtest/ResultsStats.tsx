import {
  TrendingUp,
  TrendingDown,
  Percent,
  Activity,
  ShieldCheck,
  Target,
  Hash,
  Calculator,
  Scale,
  Clock,
  RefreshCw,
  Eye,
} from "lucide-react";
import { motion } from "framer-motion";
import { cn, formatNumber } from "@/lib/utils";
import { StatCard, ConfidenceGauge } from "@/components/ui";
import { staggerContainer, staggerItem } from "@/components/motion";
import type { BacktestRun } from "@/types";

interface ResultsStatsProps {
  run: BacktestRun;
}

function getColor(
  val: number | null,
  green: number,
  amber: number,
  invert = false,
): { bg: string; text: string } {
  if (val == null) return { bg: "bg-[var(--bg-tertiary)]", text: "text-[var(--text-secondary)]" };
  const v = invert ? -val : val;
  const g = invert ? -green : green;
  const a = invert ? -amber : amber;

  if (invert) {
    return { bg: "bg-rose-500/10", text: "text-rose-500" };
  }
  if (v >= g) return { bg: "bg-emerald-500/10", text: "text-emerald-500" };
  if (v >= a) return { bg: "bg-amber-500/10", text: "text-amber-500" };
  return { bg: "bg-rose-500/10", text: "text-rose-500" };
}

export default function ResultsStats({ run }: ResultsStatsProps) {
  const winRateColor = getColor(run.win_rate, 55, 45);
  const pfColor = getColor(run.profit_factor, 1.5, 1.0);
  const sharpeColor = getColor(run.sharpe_ratio, 1.5, 1.0);
  const sortinoColor = getColor(run.sortino_ratio, 2.0, 1.0);
  const cagrColor = getColor(run.cagr, 15, 5);
  const expectColor = getColor(run.expectancy_r, 0.01, -999);
  const payoffColor = getColor(run.payoff_ratio, 1.5, 1.0);
  const recoveryColor = getColor(run.recovery_factor, 3, 1);

  const primaryStats: { label: string; value: string; icon: React.ReactNode; bg: string; text: string; gauge?: boolean }[] = [
    {
      label: "Win Rate",
      value: run.win_rate != null ? `${formatNumber(run.win_rate)}%` : "--",
      icon: <Target className="h-4 w-4" />,
      ...winRateColor,
      gauge: true,
    },
    {
      label: "Profit Factor",
      value: run.profit_factor != null ? formatNumber(run.profit_factor) : "--",
      icon: <TrendingUp className="h-4 w-4" />,
      ...pfColor,
    },
    {
      label: "Sharpe",
      value: run.sharpe_ratio != null ? formatNumber(run.sharpe_ratio) : "--",
      icon: <Activity className="h-4 w-4" />,
      ...sharpeColor,
    },
    {
      label: "Sortino",
      value: run.sortino_ratio != null ? formatNumber(run.sortino_ratio) : "--",
      icon: <ShieldCheck className="h-4 w-4" />,
      ...sortinoColor,
    },
    {
      label: "Max Drawdown",
      value: run.max_drawdown_pct != null ? `-${formatNumber(run.max_drawdown_pct)}%` : "--",
      icon: <TrendingDown className="h-4 w-4" />,
      bg: "bg-rose-500/10",
      text: "text-rose-500",
    },
    {
      label: "CAGR",
      value: run.cagr != null ? `${run.cagr >= 0 ? "+" : ""}${formatNumber(run.cagr)}%` : "--",
      icon: <Percent className="h-4 w-4" />,
      ...cagrColor,
    },
  ];

  const secondaryStats = [
    {
      label: "Trades",
      value: run.total_trades != null ? `${run.total_trades}` : "--",
      icon: <Hash className="h-4 w-4" />,
      bg: "bg-[var(--bg-tertiary)]",
      text: "text-[var(--text-primary)]",
    },
    {
      label: "Expectancy",
      value: run.expectancy_r != null ? `${formatNumber(run.expectancy_r)}R` : "--",
      icon: <Calculator className="h-4 w-4" />,
      ...expectColor,
    },
    {
      label: "Payoff",
      value: run.payoff_ratio != null ? `${formatNumber(run.payoff_ratio)}:1` : "--",
      icon: <Scale className="h-4 w-4" />,
      ...payoffColor,
    },
    {
      label: "Avg Hold",
      value:
        run.avg_hold_winners != null
          ? `${formatNumber(
              ((run.avg_hold_winners ?? 0) * (run.win_count ?? 0) +
                (run.avg_hold_losers ?? 0) * (run.loss_count ?? 0)) /
                Math.max(run.total_trades ?? 1, 1),
            )}d`
          : "--",
      icon: <Clock className="h-4 w-4" />,
      bg: "bg-[var(--bg-tertiary)]",
      text: "text-[var(--text-primary)]",
    },
    {
      label: "Recovery",
      value: run.recovery_factor != null ? `${formatNumber(run.recovery_factor)}x` : "--",
      icon: <RefreshCw className="h-4 w-4" />,
      ...recoveryColor,
    },
    {
      label: "Exposure",
      value: run.exposure_pct != null ? `${formatNumber(run.exposure_pct)}%` : "--",
      icon: <Eye className="h-4 w-4" />,
      bg: "bg-[var(--bg-tertiary)]",
      text: "text-[var(--text-primary)]",
    },
  ];

  return (
    <div className="space-y-3">
      {/* Primary row */}
      <motion.div
        variants={staggerContainer}
        initial="initial"
        animate="animate"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6"
      >
        {primaryStats.map((stat) => (
          <motion.div
            key={stat.label}
            variants={staggerItem}
            whileHover={{ y: -2 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4"
          >
            {stat.gauge ? (
              <>
                <div className="mb-2 flex items-center gap-2">
                  <ConfidenceGauge score={run.win_rate ?? 0} size={48} />
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{stat.label}</p>
                <p className={cn("font-data text-xl font-bold", stat.text)}>
                  {stat.value}
                </p>
              </>
            ) : (
              <StatCard
                label={stat.label}
                value={stat.value}
                icon={stat.icon}
                iconBg={stat.bg}
                iconColor={stat.text}
                valueColor={stat.text}
              />
            )}
          </motion.div>
        ))}
      </motion.div>

      {/* Secondary row */}
      <motion.div
        variants={staggerContainer}
        initial="initial"
        animate="animate"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6"
      >
        {secondaryStats.map((stat) => (
          <motion.div
            key={stat.label}
            variants={staggerItem}
            whileHover={{ y: -2 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-3"
          >
            <div className="flex items-center gap-2">
              <div className={cn("flex h-7 w-7 items-center justify-center rounded-md", stat.bg)}>
                <span className={stat.text}>{stat.icon}</span>
              </div>
              <div>
                <p className="text-[10px] leading-tight text-[var(--text-tertiary)]">{stat.label}</p>
                <p className={cn("font-data text-sm font-semibold", stat.text)}>
                  {stat.value}
                </p>
              </div>
            </div>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
