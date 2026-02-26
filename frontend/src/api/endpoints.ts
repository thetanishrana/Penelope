import {
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
  type UseQueryOptions,
} from "@tanstack/react-query";
import apiClient from "./client";
import { useAuthStore } from "@/stores/authStore";
import type {
  Stock,
  StockCatalyst,
  Setup,
  TradePlan,
  Briefing,
  Watchlist,
  WatchlistItem,
  PriceAlert,
  User,
  DailyBar,
  MarketIndex,
  SectorSummary,
  RiskSummary,
  PortfolioAnalytics,
  SuggestLevelsResponse,
  BacktestRun,
  BacktestRunCreate,
  BacktestTrade,
  PaginatedResponse,
  AuthTokens,
  SetupFilters,
  TradePlanFilters,
  StockParams,
} from "@/types";

/* ═══════════════════════════════════════════════
   API Endpoint Constants
   ═══════════════════════════════════════════════ */

const ENDPOINTS = {
  // Stocks
  STOCKS: "/v1/stocks/",
  STOCK: (ticker: string) => `/v1/stocks/${ticker}/`,
  STOCK_CATALYSTS: (ticker: string) => `/v1/stocks/${ticker}/catalysts/`,
  STOCK_BARS: (ticker: string) => `/v1/stocks/${ticker}/bars/`,
  STOCK_FETCH_BARS: (ticker: string) => `/v1/stocks/${ticker}/fetch-bars/`,

  // Setups
  SETUPS: "/v1/setups/",
  SETUP: (id: number) => `/v1/setups/${id}/`,
  SETUP_CHART_DATA: (id: number) => `/v1/setups/${id}/chart-data/`,
  SECTOR_SUMMARY: "/v1/setups/sector-summary/",

  // Trade Plans
  TRADE_PLANS: "/v1/trade-plans/",
  TRADE_PLAN: (id: number) => `/v1/trade-plans/${id}/`,
  CREATE_FROM_SETUP: (setupId: number) => `/v1/trade-plans/from-setup/${setupId}/`,
  ACTIVATE_PLAN: (id: number) => `/v1/trade-plans/${id}/activate/`,
  CLOSE_PLAN: (id: number) => `/v1/trade-plans/${id}/close/`,
  CANCEL_PLAN: (id: number) => `/v1/trade-plans/${id}/cancel/`,
  SUGGEST_LEVELS: "/v1/trade-plans/suggest/",
  RISK_SUMMARY: "/v1/trade-plans/risk-summary/",
  ANALYTICS: "/v1/trade-plans/analytics/",

  // Briefing
  BRIEFING: "/v1/briefing/",
  MARKET_INDICES: "/v1/market-data/indices/",

  // Watchlists
  WATCHLISTS: "/v1/watchlists/",
  WATCHLIST: (id: number) => `/v1/watchlists/${id}/`,
  WATCHLIST_ADD_ITEM: (id: number) => `/v1/watchlists/${id}/add-item/`,
  WATCHLIST_REMOVE_ITEM: (watchlistId: number, stockId: number) =>
    `/v1/watchlists/${watchlistId}/items/${stockId}/`,
  WATCHLIST_UPDATE_ITEM: (watchlistId: number, stockId: number) =>
    `/v1/watchlists/${watchlistId}/items/${stockId}/update/`,

  // Price Alerts
  PRICE_ALERTS: "/v1/price-alerts/",
  PRICE_ALERT_MARK_READ: "/v1/price-alerts/mark-read/",
  PRICE_ALERT_READ: (id: number) => `/v1/price-alerts/${id}/read/`,

  // Backtests
  BACKTESTS: "/v1/backtests/",
  BACKTEST: (id: number) => `/v1/backtests/${id}/`,
  BACKTEST_TRADES: (id: number) => `/v1/backtests/${id}/trades/`,

  // Auth
  TOKEN_REFRESH: "/v1/auth/token/refresh/",
  CURRENT_USER: "/v1/auth/me/",
  UPDATE_PROFILE: "/v1/auth/me/",
  LOGIN: "/v1/auth/token/",
  REGISTER: "/v1/auth/register/",
  GOOGLE_LOGIN: "/v1/auth/google/",
  LOGOUT: "/v1/auth/logout/",
} as const;

/* ═══════════════════════════════════════════════
   Query Key Factories
   ═══════════════════════════════════════════════ */

