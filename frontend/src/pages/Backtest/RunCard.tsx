import { useState } from "react";
import { Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import { cn, formatNumber } from "@/lib/utils";
import { Badge, Button, Modal, ConfidenceGauge } from "@/components/ui";
import { SETUP_TYPE_LABELS, SETUP_TYPE_COLORS } from "@/lib/constants";
import { UNIVERSE_LABELS } from "./constants";
import type { BadgeVariant } from "@/components/ui/Badge";
import type { BacktestRun, SetupType } from "@/types";

const STATUS_BADGE: Record<string, BadgeVariant> = {
  PENDING: "warning",
  RUNNING: "info",
  COMPLETED: "success",
  FAILED: "danger",
};

interface RunCardProps {
  run: BacktestRun;
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
}

export default function RunCard({ run, onSelect, onDelete }: RunCardProps) {
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isPositive = run.total_return_pct != null && run.total_return_pct >= 0;
  const isRunning = run.status === "RUNNING" || run.status === "PENDING";

  const borderColor = isRunning
    ? "border-l-accent"
    : run.total_return_pct == null
      ? "border-l-[var(--border-secondary)]"
      : isPositive
        ? "border-l-emerald-500"
        : "border-l-rose-500";

  return (
    <>
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ type: "spring", stiffness: 400, damping: 25 }}
        onClick={() => onSelect(run.id)}
        className={cn(
          "group cursor-pointer rounded-lg border border-l-4 bg-[var(--bg-card)] p-4 transition-colors hover:border-[var(--border-secondary)]",
          borderColor,
        )}
      >
        {/* Top: Setup badges + status */}
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {run.setup_types.slice(0, 3).map((type) => (
            <Badge
              key={type}
              className={SETUP_TYPE_COLORS[type as SetupType] || ""}
            >
              {SETUP_TYPE_LABELS[type as SetupType] || type}
            </Badge>
          ))}
          {run.setup_types.length > 3 && (
            <Badge>+{run.setup_types.length - 3}</Badge>
          )}
          <div className="ml-auto">
            <Badge variant={STATUS_BADGE[run.status] || "default"}>
              {run.status}
            </Badge>
          </div>
        </div>

        {/* Middle: 4-stat mini grid */}
        {run.status === "COMPLETED" && (
          <div className="mb-3 grid grid-cols-2 gap-2">
            <StatMini
              label="Win Rate"
              value={run.win_rate != null ? `${formatNumber(run.win_rate)}%` : "--"}
              color={
                run.win_rate != null && run.win_rate >= 50
                  ? "text-emerald-500"
                  : run.win_rate != null
                    ? "text-rose-500"
                    : "text-[var(--text-tertiary)]"
              }
              gauge={run.win_rate}
            />
            <StatMini
              label="Return"
              value={
                run.total_return_pct != null
                  ? `${run.total_return_pct >= 0 ? "+" : ""}${formatNumber(run.total_return_pct)}%`
                  : "--"
              }
              color={
                run.total_return_pct != null && run.total_return_pct >= 0
                  ? "text-emerald-500"
                  : run.total_return_pct != null
                    ? "text-rose-500"
                    : "text-[var(--text-tertiary)]"
              }
            />
            <StatMini
              label="Trades"
              value={run.total_trades != null ? String(run.total_trades) : "--"}
              color="text-[var(--text-primary)]"
            />
            <StatMini
              label="Profit Factor"
              value={run.profit_factor != null ? formatNumber(run.profit_factor) : "--"}
              color={
                run.profit_factor != null && run.profit_factor >= 1
                  ? "text-emerald-500"
                  : run.profit_factor != null
                    ? "text-rose-500"
                    : "text-[var(--text-tertiary)]"
              }
            />
          </div>
        )}

        {/* Bottom: universe, date range, timestamp */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-tertiary)]">
          <span className="rounded bg-[var(--bg-tertiary)] px-1.5 py-0.5 font-medium">
            {UNIVERSE_LABELS[run.stock_universe_mode] || "S&P 500"}
          </span>
          <span>
            {run.start_date} &ndash; {run.end_date}
          </span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setDeleteOpen(true);
            }}
            className="ml-auto rounded p-1 text-[var(--text-tertiary)] opacity-0 transition-all hover:bg-[var(--bg-tertiary)] hover:text-rose-500 group-hover:opacity-100"
            title="Delete run"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </motion.div>

      {/* Delete confirmation modal */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Delete Backtest #${run.id}?`}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeleteOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                onDelete(run.id);
                setDeleteOpen(false);
              }}
            >
              Delete
            </Button>
          </div>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          This will permanently remove this backtest run and all its results. This action cannot be undone.
        </p>
      </Modal>
    </>
  );
}

function StatMini({
  label,
  value,
  color,
  gauge,
}: {
  label: string;
  value: string;
  color: string;
  gauge?: number | null;
}) {
  return (
    <div className="rounded-md bg-[var(--bg-secondary)] px-2.5 py-1.5">
      <p className="text-[10px] text-[var(--text-tertiary)]">{label}</p>
      <div className="flex items-center gap-1.5">
        {gauge != null && <ConfidenceGauge score={gauge} size={24} />}
        <p className={cn("font-data text-sm font-semibold", color)}>{value}</p>
      </div>
    </div>
  );
}
