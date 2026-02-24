/* ─── Enums / Union Types ─── */

export type SetupType =
  | "PULLBACK_MA"
  | "BREAKOUT"
  | "MEAN_REVERSION"
  | "BULLISH_ENGULFING"
  | "BEARISH_ENGULFING"
  | "BREAKDOWN"
  | "EPISODIC_PIVOT";

export type TradeStatus =
  | "PLANNED"
  | "ACTIVE"
  | "CLOSED_WIN"
  | "CLOSED_LOSS"
  | "CANCELLED";

/* ─── Core Models ─── */

export interface Stock {
  id: number;
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  industry: string;
  market_cap: number;
  is_active: boolean;
  is_sp500: boolean;
}

export interface DailyBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  ema_9: number | null;
  ema_20: number | null;
  ema_50: number | null;
  ema_200: number | null;
  rsi_14: number | null;
  macd_line: number | null;
  macd_signal: number | null;
  macd_histogram: number | null;
  bb_upper: number | null;
  bb_middle: number | null;
  bb_lower: number | null;
  atr_14: number | null;
  volume_sma_20: number | null;
  relative_volume: number | null;
}

export interface Setup {
  id: number;
  stock: Stock;
  scan_date: string;
  setup_type: SetupType;
  confidence_score: number;
  pattern_quality: number;
  historical_win_rate: number;
  risk_reward_ratio: number;
  composite_score: number;
  suggested_entry: number;
  suggested_stop: number;
  suggested_target: number;
  explanation: string;
  features: Record<string, number | string | boolean>;
  rank: number;
}

