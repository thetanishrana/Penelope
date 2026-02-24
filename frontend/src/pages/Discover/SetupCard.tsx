import { m } from "framer-motion";
import { useNavigate, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { ConfidenceGauge, Button, InfoTip } from "@/components/ui";
import MiniChart from "@/components/charts/MiniChart";
import { useSetupChartData } from "@/api/endpoints";
import { useInView } from "@/hooks/useInView";
import WatchlistPicker from "@/components/WatchlistPicker";
import { SETUP_TYPE_LABELS, SETUP_TYPE_COLORS } from "@/lib/constants";
import type { Setup } from "@/types";

interface SetupCardProps {
  setup: Setup;
}

function SetupMiniChart({ setupId, setup }: { setupId: number; setup: Setup }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const { data: chartData } = useSetupChartData(setupId, { enabled: inView });

  if (!inView || !chartData) {
    return (
      <div ref={ref} className="flex h-[130px] w-full items-center justify-center rounded bg-[var(--bg-tertiary)]">
        {inView && chartData === undefined ? null : (
          <div className="h-4 w-24 animate-pulse rounded bg-[var(--bg-tertiary)]" />
        )}
      </div>
    );
  }

  if (chartData.length === 0) {
    return (
      <div className="flex h-[130px] w-full items-center justify-center rounded bg-[var(--bg-tertiary)]">
        <span className="text-xs text-[var(--text-tertiary)]">No chart data</span>
      </div>
    );
  }

  const bars = chartData.slice(-30).map((bar) => ({
    time: bar.time,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
  }));

  return (
    <MiniChart
      bars={bars}
      entry={setup.suggested_entry}
      stop={setup.suggested_stop}
      target={setup.suggested_target}
      height={130}
    />
  );
}

export default function SetupCard({ setup }: SetupCardProps) {
  const navigate = useNavigate();
  function handlePlanTrade(e: React.MouseEvent) {
    e.stopPropagation();
    navigate({ to: "/trade-planner", search: { setup: String(setup.id) } });
  }

  return (
    <m.div
      onClick={() => navigate({ to: "/discover/$setupId", params: { setupId: String(setup.id) } })}
      whileHover={{ y: -2 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
      className="group cursor-pointer rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5 transition-colors hover:border-accent/30 hover:border-[var(--border-secondary)]"
    >
      {/* Header */}
      <div className="mb-3 flex items-start justify-between">
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-[var(--text-primary)]">
            <Link
              to="/stocks/$ticker" params={{ ticker: setup.stock.ticker }}
              onClick={(e) => e.stopPropagation()}
              className="hover:text-accent transition-colors"
            >
              {setup.stock.ticker}
            </Link>
          </h3>
          <p className="truncate text-xs text-[var(--text-secondary)]">
            {setup.stock.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <WatchlistPicker stockId={setup.stock.id} buttonVariant="icon" />
          <span
            className={cn(
              "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
              SETUP_TYPE_COLORS[setup.setup_type],
            )}
          >
            {SETUP_TYPE_LABELS[setup.setup_type]}
          </span>
        </div>
      </div>

      {/* Confidence + R:R */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <ConfidenceGauge score={setup.confidence_score} size={56} />
          <InfoTip term="confidence_score" side="right" />
        </div>
        <div className="text-right">
          <span className="flex items-center justify-end gap-1 text-xs text-[var(--text-secondary)]">
            R:R Ratio <InfoTip term="rr_ratio" />
          </span>
          <p
            className={cn(
              "text-xl font-bold font-data",
              setup.risk_reward_ratio >= 2
                ? "text-emerald-500"
                : setup.risk_reward_ratio >= 1
                  ? "text-amber-500"
                  : "text-rose-500",
            )}
          >
            {setup.risk_reward_ratio.toFixed(1)}:1
          </p>
        </div>
      </div>

      {/* Mini Chart */}
      <div className="mb-3">
        <SetupMiniChart setupId={setup.id} setup={setup} />
      </div>

      {/* Price Levels */}
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-cobalt/5 p-2">
          <p className="text-xs text-[var(--text-secondary)]">Entry</p>
          <p className="text-sm font-semibold font-data text-cobalt">
            {formatCurrency(setup.suggested_entry)}
          </p>
        </div>
        <div className="rounded-lg bg-rose-500/5 p-2">
          <p className="text-xs text-[var(--text-secondary)]">Stop</p>
          <p className="text-sm font-semibold font-data text-rose-500">
            {formatCurrency(setup.suggested_stop)}
          </p>
        </div>
        <div className="rounded-lg bg-emerald-500/5 p-2">
          <p className="text-xs text-[var(--text-secondary)]">Target</p>
          <p className="text-sm font-semibold font-data text-emerald-500">
            {formatCurrency(setup.suggested_target)}
          </p>
        </div>
      </div>

      {/* Plan Trade Button */}
      <Button
        variant="outline"
        fullWidth
        iconRight={<ArrowRight className="h-4 w-4" />}
        onClick={handlePlanTrade}
      >
        Plan Trade
      </Button>
    </m.div>
  );
}
