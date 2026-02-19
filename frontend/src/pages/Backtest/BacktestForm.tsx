import { useState } from "react";
import {
  Crosshair, Globe, Shield, DollarSign, Clock, Check, Play, RotateCcw,
  ChevronDown, Settings2, ArrowRightLeft, LogOut, Coins, FlaskRound,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { Input, Button, InfoTip } from "@/components/ui";
import { SETUP_TYPE_LABELS } from "@/lib/constants";
import SetupTypeGrid from "./SetupTypeGrid";
import StockUniverseSelector from "./StockUniverseSelector";
import DateRangePicker from "./DateRangePicker";
import RangeSlider from "./RangeSlider";
import { UNIVERSE_LABELS } from "./constants";
import type {
  SetupType, StockUniverseMode, StopMethod, TrailingStopMethod,
  PositionSizingMethod, CommissionModel, EntryTiming,
} from "@/types";

export interface BacktestFormState {
  // Basic
  setupTypes: SetupType[];
  stockUniverseMode: StockUniverseMode;
  watchlistIds: number[];
  customTickers: string[];
  startDate: string;
  endDate: string;
  minPrice: number;
  minAvgVolume: number;
  initialCapital: number;
  riskPerTrade: number;
  maxConcurrentPositions: number;
  stopMethod: StopMethod;
  slippagePct: number;
  benchmarkTicker: string;
  // Advanced: entry
  minConfidence: number;
  minRiskReward: number;
  maxHoldingDays: number;
  entryTiming: EntryTiming;
  maxEntryGapPct: number;
  positionSizingMethod: PositionSizingMethod;
  fixedDollarAmount: number | null;
  fixedSharesAmount: number | null;
  // Advanced: exit
  atrStopMultiplier: number;
  atrStopPeriod: number;
  fixedStopPct: number;
  trailingStopMethod: TrailingStopMethod;
  trailingAtrMultiplier: number;
  trailingPct: number;
  scaleOutEnabled: boolean;
  scaleOutPctAt1r: number;
  // Advanced: costs
  commissionModel: CommissionModel;
  commissionValue: number;
  gapSlippageEnabled: boolean;
  // Advanced: validation
  walkForwardEnabled: boolean;
  wfInSampleMonths: number;
  wfOutOfSampleMonths: number;
  monteCarloEnabled: boolean;
  monteCarloSimulations: number;
}

const ALL_SETUP_TYPES: SetupType[] = [
  "PULLBACK_MA",
  "BREAKOUT",
  "MEAN_REVERSION",
  "BULLISH_ENGULFING",
  "BEARISH_ENGULFING",
  "BREAKDOWN",
  "EPISODIC_PIVOT",
];

type Section = "strategy" | "universe" | "risk";

interface SectionConfig {
  key: Section;
  step: number;
  icon: React.ReactNode;
  label: string;
}

const SECTIONS: SectionConfig[] = [
  { key: "strategy", step: 1, icon: <Crosshair className="h-4 w-4" />, label: "Strategy" },
  { key: "universe", step: 2, icon: <Globe className="h-4 w-4" />, label: "Universe & Period" },
  { key: "risk", step: 3, icon: <Shield className="h-4 w-4" />, label: "Risk & Execution" },
];

type AdvancedSection = "entry" | "exit" | "costs" | "validation";

interface BacktestFormProps {
  state: BacktestFormState;
  onChange: (updates: Partial<BacktestFormState>) => void;
  onSubmit: () => void;
  onReset: () => void;
  isSubmitting: boolean;
  isValid: boolean;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

function daysBetween(start: string, end: string): number {
  const ms = new Date(end + "T00:00:00").getTime() - new Date(start + "T00:00:00").getTime();
  return Math.max(0, Math.round(ms / 86400000));
}

export default function BacktestForm({ state, onChange, onSubmit, onReset, isSubmitting, isValid }: BacktestFormProps) {
  const [activeSection, setActiveSection] = useState<Section>("strategy");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [openAdvanced, setOpenAdvanced] = useState<Set<AdvancedSection>>(new Set());

  function toggleSetup(type: SetupType) {
    const types = state.setupTypes.includes(type)
      ? state.setupTypes.filter((t) => t !== type)
      : [...state.setupTypes, type];
    onChange({ setupTypes: types });
  }

  function toggleSelectAll() {
    const allSelected = state.setupTypes.length === ALL_SETUP_TYPES.length;
    onChange({ setupTypes: allSelected ? [] : [...ALL_SETUP_TYPES] });
  }

  function toggleAdvancedSection(section: AdvancedSection) {
    setOpenAdvanced((prev) => {
      const next = new Set(prev);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  }

  function isSectionConfigured(section: Section): boolean {
    switch (section) {
      case "strategy":
        return state.setupTypes.length > 0;
      case "universe":
        return true;
      case "risk":
        return state.initialCapital > 0;
    }
  }

  function getCollapsedSummary(section: Section): React.ReactNode {
    switch (section) {
      case "strategy": {
        if (state.setupTypes.length === 0) {
          return <span className="text-xs text-[var(--text-tertiary)]">No setups selected</span>;
        }
        const total = ALL_SETUP_TYPES.length;
        if (state.setupTypes.length <= 2) {
          return (
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                {state.setupTypes.map((t) => SETUP_TYPE_LABELS[t]).join(", ")}
              </span>
              <span className="font-data text-xs text-[var(--text-tertiary)]">
                {state.setupTypes.length} of {total} setups
              </span>
            </div>
          );
        }
        return (
          <div className="flex flex-col gap-0.5">
            <span className="font-data text-sm font-semibold text-[var(--text-primary)]">
              {state.setupTypes.length} of {total} selected
            </span>
          </div>
        );
      }
      case "universe":
        return (
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {UNIVERSE_LABELS[state.stockUniverseMode] || "S&P 500"}
            </span>
            <span className="font-data text-xs text-[var(--text-tertiary)]">
              {formatShortDate(state.startDate)} – {formatShortDate(state.endDate)}  ·  {daysBetween(state.startDate, state.endDate)} days
            </span>
          </div>
        );
      case "risk":
        return (
          <div className="flex flex-col gap-0.5">
            <span className="font-data text-sm font-semibold text-[var(--text-primary)]">
              ${state.initialCapital.toLocaleString()} · {state.riskPerTrade}%/trade
            </span>
            <span className="font-data text-xs text-[var(--text-tertiary)]">
              {state.maxConcurrentPositions} max pos · {state.stopMethod.replace(/_/g, " ")} · {state.slippagePct}% slip
            </span>
          </div>
        );
    }
  }

  function renderSectionContent(section: Section): React.ReactNode {
    switch (section) {
      case "strategy":
        return (
          <SetupTypeGrid
            selected={state.setupTypes}
            onToggle={toggleSetup}
            onSelectAll={toggleSelectAll}
          />
        );
      case "universe":
        return (
          <div className="space-y-4">
            <StockUniverseSelector
              mode={state.stockUniverseMode}
              watchlistIds={state.watchlistIds}
              customTickers={state.customTickers}
              onModeChange={(mode) => onChange({ stockUniverseMode: mode })}
              onWatchlistIdsChange={(ids) => onChange({ watchlistIds: ids })}
              onCustomTickersChange={(tickers) => onChange({ customTickers: tickers })}
            />
            <DateRangePicker
              startDate={state.startDate}
              endDate={state.endDate}
              onStartDateChange={(date) => onChange({ startDate: date })}
              onEndDateChange={(date) => onChange({ endDate: date })}
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Min Price</div>
                <Input
                  type="number"
                  size="sm"
                  min={0}
                  value={state.minPrice || ""}
                  onChange={(e) => onChange({ minPrice: Number(e.target.value) || 0 })}
                  icon={<DollarSign className="h-3.5 w-3.5" />}
                />
              </div>
              <div>
                <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Min Avg Volume</div>
                <Input
                  type="number"
                  size="sm"
                  min={0}
                  step={100000}
                  value={state.minAvgVolume || ""}
                  onChange={(e) => onChange({ minAvgVolume: Number(e.target.value) || 0 })}
                />
              </div>
            </div>
          </div>
        );
      case "risk":
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                  Initial Capital <InfoTip term="account_size" />
                </div>
                <Input
                  type="number"
                  size="sm"
                  value={state.initialCapital || ""}
                  onChange={(e) => onChange({ initialCapital: Number(e.target.value) || 0 })}
                  icon={<DollarSign className="h-3.5 w-3.5" />}
                />
              </div>
              <div>
                <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Max Positions</div>
                <Input
                  type="number"
                  size="sm"
                  min={1}
                  max={50}
                  value={state.maxConcurrentPositions || ""}
                  onChange={(e) => onChange({ maxConcurrentPositions: Number(e.target.value) || 1 })}
                />
              </div>
            </div>
            <RangeSlider
              label="Risk per Trade"
              glossaryTerm="risk_per_trade"
              value={state.riskPerTrade}
              onChange={(v) => onChange({ riskPerTrade: v })}
              min={0.25}
              max={5}
              step={0.25}
              formatValue={(v) => `${v}%`}
            />
            <div>
              <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Stop Loss Method</div>
              <div className="flex gap-2">
                {(["pattern_based", "atr_based", "fixed_pct"] as StopMethod[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => onChange({ stopMethod: m })}
                    className={cn(
                      "flex-1 rounded-md border px-3 py-2 text-xs font-medium transition-colors",
                      state.stopMethod === m
                        ? "border-accent bg-accent/10 text-accent"
                        : "border-[var(--border-primary)] text-[var(--text-secondary)] hover:border-[var(--border-secondary)]",
                    )}
                  >
                    {m === "pattern_based" ? "Pattern" : m === "atr_based" ? "ATR" : "Fixed %"}
                  </button>
                ))}
              </div>
            </div>
            <RangeSlider
              label="Slippage"
              value={state.slippagePct}
              onChange={(v) => onChange({ slippagePct: v })}
              min={0}
              max={1}
              step={0.05}
              formatValue={(v) => `${v}%`}
            />
            <div>
              <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Benchmark</div>
              <Input
                type="text"
                size="sm"
                value={state.benchmarkTicker}
                onChange={(e) => onChange({ benchmarkTicker: e.target.value.toUpperCase() })}
              />
            </div>
          </div>
        );
    }
  }

  return (
    <div className="space-y-4">
      {/* 3-section accordion */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch lg:gap-3">
        {SECTIONS.map((section) => {
          const isActive = activeSection === section.key;
          const configured = isSectionConfigured(section.key);

          return (
            <motion.div
              key={section.key}
              layout
              animate={{ flex: isActive ? 3 : 1 }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              onClick={!isActive ? () => setActiveSection(section.key) : undefined}
              className={cn(
                "rounded-lg border bg-[var(--bg-card)] overflow-hidden",
                isActive
                  ? "border-accent/30 p-5"
                  : "border-[var(--border-primary)] p-4 cursor-pointer hover:border-[var(--border-secondary)]",
              )}
            >
              <div className="mb-4 flex items-center gap-2">
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold",
                    isActive
                      ? "bg-accent text-white"
                      : configured
                        ? "bg-emerald-500/10 text-emerald-500"
                        : "bg-[var(--bg-tertiary)] text-[var(--text-tertiary)]",
                  )}
                >
                  {!isActive && configured ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    section.step
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className={cn("text-sm font-semibold", isActive ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]")}>
                    {section.label}
                  </span>
                  {isActive && (
                    <span className="text-accent">{section.icon}</span>
                  )}
                </div>
              </div>

              <AnimatePresence mode="wait">
                {isActive ? (
                  <motion.div
                    key="expanded"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    {renderSectionContent(section.key)}
                  </motion.div>
                ) : (
                  <motion.div
                    key="collapsed"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                  >
                    {getCollapsedSummary(section.key)}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>

      {/* Advanced Settings */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]">
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="flex w-full items-center justify-between p-4 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4" />
            <span>Advanced Settings</span>
          </div>
          <ChevronDown className={cn("h-4 w-4 transition-transform", showAdvanced && "rotate-180")} />
        </button>

        <AnimatePresence>
          {showAdvanced && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="space-y-1 px-4 pb-4">
                {/* Entry Configuration */}
                <AdvancedAccordion
                  label="Entry Configuration"
                  icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                  isOpen={openAdvanced.has("entry")}
                  onToggle={() => toggleAdvancedSection("entry")}
                >
                  <div className="space-y-3">
                    <RangeSlider
                      label="Min Confidence"
                      glossaryTerm="confidence_score"
                      value={state.minConfidence}
                      onChange={(v) => onChange({ minConfidence: v })}
                      min={0}
                      max={100}
                      step={5}
                      formatValue={(v) => `${v}%`}
                    />
                    <RangeSlider
                      label="Min Risk:Reward"
                      glossaryTerm="rr_ratio"
                      value={state.minRiskReward}
                      onChange={(v) => onChange({ minRiskReward: v })}
                      min={0.5}
                      max={5}
                      step={0.5}
                      formatValue={(v) => `${v}:1`}
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Max Hold Days</div>
                        <Input
                          type="number"
                          size="sm"
                          min={1}
                          max={60}
                          value={state.maxHoldingDays || ""}
                          onChange={(e) => onChange({ maxHoldingDays: Number(e.target.value) || 1 })}
                          icon={<Clock className="h-3.5 w-3.5" />}
                        />
                      </div>
                      <div>
                        <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Entry Timing</div>
                        <div className="flex gap-2">
                          {(["next_open", "signal_close"] as EntryTiming[]).map((t) => (
                            <button
                              key={t}
                              onClick={() => onChange({ entryTiming: t })}
                              className={cn(
                                "flex-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors",
                                state.entryTiming === t
                                  ? "border-accent bg-accent/10 text-accent"
                                  : "border-[var(--border-primary)] text-[var(--text-secondary)]",
                              )}
                            >
                              {t === "next_open" ? "Next Open" : "Signal Close"}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <RangeSlider
                      label="Max Entry Gap"
                      value={state.maxEntryGapPct}
                      onChange={(v) => onChange({ maxEntryGapPct: v })}
                      min={0}
                      max={10}
                      step={0.5}
                      formatValue={(v) => `${v}%`}
                    />
                    <div>
                      <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Position Sizing</div>
                      <div className="flex gap-2">
                        {(["percent_risk", "fixed_dollar", "fixed_shares"] as PositionSizingMethod[]).map((m) => (
                          <button
                            key={m}
                            onClick={() => onChange({ positionSizingMethod: m })}
                            className={cn(
                              "flex-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors",
                              state.positionSizingMethod === m
                                ? "border-accent bg-accent/10 text-accent"
                                : "border-[var(--border-primary)] text-[var(--text-secondary)]",
                            )}
                          >
                            {m === "percent_risk" ? "% Risk" : m === "fixed_dollar" ? "Fixed $" : "Fixed Shares"}
                          </button>
                        ))}
                      </div>
                    </div>
                    {state.positionSizingMethod === "fixed_dollar" && (
                      <div>
                        <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Dollar Amount</div>
                        <Input
                          type="number"
                          size="sm"
                          value={state.fixedDollarAmount ?? ""}
                          onChange={(e) => onChange({ fixedDollarAmount: Number(e.target.value) || null })}
                          icon={<DollarSign className="h-3.5 w-3.5" />}
                        />
                      </div>
                    )}
                    {state.positionSizingMethod === "fixed_shares" && (
                      <div>
                        <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Shares per Trade</div>
                        <Input
                          type="number"
                          size="sm"
                          value={state.fixedSharesAmount ?? ""}
                          onChange={(e) => onChange({ fixedSharesAmount: Number(e.target.value) || null })}
                        />
                      </div>
                    )}
                  </div>
                </AdvancedAccordion>

                {/* Exit Rules */}
                <AdvancedAccordion
                  label="Exit Rules"
                  icon={<LogOut className="h-3.5 w-3.5" />}
                  isOpen={openAdvanced.has("exit")}
                  onToggle={() => toggleAdvancedSection("exit")}
                >
                  <div className="space-y-3">
                    {state.stopMethod === "atr_based" && (
                      <>
                        <RangeSlider
                          label="ATR Stop Multiplier"
                          value={state.atrStopMultiplier}
                          onChange={(v) => onChange({ atrStopMultiplier: v })}
                          min={1}
                          max={4}
                          step={0.5}
                          formatValue={(v) => `${v}x`}
                        />
                        <div>
                          <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">ATR Period</div>
                          <Input
                            type="number"
                            size="sm"
                            min={7}
                            max={30}
                            value={state.atrStopPeriod}
                            onChange={(e) => onChange({ atrStopPeriod: Number(e.target.value) || 14 })}
                          />
                        </div>
                      </>
                    )}
                    {state.stopMethod === "fixed_pct" && (
                      <RangeSlider
                        label="Fixed Stop %"
                        value={state.fixedStopPct}
                        onChange={(v) => onChange({ fixedStopPct: v })}
                        min={1}
                        max={15}
                        step={0.5}
                        formatValue={(v) => `${v}%`}
                      />
                    )}
                    <div>
                      <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Trailing Stop</div>
                      <div className="flex gap-2">
                        {(["none", "atr_trail", "pct_trail"] as TrailingStopMethod[]).map((m) => (
                          <button
                            key={m}
                            onClick={() => onChange({ trailingStopMethod: m })}
                            className={cn(
                              "flex-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors",
                              state.trailingStopMethod === m
                                ? "border-accent bg-accent/10 text-accent"
                                : "border-[var(--border-primary)] text-[var(--text-secondary)]",
                            )}
                          >
                            {m === "none" ? "None" : m === "atr_trail" ? "ATR Trail" : "% Trail"}
                          </button>
                        ))}
                      </div>
                    </div>
                    {state.trailingStopMethod === "atr_trail" && (
                      <RangeSlider
                        label="Trailing ATR Multiplier"
                        value={state.trailingAtrMultiplier}
                        onChange={(v) => onChange({ trailingAtrMultiplier: v })}
                        min={1.5}
                        max={5}
                        step={0.5}
                        formatValue={(v) => `${v}x`}
                      />
                    )}
                    {state.trailingStopMethod === "pct_trail" && (
                      <RangeSlider
                        label="Trailing %"
                        value={state.trailingPct}
                        onChange={(v) => onChange({ trailingPct: v })}
                        min={2}
                        max={15}
                        step={0.5}
                        formatValue={(v) => `${v}%`}
                      />
                    )}
                    <div className="flex items-center justify-between rounded-md bg-[var(--bg-tertiary)] px-3 py-2">
                      <span className="text-xs text-[var(--text-secondary)]">Scale-out at 1R</span>
                      <button
                        onClick={() => onChange({ scaleOutEnabled: !state.scaleOutEnabled })}
                        className={cn(
                          "relative h-5 w-9 rounded-full transition-colors",
                          state.scaleOutEnabled ? "bg-accent" : "bg-[var(--border-secondary)]",
                        )}
                      >
                        <span
                          className={cn(
                            "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform",
                            state.scaleOutEnabled ? "translate-x-4" : "translate-x-0.5",
                          )}
                        />
                      </button>
                    </div>
                    {state.scaleOutEnabled && (
                      <RangeSlider
                        label="Scale-out % at 1R"
                        value={state.scaleOutPctAt1r}
                        onChange={(v) => onChange({ scaleOutPctAt1r: v })}
                        min={10}
                        max={100}
                        step={10}
                        formatValue={(v) => `${v}%`}
                      />
                    )}
                  </div>
                </AdvancedAccordion>

                {/* Costs & Slippage */}
                <AdvancedAccordion
                  label="Costs & Slippage"
                  icon={<Coins className="h-3.5 w-3.5" />}
                  isOpen={openAdvanced.has("costs")}
                  onToggle={() => toggleAdvancedSection("costs")}
                >
                  <div className="space-y-3">
                    <div>
                      <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Commission Model</div>
                      <div className="flex gap-2">
                        {(["none", "per_share", "flat", "pct"] as CommissionModel[]).map((m) => (
                          <button
                            key={m}
                            onClick={() => onChange({ commissionModel: m })}
                            className={cn(
                              "flex-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors",
                              state.commissionModel === m
                                ? "border-accent bg-accent/10 text-accent"
                                : "border-[var(--border-primary)] text-[var(--text-secondary)]",
                            )}
                          >
                            {m === "none" ? "None" : m === "per_share" ? "Per Share" : m === "flat" ? "Flat" : "%"}
                          </button>
                        ))}
                      </div>
                    </div>
                    {state.commissionModel !== "none" && (
                      <div>
                        <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Commission Value</div>
                        <Input
                          type="number"
                          size="sm"
                          min={0}
                          step={0.01}
                          value={state.commissionValue || ""}
                          onChange={(e) => onChange({ commissionValue: Number(e.target.value) || 0 })}
                          icon={<DollarSign className="h-3.5 w-3.5" />}
                        />
                      </div>
                    )}
                    <div className="flex items-center justify-between rounded-md bg-[var(--bg-tertiary)] px-3 py-2">
                      <span className="text-xs text-[var(--text-secondary)]">Gap Slippage</span>
                      <button
                        onClick={() => onChange({ gapSlippageEnabled: !state.gapSlippageEnabled })}
                        className={cn(
                          "relative h-5 w-9 rounded-full transition-colors",
                          state.gapSlippageEnabled ? "bg-accent" : "bg-[var(--border-secondary)]",
                        )}
                      >
                        <span
                          className={cn(
                            "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform",
                            state.gapSlippageEnabled ? "translate-x-4" : "translate-x-0.5",
                          )}
                        />
                      </button>
                    </div>
                  </div>
                </AdvancedAccordion>

                {/* Validation */}
                <AdvancedAccordion
                  label="Validation"
                  icon={<FlaskRound className="h-3.5 w-3.5" />}
                  isOpen={openAdvanced.has("validation")}
                  onToggle={() => toggleAdvancedSection("validation")}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between rounded-md bg-[var(--bg-tertiary)] px-3 py-2">
                      <span className="text-xs text-[var(--text-secondary)]">Walk-Forward Analysis</span>
                      <button
                        onClick={() => onChange({ walkForwardEnabled: !state.walkForwardEnabled })}
                        className={cn(
                          "relative h-5 w-9 rounded-full transition-colors",
                          state.walkForwardEnabled ? "bg-accent" : "bg-[var(--border-secondary)]",
                        )}
                      >
                        <span
                          className={cn(
                            "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform",
                            state.walkForwardEnabled ? "translate-x-4" : "translate-x-0.5",
                          )}
                        />
                      </button>
                    </div>
                    {state.walkForwardEnabled && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">In-Sample (months)</div>
                          <Input
                            type="number"
                            size="sm"
                            min={6}
                            max={36}
                            value={state.wfInSampleMonths}
                            onChange={(e) => onChange({ wfInSampleMonths: Number(e.target.value) || 12 })}
                          />
                        </div>
                        <div>
                          <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Out-of-Sample (months)</div>
                          <Input
                            type="number"
                            size="sm"
                            min={1}
                            max={12}
                            value={state.wfOutOfSampleMonths}
                            onChange={(e) => onChange({ wfOutOfSampleMonths: Number(e.target.value) || 3 })}
                          />
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between rounded-md bg-[var(--bg-tertiary)] px-3 py-2">
                      <span className="text-xs text-[var(--text-secondary)]">Monte Carlo Simulation</span>
                      <button
                        onClick={() => onChange({ monteCarloEnabled: !state.monteCarloEnabled })}
                        className={cn(
                          "relative h-5 w-9 rounded-full transition-colors",
                          state.monteCarloEnabled ? "bg-accent" : "bg-[var(--border-secondary)]",
                        )}
                      >
                        <span
                          className={cn(
                            "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform",
                            state.monteCarloEnabled ? "translate-x-4" : "translate-x-0.5",
                          )}
                        />
                      </button>
                    </div>
                    {state.monteCarloEnabled && (
                      <div>
                        <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Simulations</div>
                        <Input
                          type="number"
                          size="sm"
                          min={100}
                          max={10000}
                          step={100}
                          value={state.monteCarloSimulations}
                          onChange={(e) => onChange({ monteCarloSimulations: Number(e.target.value) || 1000 })}
                        />
                      </div>
                    )}
                  </div>
                </AdvancedAccordion>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Action Row */}
      <div className="flex items-center justify-end gap-2 pt-2">
        <Button
          variant="ghost"
          size="sm"
          icon={<RotateCcw className="h-3.5 w-3.5" />}
          onClick={onReset}
        >
          Reset
        </Button>
        <Button
          variant="primary"
          size="lg"
          icon={<Play className="h-4 w-4" />}
          loading={isSubmitting}
          disabled={!isValid}
          onClick={onSubmit}
          className="btn-shimmer"
        >
          Run Backtest
        </Button>
      </div>
    </div>
  );
}

/* ── Sub-accordion for advanced settings ── */

function AdvancedAccordion({
  label,
  icon,
  isOpen,
  onToggle,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-md border border-[var(--border-primary)]">
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <div className="flex items-center gap-2">
          {icon}
          <span>{label}</span>
        </div>
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isOpen && "rotate-180")} />
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