export const queryKeys = {
  stocks: {
    all: ["stocks"] as const,
    list: (params?: StockParams) => ["stocks", "list", params] as const,
    detail: (ticker: string) => ["stocks", "detail", ticker] as const,
    catalysts: (ticker: string) => ["stocks", "catalysts", ticker] as const,
    bars: (ticker: string) => ["stocks", "bars", ticker] as const,
  },
  setups: {
    all: ["setups"] as const,
    list: (filters?: SetupFilters) => ["setups", "list", filters] as const,
    detail: (id: number) => ["setups", "detail", id] as const,
    chartData: (id: number) => ["setups", "chartData", id] as const,
    sectorSummary: ["setups", "sectorSummary"] as const,
  },
  tradePlans: {
    all: ["tradePlans"] as const,
    list: (filters?: TradePlanFilters) =>
      ["tradePlans", "list", filters] as const,
    detail: (id: number) => ["tradePlans", "detail", id] as const,
    riskSummary: ["tradePlans", "riskSummary"] as const,
    analytics: ["tradePlans", "analytics"] as const,
  },
  briefing: {
    all: ["briefing"] as const,
    daily: ["briefing", "daily"] as const,
    marketIndices: ["briefing", "marketIndices"] as const,
  },
  watchlists: {
    all: ["watchlists"] as const,
    list: ["watchlists", "list"] as const,
    detail: (id: number) => ["watchlists", "detail", id] as const,
  },
  backtests: {
    all: ["backtests"] as const,
    list: ["backtests", "list"] as const,
    detail: (id: number) => ["backtests", "detail", id] as const,
    trades: (id: number, page?: number) =>
      ["backtests", "trades", id, page] as const,
  },
  priceAlerts: {
    all: ["priceAlerts"] as const,
    list: (unread?: boolean) => ["priceAlerts", "list", { unread }] as const,
  },
  user: {
    current: ["user", "current"] as const,
  },
} as const;

/* ═══════════════════════════════════════════════
   Stock Hooks
   ═══════════════════════════════════════════════ */

export function useStocks(params?: StockParams) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.stocks.list(params),
    queryFn: async () => {
      const { data } = await apiClient.get<PaginatedResponse<Stock>>(
        ENDPOINTS.STOCKS,
        { params },
      );
      return data;
    },
    enabled: isAuthenticated,
  });
}

export function useStock(
  ticker: string,
  options?: Partial<UseQueryOptions<Stock>>,
) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.stocks.detail(ticker),
    queryFn: async () => {
      const { data } = await apiClient.get<Stock>(ENDPOINTS.STOCK(ticker));
      return data;
    },
    staleTime: Infinity,
    gcTime: 24 * 60 * 60 * 1000,
    enabled: isAuthenticated && !!ticker,
    ...options,
  });
}

export function useStockCatalysts(ticker: string) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.stocks.catalysts(ticker),
    queryFn: async () => {
      const { data } = await apiClient.get<StockCatalyst[]>(
        ENDPOINTS.STOCK_CATALYSTS(ticker),
      );
      return data;
    },
    enabled: isAuthenticated && !!ticker,
  });
}

export function useStockBars(ticker: string) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.stocks.bars(ticker),
    queryFn: async () => {
      const { data } = await apiClient.get<DailyBar[]>(
        ENDPOINTS.STOCK_BARS(ticker),
      );
      return data;
    },
    staleTime: Infinity,
    gcTime: 24 * 60 * 60 * 1000,
    enabled: isAuthenticated && !!ticker,
  });
}

export function useFetchStockBars() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (ticker: string) => {
      const { data } = await apiClient.post<{
        bars_fetched: number;
        indicators_computed: number;
      }>(ENDPOINTS.STOCK_FETCH_BARS(ticker));
      return data;
    },
    onSuccess: (_data, ticker) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.stocks.bars(ticker) });
    },
  });
}

/* ═══════════════════════════════════════════════
   Setup Hooks
   ═══════════════════════════════════════════════ */

