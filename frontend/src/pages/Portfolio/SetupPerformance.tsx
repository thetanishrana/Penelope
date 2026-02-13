import { cn, formatCurrency } from "@/lib/utils";
import { SETUP_TYPE_LABELS } from "@/lib/constants";
import type { PerformanceBreakdown, SetupType } from "@/types";

interface SetupPerformanceProps {
  data: Record<string, PerformanceBreakdown>;
}

export default function SetupPerformance({ data }: SetupPerformanceProps) {
  const entries = Object.entries(data);
  if (entries.length === 0) return null;

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
      <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
        By Setup Type
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border-primary)]">
              <th className="pb-2 text-left font-medium text-[var(--text-secondary)]">
                Setup Type
              </th>
              <th className="pb-2 text-right font-medium text-[var(--text-secondary)]">
                Trades
              </th>
              <th className="pb-2 text-right font-medium text-[var(--text-secondary)]">
                Win Rate
              </th>
              <th className="pb-2 text-right font-medium text-[var(--text-secondary)]">
                Total P&L
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([key, perf]) => {
              const winRate =
                perf.count > 0
                  ? ((perf.wins / perf.count) * 100).toFixed(1)
                  : "0.0";
              const label =
                SETUP_TYPE_LABELS[key as SetupType] ?? key.replace(/_/g, " ");

              return (
                <tr
                  key={key}
                  className="border-b border-[var(--border-primary)] last:border-0"
                >
                  <td className="py-2 text-[var(--text-primary)]">{label}</td>
                  <td className="py-2 text-right font-data text-[var(--text-primary)]">
                    {perf.count}
                  </td>
                  <td
                    className={cn(
                      "py-2 text-right font-data",
                      parseFloat(winRate) >= 50
                        ? "text-emerald-500"
                        : "text-rose-500",
                    )}
                  >
                    {winRate}%
                  </td>
                  <td
                    className={cn(
                      "py-2 text-right font-data font-medium",
                      perf.pnl >= 0 ? "text-emerald-500" : "text-rose-500",
                    )}
                  >
                    {perf.pnl >= 0 ? "+" : ""}
                    {formatCurrency(perf.pnl)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
