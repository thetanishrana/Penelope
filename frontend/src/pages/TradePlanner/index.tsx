import { useEffect, useCallback, useState, useRef } from "react";
import { useParams, useSearch } from "@tanstack/react-router";
import { LineChart } from "lucide-react";
import {
  useSetup,
  useStockBars,
  useFetchStockBars,
  useTradePlan,
  useSuggestLevels,
  useCurrentUser,
  useStocks,
} from "@/api/endpoints";
import { extractEmaData } from "@/lib/chartData";
import { useTradeFormStore } from "@/stores/tradeFormStore";
import { PageHeader } from "@/components/ui";
import PlanChartV2 from "@/components/charts/PlanChartV2";
import PlanToolbar, { type PlacementMode } from "./PlanToolbar";
import FloatingSummary from "./FloatingSummary";
import StockSearch from "./StockSearch";

export default function TradePlanner() {
  const params = useParams({ strict: false });
  const search = useSearch({ strict: false }) as { setup?: string; ticker?: string };
  const id = (params as { id?: string }).id;
  const setupId = search.setup;
  const tickerParam = search.ticker;

  const planId = id ? parseInt(id, 10) : null;
  const setupIdNum = setupId ? parseInt(setupId, 10) : null;

  // Fetch setup data if coming from Discover
  const { data: setup, isLoading: setupLoading } = useSetup(setupIdNum ?? 0);

  // Fetch existing plan if editing
  const { data: existingPlan, isLoading: planLoading } = useTradePlan(planId ?? 0);

  const { data: currentUser } = useCurrentUser();

  // Ticker search for ?ticker= param
  const { data: tickerResults } = useStocks(
    tickerParam && !setupIdNum && !planId ? { search: tickerParam } : undefined,
  );

  const {
    entryPrice,
    stopLoss,
    targetPrice,
    selectedStock,
    setField,
    setSelectedStock,
    initializeForm,
    reset,
  } = useTradeFormStore();

  // Initialize account settings from user profile before any form initialization
  useEffect(() => {
    if (currentUser) {
      useTradeFormStore.getState().setField("accountSize", currentUser.account_size);
      useTradeFormStore.getState().setField("riskPercent", currentUser.default_risk_percent);
    }
  }, [currentUser]);

  const [activeMode, setActiveMode] = useState<PlacementMode>(null);
  const [suggestions, setSuggestions] = useState<{
    stop?: number;
    target?: number;
    stopReasoning?: string;
    targetReasoning?: string;
  }>({});

  const suggestLevels = useSuggestLevels();

  // Auto-select stock from ?ticker= param
  const tickerAutoSelected = useRef(false);
  useEffect(() => {
    if (
      tickerParam &&
      !setupIdNum &&
      !planId &&
      !selectedStock &&
      tickerResults?.results &&
      tickerResults.results.length > 0 &&
      !tickerAutoSelected.current
    ) {
      const exactMatch = tickerResults.results.find(
        (s) => s.ticker.toUpperCase() === tickerParam.toUpperCase(),
      );
      if (exactMatch) {
        setSelectedStock(exactMatch);
        tickerAutoSelected.current = true;
      }
    }
  }, [tickerParam, setupIdNum, planId, selectedStock, tickerResults, setSelectedStock]);

  // Clear active mode and suggestions when stock is dismissed
  useEffect(() => {
    if (!selectedStock) {
      setActiveMode(null);
      setSuggestions({});
    }
  }, [selectedStock]);

  // Fetch bars for the selected stock
  const { data: stockBars, isLoading: barsLoading } = useStockBars(
    selectedStock?.ticker ?? "",
  );

  // On-demand bar fetch when DB has no bars for this stock
  const fetchBars = useFetchStockBars();
  const fetchAttempted = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (
      selectedStock &&
      !barsLoading &&
      stockBars &&
      stockBars.length === 0 &&
      !fetchBars.isPending &&
      !fetchAttempted.current.has(selectedStock.ticker)
    ) {
      fetchAttempted.current.add(selectedStock.ticker);
      fetchBars.mutate(selectedStock.ticker);
    }
  }, [selectedStock, barsLoading, stockBars, fetchBars]);

  // Initialize form from setup or existing plan (single authority)
  useEffect(() => {
    if (setup) {
      initializeForm({
        entryPrice: setup.suggested_entry,
        stopLoss: setup.suggested_stop,
        targetPrice: setup.suggested_target,
        stock: setup.stock,
        setupType: setup.setup_type,
      });
    } else if (existingPlan) {
      initializeForm({
        entryPrice: existingPlan.entry_price,
        stopLoss: existingPlan.stop_loss,
        targetPrice: existingPlan.target_price,
        stock: existingPlan.stock,
        notes: existingPlan.notes ?? undefined,
      });
    }
  }, [setup, existingPlan, initializeForm]);

  // Reset form on unmount
  useEffect(() => {
    return () => {
      reset();
    };
  }, [reset]);

  const isLoading = setupLoading || planLoading;

  // Build chart bars
  const bars = (stockBars ?? []).map((bar) => ({
    time: bar.time,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    volume: bar.volume,
  }));

  const emaData = extractEmaData(stockBars);

  // Mode-based price placement
  const handlePricePlace = useCallback(
    (mode: "entry" | "stop" | "target", price: number) => {
      switch (mode) {
        case "entry":
          setField("entryPrice", price);
          break;
        case "stop":
          setField("stopLoss", price);
          break;
        case "target":
          setField("targetPrice", price);
          break;
      }
      setActiveMode(null); // Clear mode after placement
    },
    [setField],
  );

  // Suggest handlers
  const handleSuggestStop = useCallback(() => {
    if (suggestions.stop) {
      setSuggestions((prev) => ({ ...prev, stop: undefined, stopReasoning: undefined }));
      return;
    }
    if (!selectedStock || entryPrice <= 0) return;
    suggestLevels.mutate(
      {
        ticker: selectedStock.ticker,
        entry_price: entryPrice,
        setup_type: useTradeFormStore.getState().setupType ?? undefined,
      },
      {
        onSuccess: (data) => {
          setSuggestions((prev) => ({
            ...prev,
            stop: data.suggested_stop,
            stopReasoning: data.stop_reasoning,
          }));
        },
      },
    );
  }, [selectedStock, entryPrice, suggestLevels, suggestions.stop]);

  const handleSuggestTarget = useCallback(() => {
    if (suggestions.target) {
      setSuggestions((prev) => ({ ...prev, target: undefined, targetReasoning: undefined }));
      return;
    }
    if (!selectedStock || entryPrice <= 0) return;
    suggestLevels.mutate(
      {
        ticker: selectedStock.ticker,
        entry_price: entryPrice,
        setup_type: useTradeFormStore.getState().setupType ?? undefined,
      },
      {
        onSuccess: (data) => {
          setSuggestions((prev) => ({
            ...prev,
            target: data.suggested_target,
            targetReasoning: data.target_reasoning,
          }));
        },
      },
    );
  }, [selectedStock, entryPrice, suggestLevels, suggestions.target]);

  const handleAcceptSuggestedStop = useCallback(() => {
    if (suggestions.stop) {
      setField("stopLoss", suggestions.stop);
      setSuggestions((prev) => ({ ...prev, stop: undefined, stopReasoning: undefined }));
    }
  }, [suggestions.stop, setField]);

  const handleAcceptSuggestedTarget = useCallback(() => {
    if (suggestions.target) {
      setField("targetPrice", suggestions.target);
      setSuggestions((prev) => ({ ...prev, target: undefined, targetReasoning: undefined }));
    }
  }, [suggestions.target, setField]);

  return (
    <div className="flex h-full flex-col">
      {/* Page Header with Stock Search */}
      <div className="mb-3 flex items-center justify-between">
        <PageHeader
          icon={<LineChart className="h-8 w-8" />}
          title="Trade Planner"
          subtitle={
            setup
              ? `Planning from ${setup.stock.ticker} setup`
              : existingPlan
                ? `Editing plan #${existingPlan.id}`
                : "Chart-first trade planning"
          }
        />
        {selectedStock && <StockSearch />}
      </div>

      {/* Chart-first layout */}
      <div className="relative flex-1 overflow-hidden rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]">
        {isLoading || barsLoading ? (
          <div className="flex h-full min-h-[500px] items-center justify-center">
            <div className="text-center">
              <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              <p className="text-sm text-[var(--text-secondary)]">
                Loading chart data...
              </p>
            </div>
          </div>
        ) : fetchBars.isPending ? (
          <div className="flex h-full min-h-[500px] items-center justify-center">
            <div className="text-center">
              <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              <p className="text-sm text-[var(--text-secondary)]">
                Fetching market data...
              </p>
              <p className="mt-1 text-xs text-[var(--text-tertiary)]">
                Downloading historical bars for {selectedStock?.ticker}
              </p>
            </div>
          </div>
        ) : bars.length > 0 ? (
          <div className="relative h-full min-h-[500px]">
            <PlanChartV2
              bars={bars}
              emaData={emaData}
              entryPrice={entryPrice}
              stopLoss={stopLoss}
              targetPrice={targetPrice}
              activeMode={activeMode}
              onPricePlace={handlePricePlace}
              suggestedStop={suggestions.stop}
              suggestedTarget={suggestions.target}
              stopReasoning={suggestions.stopReasoning}
              targetReasoning={suggestions.targetReasoning}
              onAcceptSuggestedStop={handleAcceptSuggestedStop}
              onAcceptSuggestedTarget={handleAcceptSuggestedTarget}
            />
            <FloatingSummary
              setup={setup ?? null}
              planId={planId}
              planStatus={existingPlan?.status ?? null}
            />
          </div>
        ) : selectedStock && fetchBars.isError ? (
          <div className="flex h-full min-h-[500px] items-center justify-center">
            <div className="text-center">
              <LineChart className="mx-auto mb-3 h-10 w-10 text-red-400" />
              <p className="text-sm text-[var(--text-secondary)]">
                Failed to fetch market data for {selectedStock.ticker}
              </p>
              <button
                onClick={() => {
                  fetchAttempted.current.delete(selectedStock.ticker);
                  fetchBars.mutate(selectedStock.ticker);
                }}
                className="mt-3 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90"
              >
                Retry
              </button>
            </div>
          </div>
        ) : (
          <div className="flex h-full min-h-[500px] items-center justify-center">
            {selectedStock ? (
              <div className="text-center">
                <LineChart className="mx-auto mb-3 h-10 w-10 text-[var(--text-tertiary)]" />
                <p className="text-sm text-[var(--text-secondary)]">
                  No chart data available for this stock
                </p>
              </div>
            ) : (
              <StockSearch variant="hero" />
            )}
          </div>
        )}
      </div>

      {/* Toolbar below chart */}
      <div className="mt-3">
        <PlanToolbar
          activeMode={activeMode}
          onModeChange={setActiveMode}
          onSuggestStop={handleSuggestStop}
          onSuggestTarget={handleSuggestTarget}
          isSuggesting={suggestLevels.isPending}
          disabled={!selectedStock}
        />
      </div>
    </div>
  );
}
