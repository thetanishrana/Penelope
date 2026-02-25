import { useState, useEffect } from "react";
import { useParams, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Bell,
  Trash2,
  TrendingUp,
  Calendar,
  DollarSign,
  BarChart3,
} from "lucide-react";
import { cn, formatCurrency, formatCompactNumber, formatPercent } from "@/lib/utils";
import { Button, Input, Modal } from "@/components/ui";
import CandlestickChart from "@/components/charts/CandlestickChart";
import IndicatorPanel from "@/components/charts/IndicatorPanel";
import {
  useWatchlist,
  useStock,
  useStockBars,
  useUpdateWatchlistItem,
  useRemoveWatchlistItem,
} from "@/api/endpoints";
import { extractEmaData, extractRsiData, extractMacdData } from "@/lib/chartData";
import { useToastStore } from "@/stores/toastStore";

export default function WatchlistStockDetail() {
  const { watchlistId, ticker } = useParams({ strict: false }) as {
    watchlistId: string;
    ticker: string;
  };
  const navigate = useNavigate();
  const numericWatchlistId = Number(watchlistId);

  const { data: watchlist, isLoading: watchlistLoading } = useWatchlist(numericWatchlistId);
  const { data: stock, isLoading: stockLoading } = useStock(ticker);
  const { data: barsData, isLoading: barsLoading } = useStockBars(ticker);
  const updateItem = useUpdateWatchlistItem();
  const removeItem = useRemoveWatchlistItem();

  const [indicators, setIndicators] = useState({
    ema9: true,
    ema20: true,
    ema50: true,
    rsi: false,
    macd: false,
  });
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);

  const watchlistItem = watchlist?.items.find(
    (i) => i.stock.ticker.toUpperCase() === ticker.toUpperCase(),
  );

  const [alerts, setAlerts] = useState<{ above: string; below: string; initialized: boolean }>({
    above: "",
    below: "",
    initialized: false,
  });

  useEffect(() => {
    if (watchlistItem && !alerts.initialized) {
      setAlerts({
        above: watchlistItem.alert_price_above?.toString() ?? "",
        below: watchlistItem.alert_price_below?.toString() ?? "",
        initialized: true,
      });
    }
  }, [watchlistItem, alerts.initialized]);

  const bars = (barsData ?? []).map((bar) => ({
    time: bar.time,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    volume: bar.volume,
  }));

  const emaData = extractEmaData(barsData);
  const rsiData = extractRsiData(barsData);
  const macdData = extractMacdData(barsData);

  function handleSaveAlerts() {
    if (!watchlistItem) return;
    updateItem.mutate(
      {
        watchlist_id: numericWatchlistId,
        stock_id: watchlistItem.stock.id,
        alert_price_above: alerts.above ? parseFloat(alerts.above) : null,
        alert_price_below: alerts.below ? parseFloat(alerts.below) : null,
      },
      {
        onSuccess: () => {
          useToastStore.getState().addToast("success", "Alerts updated");
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to update alerts");
        },
      },
    );
  }

  function handleRemove() {
    if (!watchlistItem) return;
    removeItem.mutate(
      { watchlist_id: numericWatchlistId, stock_id: watchlistItem.stock.id },
      {
        onSuccess: () => {
          useToastStore.getState().addToast("success", `Removed ${ticker}`);
          navigate({ to: "/watchlists" });
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to remove stock");
        },
      },
    );
  }

  const isLoading = watchlistLoading || stockLoading;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-[var(--bg-tertiary)]" />
        <div className="h-[400px] animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]" />
        <div className="h-40 animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]" />
      </div>
    );
  }

  if (!watchlist || !watchlistItem || !stock) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => navigate({ to: "/watchlists" })}
          className="flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Watchlists
        </button>
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-12 text-center">
          <p className="text-sm text-[var(--text-secondary)]">
            Stock not found in this watchlist.
          </p>
          <Button className="mt-4" onClick={() => navigate({ to: "/watchlists" })}>
            Back to Watchlists
          </Button>
        </div>
      </div>
    );
  }

  const changeColor =
    watchlistItem.change_percent !== null
      ? watchlistItem.change_percent > 0
        ? "text-emerald-500"
        : watchlistItem.change_percent < 0
          ? "text-rose-500"
          : "text-[var(--text-secondary)]"
      : "text-[var(--text-secondary)]";

  const perfColor =
    watchlistItem.performance_since_added !== null
      ? watchlistItem.performance_since_added > 0
        ? "text-emerald-500"
        : watchlistItem.performance_since_added < 0
          ? "text-rose-500"
          : "text-[var(--text-secondary)]"
      : "text-[var(--text-secondary)]";

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            onClick={() => navigate({ to: "/watchlists" })}
            className="mb-1 flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to {watchlist.name}
          </button>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-6 w-6 text-accent" />
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">
              {stock.ticker}
            </h1>
            <span className="text-sm text-[var(--text-secondary)]">
              {stock.name}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="danger"
            onClick={() => setShowRemoveConfirm(true)}
          >
            <Trash2 className="mr-1.5 h-4 w-4" />
            Remove
          </Button>
        </div>
      </div>

      {/* Main Layout: Desktop = two columns, Mobile = single column */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
        {/* Left Column: Chart */}
        <div className="space-y-0">
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Price Chart
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {(["ema9", "ema20", "ema50", "rsi", "macd"] as const).map((key) => {
                  const map = {
                    ema9: { label: "EMA 9", color: "bg-amber-500" },
                    ema20: { label: "EMA 20", color: "bg-cobalt" },
                    ema50: { label: "EMA 50", color: "bg-orange-500" },
                    rsi: { label: "RSI", color: "bg-violet-500" },
                    macd: { label: "MACD", color: "bg-cobalt" },
                  } as const;
                  const { label: lbl, color: dotColor } = map[key];
                  return (
                    <button
                      key={key}
                      onClick={() =>
                        setIndicators((prev) => ({ ...prev, [key]: !prev[key] }))
                      }
                      className={cn(
                        "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                        indicators[key]
                          ? "bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
                          : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]",
                      )}
                    >
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full",
                          indicators[key] ? dotColor : "bg-[var(--text-tertiary)]",
                        )}
                      />
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
            {barsLoading ? (
              <div className="flex h-[400px] items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              </div>
            ) : bars.length > 0 ? (
              <>
                <CandlestickChart
                  bars={bars}
                  height={indicators.rsi || indicators.macd ? 340 : 400}
                  indicators={indicators}
                  emaData={emaData}
                />
                {indicators.rsi && rsiData.length > 0 && (
                  <IndicatorPanel
                    type="rsi"
                    data={rsiData}
                    height={100}
                    showTimeAxis={!indicators.macd || macdData.length === 0}
                  />
                )}
                {indicators.macd && macdData.length > 0 && (
                  <IndicatorPanel type="macd" data={macdData} height={100} showTimeAxis />
                )}
              </>
            ) : (
              <div className="flex h-[400px] items-center justify-center text-sm text-[var(--text-secondary)]">
                No chart data available
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Price info, Alerts, Watchlist info */}
        <div className="space-y-4">
          {/* Current Price Card */}
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Current Price
            </h3>
            {watchlistItem.latest_close !== null ? (
              <div className="space-y-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-data text-2xl font-bold text-[var(--text-primary)]">
                    {formatCurrency(watchlistItem.latest_close)}
                  </span>
                  {watchlistItem.change_percent !== null && (
                    <span className={cn("font-data text-sm font-semibold", changeColor)}>
                      {formatPercent(watchlistItem.change_percent)}
                    </span>
                  )}
                </div>
                {watchlistItem.latest_bar_date && (
                  <p className="text-xs text-[var(--text-tertiary)]">
                    As of {watchlistItem.latest_bar_date}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-primary)] pt-3">
                  <div>
                    <p className="text-xs text-[var(--text-secondary)]">Today's Range</p>
                    <p className="font-data text-sm font-medium text-[var(--text-primary)]">
                      {watchlistItem.latest_low !== null
                        ? formatCurrency(watchlistItem.latest_low)
                        : "--"}{" "}
                      -{" "}
                      {watchlistItem.latest_high !== null
                        ? formatCurrency(watchlistItem.latest_high)
                        : "--"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[var(--text-secondary)]">Volume</p>
                    <p className="font-data text-sm font-medium text-[var(--text-primary)]">
                      {watchlistItem.latest_volume
                        ? formatCompactNumber(watchlistItem.latest_volume)
                        : "--"}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-tertiary)]">
                No price data available
              </p>
            )}
          </div>

          {/* Price Alerts Card */}
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <Bell className="h-4 w-4" />
              Price Alerts
            </h3>
            <div className="space-y-3">
              <Input
                label="Alert Above"
                type="number"
                step="0.01"
                value={alerts.above}
                onChange={(e) => setAlerts((prev) => ({ ...prev, above: e.target.value }))}
                placeholder="0.00"
              />
              <Input
                label="Alert Below"
                type="number"
                step="0.01"
                value={alerts.below}
                onChange={(e) => setAlerts((prev) => ({ ...prev, below: e.target.value }))}
                placeholder="0.00"
              />
              <Button
                fullWidth
                loading={updateItem.isPending}
                onClick={handleSaveAlerts}
              >
                Save Alerts
              </Button>
            </div>
          </div>

          {/* Watchlist Info Card */}
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Watchlist Info
            </h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <Calendar className="h-3.5 w-3.5" />
                  Added
                </span>
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  {new Date(watchlistItem.added_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <DollarSign className="h-3.5 w-3.5" />
                  Added Price
                </span>
                <span className="font-data text-sm font-medium text-[var(--text-primary)]">
                  {watchlistItem.added_price !== null
                    ? formatCurrency(watchlistItem.added_price)
                    : "--"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <BarChart3 className="h-3.5 w-3.5" />
                  Since Added
                </span>
                <span className={cn("font-data text-sm font-semibold", perfColor)}>
                  {watchlistItem.performance_since_added !== null
                    ? formatPercent(watchlistItem.performance_since_added)
                    : "--"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Stock Info Card (full width below) */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Stock Info
        </h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Sector</p>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {stock.sector || "--"}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Industry</p>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {stock.industry || "--"}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Market Cap</p>
            <p className="text-sm font-medium font-data text-[var(--text-primary)]">
              {stock.market_cap ? formatCompactNumber(stock.market_cap) : "--"}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Exchange</p>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {stock.exchange || "--"}
            </p>
          </div>
        </div>
      </div>

      {/* Remove Confirmation Modal */}
      <Modal
        open={showRemoveConfirm}
        onClose={() => setShowRemoveConfirm(false)}
        title="Remove Stock"
        footer={
          <div className="flex gap-3">
            <Button
              variant="secondary"
              fullWidth
              onClick={() => setShowRemoveConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              fullWidth
              loading={removeItem.isPending}
              onClick={handleRemove}
            >
              Remove
            </Button>
          </div>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          Remove{" "}
          <span className="font-bold text-[var(--text-primary)]">{ticker}</span>{" "}
          from {watchlist.name}?
        </p>
      </Modal>
    </div>
  );
}
