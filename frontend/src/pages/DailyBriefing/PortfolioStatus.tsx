import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import { useTradePlans, useClosePlan } from "@/api/endpoints";
import { Briefcase, Inbox } from "lucide-react";
import { Modal, Button, Input, InfoTip, EmptyState } from "@/components/ui";
import type { TradePlan } from "@/types";

export default function PortfolioStatus() {
  const navigate = useNavigate();
  const { data, isLoading, error } = useTradePlans({ status: "ACTIVE" });
  const closePlan = useClosePlan();
  const [closingId, setClosingId] = useState<number | null>(null);
  const [exitPrice, setExitPrice] = useState("");

  const positions = data?.results ?? [];

  function handleCloseClick(id: number) {
    setClosingId(id);
    setExitPrice("");
  }

  function handleCloseConfirm() {
    if (!closingId || !exitPrice) return;
    closePlan.mutate(
      { id: closingId, actual_exit_price: parseFloat(exitPrice) },
      { onSuccess: () => setClosingId(null) },
    );
  }

  function n(v: unknown): number {
    return Number(v) || 0;
  }

  function getStatusDot(plan: TradePlan) {
    const pnl = computePnl(plan);
    if (pnl > 0) return "bg-emerald-500";
    if (pnl < 0) return "bg-rose-500";
    return "bg-amber-500";
  }

  function computePnl(plan: TradePlan) {
    if (plan.actual_pnl !== null && plan.actual_pnl !== undefined)
      return n(plan.actual_pnl);
    if (!plan.actual_entry_price) return 0;
    return 0;
  }

  function computePnlPercent(plan: TradePlan) {
    const pnl = computePnl(plan);
    const cost = n(plan.shares) * n(plan.entry_price);
    if (cost === 0) return 0;
    return (pnl / cost) * 100;
  }

  function computeStopDist(plan: TradePlan) {
    const ref = n(plan.actual_entry_price) || n(plan.entry_price);
    if (ref === 0) return 0;
    return ((ref - n(plan.stop_loss)) / ref) * 100;
  }

  function computeTargetDist(plan: TradePlan) {
    const ref = n(plan.actual_entry_price) || n(plan.entry_price);
    if (ref === 0) return 0;
    return ((n(plan.target_price) - ref) / ref) * 100;
  }

  if (isLoading) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
        <div className="mb-4 flex items-center gap-2">
          <Briefcase className="h-5 w-5 text-[var(--text-secondary)]" />
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Active Positions
          </h3>
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-lg bg-[var(--bg-tertiary)]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
        <div className="mb-4 flex items-center gap-2">
          <Briefcase className="h-5 w-5 text-[var(--text-secondary)]" />
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Active Positions
          </h3>
        </div>
        <p className="text-sm text-rose-500">Failed to load positions.</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
      <div className="mb-4 flex items-center gap-2">
        <Briefcase className="h-5 w-5 text-[var(--text-secondary)]" />
        <h3 className="text-lg font-semibold text-[var(--text-primary)]">
          Active Positions
        </h3>
      </div>

      {positions.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No active positions"
          description="Discover setups to plan your next trade."
          action={{
            label: "Discover Setups",
            onClick: () => navigate({ to: "/discover" }),
          }}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-primary)]">
                <th className="pb-2 pr-3 text-left font-medium text-[var(--text-secondary)]">
                  Ticker
                </th>
                <th className="pb-2 pr-3 text-right font-medium text-[var(--text-secondary)]">
                  Entry
                </th>
                <th className="pb-2 pr-3 text-right font-medium text-[var(--text-secondary)]">
                  Entry Fill
                </th>
                <th className="pb-2 pr-3 text-right font-medium text-[var(--text-secondary)]">
                  P&L ($)
                </th>
                <th className="pb-2 pr-3 text-right font-medium text-[var(--text-secondary)]">
                  P&L (%)
                </th>
                <th className="pb-2 pr-3 text-right font-medium text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1">Stop Dist <InfoTip term="stop_loss" /></span>
                </th>
                <th className="pb-2 pr-3 text-right font-medium text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1">Target Dist <InfoTip term="target_price" /></span>
                </th>
                <th className="pb-2 pr-3 text-center font-medium text-[var(--text-secondary)]">
                  Status
                </th>
                <th className="pb-2 text-right font-medium text-[var(--text-secondary)]">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {positions.map((plan) => {
                const pnl = computePnl(plan);
                const pnlPercent = computePnlPercent(plan);
                const stopDist = computeStopDist(plan);
                const targetDist = computeTargetDist(plan);
                const currentPrice =
                  n(plan.actual_entry_price) || n(plan.entry_price);

                return (
                  <tr
                    key={plan.id}
                    className="border-b border-[var(--border-primary)] last:border-0"
                  >
                    <td className="py-3 pr-3 font-semibold text-[var(--text-primary)]">
                      {plan.stock?.ticker ?? "\u2014"}
                    </td>
                    <td className="py-3 pr-3 text-right font-data text-[var(--text-primary)]">
                      {formatCurrency(plan.entry_price)}
                    </td>
                    <td className="py-3 pr-3 text-right font-data text-[var(--text-primary)]">
                      {formatCurrency(currentPrice)}
                    </td>
                    <td
                      className={cn(
                        "py-3 pr-3 text-right font-medium font-data",
                        pnl >= 0 ? "text-emerald-500" : "text-rose-500",
                      )}
                    >
                      {pnl >= 0 ? "+" : ""}
                      {formatCurrency(pnl)}
                    </td>
                    <td
                      className={cn(
                        "py-3 pr-3 text-right font-medium font-data",
                        pnlPercent >= 0 ? "text-emerald-500" : "text-rose-500",
                      )}
                    >
                      {formatPercent(pnlPercent)}
                    </td>
                    <td className="py-3 pr-3 text-right font-data text-[var(--text-secondary)]">
                      {stopDist.toFixed(1)}%
                    </td>
                    <td className="py-3 pr-3 text-right font-data text-[var(--text-secondary)]">
                      {targetDist.toFixed(1)}%
                    </td>
                    <td className="py-3 pr-3 text-center">
                      <span
                        className={cn(
                          "inline-block h-2.5 w-2.5 rounded-full",
                          getStatusDot(plan),
                        )}
                      />
                    </td>
                    <td className="py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCloseClick(plan.id)}
                        className="text-rose-500 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        Close
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Close Position Modal */}
      <Modal
        open={closingId !== null}
        onClose={() => setClosingId(null)}
        title="Close Position"
      >
        <Input
          label="Exit Price"
          type="number"
          step="0.01"
          value={exitPrice}
          onChange={(e) => setExitPrice(e.target.value)}
          placeholder="0.00"
        />
        <div className="mt-4 flex gap-3">
          <Button
            variant="secondary"
            fullWidth
            onClick={() => setClosingId(null)}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            fullWidth
            onClick={handleCloseConfirm}
            loading={closePlan.isPending}
            disabled={!exitPrice}
          >
            Confirm Close
          </Button>
        </div>
      </Modal>
    </div>
  );
}