export function useSetups(filters?: SetupFilters) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.setups.list(filters),
    queryFn: async () => {
      const params: Record<string, string | number | undefined> = {};

      if (filters?.setup_type && filters.setup_type.length > 0) {
        params.setup_type = filters.setup_type.join(",");
      }
      if (filters?.sector) params.sector = filters.sector;
      if (filters?.min_confidence)
        params.min_confidence = filters.min_confidence;
      if (filters?.min_price) params.min_price = filters.min_price;
      if (filters?.max_price) params.max_price = filters.max_price;
      if (filters?.market_cap) params.market_cap = filters.market_cap;
      if (filters?.scan_date) params.scan_date = filters.scan_date;
      if (filters?.ordering) params.ordering = filters.ordering;
      if (filters?.page) params.page = filters.page;

      const { data } = await apiClient.get<PaginatedResponse<Setup>>(
        ENDPOINTS.SETUPS,
        { params },
      );
      return data;
    },
    staleTime: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
    enabled: isAuthenticated,
  });
}

export function useSetup(id: number) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.setups.detail(id),
    queryFn: async () => {
      const { data } = await apiClient.get<Setup>(ENDPOINTS.SETUP(id));
      return data;
    },
    staleTime: 5 * 60 * 1000,
    enabled: isAuthenticated && id > 0,
  });
}

export function useSetupChartData(id: number, options?: { enabled?: boolean }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.setups.chartData(id),
    queryFn: async () => {
      const { data } = await apiClient.get<{ bars: DailyBar[]; annotations: Record<string, string> }>(
        ENDPOINTS.SETUP_CHART_DATA(id),
      );
      return data.bars;
    },
    staleTime: Infinity,
    gcTime: 24 * 60 * 60 * 1000,
    enabled: isAuthenticated && id > 0 && (options?.enabled ?? true),
  });
}

export function useSectorSummary() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.setups.sectorSummary,
    queryFn: async () => {
      const { data } = await apiClient.get<SectorSummary[]>(
        ENDPOINTS.SECTOR_SUMMARY,
      );
      return data;
    },
    staleTime: 5 * 60 * 1000,
    enabled: isAuthenticated,
  });
}

/* ═══════════════════════════════════════════════
   Trade Plan Hooks
   ═══════════════════════════════════════════════ */

export function useTradePlans(filters?: TradePlanFilters) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.tradePlans.list(filters),
    queryFn: async () => {
      const { data } = await apiClient.get<PaginatedResponse<TradePlan>>(
        ENDPOINTS.TRADE_PLANS,
        { params: filters },
      );
      return data;
    },
    enabled: isAuthenticated,
  });
}

export function useTradePlan(id: number) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.tradePlans.detail(id),
    queryFn: async () => {
      const { data } = await apiClient.get<TradePlan>(
        ENDPOINTS.TRADE_PLAN(id),
      );
      return data;
    },
    enabled: isAuthenticated && id > 0,
  });
}

export function useCreateTradePlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (plan: {
      stock_id: number;
      entry_price: number;
      stop_loss: number;
      target_price: number;
      risk_percent?: number;
      setup_id?: number;
      notes?: string;
    }) => {
      const { data } = await apiClient.post<TradePlan>(
        ENDPOINTS.TRADE_PLANS,
        plan,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tradePlans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.briefing.daily });
    },
  });
}

export function useUpdateTradePlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<TradePlan> & { id: number }) => {
      const { data } = await apiClient.patch<TradePlan>(
        ENDPOINTS.TRADE_PLAN(id),
        updates,
      );
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tradePlans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.tradePlans.detail(data.id) });
    },
  });
}

export function useActivatePlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      actual_entry_price,
    }: {
      id: number;
      actual_entry_price: number;
    }) => {
      const { data } = await apiClient.post<TradePlan>(
        ENDPOINTS.ACTIVATE_PLAN(id),
        { actual_entry_price },
      );
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tradePlans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.briefing.daily });
      queryClient.setQueryData(queryKeys.tradePlans.detail(data.id), data);
    },
  });
}

export function useClosePlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      actual_exit_price,
      notes,
    }: {
      id: number;
      actual_exit_price: number;
      notes?: string;
    }) => {
      const { data } = await apiClient.post<TradePlan>(
        ENDPOINTS.CLOSE_PLAN(id),
        { actual_exit_price, notes },
      );
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tradePlans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.briefing.daily });
      queryClient.setQueryData(queryKeys.tradePlans.detail(data.id), data);
    },
  });
}

