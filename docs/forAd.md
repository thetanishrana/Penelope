# Penelope — Technical Reference

## 1. High-Level Architecture

### System Overview

Penelope is an automated stock trading setup discovery and trade planning platform. Seven Docker services orchestrate the full stack:

| Service | Image / Build | Port | Role |
|---------|---------------|------|------|
| **db** | `timescale/timescaledb:latest-pg16` | 5432 | TimescaleDB (PostgreSQL 16 + time-series extensions) |
| **redis** | `redis:7-alpine` | 6379 | Cache, Celery broker, Celery result backend |
| **backend** | Django 5.1 app | 8000 | REST API (DRF), business logic, ORM |
| **celery-worker** | Same image as backend | -- | Async task execution (concurrency=4) |
| **celery-beat** | Same image as backend | -- | Cron-style task scheduler |
| **flower** | Same image as backend | 5555 | Celery monitoring dashboard |
| **frontend** | Vite dev server | 5173 | React SPA |

### Frontend Stack

- **React 19** with TypeScript 5.6
- **Vite 6** (build + dev server + HMR)
- **TanStack Query 5** (server state, caching, refetching)
- **Zustand 5** (client state)
- **Tailwind CSS 4** (styling)
- **lightweight-charts 4** (TradingView candlestick charts)
- **Framer Motion 12** (animations)
- **React Router 7** (routing)
- **Axios** (HTTP client)
- **Lucide React** (icons)

### Backend Stack

- **Django 5.1** with `django-environ`
- **Django REST Framework** (DRF) with `drf-spectacular` (OpenAPI 3)
- **SimpleJWT** (access + refresh tokens, blacklisting)
- **django-allauth** (email-based auth, Google OAuth)
- **django-filter** (queryset filtering)
- **Celery** with `django-celery-beat` (DatabaseScheduler)
- **TimescaleDB** (PostgreSQL 16 with hypertable for DailyBar)
- **Redis** (cache + broker + result backend)
- **python-json-logger** (structured logging)
- **yfinance** (primary data provider), Polygon.io (alternate)

### Data Flow

```
Yahoo Finance (yfinance)
    |
    v
[Celery] ingest_daily_bars  (4:30 PM ET, Mon-Fri)
    |
    v
TimescaleDB — DailyBar table (OHLCV)
    |
    v
[Celery] compute_indicators_batch  (fan-out, batches of 50)
    |   Writes: EMA 9/20/50/200, RSI-14, MACD, Bollinger Bands, ATR-14, relative volume
    v
[Celery] run_setup_discovery  (5:00 PM ET)
    |   6 pattern detectors score and rank setups
    v
Setup table — scored patterns with entry/stop/target
    |
    v
[Celery] generate_briefings  (6:00 AM ET next day)
    |   Aggregates: market overview, portfolio status, top setups, catalysts, alerts
    v
Redis cache — per-user briefing JSON (4-hour TTL)
    |
    v
Frontend — /api/v1/briefing/
```

### Scheduled Celery Tasks

| Task | Schedule (ET) | What it does |
|------|---------------|--------------|
| `ingest_daily_bars` | 4:30 PM Mon-Fri | Fetches OHLCV from Yahoo Finance for all active stocks, then fans out indicator computation in batches of 50 |
| `run_setup_discovery` | 5:00 PM Mon-Fri | Runs the DiscoveryPipeline: prefilter, 6 pattern detectors, scoring, ranking |
| `check_price_alerts` | 4:35 PM Mon-Fri | Compares latest close to user watchlist thresholds, creates PriceAlert records |
| `generate_briefings` | 6:00 AM Mon-Fri | Pre-generates and caches morning briefings for all eligible users (onboarded + active trades) |
| `refresh_morning_data` | 9:35 AM Mon-Fri | Clears cached briefings so the next request gets live post-open data |
| `refresh_catalysts` | 6:00 PM Sunday | Fetches upcoming earnings dates from Yahoo Finance, persists as Catalyst records |

