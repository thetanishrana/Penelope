import { motion } from "framer-motion";
import { format, parseISO, isToday, isTomorrow, addDays, isSameDay } from "date-fns";
import { Calendar, Megaphone, BarChart3, FileText, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { staggerContainer, staggerItem } from "@/components/motion";
import { EmptyState } from "@/components/ui";
import type { Catalyst } from "@/types";

interface CatalystCalendarProps {
  catalysts: Catalyst[];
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

/** Parse a date string safely — append T12:00:00 to date-only strings to avoid UTC off-by-one */
function safeParse(dateStr: string): Date {
  if (dateStr.length === 10) return parseISO(dateStr + "T12:00:00");
  return parseISO(dateStr);
}

/** Check if a date string includes a time component */
function hasTimeComponent(dateStr: string): boolean {
  return dateStr.length > 10 && dateStr.includes("T");
}

function getDateLabel(dateStr: string): string {
  const date = safeParse(dateStr);
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  return format(date, "EEEE, MMM d");
}

function groupByDate(catalysts: Catalyst[]): Map<string, Catalyst[]> {
  const groups = new Map<string, Catalyst[]>();
  const today = new Date();
  const fiveDaysOut = addDays(today, 5);

  const filtered = catalysts.filter((c) => {
    const date = safeParse(c.event_date);
    return date >= today && date <= fiveDaysOut;
  });

  // Sort by date
  filtered.sort(
    (a, b) => safeParse(a.event_date).getTime() - safeParse(b.event_date).getTime(),
  );

  // Build day buckets for next 5 days
  for (let i = 0; i < 5; i++) {
    const day = addDays(today, i);
    const dayKey = format(day, "yyyy-MM-dd");
    const dayEvents = filtered.filter((c) =>
      isSameDay(safeParse(c.event_date), day),
    );
    if (dayEvents.length > 0) {
      groups.set(dayKey, dayEvents);
    }
  }

  return groups;
}

export default function CatalystCalendar({ catalysts }: CatalystCalendarProps) {
  const grouped = groupByDate(catalysts);

  if (grouped.size === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
        <div className="mb-4 flex items-center gap-2">
          <Calendar className="h-5 w-5 text-[var(--text-secondary)]" />
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Upcoming Catalysts
          </h3>
        </div>
        <EmptyState
          icon={Calendar}
          title="No upcoming catalysts"
          description="Nothing scheduled in the next 5 days."
        />
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
      <div className="mb-4 flex items-center gap-2">
        <Calendar className="h-5 w-5 text-[var(--text-secondary)]" />
        <h3 className="text-lg font-semibold text-[var(--text-primary)]">
          Upcoming Catalysts
        </h3>
      </div>

      <div className="space-y-4">
        {Array.from(grouped.entries()).map(([dateKey, events]) => (
          <div key={dateKey}>
            {/* Day Header */}
            <div className="mb-3 flex items-center gap-2">
              <div className="h-px flex-1 bg-[var(--border-primary)]" />
              <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {getDateLabel(dateKey)}
              </span>
              <div className="h-px flex-1 bg-[var(--border-primary)]" />
            </div>

            {/* Events */}
            <motion.div variants={staggerContainer} initial="initial" animate="animate" className="space-y-2">
              {events.map((catalyst) => {
                const config =
                  (CATALYST_TYPE_CONFIG[catalyst.catalyst_type] ??
                  CATALYST_TYPE_CONFIG.economic)!;
                const Icon = config.icon;

                return (
                  <motion.div
                    key={catalyst.id}
                    variants={staggerItem}
                    className="flex items-start gap-3 rounded-lg border border-[var(--border-primary)] p-3 transition-colors hover:bg-[var(--bg-tertiary)]"
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                        config.bg,
                      )}
                    >
                      <Icon className={cn("h-4 w-4", config.color)} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {catalyst.stock && (
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {catalyst.stock.ticker}
                          </span>
                        )}
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-xs font-medium capitalize",
                            config.bg,
                            config.color,
                          )}
                        >
                          {catalyst.catalyst_type}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                        {catalyst.description}
                      </p>
                    </div>
                    {hasTimeComponent(catalyst.event_date) && (
                      <span className="shrink-0 text-xs text-[var(--text-tertiary)]">
                        {format(parseISO(catalyst.event_date), "h:mm a")}
                      </span>
                    )}
                  </motion.div>
                );
              })}
            </motion.div>
          </div>
        ))}
      </div>
    </div>
  );
}