export interface TradePlan {
  id: number;
  user: number;
  stock: Stock;
  setup: Setup | null;
  entry_price: number;
  stop_loss: number;
  target_price: number;
  shares: number;
  risk_amount: number;
  risk_reward_ratio: number;
  status: TradeStatus;
  actual_entry_price: number | null;
  actual_exit_price: number | null;
  actual_pnl: number | null;
  r_multiple: number | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface Watchlist {
  id: number;
  name: string;
  items: WatchlistItem[];
  created_at: string;
}

export interface WatchlistItem {
  id: number;
  stock: Stock;
  alert_price_above: number | null;
  alert_price_below: number | null;
  added_at: string;
  added_price: number | null;
  latest_close: number | null;
  latest_open: number | null;
  latest_high: number | null;
  latest_low: number | null;
  latest_volume: number | null;
  prev_close: number | null;
  change_percent: number | null;
  latest_bar_date: string | null;
  rsi_14: number | null;
  ema_50: number | null;
  relative_volume: number | null;
  sparkline_data: number[];
  performance_since_added: number | null;
}

export interface Catalyst {
  id: number;
  stock: Stock;
  catalyst_type: string;
  event_date: string;
  description: string;
}

export interface StockCatalyst {
  id: number;
  stock: number;
  stock_ticker: string | null;
  stock_name: string | null;
  catalyst_type: string;
  event_date: string;
  description: string;
  created_at: string;
}

export interface Briefing {
  market_overview: MarketOverview;
  portfolio_status: PortfolioStatus;
  action_items: ActionItem[];
  top_setups: Setup[];
  watchlist_alerts: WatchlistAlert[];
  catalysts: Catalyst[];
  weekly_performance?: WeeklyPerformanceSummary;
}

export interface WeeklyPerformanceSummary {
  week_start: string;
  week_end: string;
  closed_trades_count: number;
  win_count: number;
  loss_count: number;
  win_rate_percent: number;
  total_pnl: number;
  best_trade: TradePerformance | null;
  worst_trade: TradePerformance | null;
  avg_r_multiple: number | null;
}

export interface TradePerformance {
  ticker: string;
  stock_name: string;
  pnl: number;
  r_multiple: number | null;
  status: TradeStatus;
}

export interface IndexData {
  current_price: number | null;
  daily_change: number | null;
  daily_change_percent: number | null;
}

export interface MarketOverview {
  indices: Record<string, IndexData>;
  sentiment: string;
  vix: number;
  market_breadth?: string;
  trend_status?: string;
}

export interface PortfolioStatus {
  total_value: number;
  daily_pnl: number;
  daily_pnl_percent: number;
  open_positions: number;
  available_risk: number;
}

export interface ActionItem {
  type: string;
  priority: "high" | "medium" | "low";
  message: string;
  ticker: string | null;
}

export interface WatchlistAlert {
  stock: Stock;
  alert_type: string;
  message: string;
}

export interface PriceAlert {
  id: number;
  stock: Stock;
  alert_type: "ABOVE" | "BELOW";
  threshold_price: number;
  triggered_price: number;
  is_read: boolean;
  created_at: string;
}

export interface MarketIndex {
  symbol: string;
  name: string;
  price: number;
  change: number;
  change_percent: number;
}

export interface User {
  id: number;
  email: string;
  account_size: number;
  default_risk_percent: number;
  preferred_sectors: string[];
  onboarding_completed: boolean;
  has_polygon_key: boolean;
  polygon_key_hint: string;
  created_at: string;
}

export interface SectorSummary {
  sector: string;
  count: number;
}

export interface RiskSummary {
  total_risk: number;
  total_risk_percent: number;
  active_count: number;
  warnings: string[];
  sector_breakdown: Record<string, number>;
  total_active_positions: number;
  total_pnl: number;
}

/* ─── Analytics Types ─── */

export interface PerformanceBreakdown {
  count: number;
  wins: number;
  pnl: number;
}

export interface EquityCurvePoint {
  date: string;
  cumulative_pnl: number;
}

export interface PortfolioAnalytics {
  total_trades: number;
  total_pnl: number;
  win_count: number;
  loss_count: number;
  win_rate: number;
  avg_r_multiple: number | null;
  profit_factor: number | null;
  avg_holding_days: number | null;
  best_trade: TradePerformance | null;
  worst_trade: TradePerformance | null;
  performance_by_setup: Record<string, PerformanceBreakdown>;
  performance_by_sector: Record<string, PerformanceBreakdown>;
  equity_curve: EquityCurvePoint[];
}

export interface SuggestLevelsResponse {
  suggested_stop: number;
  suggested_target: number;
  stop_reasoning: string;
  target_reasoning: string;
}

/* ─── Backtest Types ─── */

export type BacktestStatus = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
export type ExitReason =
  | "TARGET_HIT"
  | "STOP_HIT"
  | "MAX_HOLD"
  | "END_OF_PERIOD"
  | "TRAILING_STOP";
export type StockUniverseMode = "sp500" | "watchlist" | "custom";
export type StopMethod = "pattern_based" | "atr_based" | "fixed_pct";
export type TrailingStopMethod = "none" | "atr_trail" | "pct_trail";
export type PositionSizingMethod = "percent_risk" | "fixed_dollar" | "fixed_shares";
export type CommissionModel = "none" | "per_share" | "flat" | "pct";
export type EntryTiming = "next_open" | "signal_close";

export interface BacktestRunCreate {
  // Strategy
  setup_types: SetupType[];
  // Universe & period
  stock_universe_mode?: StockUniverseMode;
  watchlist_ids?: number[];
  custom_tickers?: string[];
  start_date: string;
  end_date: string;
  min_price?: number;
  min_avg_volume?: number;
  // Risk & execution
  initial_capital: number;
  risk_per_trade_pct: number;
  max_concurrent_positions?: number;
  stop_method?: StopMethod;
  slippage_pct?: number;
  benchmark_ticker?: string;
  // Advanced: entry
  min_confidence?: number;
  min_risk_reward?: number;
  max_holding_days?: number;
  entry_timing?: EntryTiming;
  max_entry_gap_pct?: number;
  position_sizing_method?: PositionSizingMethod;
  fixed_dollar_amount?: number | null;
  fixed_shares_amount?: number | null;
  // Advanced: exit
  atr_stop_multiplier?: number;
  atr_stop_period?: number;
  fixed_stop_pct?: number;
  trailing_stop_method?: TrailingStopMethod;
  trailing_atr_multiplier?: number;
  trailing_pct?: number;
  scale_out_enabled?: boolean;
  scale_out_pct_at_1r?: number;
  // Advanced: costs
  commission_model?: CommissionModel;
  commission_value?: number;
  gap_slippage_enabled?: boolean;
  // Advanced: validation
  walk_forward_enabled?: boolean;
  wf_in_sample_months?: number;
  wf_out_of_sample_months?: number;
  monte_carlo_enabled?: boolean;
  monte_carlo_simulations?: number;
}

export interface BacktestRun {
  id: number;
  status: BacktestStatus;
  progress_pct: number;
  error_message: string;
  // Params - basic
  setup_types: SetupType[];
  stock_universe_mode: StockUniverseMode;
  watchlist_ids: number[];
  custom_tickers: string[];
  start_date: string;
  end_date: string;
  min_price: number;
  min_avg_volume: number;
  initial_capital: number;
  risk_per_trade_pct: number;
  max_concurrent_positions: number;
  stop_method: StopMethod;
  slippage_pct: number;
  benchmark_ticker: string;
  // Params - advanced entry
  min_confidence: number;
  min_risk_reward: number;
  max_holding_days: number;
  entry_timing: EntryTiming;
  max_entry_gap_pct: number;
  position_sizing_method: PositionSizingMethod;
  fixed_dollar_amount: number | null;
  fixed_shares_amount: number | null;
  // Params - advanced exit
  atr_stop_multiplier: number;
  atr_stop_period: number;
  fixed_stop_pct: number;
  trailing_stop_method: TrailingStopMethod;
  trailing_atr_multiplier: number;
  trailing_pct: number;
  scale_out_enabled: boolean;
  scale_out_pct_at_1r: number;
  // Params - costs
  commission_model: CommissionModel;
  commission_value: number;
  gap_slippage_enabled: boolean;
  // Params - validation
  walk_forward_enabled: boolean;
  wf_in_sample_months: number;
  wf_out_of_sample_months: number;
  monte_carlo_enabled: boolean;
  monte_carlo_simulations: number;
  // Results - existing
  total_trades: number | null;
  win_count: number | null;
  loss_count: number | null;
  win_rate: number | null;
  profit_factor: number | null;
  avg_r_multiple: number | null;
  max_drawdown_pct: number | null;
  total_return_pct: number | null;
  sharpe_ratio: number | null;
  // Results - new scalar
  cagr: number | null;
  sortino_ratio: number | null;
  calmar_ratio: number | null;
  max_drawdown_duration_days: number | null;
  recovery_factor: number | null;
  expectancy_r: number | null;
  expectancy_dollars: number | null;
  payoff_ratio: number | null;
  largest_win: number | null;
  largest_loss: number | null;
  avg_hold_winners: number | null;
  avg_hold_losers: number | null;
  max_consecutive_wins: number | null;
  max_consecutive_losses: number | null;
  sqn: number | null;
  exposure_pct: number | null;
  total_commissions: number | null;
  total_slippage_cost: number | null;
  alpha: number | null;
  beta: number | null;
  gross_profit: number | null;
  gross_loss: number | null;
  // JSON blobs
  equity_curve: { date: string; equity: number }[];
  performance_by_setup: Record<
    string,
    {
      count: number;
      wins: number;
      win_rate: number;
      pnl: number;
      avg_r: number;
      avg_hold: number;
    }
  >;
  monthly_returns: Record<string, number>;
  drawdown_series: { date: string; drawdown_pct: number }[];
  benchmark_curve: { date: string; equity: number }[];
  yearly_returns: Record<string, number>;
  trade_distribution: { bucket: string; count: number }[];
  rolling_sharpe: { date: string; sharpe: number }[];
  monte_carlo_results: Record<string, unknown>;
  walk_forward_results: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface BacktestTrade {
  id: number;
  stock_ticker: string;
  stock_name: string;
  setup_type: SetupType;
  signal_date: string;
  entry_date: string;
  entry_price: number;
  stop_price: number;
  target_price: number;
  exit_date: string | null;
  exit_price: number | null;
  exit_reason: ExitReason;
  shares: number;
  pnl: number | null;
  r_multiple: number | null;
  confidence_score: number;
  is_short: boolean;
  commission: number;
  slippage_cost: number;
  net_pnl: number | null;
  hold_days: number | null;
  direction: string;
}

/* ─── API Response Wrappers ─── */

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface AuthResponse {
  user: User;
  tokens: AuthTokens;
}

/* ─── Filter / Query Parameter Types ─── */

export interface SetupFilters {
  setup_type?: SetupType[];
  sector?: string;
  min_confidence?: number;
  min_price?: number;
  max_price?: number;
  market_cap?: string;
  scan_date?: string;
  ordering?: string;
  page?: number;
}

export interface TradePlanFilters {
  status?: TradeStatus;
  stock_ticker?: string;
  ordering?: string;
  page?: number;
}

export interface StockParams {
  search?: string;
  sector?: string;
  exchange?: string;
  page?: number;
}
