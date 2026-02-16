import { useEffect, useCallback } from "react";
import { useParams, useSearch } from "@tanstack/react-router";
import { LineChart } from "lucide-react";
import { useSetup, useSetupChartData, useTradePlan } from "@/api/endpoints";
import { extractEmaData } from "@/lib/chartData";
import { useTradeFormStore } from "@/stores/tradeFormStore";
import { PageHeader } from "@/components/ui";
import PlanChart from "@/components/charts/PlanChart";
import PlanForm from "./PlanForm";

export default function TradePlanner() {
  const params = useParams({ strict: false });
  const search = useSearch({ strict: false }) as { setup?: string };
  const id = (params as { id?: string }).id;
  const setupId = search.setup;

  const planId = id ? parseInt(id, 10) : null;
  const setupIdNum = setupId ? parseInt(setupId, 10) : null;

  // Fetch setup data if coming from a setup
  const { data: setup, isLoading: setupLoading } = useSetup(setupIdNum ?? 0);
  const { data: setupChartData, isLoading: chartDataLoading } =
    useSetupChartData(setupIdNum ?? setup?.id ?? 0);

  // Fetch existing plan if editing
  const { data: existingPlan, isLoading: planLoading } = useTradePlan(
    planId ?? 0,
  );

  const { entryPrice, stopLoss, targetPrice, setField, reset } =
    useTradeFormStore();

  // Populate form from existing plan
  useEffect(() => {
    if (existingPlan) {
      setField("entryPrice", existingPlan.entry_price);
      setField("stopLoss", existingPlan.stop_loss);
      setField("targetPrice", existingPlan.target_price);
    }
  }, [existingPlan, setField]);

  // Reset form on unmount
  useEffect(() => {
    return () => {
      reset();
    };
  }, [reset]);

  const isLoading = setupLoading || chartDataLoading || planLoading;

  // Build chart bars
  const bars = (setupChartData ?? []).map((bar) => ({
    time: bar.time,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    volume: bar.volume,
  }));

  const emaData = extractEmaData(setupChartData);

  const handleEntryChange = useCallback(
    (price: number) => setField("entryPrice", price),
    [setField],
  );
  const handleStopChange = useCallback(
    (price: number) => setField("stopLoss", price),
    [setField],
  );
  const handleTargetChange = useCallback(
    (price: number) => setField("targetPrice", price),
    [setField],
  );

  return (
    <div className="flex h-full flex-col">
      {/* Page Header */}
      <div className="mb-4">
        <PageHeader
          icon={<LineChart className="h-8 w-8" />}
          title="Trade Planner"
          subtitle={
            setup
              ? `Planning trade for ${setup.stock.ticker}`
              : existingPlan
                ? `Editing plan #${existingPlan.id}`
                : "Plan and size your trades with precision"
          }
        />
      </div>

      {/* Split Layout */}
      <div className="flex flex-1 flex-col gap-4 lg:flex-row lg:overflow-hidden">
        {/* Left: Chart (65%) */}
        <div data-tour="planner-chart" className="flex-1 overflow-hidden rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] lg:w-[65%]">
          {isLoading ? (
            <div className="flex h-full min-h-[400px] items-center justify-center">
              <div className="text-center">
                <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                <p className="text-sm text-[var(--text-secondary)]">
                  Loading chart data...
                </p>
              </div>
            </div>
          ) : bars.length > 0 ? (
            <div className="h-full min-h-[400px] p-2">
              <PlanChart
                bars={bars}
                emaData={emaData}
                entryPrice={entryPrice}
                stopLoss={stopLoss}
                targetPrice={targetPrice}
                onEntryChange={handleEntryChange}
                onStopChange={handleStopChange}
                onTargetChange={handleTargetChange}
              />
            </div>
          ) : (
            <div className="flex h-full min-h-[400px] items-center justify-center">
              <div className="text-center">
                <LineChart className="mx-auto mb-3 h-10 w-10 text-[var(--text-tertiary)]" />
                <p className="text-sm text-[var(--text-secondary)]">
                  Select a stock or load a setup to view the chart
                </p>
                <p className="mt-1 text-xs text-[var(--text-tertiary)]">
                  Price annotations will sync with the form inputs
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Form Panel (35%) */}
        <div data-tour="planner-form" className="overflow-hidden rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] lg:w-[35%]">
          <PlanForm setup={setup ?? null} existingPlan={existingPlan ?? null} />
        </div>
      </div>
    </div>
  );
}