### Service Layer

Business logic lives in `services/` directories within each app, not in views or serializers:

| Service | App | Responsibility |
|---------|-----|----------------|
| `DataIngestionService` | market_data | Fetches OHLCV bars from yfinance/Polygon, upserts into DailyBar |
| `IndicatorService` | market_data | Computes all technical indicators on DailyBar rows |
| `DiscoveryPipeline` | setups | Orchestrates prefilter + pattern detection + scoring + ranking |
| `BriefingGeneratorService` | briefings | Assembles the full morning briefing payload, manages cache |
| `CatalystTrackerService` | briefings | Fetches and persists upcoming earnings/catalyst dates |
| `PlanGeneratorService` | trades | Creates a TradePlan from a Setup with auto position sizing |
| `RiskManagerService` | trades | Calculates portfolio risk summary (open exposure, risk per trade) |
| `PortfolioAnalyticsService` | trades | Computes closed-trade analytics (win rate, profit factor, equity curve) |

Pattern detectors are pluggable classes in `setups/services/pattern_detectors/`:
- `PullbackMADetector`
- `BreakoutDetector`
- `MeanReversionDetector`
- `BullishEngulfingDetector`
- `BearishEngulfingDetector`
- `BreakdownDetector`

---

## 2. Database Design Decisions

### Why TimescaleDB

DailyBar is the largest table by far (500 stocks x 252 trading days/year = ~126K rows/year). TimescaleDB's hypertable turns the `time` column into an automatic partitioning dimension, giving:

- Transparent chunk-based storage (queries on recent data skip old chunks)
- Optimized time-range queries (e.g. "last 90 days for AAPL")
- Native compression for historical data
- Same PostgreSQL interface (Django ORM works unchanged)

The hypertable is created via a raw SQL migration:
```sql
SELECT create_hypertable('market_data_dailybar', 'time');
```

### Domain Separation (6 Django Apps)

| App | Models | Domain |
|-----|--------|--------|
| `users` | User | Auth, profile, trading preferences |
| `market_data` | Stock, DailyBar | Reference data, OHLCV, indicators |
| `setups` | Setup | Detected patterns, scoring |
| `trades` | TradePlan | Trade lifecycle, position sizing, PnL |
| `watchlists` | Watchlist, WatchlistItem, PriceAlert | User stock lists, alert thresholds |
| `briefings` | Catalyst | Market events, morning briefing generation |

### Key Models and Relationships

```
User (email-based auth)
  |--< TradePlan (user's trade plans)
  |--< Watchlist --< WatchlistItem (stock + alert thresholds)
  |--< PriceAlert (triggered alerts)

Stock (S&P 500 reference data)
  |--< DailyBar (OHLCV + 16 indicator columns)
  |--< Setup (detected patterns per scan_date)
  |--< TradePlan (via stock FK)
  |--< WatchlistItem (via stock FK)
  |--< Catalyst (upcoming events; NULL stock = market-wide)

Setup --< TradePlan (SET_NULL: trade plans survive setup deletion)
```

### Indexing Strategy

- `DailyBar`: composite index on `(stock, time)` + unique constraint on `(stock, time)`. The `time` column is also individually indexed (TimescaleDB hypertable key).
- `Setup`: unique constraint on `(stock, scan_date, setup_type)`, `scan_date` indexed. Ordered by `-composite_score`.
- `Watchlist`: unique constraint on `(user, name)`.
- `WatchlistItem`: unique constraint on `(watchlist, stock)`.
- `Stock.ticker`: unique + indexed.
- `Catalyst.event_date`: indexed for date-range queries.

### Pre-Computed Indicators on DailyBar

16 indicator columns stored directly on each DailyBar row:

