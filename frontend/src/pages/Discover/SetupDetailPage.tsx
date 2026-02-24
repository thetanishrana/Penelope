import { Link, useNavigate } from "@tanstack/react-router";

import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  TrendingUp,
  Target,
  Award,
  RefreshCw,
} from "lucide-react";
import { cn, formatCurrency, formatCompactNumber } from "@/lib/utils";
import { Button } from "@/components/ui";
import CandlestickChart from "@/components/charts/CandlestickChart";
import IndicatorPanel from "@/components/charts/IndicatorPanel";
import { useSetup, useSetupChartData } from "@/api/endpoints";
import { extractEmaData, extractRsiData } from "@/lib/chartData";
import WatchlistPicker from "@/components/WatchlistPicker";

import { SETUP_TYPE_LABELS, SETUP_TYPE_COLORS } from "@/lib/constants";
import { Route } from "@/routes/_authenticated/discover/$setupId";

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

export default function SetupDetailPage() {
  const { setupId } = Route.useParams();
  const navigate = useNavigate();
  const id = Number(setupId);

  const { data: setup, isLoading, error, refetch } = useSetup(id);
  const { data: chartData, isLoading: chartLoading } = useSetupChartData(id);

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
    navigate({ to: "/trade-planner", search: { setup: String(id) } });
  }

  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      </div>
    );
  }

  if (error || !setup) {
    return (
      <div className="space-y-4">
        <Link
          to="/discover"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Discover
        </Link>
        <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-8 text-center">
          <p className="font-medium text-rose-500">Setup not found</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            This setup may have been removed or doesn't exist.
          </p>
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => refetch()}
            className="mt-3"
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const featureEntries = Object.entries(setup.features ?? {});

  // Compute risk/reward numbers
  const riskPerShare = Math.abs(setup.suggested_entry - setup.suggested_stop);
  const rewardPerShare = Math.abs(setup.suggested_target - setup.suggested_entry);
  const riskPercent = setup.suggested_entry > 0
    ? (riskPerShare / setup.suggested_entry) * 100
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Link
            to="/discover"
            className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Discover
          </Link>
          <div className="h-6 w-px bg-[var(--border-primary)]" />
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">
              <Link
                to="/stocks/$ticker"
                params={{ ticker: setup.stock.ticker }}
                className="hover:text-accent transition-colors"
              >
                {setup.stock.ticker}
              </Link>
            </h1>
            <span className="text-sm text-[var(--text-secondary)]">
              {setup.stock.name}
            </span>
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs font-medium",
                SETUP_TYPE_COLORS[setup.setup_type],
              )}
            >
              {SETUP_TYPE_LABELS[setup.setup_type]}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <WatchlistPicker stockId={setup.stock.id} buttonVariant="full" />
          <Button
            variant="primary"
            iconRight={<ArrowRight className="h-4 w-4" />}
            onClick={handlePlanTrade}
          >
            Plan Trade
          </Button>
        </div>
      </div>

      {/* Two-column layout: Chart + Sidebar */}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* Left: Chart */}
        <div className="space-y-4">
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
            {chartLoading ? (
              <div className="flex h-[500px] items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              </div>
            ) : bars.length > 0 ? (
              <>
                <CandlestickChart
                  bars={bars}
                  height={500}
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
              <div className="flex h-[500px] items-center justify-center text-sm text-[var(--text-secondary)]">
                Chart data unavailable
              </div>
            )}
          </div>
        </div>

        {/* Right: Sidebar */}
        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          {/* Price Levels */}
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Price Levels
            </h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border border-cobalt/20 bg-cobalt/5 px-4 py-3">
                <span className="text-sm text-[var(--text-secondary)]">Suggested Entry</span>
                <span className="text-lg font-bold font-data text-cobalt">
                  {formatCurrency(setup.suggested_entry)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-rose-500/20 bg-rose-500/5 px-4 py-3">
                <span className="text-sm text-[var(--text-secondary)]">Stop Loss</span>
                <span className="text-lg font-bold font-data text-rose-500">
                  {formatCurrency(setup.suggested_stop)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-4 py-3">
                <span className="text-sm text-[var(--text-secondary)]">Target</span>
                <span className="text-lg font-bold font-data text-emerald-500">
                  {formatCurrency(setup.suggested_target)}
                </span>
              </div>
            </div>

            {/* Risk/Reward Summary */}
            <div className="mt-4 grid grid-cols-3 gap-3 rounded-lg bg-[var(--bg-tertiary)] p-3">
              <div className="text-center">
                <p className="text-xs text-[var(--text-secondary)]">Risk</p>
                <p className="text-sm font-semibold font-data text-rose-500">
                  {formatCurrency(riskPerShare)} ({riskPercent.toFixed(1)}%)
                </p>
              </div>
              <div className="text-center">
                <p className="text-xs text-[var(--text-secondary)]">Reward</p>
                <p className="text-sm font-semibold font-data text-emerald-500">
                  {formatCurrency(rewardPerShare)}
                </p>
              </div>
              <div className="text-center">
                <p className="text-xs text-[var(--text-secondary)]">R:R</p>
                <p className={cn(
                  "text-sm font-bold font-data",
                  setup.risk_reward_ratio >= 2
                    ? "text-emerald-500"
                    : setup.risk_reward_ratio >= 1
                      ? "text-amber-500"
                      : "text-rose-500",
                )}>
                  {setup.risk_reward_ratio.toFixed(1)}:1
                </p>
              </div>
            </div>
          </div>

          {/* Quality Scores */}
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Quality Scores
            </h3>
            <div className="space-y-4">
              <ScoreBar label="Confidence" value={setup.confidence_score} icon={BarChart3} />
              <ScoreBar label="Pattern Quality" value={setup.pattern_quality} icon={Award} />
              <ScoreBar label="Historical Win Rate" value={setup.historical_win_rate} icon={TrendingUp} />
              <ScoreBar label="R:R Ratio" value={setup.risk_reward_ratio} max={5} icon={Target} />
            </div>
          </div>
        </div>
      </div>

      {/* Setup Explanation — full width */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Setup Explanation
        </h3>
        <p className="text-sm leading-relaxed text-[var(--text-primary)]">
          {setup.explanation}
        </p>
      </div>

      {/* Feature Details + Stock Info — two columns on desktop */}
      <div className="grid gap-6 lg:grid-cols-2">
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

        {/* Stock Information */}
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
    </div>
  );
}
