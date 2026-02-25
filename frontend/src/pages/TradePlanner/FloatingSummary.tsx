import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { m, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  Save,
  Play,
  AlertTriangle,
  StickyNote,
  FlaskConical,
  Calendar,
  Eye,
} from "lucide-react";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import { useTradeFormStore } from "@/stores/tradeFormStore";
import { useRiskSummary } from "@/api/endpoints";
import { useTradePlanSave } from "@/hooks/useTradePlanSave";
import { AnimatedNumber, Button, Input, Modal } from "@/components/ui";
import UpcomingCatalysts from "./UpcomingCatalysts";
import type { Setup } from "@/types";

interface FloatingSummaryProps {
  setup: Setup | null;
  planId: number | null;
  planStatus: string | null;
}

type CardState = "hidden" | "badge" | "expanded" | "minimized";

const READ_ONLY_STATUSES = ["CLOSED_WIN", "CLOSED_LOSS", "ACTIVE"];

const STATUS_LABELS: Record<string, string> = {
  CLOSED_WIN: "Closed (Win)",
  CLOSED_LOSS: "Closed (Loss)",
  ACTIVE: "Active",
};

export default function FloatingSummary({ setup, planId, planStatus }: FloatingSummaryProps) {
  const {
    entryPrice,
    stopLoss,
    targetPrice,
    accountSize,
    riskPercent,
    shares,
    riskAmount,
    riskReward,
    selectedStock,
    notes,
    setField,
    setNotes,
  } = useTradeFormStore();

  const { data: riskSummary } = useRiskSummary();
  const { save, saveAndActivate, isSaving, isActivating } = useTradePlanSave(setup, planId);

  const [showNotes, setShowNotes] = useState(false);
  const [showCatalysts, setShowCatalysts] = useState(false);
  const [manualMinimize, setManualMinimize] = useState(false);

  // Activate dialog state
  const [showActivateDialog, setShowActivateDialog] = useState(false);
  const [fillPriceInput, setFillPriceInput] = useState("");

  function handleSaveAndActivate() {
    setFillPriceInput(String(entryPrice));
    setShowActivateDialog(true);
  }

  async function handleConfirmActivate() {
    const price = parseFloat(fillPriceInput);
    if (!price || price <= 0) return;
    setShowActivateDialog(false);
    await saveAndActivate(price);
  }

  function handleCancelActivate() {
    setShowActivateDialog(false);
  }

  const isReadOnly = planStatus != null && READ_ONLY_STATUSES.includes(planStatus);

  // Determine card state
  const levelsSet = [entryPrice > 0, stopLoss > 0, targetPrice > 0].filter(Boolean).length;

  let cardState: CardState;
  if (levelsSet === 0) {
    cardState = "hidden";
  } else if (levelsSet < 3) {
    cardState = "badge";
  } else if (manualMinimize) {
    cardState = "minimized";
  } else {
    cardState = "expanded";
  }

  // Risk warnings
  const warnings: { level: "critical" | "warning"; message: string }[] = [];
  const capitalDeployed = shares * entryPrice;
  const capitalPercent = accountSize > 0 ? (capitalDeployed / accountSize) * 100 : 0;

  if (riskSummary && riskAmount > 0) {
    const newTotalRisk = riskSummary.total_risk + riskAmount;
    const maxBudget = accountSize * 0.06;
    if (newTotalRisk > maxBudget) {
      warnings.push({
        level: "critical",
        message: `Portfolio risk at ${formatPercent((newTotalRisk / accountSize) * 100)}, exceeds 6% max.`,
      });
    }
  }
  if (riskPercent > 3) {
    warnings.push({ level: "critical", message: `Risk per trade ${riskPercent.toFixed(1)}% is very high.` });
  } else if (riskPercent > 2) {
    warnings.push({ level: "warning", message: `Risk per trade ${riskPercent.toFixed(1)}% (pros use 1-2%).` });
  }
  if (capitalPercent > 25) {
    warnings.push({ level: "warning", message: `${capitalPercent.toFixed(1)}% capital in one position.` });
  }

  const canSave = selectedStock && entryPrice > 0 && stopLoss > 0 && targetPrice > 0 && targetPrice > entryPrice && shares > 0;

  const saveHint = !selectedStock
    ? "Select a stock first"
    : entryPrice <= 0
      ? "Set an entry price"
      : stopLoss <= 0
        ? "Set a stop loss"
        : targetPrice <= 0
          ? "Set a target price"
          : targetPrice <= entryPrice
            ? "Target must be above entry"
            : shares <= 0
              ? "Account too small for this risk level"
              : null;

  const rrColor = riskReward >= 2 ? "text-emerald-500" : riskReward >= 1 ? "text-amber-500" : "text-rose-500";

  return (
    <>
    <AnimatePresence mode="wait">
      {cardState === "hidden" && null}

      {cardState === "badge" && (
        <m.div
          key="badge"
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          transition={{ duration: 0.2 }}
          className="absolute bottom-4 right-4 z-10 rounded-full border border-[var(--border-primary)] bg-[var(--bg-card)] px-4 py-2 shadow-lg backdrop-blur-sm"
        >
          <span className="text-sm font-medium text-[var(--text-secondary)]">
            {levelsSet}/3 levels set
          </span>
        </m.div>
      )}

      {cardState === "minimized" && (
        <m.button
          key="minimized"
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          transition={{ duration: 0.2 }}
          onClick={() => setManualMinimize(false)}
          className="absolute bottom-4 right-4 z-10 flex items-center gap-2 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] px-4 py-2 shadow-lg backdrop-blur-sm transition-colors hover:bg-[var(--bg-tertiary)]"
        >
          <span className="font-data text-sm font-bold text-[var(--text-primary)]">
            {selectedStock?.ticker}
          </span>
          <span className="text-[var(--border-primary)]">|</span>
          <span className={cn("font-data text-sm font-semibold", rrColor)}>
            {riskReward.toFixed(1)}:1
          </span>
          <span className="text-[var(--border-primary)]">|</span>
          <span className="font-data text-sm text-[var(--text-secondary)]">
            {shares} shr
          </span>
          <m.span
            animate={{ rotate: 180 }}
            transition={{ duration: 0.2 }}
          >
            <ChevronDown className="ml-1 h-3.5 w-3.5 text-[var(--text-tertiary)]" />
          </m.span>
        </m.button>
      )}

      {cardState === "expanded" && (
        <m.div
          key="expanded"
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          transition={{ duration: 0.25 }}
          className="absolute bottom-4 right-4 z-10 w-80 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] shadow-xl backdrop-blur-sm"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--border-primary)] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[var(--text-primary)]">
                {selectedStock?.ticker}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                {selectedStock?.name}
              </span>
            </div>
            <button
              onClick={() => setManualMinimize(true)}
              className="rounded p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-tertiary)]"
            >
              <m.span
                className="block"
                animate={{ rotate: 0 }}
                transition={{ duration: 0.2 }}
              >
                <ChevronDown className="h-4 w-4" />
              </m.span>
            </button>
          </div>

          {/* Body */}
          <div className="space-y-3 px-4 py-3">
            {/* Price levels */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md bg-blue-500/10 px-2 py-1.5 text-center">
                <div className="text-[10px] font-medium uppercase text-blue-400">Entry</div>
                <div className="font-data text-sm font-semibold text-blue-500">
                  {formatCurrency(entryPrice)}
                </div>
              </div>
              <div className="rounded-md bg-rose-500/10 px-2 py-1.5 text-center">
                <div className="text-[10px] font-medium uppercase text-rose-400">Stop</div>
                <div className="font-data text-sm font-semibold text-rose-500">
                  {formatCurrency(stopLoss)}
                </div>
              </div>
              <div className="rounded-md bg-emerald-500/10 px-2 py-1.5 text-center">
                <div className="text-[10px] font-medium uppercase text-emerald-400">Target</div>
                <div className="font-data text-sm font-semibold text-emerald-500">
                  {formatCurrency(targetPrice)}
                </div>
              </div>
            </div>

            {/* Account & Risk */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="fs-account-size" className="mb-0.5 block text-[10px] font-medium uppercase text-[var(--text-tertiary)]">
                  Account Size
                </label>
                <input
                  id="fs-account-size"
                  type="number"
                  step="100"
                  value={accountSize || ""}
                  onChange={(e) => setField("accountSize", parseFloat(e.target.value) || 0)}
                  disabled={isReadOnly}
                  className="w-full rounded-md border border-[var(--border-primary)] bg-[var(--bg-primary)] px-2 py-1 font-data text-xs text-[var(--text-primary)] focus:border-accent focus:outline-none disabled:opacity-50"
                />
              </div>
              <div>
                <label className="mb-0.5 flex items-center justify-between text-[10px] font-medium uppercase text-[var(--text-tertiary)]">
                  <span>Risk %</span>
                  <span className="font-data">{riskPercent.toFixed(1)}%</span>
                </label>
                <input
                  type="range"
                  min={0.5}
                  max={5}
                  step={0.1}
                  value={riskPercent}
                  onChange={(e) => setField("riskPercent", parseFloat(e.target.value))}
                  disabled={isReadOnly}
                  className="w-full accent-accent"
                />
              </div>
            </div>

            {/* Computed stats */}
            <div className="grid grid-cols-4 gap-1.5">
              <div className="rounded-md bg-[var(--bg-tertiary)] px-2 py-1.5 text-center">
                <div className="text-[10px] text-[var(--text-tertiary)]">Shares</div>
                <div className="font-data text-xs font-semibold text-[var(--text-primary)]">
                  <AnimatedNumber value={shares} format={(n) => String(Math.round(n))} />
                </div>
              </div>
              <div className="rounded-md bg-[var(--bg-tertiary)] px-2 py-1.5 text-center">
                <div className="text-[10px] text-[var(--text-tertiary)]">Risk</div>
                <div className="font-data text-xs font-semibold text-rose-500">
                  <AnimatedNumber value={riskAmount} format={(n) => formatCurrency(n)} />
                </div>
              </div>
              <div className="rounded-md bg-[var(--bg-tertiary)] px-2 py-1.5 text-center">
                <div className="text-[10px] text-[var(--text-tertiary)]">R:R</div>
                <div className={cn("font-data text-xs font-semibold", rrColor)}>
                  <AnimatedNumber value={riskReward} format={(n) => n > 0 ? `${n.toFixed(1)}:1` : "--"} />
                </div>
              </div>
              <div className="rounded-md bg-[var(--bg-tertiary)] px-2 py-1.5 text-center">
                <div className="text-[10px] text-[var(--text-tertiary)]">Capital</div>
                <div className={cn(
                  "font-data text-xs font-semibold",
                  capitalPercent > 25 ? "text-rose-500" : capitalPercent > 15 ? "text-amber-500" : "text-[var(--text-primary)]",
                )}>
                  <AnimatedNumber value={capitalPercent} format={(n) => `${n.toFixed(0)}%`} />
                </div>
              </div>
            </div>

            {/* Risk warnings */}
            {warnings.length > 0 && (
              <div className="space-y-1">
                {warnings.map((w, i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px]",
                      w.level === "critical"
                        ? "bg-rose-500/10 text-rose-500"
                        : "bg-amber-500/10 text-amber-500",
                    )}
                  >
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    {w.message}
                  </div>
                ))}
              </div>
            )}

            {/* Notes (collapsible) */}
            <div>
              <button
                type="button"
                onClick={() => setShowNotes(!showNotes)}
                className="flex items-center gap-1 text-[10px] font-medium uppercase text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              >
                <StickyNote className="h-3 w-3" />
                Notes
                <m.span
                  className="block"
                  animate={{ rotate: showNotes ? 180 : 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <ChevronDown className="h-3 w-3" />
                </m.span>
              </button>
              <AnimatePresence>
                {showNotes && (
                  <m.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="overflow-hidden"
                  >
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      readOnly={isReadOnly}
                      rows={2}
                      placeholder="Trade rationale..."
                      className="mt-1 w-full rounded-md border border-[var(--border-primary)] bg-[var(--bg-primary)] px-2 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-accent focus:outline-none read-only:opacity-60"
                    />
                  </m.div>
                )}
              </AnimatePresence>
            </div>

            {/* Catalysts (collapsible) */}
            {selectedStock?.ticker && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowCatalysts(!showCatalysts)}
                  className="flex items-center gap-1 text-[10px] font-medium uppercase text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
                >
                  <Calendar className="h-3 w-3" />
                  Catalysts
                  <m.span
                    className="block"
                    animate={{ rotate: showCatalysts ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ChevronDown className="h-3 w-3" />
                  </m.span>
                </button>
                <AnimatePresence>
                  {showCatalysts && (
                    <m.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-1">
                        <UpcomingCatalysts ticker={selectedStock.ticker} />
                      </div>
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* Footer buttons */}
          <div className="space-y-2 border-t border-[var(--border-primary)] px-4 py-2.5">
            {isReadOnly ? (
              <div className="flex items-center justify-center gap-2 rounded-md bg-[var(--bg-tertiary)] py-2 text-sm text-[var(--text-secondary)]">
                <Eye className="h-4 w-4" />
                Viewing {STATUS_LABELS[planStatus!] ?? planStatus} plan
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    fullWidth
                    size="sm"
                    icon={<Save className="h-3.5 w-3.5" />}
                    loading={isSaving}
                    disabled={!canSave}
                    onClick={save}
                  >
                    {planId ? "Update Plan" : "Save Plan"}
                  </Button>
                  <Button
                    variant="primary"
                    fullWidth
                    size="sm"
                    icon={<Play className="h-3.5 w-3.5" />}
                    loading={isSaving}
                    disabled={!canSave}
                    onClick={handleSaveAndActivate}
                  >
                    Save & Activate
                  </Button>
                </div>
                {!canSave && saveHint && (
                  <p className="text-center text-[10px] text-[var(--text-tertiary)]">
                    {saveHint}
                  </p>
                )}
              </>
            )}
            {setup && (
              <Link
                to="/backtest"
                search={{ setup_type: setup.setup_type }}
                className="flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[10px] font-medium text-accent transition-colors hover:bg-accent/10"
              >
                <FlaskConical className="h-3 w-3" />
                Backtest this pattern
              </Link>
            )}
          </div>
        </m.div>
      )}
    </AnimatePresence>

    {/* Activate confirmation dialog */}
    <Modal
      open={showActivateDialog}
      onClose={handleCancelActivate}
      title="Activate Trade"
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" fullWidth onClick={handleCancelActivate}>
            Keep as Planned
          </Button>
          <Button
            variant="primary"
            fullWidth
            disabled={!fillPriceInput || parseFloat(fillPriceInput) <= 0}
            loading={isActivating}
            onClick={handleConfirmActivate}
          >
            {isActivating ? "Activating..." : "Activate"}
          </Button>
        </div>
      }
    >
      <p className="mb-3 text-sm text-[var(--text-secondary)]">
        Enter your actual fill price for{" "}
        <span className="font-bold">{selectedStock?.ticker}</span>.
      </p>
      <Input
        label="Actual Fill Price"
        type="number"
        step="0.01"
        value={fillPriceInput}
        onChange={(e) => setFillPriceInput(e.target.value)}
        placeholder="0.00"
      />
    </Modal>
    </>
  );
}
