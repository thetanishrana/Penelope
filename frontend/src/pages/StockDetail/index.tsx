import { useState } from "react";
import { useParams, useNavigate } from "@tanstack/react-router";
import { TrendingUp, ArrowRight, Calendar } from "lucide-react";
import { cn, formatCompactNumber } from "@/lib/utils";
import { PageHeader, Button, InfoTip } from "@/components/ui";
import CandlestickChart from "@/components/charts/CandlestickChart";
import IndicatorPanel from "@/components/charts/IndicatorPanel";
import WatchlistPicker from "@/components/WatchlistPicker";
import {
  useStock,
  useStockBars,
  useStockCatalysts,
} from "@/api/endpoints";
import { extractEmaData, extractRsiData, extractMacdData } from "@/lib/chartData";

const CATALYST_TYPE_COLORS: Record<string, string> = {
  earnings: "bg-cobalt/10 text-cobalt",
  dividend: "bg-emerald-500/10 text-emerald-500",
  split: "bg-amber-500/10 text-amber-500",
  fda: "bg-rose-500/10 text-rose-500",
  conference: "bg-violet-500/10 text-violet-500",
};

export default function StockDetail() {
  const { ticker } = useParams({ strict: false }) as { ticker: string };
  const navigate = useNavigate();
  const { data: stock, isLoading: stockLoading, isError } = useStock(ticker!);
  const { data: barsData, isLoading: barsLoading } = useStockBars(ticker!);
  const { data: catalysts } = useStockCatalysts(ticker!);

  const [indicators, setIndicators] = useState({
    ema9: true,
    ema20: true,
    ema50: true,
    rsi: false,
    macd: false,
  });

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

  if (isError) {
    return (
      <div className="space-y-4">
        <PageHeader
          icon={<TrendingUp className="h-8 w-8" />}
          title="Stock Not Found"
          subtitle={`Could not find stock with ticker "${ticker}"`}
        />
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-12 text-center">
          <p className="text-sm text-[var(--text-secondary)]">
            The stock you're looking for doesn't exist or has been removed.
          </p>
          <Button className="mt-4" onClick={() => navigate({ to: "/discover" })}>
            Back to Discover
          </Button>
        </div>
      </div>
    );
  }

  if (stockLoading) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-64 animate-pulse rounded-lg bg-[var(--bg-tertiary)]" />
        <div className="h-24 animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]" />
        <div className="h-[500px] animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]" />
        <div className="h-40 animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]" />
      </div>
    );
  }

  if (!stock) return null;

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <PageHeader
        icon={<TrendingUp className="h-8 w-8" />}
        title={stock.ticker}
        subtitle={stock.name}
        action={
          <div className="flex items-center gap-3">
            <WatchlistPicker stockId={stock.id} buttonVariant="full" />
            <Button
              iconRight={<ArrowRight className="h-4 w-4" />}
              onClick={() => navigate({ to: "/trade-planner" })}
            >
              Plan Trade
            </Button>
          </div>
        }
      />

      {/* Stock Info Card */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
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

      {/* Candlestick Chart */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Price Chart
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {(["ema9", "ema20", "ema50", "rsi", "macd"] as const).map((key) => {
              const map = {
                ema9: { label: "EMA 9", term: "ema_9", color: "bg-amber-500" },
                ema20: { label: "EMA 20", term: "ema_20", color: "bg-cobalt" },
                ema50: { label: "EMA 50", term: "ema_50", color: "bg-orange-500" },
                rsi: { label: "RSI", term: "rsi_14", color: "bg-violet-500" },
                macd: { label: "MACD", term: "macd", color: "bg-cobalt" },
              } as const;
              const { label: lbl, term, color: dotColor } = map[key];
              return (
                <div key={key} className="flex items-center gap-1">
                  <button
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
                  <InfoTip term={term} side="bottom" />
                </div>
              );
            })}
          </div>
        </div>
        {barsLoading ? (
          <div className="flex h-[500px] items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        ) : bars.length > 0 ? (
          <>
            <CandlestickChart
              bars={bars}
              height={indicators.rsi || indicators.macd ? 400 : 500}
              indicators={indicators}
              emaData={emaData}
            />
            {indicators.rsi && rsiData.length > 0 && (
              <IndicatorPanel type="rsi" data={rsiData} height={120} showTimeAxis={!indicators.macd || macdData.length === 0} />
            )}
            {indicators.macd && macdData.length > 0 && (
              <IndicatorPanel type="macd" data={macdData} height={120} showTimeAxis />
            )}
          </>
        ) : (
          <div className="flex h-[500px] items-center justify-center text-sm text-[var(--text-secondary)]">
            No chart data available
          </div>
        )}
      </div>

      {/* Catalysts */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-5">
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Catalysts <InfoTip term="catalyst" />
        </h3>
        {!catalysts || catalysts.length === 0 ? (
          <div className="py-6 text-center text-sm text-[var(--text-tertiary)]">
            No upcoming catalysts
          </div>
        ) : (
          <div className="space-y-2">
            {catalysts.map((cat) => (
              <div
                key={cat.id}
                className="flex items-start gap-3 rounded-lg bg-[var(--bg-tertiary)] p-3"
              >
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize",
                    CATALYST_TYPE_COLORS[cat.catalyst_type.toLowerCase()] ??
                      "bg-[var(--bg-secondary)] text-[var(--text-secondary)]",
                  )}
                >
                  {cat.catalyst_type.replace(/_/g, " ")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-[var(--text-primary)]">
                    {cat.description}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1 text-xs text-[var(--text-secondary)]">
                  <Calendar className="h-3 w-3" />
                  {cat.event_date}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
