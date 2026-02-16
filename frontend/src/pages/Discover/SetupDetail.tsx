import { useNavigate, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  X,
  ArrowRight,
  BarChart3,
  TrendingUp,
  Target,
  Award,
} from "lucide-react";
import { cn, formatCurrency, formatCompactNumber } from "@/lib/utils";
import { Button } from "@/components/ui";
import CandlestickChart from "@/components/charts/CandlestickChart";
import IndicatorPanel from "@/components/charts/IndicatorPanel";
import { useSetupChartData } from "@/api/endpoints";
import { extractEmaData, extractRsiData } from "@/lib/chartData";
import WatchlistPicker from "@/components/WatchlistPicker";
import { overlayVariants, drawerVariants } from "@/components/motion";
import { SETUP_TYPE_LABELS, SETUP_TYPE_COLORS } from "@/lib/constants";
import type { Setup } from "@/types";

interface SetupDetailProps {
  setup: Setup;
  onClose: () => void;
}

function ScoreBar({
  label,
  value,
  max = 100,
  icon: Icon,
}: {
  label: string;
  value: number;
  max?: number;
  icon: typeof BarChart3;
}) {
  const percent = Math.min((value / max) * 100, 100);
  const color =
    percent >= 70 ? "bg-emerald-500" : percent >= 50 ? "bg-amber-500" : "bg-rose-500";

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Icon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          <span className="text-sm text-[var(--text-secondary)]">{label}</span>
        </div>
        <span className="text-sm font-semibold font-data text-[var(--text-primary)]">
          {typeof value === "number" ? value.toFixed(1) : value}
          {max === 100 ? "%" : ""}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
        <div
          className={cn("h-full rounded-full transition-all", color)}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export default function SetupDetail({ setup, onClose }: SetupDetailProps) {
  const navigate = useNavigate();
  const { data: chartData, isLoading: chartLoading } = useSetupChartData(
    setup.id,
  );
  const bars = (chartData ?? []).map((bar) => ({
    time: bar.time,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    volume: bar.volume,
  }));

  const emaData = extractEmaData(chartData);
  const rsiData = extractRsiData(chartData);

  function handlePlanTrade() {
    onClose();
    navigate({ to: "/trade-planner", search: { setup: String(setup.id) } });
  }

  // Extract feature details
  const featureEntries = Object.entries(setup.features ?? {});

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end">
      {/* Backdrop click to close */}
      <motion.div
        className="absolute inset-0 bg-black/50"
        variants={overlayVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        onClick={onClose}
      />

      {/* Drawer panel */}
      <motion.div
        className="relative z-10 flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-[var(--border-primary)] bg-[var(--bg-primary)] shadow-2xl"
        variants={drawerVariants}
        initial="initial"
        animate="animate"
        exit="exit"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border-primary)] bg-[var(--bg-primary)] px-6 py-4">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                <Link to="/stocks/$ticker" params={{ ticker: setup.stock.ticker }} className="hover:text-accent transition-colors">
                  {setup.stock.ticker}
                </Link>
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                {setup.stock.name}
              </p>
            </div>
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs font-medium",
                SETUP_TYPE_COLORS[setup.setup_type],
              )}
            >
              {SETUP_TYPE_LABELS[setup.setup_type]}
            </span>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-2 text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-4 px-6 py-4">
          {/* Full Candlestick Chart */}
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
            {chartLoading ? (
              <div className="flex h-[400px] items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              </div>
            ) : bars.length > 0 ? (
              <>
                <CandlestickChart
                  bars={bars}
                  height={300}
                  annotations={{
                    entry: setup.suggested_entry,
                    stop: setup.suggested_stop,
                    target: setup.suggested_target,
                  }}
                  indicators={{ ema9: true, ema20: true, ema50: true }}
                  emaData={emaData}
                />
                {rsiData.length > 0 && (
                  <IndicatorPanel type="rsi" data={rsiData} height={100} showTimeAxis />
                )}
              </>
            ) : (
              <div className="flex h-[400px] items-center justify-center text-sm text-[var(--text-secondary)]">
                Chart data unavailable
              </div>
            )}
          </div>

          {/* Setup Explanation */}
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Setup Explanation
            </h3>
            <p className="text-sm leading-relaxed text-[var(--text-primary)]">
              {setup.explanation}
            </p>
          </div>

          {/* Scores Grid */}
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Quality Scores
            </h3>
            <div className="space-y-4">
              <ScoreBar
                label="Confidence"
                value={setup.confidence_score}
                icon={BarChart3}
              />
              <ScoreBar
                label="Pattern Quality"
                value={setup.pattern_quality}
                icon={Award}
              />
              <ScoreBar
                label="Historical Win Rate"
                value={setup.historical_win_rate}
                icon={TrendingUp}
              />
              <ScoreBar
                label="R:R Ratio"
                value={setup.risk_reward_ratio}
                max={5}
                icon={Target}
              />
            </div>
          </div>

          {/* Price Levels */}
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-lg border border-cobalt/20 bg-cobalt/5 p-4 text-center">
              <p className="text-xs text-[var(--text-secondary)]">
                Suggested Entry
              </p>
              <p className="mt-1 text-lg font-bold font-data text-cobalt">
                {formatCurrency(setup.suggested_entry)}
              </p>
            </div>
            <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-4 text-center">
              <p className="text-xs text-[var(--text-secondary)]">Stop Loss</p>
              <p className="mt-1 text-lg font-bold font-data text-rose-500">
                {formatCurrency(setup.suggested_stop)}
              </p>
            </div>
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4 text-center">
              <p className="text-xs text-[var(--text-secondary)]">Target</p>
              <p className="mt-1 text-lg font-bold font-data text-emerald-500">
                {formatCurrency(setup.suggested_target)}
              </p>
            </div>
          </div>

          {/* Feature Details */}
          {featureEntries.length > 0 && (
            <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Feature Details
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {featureEntries.map(([key, value]) => (
                  <div
                    key={key}
                    className="rounded-lg bg-[var(--bg-tertiary)] px-3 py-2"
                  >
                    <p className="text-xs text-[var(--text-secondary)]">
                      {key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                    </p>
                    <p className="text-sm font-medium font-data text-[var(--text-primary)]">
                      {typeof value === "boolean"
                        ? value
                          ? "Yes"
                          : "No"
                        : typeof value === "number"
                          ? value.toFixed(2)
                          : String(value)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Stock Info */}
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Stock Information
            </h3>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-[var(--text-secondary)]">Sector</p>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {setup.stock.sector}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-secondary)]">Market Cap</p>
                <p className="text-sm font-medium font-data text-[var(--text-primary)]">
                  {formatCompactNumber(setup.stock.market_cap)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-secondary)]">Exchange</p>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {setup.stock.exchange}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="sticky bottom-0 flex gap-3 border-t border-[var(--border-primary)] bg-[var(--bg-primary)] px-6 py-4">
          <WatchlistPicker stockId={setup.stock.id} buttonVariant="full" />
          <Button
            variant="primary"
            fullWidth
            iconRight={<ArrowRight className="h-4 w-4" />}
            onClick={handlePlanTrade}
          >
            Plan Trade
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
