import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ChevronUp, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, InfoTip } from "@/components/ui";
import { staggerContainer, staggerItem } from "@/components/motion";
import PlanRow from "./PlanRow";
import type { TradePlan } from "@/types";

interface PlanListProps {
  plans: TradePlan[];
  isLoading: boolean;
}

type SortField =
  | "ticker"
  | "entry_price"
  | "risk_reward_ratio"
  | "status"
  | "actual_pnl";
type SortDir = "asc" | "desc";

export default function PlanList({ plans, isLoading }: PlanListProps) {
  const [sortField, setSortField] = useState<SortField>("ticker");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const navigate = useNavigate();

  function handleSort(field: SortField) {
    if (field === sortField) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  }

  const sortedPlans = [...plans].sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "ticker":
        cmp = a.stock.ticker.localeCompare(b.stock.ticker);
        break;
      case "entry_price":
        cmp = a.entry_price - b.entry_price;
        break;
      case "risk_reward_ratio":
        cmp = a.risk_reward_ratio - b.risk_reward_ratio;
        break;
      case "status":
        cmp = a.status.localeCompare(b.status);
        break;
      case "actual_pnl":
        cmp = (a.actual_pnl ?? 0) - (b.actual_pnl ?? 0);
        break;
    }
    return sortDir === "asc" ? cmp : -cmp;
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-16 animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]"
          />
        ))}
      </div>
    );
  }

  if (plans.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]">
        <EmptyState
          icon={Search}
          title="No trade plans found"
          description="Create a trade plan from the Discover page or Trade Planner."
          action={{ label: "Discover Setups", onClick: () => navigate({ to: "/discover" }) }}
          secondaryAction={{ label: "Open Trade Planner", onClick: () => navigate({ to: "/trade-planner" }) }}
        />
      </div>
    );
  }

  return (
    <>
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border-primary)]">
              {[
                { field: "ticker" as SortField, label: "Ticker" },
                { field: null, label: "Type" },
                { field: "entry_price" as SortField, label: "Entry" },
                { field: null, label: "Stop" },
                { field: null, label: "Target" },
                { field: null, label: "Shares" },
                {
                  field: "risk_reward_ratio" as SortField,
                  label: "R:R",
                },
                { field: "status" as SortField, label: "Status" },
                { field: "actual_pnl" as SortField, label: "P&L" },
                { field: null, label: "Actions" },
              ].map((col, idx) => (
                <th
                  key={idx}
                  className={cn(
                    "px-4 py-3 text-left font-medium text-[var(--text-secondary)]",
                    col.field && "cursor-pointer select-none hover:text-[var(--text-primary)]",
                  )}
                  onClick={
                    col.field ? () => handleSort(col.field!) : undefined
                  }
                >
                  <div className="flex items-center gap-1">
                    {col.label}
                    {col.label === "R:R" && <InfoTip term="rr_ratio" />}
                    {col.field && col.field === sortField && (
                      <motion.span
                        animate={{ rotate: sortDir === "desc" ? 180 : 0 }}
                        transition={{ duration: 0.2 }}
                      >
                        <ChevronUp className="h-3 w-3" />
                      </motion.span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedPlans.map((plan) => (
              <PlanRow key={plan.id} plan={plan} view="table" />
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <motion.div variants={staggerContainer} initial="initial" animate="animate" className="space-y-3 md:hidden">
        {sortedPlans.map((plan) => (
          <motion.div key={plan.id} variants={staggerItem}>
            <PlanRow plan={plan} view="card" />
          </motion.div>
        ))}
      </motion.div>
    </>
  );
}
