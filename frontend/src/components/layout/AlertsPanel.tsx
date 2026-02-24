import { m, AnimatePresence } from "framer-motion";
import { X, TrendingUp, TrendingDown, CheckCheck, Bell } from "lucide-react";
import { overlayVariants, drawerVariants } from "@/components/motion";
import {
  usePriceAlerts,
  useMarkAlertsRead,
  useMarkAlertRead,
} from "@/api/endpoints";
import { formatCurrency, formatRelativeTime } from "@/lib/utils";
import type { PriceAlert } from "@/types";

interface AlertsPanelProps {
  open: boolean;
  onClose: () => void;
}

function AlertRow({
  alert,
  onMarkRead,
}: {
  alert: PriceAlert;
  onMarkRead: (id: number) => void;
}) {
  const isAbove = alert.alert_type === "ABOVE";

  return (
    <button
      onClick={() => !alert.is_read && onMarkRead(alert.id)}
      className={`flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition-colors ${
        alert.is_read
          ? "opacity-60"
          : "bg-[var(--bg-tertiary)] hover:bg-[var(--bg-tertiary)]/80"
      }`}
    >
      <div
        className={`mt-0.5 rounded-md p-1.5 ${
          isAbove
            ? "bg-emerald-500/10 text-emerald-500"
            : "bg-rose-500/10 text-rose-500"
        }`}
      >
        {isAbove ? (
          <TrendingUp className="h-4 w-4" />
        ) : (
          <TrendingDown className="h-4 w-4" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[var(--text-primary)]">
            {alert.stock.ticker}
          </span>
          {!alert.is_read && (
            <span className="h-2 w-2 rounded-full bg-accent" />
          )}
        </div>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          {isAbove ? "Crossed above" : "Dropped below"}{" "}
          {formatCurrency(alert.threshold_price)} — hit{" "}
          {formatCurrency(alert.triggered_price)}
        </p>
        <p className="mt-1 text-xs text-[var(--text-tertiary)]">
          {formatRelativeTime(alert.created_at)}
        </p>
      </div>
    </button>
  );
}

export default function AlertsPanel({ open, onClose }: AlertsPanelProps) {
  const { data, isLoading } = usePriceAlerts();
  const markAllRead = useMarkAlertsRead();
  const markOneRead = useMarkAlertRead();

  const alerts = data?.results ?? [];
  const hasUnread = alerts.some((a) => !a.is_read);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Overlay */}
          <m.div
            key="alerts-overlay"
            variants={overlayVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/40"
          />

          {/* Panel */}
          <m.aside
            key="alerts-panel"
            variants={drawerVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed right-0 top-0 z-50 flex h-full w-96 max-w-[calc(100vw-2rem)] flex-col border-l border-[var(--border-primary)] bg-[var(--bg-secondary)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--border-primary)] px-4 py-3">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                Price Alerts
              </h2>
              <div className="flex items-center gap-2">
                {hasUnread && (
                  <button
                    onClick={() => markAllRead.mutate()}
                    disabled={markAllRead.isPending}
                    className="rounded-md px-2 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
                  >
                    <CheckCheck className="mr-1 inline-block h-3.5 w-3.5" />
                    Mark All Read
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)]"
                  aria-label="Close alerts"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-3">
              {isLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-16 animate-pulse rounded-lg bg-[var(--bg-tertiary)]"
                    />
                  ))}
                </div>
              ) : alerts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Bell className="mb-3 h-10 w-10 text-[var(--text-tertiary)]" />
                  <p className="font-medium text-[var(--text-primary)]">
                    No alerts yet
                  </p>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Set price alerts on watchlist items to get notified.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {alerts.map((alert) => (
                    <AlertRow
                      key={alert.id}
                      alert={alert}
                      onMarkRead={(id) => markOneRead.mutate(id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </m.aside>
        </>
      )}
    </AnimatePresence>
  );
}
