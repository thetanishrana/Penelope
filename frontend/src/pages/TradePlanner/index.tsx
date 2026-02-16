import { useEffect, useCallback, useState } from "react";
import { useParams, useSearch } from "@tanstack/react-router";
import { LineChart } from "lucide-react";
import {
  useSetup,
  useStockBars,
  useTradePlan,
  useSuggestLevels,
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
  const search = useSearch({ strict: false }) as { setup?: string };
  const id = (params as { id?: string }).id;
  const setupId = search.setup;

  const planId = id ? parseInt(id, 10) : null;
  const setupIdNum = setupId ? parseInt(setupId, 10) : null;

  // Fetch setup data if coming from Discover
  const { data: setup, isLoading: setupLoading } = useSetup(setupIdNum ?? 0);

  // Fetch existing plan if editing
  const { data: existingPlan, isLoading: planLoading } = useTradePlan(planId ?? 0);

  const {
    entryPrice,
    stopLoss,
    targetPrice,
    selectedStock,
    setField,
    setSelectedStock,
    setSetupType,
    reset,
  } = useTradeFormStore();

  const [activeMode, setActiveMode] = useState<PlacementMode>(null);
  const [suggestedStop, setSuggestedStop] = useState<number | undefined>();
  const [suggestedTarget, setSuggestedTarget] = useState<number | undefined>();
  const [stopReasoning, setStopReasoning] = useState<string | undefined>();
  const [targetReasoning, setTargetReasoning] = useState<string | undefined>();

  const suggestLevels = useSuggestLevels();

  // Fetch bars for the selected stock
  const { data: stockBars, isLoading: barsLoading } = useStockBars(
    selectedStock?.ticker ?? "",
  );

  // Populate from setup
  useEffect(() => {
    if (setup) {
      setField("entryPrice", setup.suggested_entry);
      setField("stopLoss", setup.suggested_stop);
      setField("targetPrice", setup.suggested_target);
      setSelectedStock(setup.stock);
      setSetupType(setup.setup_type);
    }
  }, [setup, setField, setSelectedStock, setSetupType]);

  // Populate from existing plan
  useEffect(() => {
    if (existingPlan) {
      setField("entryPrice", existingPlan.entry_price);
      setField("stopLoss", existingPlan.stop_loss);
      setField("targetPrice", existingPlan.target_price);
      setSelectedStock(existingPlan.stock);
      if (existingPlan.notes) {
        useTradeFormStore.getState().setNotes(existingPlan.notes);
      }
    }
  }, [existingPlan, setField, setSelectedStock]);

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
    if (!selectedStock || entryPrice <= 0) return;
    suggestLevels.mutate(
      {
        ticker: selectedStock.ticker,
        entry_price: entryPrice,
        setup_type: useTradeFormStore.getState().setupType ?? undefined,
      },
      {
        onSuccess: (data) => {
          setSuggestedStop(data.suggested_stop);
          setStopReasoning(data.stop_reasoning);
          if (data.suggested_target) {
            setSuggestedTarget(data.suggested_target);
            setTargetReasoning(data.target_reasoning);
          }
        },
      },
    );
  }, [selectedStock, entryPrice, suggestLevels]);

  const handleSuggestTarget = useCallback(() => {
    if (!selectedStock || entryPrice <= 0) return;
    suggestLevels.mutate(
      {
        ticker: selectedStock.ticker,
        entry_price: entryPrice,
        setup_type: useTradeFormStore.getState().setupType ?? undefined,
      },
      {
        onSuccess: (data) => {
          setSuggestedTarget(data.suggested_target);
          setTargetReasoning(data.target_reasoning);
          if (data.suggested_stop) {
            setSuggestedStop(data.suggested_stop);
            setStopReasoning(data.stop_reasoning);
          }
        },
      },
    );
  }, [selectedStock, entryPrice, suggestLevels]);

  const handleAcceptSuggestedStop = useCallback(() => {
    if (suggestedStop) {
      setField("stopLoss", suggestedStop);
      setSuggestedStop(undefined);
      setStopReasoning(undefined);
    }
  }, [suggestedStop, setField]);

  const handleAcceptSuggestedTarget = useCallback(() => {
    if (suggestedTarget) {
      setField("targetPrice", suggestedTarget);
      setSuggestedTarget(undefined);
      setTargetReasoning(undefined);
    }
  }, [suggestedTarget, setField]);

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
        {!setup && <StockSearch />}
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
              suggestedStop={suggestedStop}
              suggestedTarget={suggestedTarget}
              stopReasoning={stopReasoning}
              targetReasoning={targetReasoning}
              onAcceptSuggestedStop={handleAcceptSuggestedStop}
              onAcceptSuggestedTarget={handleAcceptSuggestedTarget}
            />
            <FloatingSummary setup={setup ?? null} />
          </div>
        ) : (
          <div className="flex h-full min-h-[500px] items-center justify-center">
            <div className="text-center">
              <LineChart className="mx-auto mb-3 h-10 w-10 text-[var(--text-tertiary)]" />
              <p className="text-sm text-[var(--text-secondary)]">
                {selectedStock
                  ? "No chart data available for this stock"
                  : "Search and select a stock to begin"}
              </p>
              <p className="mt-1 text-xs text-[var(--text-tertiary)]">
                Use the toolbar below to place entry, stop, and target levels
              </p>
            </div>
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
        />
      </div>
    </div>
  );
}
