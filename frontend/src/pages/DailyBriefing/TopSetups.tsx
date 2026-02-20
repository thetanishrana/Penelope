import { motion } from "framer-motion";
import { useNavigate, Link } from "@tanstack/react-router";
import { ArrowRight, ChevronRight, Crosshair, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { ConfidenceGauge, Button, InfoTip, EmptyState } from "@/components/ui";
import MiniChart from "@/components/charts/MiniChart";
import { useSetupChartData } from "@/api/endpoints";
import { SETUP_TYPE_LABELS, SETUP_TYPE_COLORS } from "@/lib/constants";
import type { Setup } from "@/types";

interface TopSetupsProps {
  setups: Setup[];
}

function SetupMiniChart({ setupId }: { setupId: number }) {
  const { data: chartData, isLoading } = useSetupChartData(setupId);

  if (isLoading) {
    return (
      <div className="h-[80px] w-full animate-pulse rounded bg-[var(--bg-tertiary)]" />
    );
  }

  if (!chartData || chartData.length === 0) {
    return (
      <div className="flex h-[80px] w-full items-center justify-center rounded bg-[var(--bg-tertiary)]">
        <span className="text-xs text-[var(--text-tertiary)]">No data</span>
      </div>
    );
  }

  const bars = chartData.map((bar) => ({
    time: bar.time,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
  }));

  return <MiniChart bars={bars} height={80} />;
}

function SetupCard({ setup }: { setup: Setup }) {
  const navigate = useNavigate();

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
      className="flex w-72 shrink-0 flex-col rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4 transition-colors hover:border-[var(--border-secondary)]"
    >
      {/* Header */}
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h4 className="text-lg font-bold text-[var(--text-primary)]">
            {setup.stock?.ticker}
          </h4>
          <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
            {setup.stock?.name}
          </p>
        </div>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-medium",
            SETUP_TYPE_COLORS[setup.setup_type],
          )}
        >
          {SETUP_TYPE_LABELS[setup.setup_type]}
        </span>
      </div>

      {/* Confidence + R:R */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <ConfidenceGauge score={setup.confidence_score} size={48} />
          <InfoTip term="confidence_score" side="right" />
        </div>
        <div className="text-right">
          <p className="flex items-center justify-end gap-1 text-xs text-[var(--text-secondary)]">
            R:R Ratio <InfoTip term="rr_ratio" />
          </p>
          <p
            className={cn(
              "text-lg font-bold font-data",
              Number(setup.risk_reward_ratio) >= 2
                ? "text-emerald-500"
                : Number(setup.risk_reward_ratio) >= 1
                  ? "text-amber-500"
                  : "text-rose-500",
            )}
          >
            {(Number(setup.risk_reward_ratio) || 0).toFixed(1)}:1
          </p>
        </div>
      </div>

      {/* Mini Chart */}
      <div className="mb-3">
        <SetupMiniChart setupId={setup.id} />
      </div>

      {/* Plan Trade Button */}
      <div className="mt-auto">
        <Button
          variant="outline"
          fullWidth
          iconRight={<ArrowRight className="h-4 w-4" />}
          onClick={() => navigate({ to: "/trade-planner", search: { setup: String(setup.id) } })}
        >
          Plan Trade
        </Button>
      </div>
    </motion.div>
  );
}

export default function TopSetups({ setups }: TopSetupsProps) {
  const browseNavigate = useNavigate();

  if (setups.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
        <div className="mb-4 flex items-center gap-2">
          <Crosshair className="h-5 w-5 text-[var(--text-secondary)]" />
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Top Setups Today
          </h3>
        </div>
        <EmptyState
          icon={Search}
          title="No setups identified"
          description="Check back after the next scan runs."
          action={{
            label: "Browse All Setups",
            onClick: () => browseNavigate({ to: "/discover" }),
          }}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Crosshair className="h-5 w-5 text-[var(--text-secondary)]" />
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Top Setups Today
          </h3>
        </div>
        <Link
          to="/discover"
          className="flex items-center gap-1 text-sm font-medium text-accent hover:text-accent-light"
        >
          View All
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="relative">
        <div className="flex gap-4 overflow-x-auto pb-2">
          {setups.slice(0, 5).map((setup) => (
            <SetupCard key={setup.id} setup={setup} />
          ))}
        </div>
        {setups.length > 2 && (
          <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-[var(--bg-primary)] to-transparent" />
        )}
      </div>
    </div>
  );
}
