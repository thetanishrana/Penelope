import { useState, useCallback, useMemo } from "react";
import { FlaskConical } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { PageHeader, Tabs, LoadingSkeleton } from "@/components/ui";
import { staggerContainer, staggerItem } from "@/components/motion";
import { useBacktests, useCreateBacktest } from "@/api/endpoints";
import BacktestForm from "./BacktestForm";
import type { BacktestFormState } from "./BacktestForm";
import BacktestRunList from "./BacktestRunList";
import BacktestResults from "./BacktestResults";
import type { Tab } from "@/components/ui/Tabs";
import type { SetupType, BacktestRunCreate } from "@/types";

interface BacktestPageProps {
  initialSetupType?: string;
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function getDefaultDates() {
  const end = new Date();
  const start = new Date();
  start.setMonth(start.getMonth() - 6);
  return { start_date: formatDate(start), end_date: formatDate(end) };
}

function getDefaultState(initialSetupType?: string): BacktestFormState {
  const dates = getDefaultDates();
  return {
    // Basic
    setupTypes: initialSetupType
      ? ([initialSetupType] as SetupType[])
      : ["BREAKOUT", "PULLBACK_MA"],
    stockUniverseMode: "sp500",
    watchlistIds: [],
    customTickers: [],
    startDate: dates.start_date,
    endDate: dates.end_date,
    minPrice: 10,
    minAvgVolume: 500000,
    initialCapital: 100000,
    riskPerTrade: 1.0,
    maxConcurrentPositions: 10,
    stopMethod: "pattern_based",
    slippagePct: 0.1,
    benchmarkTicker: "SPY",
    // Advanced: entry
    minConfidence: 50,
    minRiskReward: 1.5,
    maxHoldingDays: 10,
    entryTiming: "next_open",
    maxEntryGapPct: 3.0,
    positionSizingMethod: "percent_risk",
    fixedDollarAmount: null,
    fixedSharesAmount: null,
    // Advanced: exit
    atrStopMultiplier: 2.0,
    atrStopPeriod: 14,
    fixedStopPct: 5.0,
    trailingStopMethod: "none",
    trailingAtrMultiplier: 2.5,
    trailingPct: 5.0,
    scaleOutEnabled: false,
    scaleOutPctAt1r: 50,
    // Advanced: costs
    commissionModel: "none",
    commissionValue: 0,
    gapSlippageEnabled: true,
    // Advanced: validation
    walkForwardEnabled: false,
    wfInSampleMonths: 12,
    wfOutOfSampleMonths: 3,
    monteCarloEnabled: false,
    monteCarloSimulations: 1000,
  };
}

export default function BacktestPage({ initialSetupType }: BacktestPageProps) {
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [runFilter, setRunFilter] = useState("all");
  const [formState, setFormState] = useState<BacktestFormState>(() =>
    getDefaultState(initialSetupType),
  );

  const { data, isLoading } = useBacktests();
  const createMutation = useCreateBacktest();

  const runs = data?.results ?? [];

  const runTabs: Tab[] = useMemo(() => {
    const completed = runs.filter((r) => r.status === "COMPLETED").length;
    const running = runs.filter(
      (r) => r.status === "RUNNING" || r.status === "PENDING",
    ).length;
    const failed = runs.filter((r) => r.status === "FAILED").length;

    return [
      { value: "all", label: "All", count: runs.length },
      { value: "completed", label: "Completed", count: completed },
      { value: "running", label: "Running", count: running },
      { value: "failed", label: "Failed", count: failed },
    ];
  }, [runs]);

  const handleFormChange = useCallback(
    (updates: Partial<BacktestFormState>) => {
      setFormState((prev) => ({ ...prev, ...updates }));
    },
    [],
  );

  const isUniverseInvalid =
    (formState.stockUniverseMode === "watchlist" &&
      formState.watchlistIds.length === 0) ||
    (formState.stockUniverseMode === "custom" &&
      formState.customTickers.length === 0);

  const isValid = formState.setupTypes.length > 0 && !isUniverseInvalid;

  function handleSubmit() {
    if (!isValid) return;

    const payload: BacktestRunCreate = {
      // Strategy
      setup_types: formState.setupTypes,
      // Universe
      stock_universe_mode: formState.stockUniverseMode,
      watchlist_ids:
        formState.stockUniverseMode === "watchlist"
          ? formState.watchlistIds
          : [],
      custom_tickers:
        formState.stockUniverseMode === "custom"
          ? formState.customTickers
          : [],
      start_date: formState.startDate,
      end_date: formState.endDate,
      min_price: formState.minPrice,
      min_avg_volume: formState.minAvgVolume,
      // Risk & execution
      initial_capital: formState.initialCapital,
      risk_per_trade_pct: formState.riskPerTrade,
      max_concurrent_positions: formState.maxConcurrentPositions,
      stop_method: formState.stopMethod,
      slippage_pct: formState.slippagePct,
      benchmark_ticker: formState.benchmarkTicker,
      // Advanced: entry
      min_confidence: formState.minConfidence,
      min_risk_reward: formState.minRiskReward,
      max_holding_days: formState.maxHoldingDays,
      entry_timing: formState.entryTiming,
      max_entry_gap_pct: formState.maxEntryGapPct,
      position_sizing_method: formState.positionSizingMethod,
      fixed_dollar_amount: formState.fixedDollarAmount,
      fixed_shares_amount: formState.fixedSharesAmount,
      // Advanced: exit
      atr_stop_multiplier: formState.atrStopMultiplier,
      atr_stop_period: formState.atrStopPeriod,
      fixed_stop_pct: formState.fixedStopPct,
      trailing_stop_method: formState.trailingStopMethod,
      trailing_atr_multiplier: formState.trailingAtrMultiplier,
      trailing_pct: formState.trailingPct,
      scale_out_enabled: formState.scaleOutEnabled,
      scale_out_pct_at_1r: formState.scaleOutPctAt1r,
      // Advanced: costs
      commission_model: formState.commissionModel,
      commission_value: formState.commissionValue,
      gap_slippage_enabled: formState.gapSlippageEnabled,
      // Advanced: validation
      walk_forward_enabled: formState.walkForwardEnabled,
      wf_in_sample_months: formState.wfInSampleMonths,
      wf_out_of_sample_months: formState.wfOutOfSampleMonths,
      monte_carlo_enabled: formState.monteCarloEnabled,
      monte_carlo_simulations: formState.monteCarloSimulations,
    };

    createMutation.mutate(payload, {
      onSuccess: (run) => setSelectedRunId(run.id),
    });
  }

  function handleReset() {
    setFormState(getDefaultState());
  }

  return (
    <AnimatePresence mode="wait">
      {selectedRunId ? (
        <motion.div
          key="results"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          <BacktestResults
            runId={selectedRunId}
            onBack={() => setSelectedRunId(null)}
          />
        </motion.div>
      ) : (
        <motion.div
          key="form"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          <motion.div
            variants={staggerContainer}
            initial="initial"
            animate="animate"
            className="space-y-4"
          >
            {/* Sticky Page Header */}
            <motion.div variants={staggerItem}>
              <div className="sticky top-0 z-10 -mx-6 bg-[var(--bg-primary)] px-6 pb-4">
                <PageHeader
                  icon={<FlaskConical className="h-8 w-8" />}
                  title="Backtest"
                  subtitle="Test your strategies against historical data"
                />
              </div>
            </motion.div>

            {/* Accordion Form */}
            <motion.div variants={staggerItem}>
              {isLoading ? (
                <div className="grid gap-4 lg:grid-cols-3">
                  <LoadingSkeleton variant="card" />
                  <LoadingSkeleton variant="card" />
                  <LoadingSkeleton variant="card" />
                </div>
              ) : (
                <BacktestForm
                  state={formState}
                  onChange={handleFormChange}
                  onSubmit={handleSubmit}
                  onReset={handleReset}
                  isSubmitting={createMutation.isPending}
                  isValid={isValid}
                />
              )}
            </motion.div>

            {/* Run History */}
            <motion.div variants={staggerItem}>
              <div className="space-y-3">
                <div className="flex items-center gap-4">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Run History
                  </h3>
                  <Tabs tabs={runTabs} value={runFilter} onChange={setRunFilter} />
                </div>
                {isLoading ? (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    <LoadingSkeleton variant="card" />
                    <LoadingSkeleton variant="card" />
                    <LoadingSkeleton variant="card" />
                  </div>
                ) : (
                  <BacktestRunList
                    runs={runs}
                    filter={runFilter}
                    onSelect={setSelectedRunId}
                  />
                )}
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
