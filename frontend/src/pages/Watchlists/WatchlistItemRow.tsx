import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Trash2, Bell } from "lucide-react";
import { cn, formatCurrency, formatCompactNumber, formatPercent } from "@/lib/utils";
import { useRemoveWatchlistItem, useUpdateWatchlistItem } from "@/api/endpoints";
import { Button, Input, Modal } from "@/components/ui";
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
  const changeColor =
    item.change_percent !== null
      ? item.change_percent > 0
        ? "text-emerald-500"
        : item.change_percent < 0
          ? "text-rose-500"
          : "text-[var(--text-secondary)]"
      : "text-[var(--text-secondary)]";

  if (view === "card") {
    return (
      <>
        <button
          type="button"
          onClick={handleNavigate}
          className="w-full cursor-pointer rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-3 text-left transition-colors hover:bg-[var(--bg-tertiary)]"
        >
          <div className="mb-2 flex items-center justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-[var(--text-primary)]">
                  {item.stock.ticker}
                </span>
                {item.latest_close !== null && (
                  <span className="font-data text-sm font-medium text-[var(--text-primary)]">
                    {formatCurrency(item.latest_close)}
                  </span>
                )}
                {item.change_percent !== null && (
                  <span className={cn("font-data text-xs font-semibold", changeColor)}>
                    {formatPercent(item.change_percent)}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
                {item.stock.name}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowAlertModal(true);
                }}
                title="Edit alerts"
                className={cn(
                  "rounded-md p-1.5 transition-colors hover:bg-[var(--bg-tertiary)]",
                  hasAlerts ? "text-amber-500" : "text-[var(--text-tertiary)]",
                )}
              >
                <Bell className="h-4 w-4" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowRemoveConfirm(true);
                }}
                title="Remove"
                className="rounded-md p-1.5 text-rose-500 transition-colors hover:bg-rose-500/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div>
              <p className="text-[var(--text-secondary)]">Sector</p>
              <p className="font-medium text-[var(--text-primary)] truncate">
                {item.stock.sector || "--"}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">Volume</p>
              <p className="font-data font-medium text-[var(--text-primary)]">
                {item.latest_volume ? formatCompactNumber(item.latest_volume) : "--"}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">Alerts</p>
              <p className="font-data font-medium text-[var(--text-primary)]">
                {hasAlerts ? (
                  <span className="text-amber-500">Active</span>
                ) : "--"}
              </p>
            </div>
          </div>
        </button>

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
  }

  // Table row view
  return (
    <>
      <tr
        onClick={handleNavigate}
        className="cursor-pointer border-b border-[var(--border-primary)] transition-colors hover:bg-[var(--bg-tertiary)] last:border-0"
      >
        <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
          {item.stock.ticker}
        </td>
        <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">
          {item.stock.name}
        </td>
        <td className="font-data px-4 py-3 text-sm text-[var(--text-primary)]">
          {item.latest_close !== null ? formatCurrency(item.latest_close) : "--"}
        </td>
        <td className={cn("font-data px-4 py-3 text-sm font-medium", changeColor)}>
          {item.change_percent !== null ? formatPercent(item.change_percent) : "--"}
        </td>
        <td className="font-data px-4 py-3 text-sm text-[var(--text-secondary)]">
          {item.latest_volume ? formatCompactNumber(item.latest_volume) : "--"}
        </td>
        <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
          {hasAlerts ? (
            <span className="text-amber-500">
              {item.alert_price_above !== null && `Above ${formatCurrency(item.alert_price_above)}`}
              {item.alert_price_above !== null && item.alert_price_below !== null && " · "}
              {item.alert_price_below !== null && `Below ${formatCurrency(item.alert_price_below)}`}
            </span>
          ) : "--"}
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-1">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowAlertModal(true);
              }}
              title="Edit alerts"
              className={cn(
                "rounded-md p-1.5 transition-colors hover:bg-[var(--bg-tertiary)]",
                hasAlerts ? "text-amber-500" : "text-[var(--text-tertiary)]",
              )}
            >
              <Bell className="h-4 w-4" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowRemoveConfirm(true);
              }}
              title="Remove"
              className="rounded-md p-1.5 text-rose-500 transition-colors hover:bg-rose-500/10"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </td>
      </tr>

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
}
