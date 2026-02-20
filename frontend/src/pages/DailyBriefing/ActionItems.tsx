import { motion } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Target,
  TrendingUp,
  Calendar,
  Eye,
  ArrowRight,
  Bell,
  CircleCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { staggerContainer, staggerItem } from "@/components/motion";
import { EmptyState } from "@/components/ui";
import type { ActionItem } from "@/types";

interface ActionItemsProps {
  items: ActionItem[];
}

const TYPE_CONFIG: Record<
  string,
  {
    icon: typeof AlertTriangle;
    borderColor: string;
    bgColor: string;
    iconColor: string;
    label: string;
    action: string;
  }
> = {
  stop_breach: {
    icon: AlertTriangle,
    borderColor: "border-l-rose-500",
    bgColor: "bg-rose-500/5",
    iconColor: "text-rose-500",
    label: "Stop Breach",
    action: "Close Position",
  },
  warning: {
    icon: AlertTriangle,
    borderColor: "border-l-amber-500",
    bgColor: "bg-amber-500/5",
    iconColor: "text-amber-500",
    label: "Warning",
    action: "Review",
  },
  target_hit: {
    icon: Target,
    borderColor: "border-l-emerald-500",
    bgColor: "bg-emerald-500/5",
    iconColor: "text-emerald-500",
    label: "Target Hit",
    action: "Close Position",
  },
  new_setup: {
    icon: TrendingUp,
    borderColor: "border-l-cobalt",
    bgColor: "bg-cobalt/5",
    iconColor: "text-cobalt",
    label: "New Setup",
    action: "Plan Trade",
  },
  catalyst: {
    icon: Calendar,
    borderColor: "border-l-amber-500",
    bgColor: "bg-amber-500/5",
    iconColor: "text-amber-500",
    label: "Catalyst",
    action: "Review",
  },
  watchlist: {
    icon: Eye,
    borderColor: "border-l-cobalt",
    bgColor: "bg-cobalt/5",
    iconColor: "text-cobalt",
    label: "Watchlist Alert",
    action: "Review",
  },
};

const PRIORITY_ORDER: Record<string, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function ActionItemCard({ item }: { item: ActionItem }) {
  const navigate = useNavigate();
  const config = (TYPE_CONFIG[item.type] ?? TYPE_CONFIG.warning)!;
  const Icon = config.icon;

  function handleAction() {
    if (config.action === "Plan Trade" && item.ticker) {
      navigate({ to: "/trade-planner", search: { ticker: item.ticker } });
    } else if (config.action === "Close Position") {
      navigate({ to: "/portfolio" });
    } else {
      navigate({ to: "/discover" });
    }
  }

  return (
    <div
      className={cn(
        "rounded-lg border border-[var(--border-primary)] border-l-4 p-4 transition-colors hover:border-[var(--border-secondary)]",
        config.borderColor,
        config.bgColor,
      )}
    >
      <div className="flex items-start gap-3">
        <div className={cn("mt-0.5 shrink-0", config.iconColor)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {item.ticker && (
              <span className="text-sm font-bold text-[var(--text-primary)]">
                {item.ticker}
              </span>
            )}
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                item.priority === "high"
                  ? "bg-rose-500/10 text-rose-500"
                  : item.priority === "medium"
                    ? "bg-amber-500/10 text-amber-500"
                    : "bg-cobalt/10 text-cobalt",
              )}
            >
              {item.priority}
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--text-primary)]">
            {item.message}
          </p>
        </div>
        <button
          onClick={handleAction}
          className="flex shrink-0 items-center gap-1 rounded-md bg-[var(--bg-tertiary)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--border-primary)]"
        >
          {config.action}
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

export default function ActionItems({ items }: ActionItemsProps) {
  const sorted = [...items].sort(
    (a, b) =>
      (PRIORITY_ORDER[a.priority] ?? 2) - (PRIORITY_ORDER[b.priority] ?? 2),
  );

  if (sorted.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
        <div className="mb-4 flex items-center gap-2">
          <Bell className="h-5 w-5 text-[var(--text-secondary)]" />
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Action Items
          </h3>
        </div>
        <EmptyState
          icon={CircleCheck}
          accent="emerald"
          title="All caught up"
          description="No action items right now. Check back after the next market scan."
        />
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-[var(--text-secondary)]" />
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Action Items
          </h3>
        </div>
        {sorted.filter((i) => i.priority === "high").length > 0 && (
          <span className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-500">
            {sorted.filter((i) => i.priority === "high").length} urgent
          </span>
        )}
      </div>
      <motion.div variants={staggerContainer} initial="initial" animate="animate" className="space-y-3">
        {sorted.map((item, idx) => (
          <motion.div key={`${item.type}-${item.ticker}-${idx}`} variants={staggerItem}>
            <ActionItemCard item={item} />
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
