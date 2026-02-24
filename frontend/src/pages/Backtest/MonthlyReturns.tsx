import { CalendarDays } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Card, EmptyState } from "@/components/ui";

interface MonthlyReturnsProps {
  data: Record<string, number>;
  yearlyReturns?: Record<string, number>;
}

export default function MonthlyReturns({ data }: MonthlyReturnsProps) {
  const entries = Object.entries(data);

  if (entries.length === 0) {
    return (
      <Card title="Monthly Returns">
        <EmptyState
          icon={CalendarDays}
          title="No monthly data"
          description="Monthly returns will appear after a completed run"
          compact
        />
      </Card>
    );
  }

  // Group by year
  const byYear: Record<string, { month: string; pnl: number }[]> = {};
  for (const [key, pnl] of entries) {
    const parts = key.split("-");
    const year = parts[0] ?? key;
    const month = parts[1] ?? "01";
    if (!byYear[year]) byYear[year] = [];
    byYear[year].push({ month, pnl });
  }

  const MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  return (
    <Card title="Monthly Returns">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0.5 text-xs">
          <thead>
            <tr>
              <th className="pb-2 text-left font-medium text-[var(--text-secondary)]">
                Year
              </th>
              {MONTHS.map((m) => (
                <th
                  key={m}
                  className="pb-2 text-center font-medium text-[var(--text-secondary)]"
                >
                  {m}
                </th>
              ))}
              <th className="pb-2 text-right font-medium text-[var(--text-secondary)]">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(byYear).map(([year, months]) => {
              const monthMap: Record<string, number> = {};
              let total = 0;
              for (const m of months) {
                monthMap[m.month] = m.pnl;
                total += m.pnl;
              }

              return (
                <tr key={year}>
                  <td className="rounded-sm py-1.5 font-medium text-[var(--text-primary)]">
                    {year}
                  </td>
                  {Array.from({ length: 12 }, (_, i) => {
                    const monthNum = String(i + 1).padStart(2, "0");
                    const pnl = monthMap[monthNum];
                    return (
                      <td
                        key={monthNum}
                        className={cn(
                          "rounded-sm py-1.5 text-center font-data",
                          pnl == null
                            ? "text-[var(--text-tertiary)]"
                            : pnl >= 0
                              ? "bg-emerald-500/10 text-emerald-500"
                              : "bg-rose-500/10 text-rose-500",
                        )}
                      >
                        {pnl != null ? formatCurrency(pnl) : "--"}
                      </td>
                    );
                  })}
                  <td
                    className={cn(
                      "rounded-sm py-1.5 text-right font-data font-semibold",
                      total >= 0
                        ? "bg-emerald-500/10 text-emerald-500"
                        : "bg-rose-500/10 text-rose-500",
                    )}
                  >
                    {formatCurrency(total)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
