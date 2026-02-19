import { useState } from "react";
import { FileSearch, Search } from "lucide-react";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import { Badge, Card, DataTable, EmptyState, LoadingSkeleton, Pagination } from "@/components/ui";
import type { Column } from "@/components/ui/DataTable";
import { useBacktestTrades } from "@/api/endpoints";
import { SETUP_TYPE_LABELS } from "@/lib/constants";
import type { BadgeVariant } from "@/components/ui/Badge";
import type { BacktestTrade, SetupType } from "@/types";

const EXIT_LABELS: Record<string, string> = {
  TARGET_HIT: "Target",
  STOP_HIT: "Stop",
  MAX_HOLD: "Max Hold",
  END_OF_PERIOD: "End Period",
  TRAILING_STOP: "Trail Stop",
};

const EXIT_BADGE: Record<string, BadgeVariant> = {
  TARGET_HIT: "success",
  STOP_HIT: "danger",
  MAX_HOLD: "warning",
  END_OF_PERIOD: "default",
  TRAILING_STOP: "info",
};

interface TradeListProps {
  runId: number;
}

export default function TradeList({ runId }: TradeListProps) {
  const [page, setPage] = useState(1);
  const [searchTicker, setSearchTicker] = useState("");
  const [filterExitReason, setFilterExitReason] = useState<string>("all");
  const [filterResult, setFilterResult] = useState<string>("all");

  const { data, isLoading } = useBacktestTrades(runId, page);

  let trades = data?.results ?? [];
  const totalCount = data?.count ?? 0;

  // Client-side filters (on current page)
  if (searchTicker) {
    const term = searchTicker.toUpperCase();
    trades = trades.filter((t) => t.stock_ticker.includes(term));
  }
  if (filterExitReason !== "all") {
    trades = trades.filter((t) => t.exit_reason === filterExitReason);
  }
  if (filterResult === "winners") {
    trades = trades.filter((t) => t.pnl != null && t.pnl > 0);
  } else if (filterResult === "losers") {
    trades = trades.filter((t) => t.pnl != null && t.pnl <= 0);
  }

  const columns: Column<BacktestTrade>[] = [
    {
      key: "stock_ticker",
      header: "Ticker",
      sortable: true,
      render: (row) => (
        <span className="font-medium text-[var(--text-primary)]">
          {row.stock_ticker}
        </span>
      ),
    },
    {
      key: "setup_type",
      header: "Setup",
      render: (row) => (
        <span className="text-[var(--text-secondary)]">
          {SETUP_TYPE_LABELS[row.setup_type as SetupType] || row.setup_type}
        </span>
      ),
    },
    {
      key: "direction",
      header: "Dir",
      render: (row) => (
        <Badge variant={row.direction === "short" ? "danger" : "success"}>
          {row.direction === "short" ? "Short" : "Long"}
        </Badge>
      ),
    },
    {
      key: "entry_date",
      header: "Entry",
      sortable: true,
      render: (row) => (
        <span className="text-[var(--text-tertiary)]">{row.entry_date}</span>
      ),
    },
    {
      key: "entry_price",
      header: "Entry $",
      sortable: true,
      align: "right",
      render: (row) => (
        <span className="font-data text-[var(--text-secondary)]">
          {formatCurrency(row.entry_price)}
        </span>
      ),
    },
    {
      key: "exit_price",
      header: "Exit $",
      align: "right",
      render: (row) => (
        <span className="font-data text-[var(--text-secondary)]">
          {row.exit_price != null ? formatCurrency(row.exit_price) : "--"}
        </span>
      ),
    },
    {
      key: "exit_reason",
      header: "Reason",
      render: (row) => (
        <Badge variant={EXIT_BADGE[row.exit_reason] || "default"}>
          {EXIT_LABELS[row.exit_reason] || row.exit_reason}
        </Badge>
      ),
    },
    {
      key: "shares",
      header: "Shares",
      align: "right",
      render: (row) => (
        <span className="font-data text-[var(--text-secondary)]">
          {row.shares}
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
            "font-data font-semibold",
            row.pnl != null && row.pnl >= 0 ? "text-emerald-500" : "text-rose-500",
          )}
        >
          {row.pnl != null ? formatCurrency(row.pnl) : "--"}
        </span>
      ),
    },
    {
      key: "r_multiple",
      header: "R",
      sortable: true,
      align: "right",
      render: (row) => (
        <span
          className={cn(
            "font-data",
            row.r_multiple != null && row.r_multiple >= 0
              ? "text-emerald-500"
              : "text-rose-500",
          )}
        >
          {row.r_multiple != null ? `${formatNumber(row.r_multiple)}R` : "--"}
        </span>
      ),
    },
    {
      key: "hold_days",
      header: "Days",
      align: "right",
      render: (row) => (
        <span className="font-data text-[var(--text-tertiary)]">
          {row.hold_days ?? "--"}
        </span>
      ),
    },
  ];

  const countBadge = (
    <span className="font-data text-xs text-[var(--text-tertiary)]">
      {totalCount} trades
    </span>
  );

  return (
    <Card title="Trade Log" headerAction={countBadge}>
      {/* Filters */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[150px] max-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <input
            type="text"
            placeholder="Search ticker..."
            value={searchTicker}
            onChange={(e) => setSearchTicker(e.target.value)}
            className="h-8 w-full rounded-md border border-[var(--border-primary)] bg-[var(--bg-secondary)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
        <select
          value={filterExitReason}
          onChange={(e) => setFilterExitReason(e.target.value)}
          className="h-8 rounded-md border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
        >
          <option value="all">All Reasons</option>
          <option value="TARGET_HIT">Target Hit</option>
          <option value="STOP_HIT">Stop Hit</option>
          <option value="MAX_HOLD">Max Hold</option>
          <option value="END_OF_PERIOD">End Period</option>
          <option value="TRAILING_STOP">Trailing Stop</option>
        </select>
        <select
          value={filterResult}
          onChange={(e) => setFilterResult(e.target.value)}
          className="h-8 rounded-md border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
        >
          <option value="all">All Trades</option>
          <option value="winners">Winners</option>
          <option value="losers">Losers</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingSkeleton variant="row" count={5} />
      ) : trades.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title="No trades"
          description={searchTicker || filterExitReason !== "all" || filterResult !== "all"
            ? "No trades match your filters"
            : "This backtest did not produce any trades"}
          compact
        />
      ) : (
        <>
          <DataTable columns={columns} data={trades} />

          {totalCount > 20 && (
            <div className="mt-3">
              <Pagination
                page={page}
                totalPages={Math.ceil(totalCount / 20)}
                onPageChange={setPage}
              />
            </div>
          )}
        </>
      )}
    </Card>
  );
}
