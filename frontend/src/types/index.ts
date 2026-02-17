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

export interface MarketOverview {
  spy_change: number;
  qqq_change: number;
  iwm_change: number;
  vix: number;
  market_breadth: string;
  trend_status: string;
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
