import { FlaskConical } from "lucide-react";
import { motion } from "framer-motion";
import { EmptyState } from "@/components/ui";
import { staggerContainer, staggerItem } from "@/components/motion";
import { useDeleteBacktest } from "@/api/endpoints";
import RunCard from "./RunCard";
import type { BacktestRun } from "@/types";

interface BacktestRunListProps {
  runs: BacktestRun[];
  filter: string;
  onSelect: (id: number) => void;
}

export default function BacktestRunList({
  runs,
  filter,
  onSelect,
}: BacktestRunListProps) {
  const deleteMutation = useDeleteBacktest();

  const filtered =
    filter === "all"
      ? runs
      : runs.filter((r) => r.status === filter.toUpperCase());

  if (filtered.length === 0) {
    return (
      <EmptyState
        icon={FlaskConical}
        title="No runs found"
        description={
          filter === "all"
            ? "Run your first backtest to see results here"
            : `No ${filter} runs`
        }
        accent="cobalt"
      />
    );
  }

  return (
    <motion.div
      variants={staggerContainer}
      initial="initial"
      animate="animate"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
    >
      {filtered.map((run) => (
        <motion.div key={run.id} variants={staggerItem}>
          <RunCard
            run={run}
            onSelect={onSelect}
            onDelete={(id) => deleteMutation.mutate(id)}
          />
        </motion.div>
      ))}
    </motion.div>
  );
}