| Category | Columns |
|----------|---------|
| EMAs | `ema_9`, `ema_20`, `ema_50`, `ema_200` |
| RSI | `rsi_14` |
| MACD | `macd_line`, `macd_signal`, `macd_histogram` |
| Bollinger Bands | `bb_upper`, `bb_middle`, `bb_lower` |
| ATR | `atr_14` |
| Volume | `volume_sma_20`, `relative_volume` |

**Why pre-compute instead of compute on-the-fly:**

- Pattern detectors scan all 500 stocks every day. Computing indicators at query time for each stock would mean recalculating windowed functions over hundreds of rows x 500 stocks on every scan.
- Pre-computing once during ingestion (in batched Celery tasks) is O(n) per stock and only runs once per day.
- Frontend chart endpoints can return indicator data directly from the database without any computation.
- Trade-off: extra storage (~16 nullable decimal columns per row), but the query performance gain is substantial.

### CASCADE vs SET_NULL

- `TradePlan.setup` uses **SET_NULL**: if a setup is deleted (e.g. from a re-scan), the trade plan survives. The plan was created by the user and represents real intent.
- All other FKs use **CASCADE**: deleting a user cascades to their trade plans, watchlists, and alerts. Deleting a stock cascades to its bars, setups, and watchlist items.

### Email-Based Auth

`USERNAME_FIELD = "email"` with `REQUIRED_FIELDS = []`. The `username` field exists (inherited from AbstractUser) but is blank/optional. Login is by email + password, not username.

---

## 3. API Endpoints

All endpoints are prefixed with `/api/v1/`. Authentication is required for all endpoints except health check. OpenAPI schema available at `/api/schema/`, Swagger UI at `/api/docs/`.

### Auth (`users` app)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/register/` | Create account (email, password) |
| POST | `/auth/token/` | Login, returns access + refresh JWT |
| POST | `/auth/token/refresh/` | Exchange refresh token for new access token |
| POST | `/auth/logout/` | Blacklist refresh token |
| POST | `/auth/change-password/` | Change password (requires current password) |
| GET/PUT | `/auth/me/` | Get or update user profile (account_size, default_risk_percent, preferred_sectors) |
| POST | `/auth/google/` | Google OAuth login |

### Market Data (`market_data` app)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/stocks/` | List stocks (search by ticker/name, filter by sector/exchange/is_active) |
| GET | `/stocks/{ticker}/` | Stock detail by ticker |
| GET | `/stocks/{ticker}/bars/` | Daily bars with indicators (query: `start_date`, `end_date`, default 90 days) |
| GET | `/stocks/{ticker}/catalysts/` | Upcoming catalysts for next 30 days |
| GET | `/market-data/indices/` | Live S&P 500, NASDAQ, VIX prices (5-min Redis cache) |
| GET | `/health/` | Public health check (database + Redis connectivity) |

### Setups (`setups` app)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/setups/` | List setups (filter: `scan_date`, `setup_type`, `sector`, `min_confidence`, price range, market cap range) |
| GET | `/setups/{id}/` | Setup detail with explanation and features |
| GET | `/setups/{id}/chart-data/` | 90-day bars + setup annotation overlay (entry/stop/target) |
| GET | `/setups/sector-summary/` | Setup count grouped by sector for a scan date |

### Trades (`trades` app)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/trade-plans/` | List user's trade plans (filter by status, orderable) |
| POST | `/trade-plans/` | Create trade plan with auto position sizing |
| GET | `/trade-plans/{id}/` | Trade plan detail |
| PUT/PATCH | `/trade-plans/{id}/` | Update plan (entry, stop, target, notes) |
| DELETE | `/trade-plans/{id}/` | Delete plan (only PLANNED status) |
| POST | `/trade-plans/{id}/activate/` | Activate a planned trade (record actual entry price) |
| POST | `/trade-plans/{id}/close/` | Close an active trade (record exit price, computes PnL) |
| POST | `/trade-plans/from-setup/{setup_id}/` | Create trade plan from a detected setup |
| GET | `/trade-plans/risk-summary/` | Portfolio risk summary (open exposure, risk per trade) |
| GET | `/trade-plans/analytics/` | Closed-trade analytics (win rate, profit factor, equity curve) |

