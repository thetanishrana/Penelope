import { useState, useEffect, useCallback, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { Save, Play, Search } from "lucide-react";
import { dropdownVariants } from "@/components/motion";
import { Button, Input, InfoTip } from "@/components/ui";
import { SETUP_TYPE_LABELS } from "@/lib/constants";
import { useToastStore } from "@/stores/toastStore";
import { useTradeFormStore } from "@/stores/tradeFormStore";
import { useAuthStore } from "@/stores/authStore";
import {
  useStocks,
  useCreateTradePlan,
  useCreatePlanFromSetup,
  useActivatePlan,
} from "@/api/endpoints";
import PositionSizer from "./PositionSizer";
import RiskOverlay from "./RiskOverlay";
import UpcomingCatalysts from "./UpcomingCatalysts";
import type { Setup, Stock, TradePlan } from "@/types";

interface PlanFormProps {
  setup: Setup | null;
  existingPlan: TradePlan | null;
}

export default function PlanForm({ setup, existingPlan }: PlanFormProps) {
  const navigate = useNavigate();
  const {
    entryPrice,
    stopLoss,
    targetPrice,
    accountSize,
    riskPercent,
    shares,
    riskAmount,
    riskReward,
    setField,
    calculatePosition,
    reset,
  } = useTradeFormStore();

  const { user } = useAuthStore();
  const createPlan = useCreateTradePlan();
  const createFromSetup = useCreatePlanFromSetup();
  const activatePlan = useActivatePlan();

  const [selectedStock, setSelectedStock] = useState<Stock | null>(
    setup?.stock ?? null,
  );
  const [stockSearch, setStockSearch] = useState(setup?.stock.ticker ?? "");
  const [showStockDropdown, setShowStockDropdown] = useState(false);
  const [notes, setNotes] = useState("");

  const { data: stockResults } = useStocks(
    stockSearch.length >= 1
      ? { search: stockSearch }
      : undefined,
  );

  // Initialize notes from existing plan
  useEffect(() => {
    if (existingPlan) {
      setNotes(existingPlan.notes || "");
    }
  }, [existingPlan]);

  // Initialize from setup
  useEffect(() => {
    if (setup) {
      setField("entryPrice", setup.suggested_entry);
      setField("stopLoss", setup.suggested_stop);
      setField("targetPrice", setup.suggested_target);
      setSelectedStock(setup.stock);
      setStockSearch(setup.stock.ticker);
    }
  }, [setup, setField]);

  // Initialize from user settings
  useEffect(() => {
    if (user) {
      if (user.account_size > 0) {
        setField("accountSize", user.account_size);
      }
      if (user.default_risk_percent > 0) {
        setField("riskPercent", user.default_risk_percent);
      }
    }
  }, [user, setField]);

  // Recalculate on any input change
  useEffect(() => {
    calculatePosition();
  }, [entryPrice, stopLoss, targetPrice, accountSize, riskPercent, calculatePosition]);

  const handleStockSelect = useCallback(
    (stock: Stock) => {
      setSelectedStock(stock);
      setStockSearch(stock.ticker);
      setShowStockDropdown(false);
    },
    [],
  );

  async function handleSave(activate: boolean) {
    if (!selectedStock) return;

    try {
      let plan: TradePlan;
      if (setup) {
        plan = await createFromSetup.mutateAsync({
          setup_id: setup.id,
          account_size: accountSize,
          risk_percent: riskPercent,
        });
      } else {
        plan = await createPlan.mutateAsync({
          stock_id: selectedStock.id,
          entry_price: entryPrice,
          stop_loss: stopLoss,
          target_price: targetPrice,
          shares,
          risk_amount: riskAmount,
          risk_reward_ratio: riskReward,
          notes,
        });
      }

      if (activate) {
        await activatePlan.mutateAsync({
          id: plan.id,
          actual_entry_price: entryPrice,
        });
        useToastStore.getState().addToast("success", "Trade plan saved & activated!");
      } else {
        useToastStore.getState().addToast("success", "Trade plan saved!");
      }

      reset();
      navigate({ to: "/portfolio" });
    } catch {
      useToastStore.getState().addToast("error", "Failed to save trade plan.");
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    handleSave(false);
  }

  const isSaving = createPlan.isPending || createFromSetup.isPending || activatePlan.isPending;
  const canSave = selectedStock && entryPrice > 0 && stopLoss > 0 && shares > 0;

  return (
    <form onSubmit={handleSubmit} className="flex h-full flex-col overflow-y-auto">
      <div className="flex-1 space-y-5 p-5">
        {/* Stock Selector */}
        {!setup && (
          <div className="relative">
            <Input
              label="Stock"
              icon={<Search className="h-4 w-4" />}
              type="text"
              value={stockSearch}
              onChange={(e) => {
                setStockSearch(e.target.value);
                setShowStockDropdown(true);
              }}
              onFocus={() => setShowStockDropdown(true)}
              placeholder="Search ticker or name..."
            />
            <AnimatePresence>
              {showStockDropdown &&
                stockResults?.results &&
                stockResults.results.length > 0 && (
                  <motion.div
                    variants={dropdownVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]"
                  >
                    {stockResults.results.slice(0, 10).map((stock) => (
                      <button
                        key={stock.id}
                        type="button"
                        onClick={() => handleStockSelect(stock)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--bg-tertiary)]"
                      >
                        <span className="font-semibold text-[var(--text-primary)]">
                          {stock.ticker}
                        </span>
                        <span className="truncate text-[var(--text-secondary)]">
                          {stock.name}
                        </span>
                      </button>
                    ))}
                  </motion.div>
                )}
            </AnimatePresence>
          </div>
        )}

        {/* Selected Stock Display */}
        {selectedStock && (
          <div className="rounded-lg bg-[var(--bg-tertiary)] px-3 py-2">
            <span className="text-sm font-bold text-[var(--text-primary)]">
              {selectedStock.ticker}
            </span>
            <span className="ml-2 text-sm text-[var(--text-secondary)]">
              {selectedStock.name}
            </span>
          </div>
        )}

        {/* Price Inputs */}
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex items-center gap-1.5">
              <label htmlFor="entry-price" className="text-sm font-medium text-[var(--text-primary)]">Entry Price</label>
              <InfoTip term="entry_price" />
            </div>
            <Input
              id="entry-price"
              type="number"
              step="0.01"
              min="0"
              accentColor="cobalt"
              value={entryPrice || ""}
              onChange={(e) =>
                setField("entryPrice", parseFloat(e.target.value) || 0)
              }
              placeholder="0.00"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center gap-1.5">
              <label htmlFor="stop-loss" className="text-sm font-medium text-[var(--text-primary)]">Stop Loss</label>
              <InfoTip term="stop_loss" />
            </div>
            <Input
              id="stop-loss"
              type="number"
              step="0.01"
              min="0"
              accentColor="rose"
              value={stopLoss || ""}
              onChange={(e) =>
                setField("stopLoss", parseFloat(e.target.value) || 0)
              }
              placeholder="0.00"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center gap-1.5">
              <label htmlFor="target-price" className="text-sm font-medium text-[var(--text-primary)]">Target Price</label>
              <InfoTip term="target_price" />
            </div>
            <Input
              id="target-price"
              type="number"
              step="0.01"
              min="0"
              accentColor="emerald"
              value={targetPrice || ""}
              onChange={(e) =>
                setField("targetPrice", parseFloat(e.target.value) || 0)
              }
              placeholder="0.00"
            />
          </div>
        </div>

        {/* Account & Risk */}
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex items-center gap-1.5">
              <label htmlFor="account-size" className="text-sm font-medium text-[var(--text-primary)]">Account Size</label>
              <InfoTip term="account_size" />
            </div>
            <Input
              id="account-size"
              type="number"
              step="100"
              min="0"
              value={accountSize || ""}
              onChange={(e) =>
                setField("accountSize", parseFloat(e.target.value) || 0)
              }
              placeholder="25000"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center justify-between text-sm font-medium text-[var(--text-primary)]">
              <span className="flex items-center gap-1.5">Risk per Trade <InfoTip term="risk_per_trade" /></span>
              <span className="font-data text-xs text-[var(--text-secondary)]">
                {riskPercent.toFixed(1)}%
              </span>
            </label>
            <input
              type="range"
              min={0.5}
              max={5}
              step={0.1}
              value={riskPercent}
              onChange={(e) =>
                setField("riskPercent", parseFloat(e.target.value))
              }
              className="w-full accent-accent"
            />
            <div className="mt-1 flex justify-between text-xs text-[var(--text-tertiary)]">
              <span>0.5%</span>
              <span>2.5%</span>
              <span>5%</span>
            </div>
          </div>
        </div>

        {/* Position Sizer */}
        <PositionSizer />

        {/* Setup Info (if from setup) */}
        {setup && (
          <div className="rounded-lg border border-accent/20 bg-accent/5 p-4">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent">
              From Setup
            </h4>
            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-[var(--text-secondary)]">Type</span>
                <span className="font-medium text-[var(--text-primary)]">
                  {SETUP_TYPE_LABELS[setup.setup_type]}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[var(--text-secondary)]">Confidence</span>
                <span className="font-medium text-[var(--text-primary)]">
                  <span className="font-data">{setup.confidence_score.toFixed(0)}%</span>
                </span>
              </div>
            </div>
            {setup.explanation && (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                {setup.explanation.length > 150
                  ? `${setup.explanation.slice(0, 150)}...`
                  : setup.explanation}
              </p>
            )}
          </div>
        )}

        {/* Upcoming Catalysts */}
        {selectedStock && (
          <UpcomingCatalysts ticker={selectedStock.ticker} />
        )}

        {/* Notes */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
            Notes
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Trade rationale, observations..."
            className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>

        {/* Risk Warnings */}
        <RiskOverlay />

        {/* Error display */}
        {(createPlan.error || createFromSetup.error) && (
          <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-500">
            Failed to save trade plan. Please try again.
          </div>
        )}
      </div>

      {/* Sticky Footer Buttons */}
      <div className="sticky bottom-0 flex gap-3 border-t border-[var(--border-primary)] bg-[var(--bg-primary)] p-5">
        <Button
          variant="secondary"
          fullWidth
          icon={<Save className="h-4 w-4" />}
          loading={isSaving}
          disabled={!canSave}
          type="submit"
        >
          Save Plan
        </Button>
        <Button
          variant="primary"
          fullWidth
          icon={<Play className="h-4 w-4" />}
          loading={isSaving}
          disabled={!canSave}
          type="button"
          onClick={() => handleSave(true)}
        >
          Save & Activate
        </Button>
      </div>
    </form>
  );
}