export function useCancelPlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: number) => {
      const { data } = await apiClient.post<TradePlan>(
        ENDPOINTS.CANCEL_PLAN(id),
      );
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tradePlans.all });
      queryClient.setQueryData(queryKeys.tradePlans.detail(data.id), data);
    },
  });
}

export function useDeleteTradePlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(ENDPOINTS.TRADE_PLAN(id));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tradePlans.all });
    },
  });
}

export function useSuggestLevels() {
  return useMutation({
    mutationFn: async (payload: {
      ticker: string;
      entry_price: number;
      setup_type?: string;
    }) => {
      const { data } = await apiClient.post<SuggestLevelsResponse>(
        ENDPOINTS.SUGGEST_LEVELS,
        payload,
      );
      return data;
    },
  });
}

export function useRiskSummary() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.tradePlans.riskSummary,
    queryFn: async () => {
      const { data } = await apiClient.get<RiskSummary>(
        ENDPOINTS.RISK_SUMMARY,
      );
      return data;
    },
    enabled: isAuthenticated,
  });
}

export function usePortfolioAnalytics() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.tradePlans.analytics,
    queryFn: async () => {
      const { data } = await apiClient.get<PortfolioAnalytics>(
        ENDPOINTS.ANALYTICS,
      );
      return data;
    },
    staleTime: 5 * 60 * 1000,
    enabled: isAuthenticated,
  });
}

/* ═══════════════════════════════════════════════
   Briefing Hooks
   ═══════════════════════════════════════════════ */

export function useBriefing() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.briefing.daily,
    queryFn: async () => {
      const { data } = await apiClient.get<Briefing>(ENDPOINTS.BRIEFING);
      return data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchInterval: 5 * 60 * 1000, // auto-refresh every 5 minutes
    enabled: isAuthenticated,
  });
}

export function useMarketIndices() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.briefing.marketIndices,
    queryFn: async () => {
      const { data } = await apiClient.get<MarketIndex[]>(
        ENDPOINTS.MARKET_INDICES,
      );
      return data;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
    enabled: isAuthenticated,
  });
}

/* ═══════════════════════════════════════════════
   Watchlist Hooks
   ═══════════════════════════════════════════════ */

export function useWatchlists() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.watchlists.list,
    queryFn: async () => {
      const { data } =
        await apiClient.get<PaginatedResponse<Watchlist>>(ENDPOINTS.WATCHLISTS);
      return data;
    },
    enabled: isAuthenticated,
  });
}

export function useWatchlist(id: number) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.watchlists.detail(id),
    queryFn: async () => {
      const { data } = await apiClient.get<Watchlist>(ENDPOINTS.WATCHLIST(id));
      return data;
    },
    enabled: isAuthenticated && id > 0,
  });
}

export function useCreateWatchlist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { name: string }) => {
      const { data } = await apiClient.post<Watchlist>(
        ENDPOINTS.WATCHLISTS,
        payload,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.watchlists.all });
    },
  });
}

export function useUpdateWatchlist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: number; name: string }) => {
      const { data } = await apiClient.patch<Watchlist>(
        ENDPOINTS.WATCHLIST(id),
        updates,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.watchlists.all });
    },
  });
}

export function useDeleteWatchlist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(ENDPOINTS.WATCHLIST(id));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.watchlists.all });
    },
  });
}

export function useAddWatchlistItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      watchlist_id,
      stock_id,
      alert_price_above,
      alert_price_below,
    }: {
      watchlist_id: number;
      stock_id: number;
      alert_price_above?: number;
      alert_price_below?: number;
    }) => {
      const { data } = await apiClient.post<WatchlistItem>(
        ENDPOINTS.WATCHLIST_ADD_ITEM(watchlist_id),
        { stock_id, alert_price_above, alert_price_below },
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.watchlists.all });
    },
  });
}

export function useRemoveWatchlistItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      watchlist_id,
      stock_id,
    }: {
      watchlist_id: number;
      stock_id: number;
    }) => {
      await apiClient.delete(
        ENDPOINTS.WATCHLIST_REMOVE_ITEM(watchlist_id, stock_id),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.watchlists.all });
    },
  });
}