### Watchlists (`watchlists` app)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/watchlists/` | List user's watchlists |
| POST | `/watchlists/` | Create watchlist (name) |
| GET | `/watchlists/{id}/` | Watchlist detail with nested items |
| PUT/PATCH | `/watchlists/{id}/` | Update watchlist name |
| DELETE | `/watchlists/{id}/` | Delete watchlist and all items |
| POST | `/watchlists/{id}/add-item/` | Add stock to watchlist (with optional alert prices) |
| DELETE | `/watchlists/{id}/items/{stock_id}/` | Remove stock from watchlist |
| PATCH | `/watchlists/{id}/items/{stock_id}/update/` | Update alert thresholds for a stock |

### Alerts (`watchlists` app)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/price-alerts/` | List triggered alerts (query: `unread=true` to filter) |
| GET | `/price-alerts/{id}/` | Single alert detail |
| POST | `/price-alerts/mark-read/` | Mark all unread alerts as read |
| POST | `/price-alerts/{id}/read/` | Mark single alert as read |

### Briefings (`briefings` app)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/briefing/` | Consolidated morning briefing (cached or fresh) |

### Key Design Choices

- **JWT tokens**: 30-minute access token, 7-day refresh token. Refresh tokens rotate on use and the old one is blacklisted.
- **Rate limiting**: Anonymous 60/min, authenticated 300/min.
- **Pagination**: Default page size 20, using `StandardResultsSetPagination`.
- **Filtering**: `django-filter` for field-level filtering, DRF `SearchFilter` for text search, `OrderingFilter` for sort.
- **Error format**: Consistent `{"error": {"code": "...", "message": "..."}}` structure.
- **Timezone**: All server times in `America/New_York`.

---

## 4. Planned Phases

### Phase 1 (Current -- Complete)

**Automated Pipeline:**
- Full daily pipeline: ingest OHLCV -> compute 16 indicators -> detect 6 setup types -> generate briefings
- 6 scheduled Celery tasks covering the entire weekday cycle plus weekly catalyst refresh
- S&P 500 coverage (~500 active stocks)

**Frontend (8 pages):**
- Daily Briefing (market overview, portfolio status, action items, top setups, weekly performance, catalyst calendar)
- Discover (setup cards with filters, sector heatmap, setup detail view)
- Trade Planner (interactive chart with draggable levels, position sizer, catalyst display)
- Portfolio (trade list by status tabs, risk summary, analytics dashboard with equity curve)
- Watchlists (create/manage lists, add stocks with alert thresholds)
- Stock Detail (full chart with toggleable EMAs, catalysts)
- Profile (account size, risk %, preferred sectors)
- Auth (login, register, onboarding)

**Backend:**
- JWT + Google OAuth authentication
- Full trade lifecycle: PLANNED -> ACTIVE -> CLOSED_WIN / CLOSED_LOSS / CANCELLED
- Auto position sizing from user preferences
- R-multiple tracking on closed trades
- Price alert system (above/below thresholds, triggered by Celery)
- Redis caching (briefings 4hr, market indices 5min)
- Health check endpoint (DB + Redis)
- OpenAPI 3 documentation (Swagger UI)

**6 Setup Types:**
1. Pullback to Moving Average
2. Breakout
3. Mean Reversion
4. Bullish Engulfing
5. Bearish Engulfing
6. Breakdown

**Technical Indicators (16 columns on DailyBar):**
EMA 9/20/50/200, RSI-14, MACD (line/signal/histogram), Bollinger Bands (upper/middle/lower), ATR-14, Volume SMA-20, Relative Volume

### Phase 2 (Near-term)

- **Real-time / intraday price updates** via WebSocket or SSE -- live price ticks during market hours instead of end-of-day only
- **Email / push notifications** for price alerts and setup triggers -- currently alerts are stored in DB but not pushed to the user
- **Advanced backtesting module** -- test setup types against historical data with configurable parameters
- **ML-enhanced confidence scoring** -- train models on historical setup outcomes to improve the composite score

