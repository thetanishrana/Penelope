import { useState, useRef, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Trash2, Bell } from "lucide-react";
import { cn, formatCurrency, formatCompactNumber, formatPercent } from "@/lib/utils";
import { useRemoveWatchlistItem, useUpdateWatchlistItem } from "@/api/endpoints";
import { Button, Input, Modal } from "@/components/ui";
import SignalBadge, { getSignals } from "@/components/ui/SignalBadge";
import Sparkline from "@/components/charts/Sparkline";
import { useToastStore } from "@/stores/toastStore";
import type { WatchlistItem } from "@/types";

interface WatchlistItemRowProps {
  item: WatchlistItem;
  watchlistId: number;
  view: "table" | "card";
}

export default function WatchlistItemRow({
  item,
  watchlistId,
  view,
}: WatchlistItemRowProps) {
  const navigate = useNavigate();
  const removeItem = useRemoveWatchlistItem();
  const updateItem = useUpdateWatchlistItem();
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [alertAbove, setAlertAbove] = useState(
    item.alert_price_above?.toString() ?? "",
  );
  const [alertBelow, setAlertBelow] = useState(
    item.alert_price_below?.toString() ?? "",
  );

  // Flash animation on price change
  const priceRef = useRef<HTMLTableCellElement>(null);
  const prevCloseRef = useRef(item.latest_close);
  useEffect(() => {
    if (
      prevCloseRef.current !== null &&
      item.latest_close !== null &&
      item.latest_close !== prevCloseRef.current
    ) {
      const el = priceRef.current;
      if (el) {
        const cls = item.latest_close > prevCloseRef.current ? "flash-green" : "flash-red";
        el.classList.add(cls);
        const timer = setTimeout(() => el.classList.remove(cls), 800);
        return () => clearTimeout(timer);
      }
    }
    prevCloseRef.current = item.latest_close;
  }, [item.latest_close]);

  function handleNavigate() {
    navigate({
      to: "/watchlists/$watchlistId/$ticker",
      params: { watchlistId: String(watchlistId), ticker: item.stock.ticker },
    });
  }

  function handleRemove() {
    removeItem.mutate(
      { watchlist_id: watchlistId, stock_id: item.stock.id },
      {
        onSuccess: () => {
          setShowRemoveConfirm(false);
          useToastStore.getState().addToast("success", `Removed ${item.stock.ticker}`);
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to remove stock");
        },
      },
    );
  }

  function handleSaveAlerts() {
    updateItem.mutate(
      {
        watchlist_id: watchlistId,
        stock_id: item.stock.id,
        alert_price_above: alertAbove ? parseFloat(alertAbove) : null,
        alert_price_below: alertBelow ? parseFloat(alertBelow) : null,
      },
      {
        onSuccess: () => {
          setShowAlertModal(false);
          useToastStore.getState().addToast("success", "Alerts updated");
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to update alerts");
        },
      },
    );
  }

  const hasAlerts = item.alert_price_above !== null || item.alert_price_below !== null;
  const signals = getSignals(item);

  const changeColor =
    item.change_percent !== null
      ? item.change_percent > 0
        ? "text-emerald-500"
        : item.change_percent < 0
          ? "text-rose-500"
          : "text-[var(--text-secondary)]"
      : "text-[var(--text-secondary)]";

  const changePillBg =
    item.change_percent !== null
      ? item.change_percent > 0
        ? "bg-emerald-500/12"
        : item.change_percent < 0
          ? "bg-rose-500/12"
          : "bg-[var(--bg-tertiary)]"
      : "bg-[var(--bg-tertiary)]";

  const perfColor =
    item.performance_since_added !== null
      ? item.performance_since_added > 0
        ? "text-emerald-500"
        : item.performance_since_added < 0
          ? "text-rose-500"
          : "text-[var(--text-secondary)]"
      : "text-[var(--text-secondary)]";

  const rvolWidth = item.relative_volume
    ? Math.min((item.relative_volume / 3.0) * 100, 100)
    : 0;
  const rvolColor = item.relative_volume && item.relative_volume > 1.5
    ? "bg-amber-500"
    : "bg-[var(--text-tertiary)]";

  const modals = (
    <>
      <Modal
        open={showRemoveConfirm}
        onClose={() => setShowRemoveConfirm(false)}
        title="Remove Stock"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" fullWidth onClick={() => setShowRemoveConfirm(false)}>
              Cancel
            </Button>
            <Button variant="danger" fullWidth loading={removeItem.isPending} onClick={handleRemove}>
              Remove
            </Button>
          </div>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          Remove <span className="font-bold text-[var(--text-primary)]">{item.stock.ticker}</span> from this watchlist?
        </p>
      </Modal>

      <Modal
        open={showAlertModal}
        onClose={() => setShowAlertModal(false)}
        title={`Alerts for ${item.stock.ticker}`}
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" fullWidth onClick={() => setShowAlertModal(false)}>
              Cancel
            </Button>
            <Button fullWidth loading={updateItem.isPending} onClick={handleSaveAlerts}>
              Save
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input
            label="Alert Price Above"
            type="number"
            step="0.01"
            value={alertAbove}
            onChange={(e) => setAlertAbove(e.target.value)}
            placeholder="0.00"
          />
          <Input
            label="Alert Price Below"
            type="number"
            step="0.01"
            value={alertBelow}
            onChange={(e) => setAlertBelow(e.target.value)}
            placeholder="0.00"
          />
        </div>
      </Modal>
    </>
  );

  // ─── Mobile Card ───
  if (view === "card") {
    return (
      <>
        <div
          role="button"
          tabIndex={0}
          onClick={handleNavigate}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") handleNavigate(); }}
          className="group w-full cursor-pointer rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] p-3 text-left transition-all hover:bg-[var(--bg-tertiary)] active:scale-[0.98]"
        >
          {/* Top row: stock info + price */}
          <div className="flex items-start justify-between">
            <div className="min-w-0">
              <span className="text-base font-bold text-[var(--text-primary)]">
                {item.stock.ticker}
              </span>
              <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
                {item.stock.name}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="text-right">
                {item.latest_close !== null && (
                  <p className="font-data text-sm font-semibold text-[var(--text-primary)]">
                    {formatCurrency(item.latest_close)}
                  </p>
                )}
                {item.change_percent !== null && (
                  <span
                    className={cn(
                      "font-data inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                      changePillBg,
                      changeColor,
                    )}
                  >
                    {formatPercent(item.change_percent)}
                  </span>
                )}
              </div>
              {/* Action buttons */}
              <div className="flex shrink-0 items-center gap-0.5 opacity-60 group-hover:opacity-100">
                <button
                  onClick={(e) => { e.stopPropagation(); setShowAlertModal(true); }}
                  title="Edit alerts"
                  className={cn(
                    "rounded-md p-1 transition-colors hover:bg-[var(--bg-tertiary)]",
                    hasAlerts ? "text-amber-500" : "text-[var(--text-tertiary)]",
                  )}
                >
                  <Bell className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); setShowRemoveConfirm(true); }}
                  title="Remove"
                  className="rounded-md p-1 text-rose-500/60 transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Middle: sparkline */}
          {item.sparkline_data?.length >= 2 && (
            <div className="my-2 flex justify-center">
              <Sparkline data={item.sparkline_data} width={220} height={40} />
            </div>
          )}

          {/* Bottom row: signals + stats */}
          <div className="flex items-center justify-between">
            <div className="flex flex-wrap gap-1">
              {signals.map((s) => (
                <SignalBadge key={s} signal={s} />
              ))}
              {signals.length === 0 && (
                <span className="text-[10px] text-[var(--text-tertiary)]">No signals</span>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs">
              <div className="text-right">
                <span className="text-[var(--text-tertiary)]">Vol </span>
                <span className="font-data text-[var(--text-secondary)]">
                  {item.latest_volume ? formatCompactNumber(item.latest_volume) : "--"}
                </span>
              </div>
              {item.performance_since_added !== null && (
                <div className="text-right">
                  <span className="text-[var(--text-tertiary)]">Since </span>
                  <span className={cn("font-data font-medium", perfColor)}>
                    {formatPercent(item.performance_since_added)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
        {modals}
      </>
    );
  }

  // ─── Desktop Table Row ───
  return (
    <>
      <tr
        onClick={handleNavigate}
        className="group cursor-pointer border-b border-[var(--border-primary)] transition-colors hover:bg-[var(--bg-tertiary)] last:border-0"
      >
        {/* Stock */}
        <td className="px-4 py-2.5">
          <div>
            <span className="font-semibold text-[var(--text-primary)]">
              {item.stock.ticker}
            </span>
            <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
              {item.stock.name}
            </p>
          </div>
        </td>

        {/* 20D Chart */}
        <td className="px-3 py-2.5">
          {item.sparkline_data?.length >= 2 ? (
            <Sparkline data={item.sparkline_data} width={80} height={32} />
          ) : (
            <span className="text-xs text-[var(--text-tertiary)]">--</span>
          )}
        </td>

        {/* Price + change pill */}
        <td ref={priceRef} className="px-4 py-2.5">
          <div className="font-data text-sm font-medium text-[var(--text-primary)]">
            {item.latest_close !== null ? formatCurrency(item.latest_close) : "--"}
          </div>
          {item.change_percent !== null && (
            <span
              className={cn(
                "font-data inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                changePillBg,
                changeColor,
              )}
            >
              {formatPercent(item.change_percent)}
            </span>
          )}
        </td>

        {/* Volume + relative volume micro-bar */}
        <td className="px-4 py-2.5">
          <div className="font-data text-sm text-[var(--text-secondary)]">
            {item.latest_volume ? formatCompactNumber(item.latest_volume) : "--"}
          </div>
          {item.relative_volume !== null && (
            <div className="mt-0.5 h-1 w-12 overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
              <div
                className={cn("h-full rounded-full transition-all", rvolColor)}
                style={{ width: `${rvolWidth}%` }}
              />
            </div>
          )}
        </td>

        {/* Signals */}
        <td className="px-3 py-2.5">
          <div className="flex flex-wrap gap-1">
            {signals.map((s) => (
              <SignalBadge key={s} signal={s} />
            ))}
            {signals.length === 0 && (
              <span className="text-[10px] text-[var(--text-tertiary)]">--</span>
            )}
          </div>
        </td>

        {/* Since Added */}
        <td className={cn("font-data px-4 py-2.5 text-sm font-medium", perfColor)}>
          {item.performance_since_added !== null
            ? formatPercent(item.performance_since_added)
            : "--"}
        </td>

        {/* Actions */}
        <td className="px-3 py-2.5">
          <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              onClick={(e) => { e.stopPropagation(); setShowAlertModal(true); }}
              title="Edit alerts"
              className={cn(
                "rounded-md p-1.5 transition-colors hover:bg-[var(--bg-tertiary)]",
                hasAlerts ? "text-amber-500" : "text-[var(--text-tertiary)]",
              )}
            >
              <Bell className="h-4 w-4" />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setShowRemoveConfirm(true); }}
              title="Remove"
              className="rounded-md p-1.5 text-rose-500/60 transition-colors hover:bg-rose-500/10 hover:text-rose-500"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </td>
      </tr>
      {modals}
    </>
  );
}