export function useUpdateWatchlistItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      watchlist_id,
      stock_id,
      alert_price_above,
      alert_price_below,
    }: {
      watchlist_id: number;
      stock_id: number;
      alert_price_above?: number | null;
      alert_price_below?: number | null;
    }) => {
      const { data } = await apiClient.patch<WatchlistItem>(
        ENDPOINTS.WATCHLIST_UPDATE_ITEM(watchlist_id, stock_id),
        { alert_price_above, alert_price_below },
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.watchlists.all });
    },
  });
}

/* ═══════════════════════════════════════════════
   Backtest Hooks
   ═══════════════════════════════════════════════ */

export function useBacktests() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.backtests.list,
    queryFn: async () => {
      const { data } = await apiClient.get<PaginatedResponse<BacktestRun>>(
        ENDPOINTS.BACKTESTS,
      );
      return data;
    },
    enabled: isAuthenticated,
  });
}

export function useBacktest(id: number) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.backtests.detail(id),
    queryFn: async () => {
      const { data } = await apiClient.get<BacktestRun>(
        ENDPOINTS.BACKTEST(id),
      );
      return data;
    },
    enabled: isAuthenticated && id > 0,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "PENDING" || status === "RUNNING") return 3000;
      return false;
    },
  });
}

export function useBacktestTrades(id: number, page?: number) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.backtests.trades(id, page),
    queryFn: async () => {
      const { data } = await apiClient.get<PaginatedResponse<BacktestTrade>>(
        ENDPOINTS.BACKTEST_TRADES(id),
        { params: { page } },
      );
      return data;
    },
    enabled: isAuthenticated && id > 0,
  });
}

export function useCreateBacktest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: BacktestRunCreate) => {
      const { data } = await apiClient.post<BacktestRun>(
        ENDPOINTS.BACKTESTS,
        payload,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.backtests.all });
    },
  });
}

export function useDeleteBacktest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(ENDPOINTS.BACKTEST(id));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.backtests.all });
    },
  });
}

/* ═══════════════════════════════════════════════
   Price Alert Hooks
   ═══════════════════════════════════════════════ */

export function usePriceAlerts(unread?: boolean) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.priceAlerts.list(unread),
    queryFn: async () => {
      const params = unread ? { unread: "true" } : undefined;
      const { data } = await apiClient.get<PaginatedResponse<PriceAlert>>(
        ENDPOINTS.PRICE_ALERTS,
        { params },
      );
      return data;
    },
    enabled: isAuthenticated,
  });
}

export function useMarkAlertsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<{ marked_read: number }>(
        ENDPOINTS.PRICE_ALERT_MARK_READ,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.priceAlerts.all });
    },
  });
}

export function useMarkAlertRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const { data } = await apiClient.post<PriceAlert>(
        ENDPOINTS.PRICE_ALERT_READ(id),
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.priceAlerts.all });
    },
  });
}

/* ═══════════════════════════════════════════════
   Auth Hooks
   ═══════════════════════════════════════════════ */

export function useEmailLogin() {
  return useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      const { data } = await apiClient.post<{
        user: User;
        tokens: AuthTokens;
      }>(ENDPOINTS.LOGIN, credentials);
      return data;
    },
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: async (payload: {
      email: string;
      password: string;
      password_confirm: string;
    }) => {
      const { data } = await apiClient.post<{
        user: User;
        tokens: AuthTokens;
      }>(ENDPOINTS.REGISTER, payload);
      return data;
    },
  });
}

export function useGoogleSignIn() {
  return useMutation({
    mutationFn: async (credential: string) => {
      const { data } = await apiClient.post<{
        user: User;
        tokens: AuthTokens;
      }>(ENDPOINTS.GOOGLE_LOGIN, { credential });
      return data;
    },
  });
}

export function useCurrentUser(options?: { enabled?: boolean }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.user.current,
    queryFn: async () => {
      const { data } = await apiClient.get<User>(ENDPOINTS.CURRENT_USER);
      return data;
    },
    retry: false,
    enabled: isAuthenticated && (options?.enabled ?? true),
  });
}

export function useLogout() {
  return useMutation({
    mutationFn: async (refreshToken: string) => {
      await apiClient.post(ENDPOINTS.LOGOUT, { refresh: refreshToken });
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (updates: Partial<User> & { polygon_api_key?: string }) => {
      const { data } = await apiClient.patch<User>(
        ENDPOINTS.UPDATE_PROFILE,
        updates,
      );
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.user.current, data);
      useAuthStore.getState().setUser(data);
    },
  });
}
