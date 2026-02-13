import { format, parseISO } from "date-fns";
import { Calendar, Megaphone, BarChart3, FileText, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStockCatalysts } from "@/api/endpoints";

interface UpcomingCatalystsProps {
  ticker: string;
}

const CATALYST_TYPE_CONFIG: Record<
  string,
  { icon: typeof Calendar; color: string; bg: string }
> = {
  earnings: {
    icon: BarChart3,
    color: "text-cobalt",
    bg: "bg-cobalt/10",
  },
  fda: {
    icon: Zap,
    color: "text-rose-500",
    bg: "bg-rose-500/10",
  },
  dividend: {
    icon: FileText,
    color: "text-emerald-500",
    bg: "bg-emerald-500/10",
  },
  conference: {
    icon: Megaphone,
    color: "text-amber-500",
    bg: "bg-amber-500/10",
  },
  economic: {
    icon: Calendar,
    color: "text-amber-500",
    bg: "bg-amber-500/10",
  },
};

export default function UpcomingCatalysts({ ticker }: UpcomingCatalystsProps) {
  const { data: catalysts, isLoading } = useStockCatalysts(ticker);

  if (isLoading) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-tertiary)] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[var(--text-secondary)]" />
          <div className="h-3 w-28 animate-pulse rounded bg-[var(--border-primary)]" />
        </div>
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-8 animate-pulse rounded bg-[var(--border-primary)]" />
          ))}
        </div>
      </div>
    );
  }

  const items = catalysts?.slice(0, 5) ?? [];

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-tertiary)] p-4">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[var(--text-secondary)]" />
          <span className="text-sm text-[var(--text-secondary)]">
            No upcoming catalysts
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-tertiary)] p-4">
      <div className="mb-3 flex items-center gap-2">
        <Calendar className="h-4 w-4 text-[var(--text-secondary)]" />
        <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Upcoming Catalysts
        </h4>
      </div>
      <div className="space-y-2">
        {items.map((catalyst) => {
          const config = (CATALYST_TYPE_CONFIG[catalyst.catalyst_type] ??
            CATALYST_TYPE_CONFIG.economic)!;
          const Icon = config.icon;

          return (
            <div
              key={catalyst.id}
              className="flex items-center gap-2.5"
            >
              <div
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded",
                  config.bg,
                )}
              >
                <Icon className={cn("h-3.5 w-3.5", config.color)} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "text-xs font-medium capitalize",
                      config.color,
                    )}
                  >
                    {catalyst.catalyst_type}
                  </span>
                  <span className="text-xs text-[var(--text-tertiary)]">
                    {format(parseISO(catalyst.event_date), "MMM d")}
                  </span>
                </div>
                {catalyst.description && (
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {catalyst.description}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
