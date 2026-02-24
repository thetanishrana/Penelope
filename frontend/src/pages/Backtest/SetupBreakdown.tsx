import { useState, useMemo } from "react";
import { BarChart3 } from "lucide-react";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import { Card, DataTable, EmptyState } from "@/components/ui";
import type { Column } from "@/components/ui/DataTable";
import { SETUP_TYPE_LABELS } from "@/lib/constants";
import type { BacktestRun } from "@/types";
import type { SetupType } from "@/types";

interface SetupPerf {
  setup: string;
  count: number;
  win_rate: number;
  pnl: number;
  avg_r: number;
  avg_hold: number;
}

interface SetupBreakdownProps {
  data: BacktestRun["performance_by_setup"];
}

export default function SetupBreakdown({ data }: SetupBreakdownProps) {
  const [sortField, setSortField] = useState<string>("pnl");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const entries: SetupPerf[] = useMemo(
    () =>
      Object.entries(data).map(([setup, perf]) => ({
        setup,
        count: perf.count,
        win_rate: perf.win_rate,
        pnl: perf.pnl,
        avg_r: perf.avg_r,
        avg_hold: perf.avg_hold ?? 0,
      })),
    [data],
  );

  const sorted = useMemo(() => {
    const copy = [...entries];
    copy.sort((a, b) => {
      const aVal = a[sortField as keyof SetupPerf];
      const bVal = b[sortField as keyof SetupPerf];
      if (typeof aVal === "number" && typeof bVal === "number") {
        return sortDir === "asc" ? aVal - bVal : bVal - aVal;
      }
      return 0;
    });
    return copy;
  }, [entries, sortField, sortDir]);

  function handleSort(field: string) {
    if (field === sortField) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("desc");
    }
  }

  const columns: Column<SetupPerf>[] = [
    {
      key: "setup",
      header: "Setup",
      render: (row) => (
        <span className="font-medium text-[var(--text-primary)]">
          {SETUP_TYPE_LABELS[row.setup as SetupType] || row.setup}
        </span>
      ),
    },
    {
      key: "count",
      header: "Trades",
      sortable: true,
      align: "right",
      render: (row) => (
        <span className="font-data text-[var(--text-secondary)]">
          {row.count}
        </span>
      ),
    },
    {
      key: "win_rate",
      header: "Win Rate",
      sortable: true,
      align: "right",
      render: (row) => (
        <span
          className={cn(
            "font-data",
            row.win_rate >= 50 ? "text-emerald-500" : "text-rose-500",
          )}
        >
          {formatNumber(row.win_rate)}%
        </span>
      ),
    },
    {
      key: "pnl",
      header: "P&L",
      sortable: true,
      align: "right",
      render: (row) => (
        <span
          className={cn(
            "font-data",
            row.pnl >= 0 ? "text-emerald-500" : "text-rose-500",
          )}
        >
          {formatCurrency(row.pnl)}
        </span>
      ),
    },
    {
      key: "avg_r",
      header: "Avg R",
      sortable: true,
      align: "right",
      render: (row) => (
        <span
          className={cn(
            "font-data",
            row.avg_r >= 0 ? "text-emerald-500" : "text-rose-500",
          )}
        >
          {formatNumber(row.avg_r)}R
        </span>
      ),
    },
    {
      key: "avg_hold",
      header: "Avg Hold",
      sortable: true,
      align: "right",
      render: (row) => (
        <span className="font-data text-[var(--text-secondary)]">
          {formatNumber(row.avg_hold)}d
        </span>
      ),
    },
  ];

  if (entries.length === 0) {
    return (
      <Card title="Performance by Setup">
        <EmptyState
          icon={BarChart3}
          title="No setup data"
          description="Setup breakdown will appear after a completed run"
          compact
        />
      </Card>
    );
  }

  return (
    <Card title="Performance by Setup" padding="none">
      <DataTable
        columns={columns}
        data={sorted}
        sortField={sortField}
        sortDir={sortDir}
        onSort={handleSort}
      />
    </Card>
  );
}