### Phase 3 (Long-term)

- **Broker API integration** (Alpaca, Interactive Brokers) -- execute trades directly from the platform
- **Mobile app** (React Native / Expo) -- trade planning on the go
- **Social features** -- shared watchlists, setup discussions, leaderboard
- **Options flow / dark pool data integration** -- additional signals for setup detection
- **Multi-asset class support** -- ETFs, crypto, futures

---

## 5. What Is This & Why It Matters

### The Elevator Pitch

Penelope is an automated stock pattern scanner and trade planner. Every day after the market closes, it scans every stock in the S&P 500, looks for chart patterns that historically lead to profitable trades, scores them, and presents the best ones in a morning briefing. When you find a pattern you like, Penelope helps you plan the trade with exact entry/exit prices and tells you how many shares to buy based on your account size and risk tolerance.

### The Problem It Solves

There are about 500 stocks in the S&P 500. A swing trader looking for good setups would need to review each chart individually -- that's hours of work every single day. Most traders either skip this entirely (and miss opportunities) or only watch a handful of stocks (and miss the best patterns appearing elsewhere).

Penelope does that scanning work automatically. Instead of looking at 500 charts, you open the app in the morning and see the top 20 patterns ranked by quality.

### How the Automated Pipeline Works (Analogy)

Think of Penelope as a team of three assistants working overnight:

1. **The Data Collector** (4:30 PM): After the market closes, this assistant records every stock's price for the day and calculates trend indicators (like moving averages and momentum readings). It's like a librarian cataloguing the day's price action.

2. **The Pattern Scanner** (5:00 PM): This assistant reviews the updated data and looks for six specific chart patterns that professional traders use. For each pattern found, it assigns a confidence score ("how textbook is this pattern?"), checks the historical win rate, and suggests entry, stop-loss, and target prices. It ranks all the findings from best to worst.

3. **The Briefing Writer** (6:00 AM next day): This assistant compiles a personalized morning summary for each user: what the market is doing, how your open trades are performing, which new patterns look promising, and any upcoming events (like earnings reports) that could move prices.

### Why Risk Management Is Built In

Every trade plan in Penelope requires three prices: entry, stop-loss, and target. The system won't let you plan a trade without defining your downside. From those three numbers, it automatically calculates:

- **Position size**: how many shares to buy so that if you're wrong and hit your stop-loss, you only lose (for example) 1.5% of your account
- **Risk-reward ratio**: if you're risking $1, how much do you stand to gain? Penelope won't flag setups with bad risk-reward ratios
- **R-multiple**: after you close a trade, it measures how many "R" you made. If you risked $100 and made $250, that's a 2.5R trade

This means the platform enforces the habits that separate professional traders from gamblers: define your risk before entering, size your positions consistently, and track your performance in a structured way.

### Who This Is For

Active swing traders who hold positions for days to weeks (not day traders, not buy-and-hold investors). Specifically people who:

- Trade US equities (S&P 500 stocks)
- Use technical analysis (chart patterns, indicators)
- Want a systematic approach rather than gut-feel trading
- Care about risk management and position sizing

### Why the Tech Stack Matters (Simply)

- **TimescaleDB** stores years of daily price data efficiently and queries it fast. Asking "show me 90 days of AAPL" is near-instant even with millions of rows.
- **Celery** runs the scanning pipeline as scheduled background jobs without blocking the web server. If the scanner takes 10 minutes to process 500 stocks, no user notices.
- **Redis** caches frequently-requested data (like your morning briefing) so the app feels snappy. Your briefing is computed once at 6 AM and served from cache all morning.
- **React + TanStack Query** on the frontend keeps the UI responsive with smart caching -- navigate between pages and previously loaded data appears instantly while fresh data loads in the background.
