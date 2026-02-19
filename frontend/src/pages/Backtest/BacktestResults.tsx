import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";
import { formatCurrency } from "@/lib/utils";
import { Badge, Button, LoadingSkeleton } from "@/components/ui";
import AnimatedPage from "@/components/layout/AnimatedPage";
import { staggerContainer, staggerItem } from "@/components/motion";
import { useBacktest } from "@/api/endpoints";
import { SETUP_TYPE_LABELS } from "@/lib/constants";
import { UNIVERSE_LABELS } from "./constants";
import type { BadgeVariant } from "@/components/ui/Badge";
import type { SetupType } from "@/types";
import ProgressBar from "./ProgressBar";
import ResultsStats from "./ResultsStats";
import EquityCurveChart from "./EquityCurveChart";
import DrawdownChart from "./DrawdownChart";
import SetupBreakdown from "./SetupBreakdown";
import MonthlyReturns from "./MonthlyReturns";
import TradeList from "./TradeList";
import AnalysisTab from "./AnalysisTab";
import ComparisonTab from "./ComparisonTab";

const STATUS_BADGE: Record<string, BadgeVariant> = {
  PENDING: "warning",
  RUNNING: "info",
  COMPLETED: "success",
  FAILED: "danger",
};

const RESULT_TABS = [
  { key: "overview", label: "Overview" },
  { key: "trades", label: "Trades" },
  { key: "analysis", label: "Analysis" },
  { key: "comparison", label: "Comparison" },
] as const;

type ResultTabKey = (typeof RESULT_TABS)[number]["key"];

interface BacktestResultsProps {
  runId: number;
  onBack: () => void;
}

export default function BacktestResults({
  runId,
  onBack,
}: BacktestResultsProps) {
  const { data: run, isLoading } = useBacktest(runId);
  const [activeTab, setActiveTab] = useState<ResultTabKey>("overview");

  if (isLoading || !run) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 animate-pulse rounded-md bg-[var(--bg-tertiary)]" />
          <div>
            <div className="h-5 w-40 animate-pulse rounded bg-[var(--bg-tertiary)]" />
            <div className="mt-1 h-3 w-56 animate-pulse rounded bg-[var(--bg-tertiary)]" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <LoadingSkeleton key={i} variant="card" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <LoadingSkeleton variant="chart" />
          <LoadingSkeleton variant="card" />
        </div>
      </div>
    );
  }

  const isRunning = run.status === "PENDING" || run.status === "RUNNING";
  const setupLabels = run.setup_types
    .map((t: string) => SETUP_TYPE_LABELS[t as SetupType] || t)
    .join(", ");

  const dateCreated = new Date(run.created_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <AnimatedPage>
      <motion.div
        variants={staggerContainer}
        initial="initial"
        animate="animate"
        className="space-y-4"
      >
        {/* Sticky Header */}
        <motion.div variants={staggerItem}>
          <div className="sticky top-0 z-10 -mx-6 bg-[var(--bg-primary)] px-6 pb-4">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                icon={<ArrowLeft className="h-4 w-4" />}
                onClick={onBack}
              />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    Backtest #{run.id}
                  </h2>
                  <Badge variant={STATUS_BADGE[run.status] || "default"}>
                    {run.status}
                  </Badge>
                  <span className="text-xs text-[var(--text-tertiary)]">{dateCreated}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  [{setupLabels}] · {UNIVERSE_LABELS[run.stock_universe_mode] || "S&P 500"} · {run.start_date} to {run.end_date}
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Run parameters summary */}
        <motion.div variants={staggerItem}>
          <div className="flex flex-wrap gap-2">
            {[
              {
                label: "Universe",
                value:
                  run.stock_universe_mode === "watchlist"
                    ? `${run.watchlist_ids.length} watchlist${run.watchlist_ids.length !== 1 ? "s" : ""}`
                    : run.stock_universe_mode === "custom"
                      ? `${run.custom_tickers.length} ticker${run.custom_tickers.length !== 1 ? "s" : ""}`
                      : UNIVERSE_LABELS[run.stock_universe_mode] || "S&P 500",
              },
              { label: "Capital", value: formatCurrency(run.initial_capital) },
              { label: "Risk", value: `${run.risk_per_trade_pct}%/trade` },
              { label: "Max Positions", value: `${run.max_concurrent_positions}` },
              { label: "Stop", value: run.stop_method.replace(/_/g, " ") },
              { label: "Slippage", value: `${run.slippage_pct}%` },
              { label: "Benchmark", value: run.benchmark_ticker || "SPY" },
            ].map((p) => (
              <span
                key={p.label}
                className="rounded-md bg-[var(--bg-tertiary)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
              >
                <span className="font-medium text-[var(--text-primary)]">
                  {p.label}:
                </span>{" "}
                <span className="font-data">{p.value}</span>
              </span>
            ))}
          </div>
        </motion.div>

        {/* Progress or Error */}
        {isRunning && (
          <motion.div variants={staggerItem}>
            <ProgressBar
              progress={run.progress_pct}
              status={run.status}
              setupTypes={run.setup_types}
              stockUniverseMode={run.stock_universe_mode}
            />
          </motion.div>
        )}

        {run.status === "FAILED" && (
          <motion.div variants={staggerItem}>
            <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-4">
              <p className="text-sm font-medium text-rose-500">
                Backtest failed
              </p>
              {run.error_message && (
                <pre className="mt-2 overflow-x-auto text-xs text-rose-400">
                  {run.error_message}
                </pre>
              )}
            </div>
          </motion.div>
        )}

        {/* Results */}
        {run.status === "COMPLETED" && (
          <>
            {/* Stat cards */}
            <motion.div variants={staggerItem}>
              <ResultsStats run={run} />
            </motion.div>

            {/* Tab navigation */}
            <motion.div variants={staggerItem}>
              <div className="flex gap-1 rounded-lg bg-[var(--bg-secondary)] p-1">
                {RESULT_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
                      activeTab === tab.key
                        ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </motion.div>

            {/* Tab content */}
            <motion.div variants={staggerItem}>
              {activeTab === "overview" && (
                <div className="space-y-4">
                  <div className="grid gap-4 lg:grid-cols-2">
                    <EquityCurveChart
                      data={run.equity_curve}
                      benchmarkData={run.benchmark_curve}
                      initialCapital={run.initial_capital}
                      benchmarkTicker={run.benchmark_ticker}
                    />
                    <DrawdownChart data={run.drawdown_series} />
                  </div>

                  <SetupBreakdown data={run.performance_by_setup} />

                  <MonthlyReturns
                    data={run.monthly_returns}
                    yearlyReturns={run.yearly_returns}
                  />
                </div>
              )}

              {activeTab === "trades" && <TradeList runId={run.id} />}

              {activeTab === "analysis" && <AnalysisTab run={run} />}

              {activeTab === "comparison" && <ComparisonTab run={run} />}
            </motion.div>
          </>
        )}
      </motion.div>
    </AnimatedPage>
  );
}
