# Session Summary — 2026-02-16 (Massive.com Data Pipeline Integration)

## Objective

Integrate Massive.com (formerly Polygon.io) as an alternative data provider alongside
yfinance. Add grouped daily ingestion (1 API call for all US stocks), pipeline audit
logging, an episodic pivot pattern detector, and open/close dual refresh scheduling.

## What Was Completed

### 1. Massive.com Provider (`massive` Python client)
- Full `PolygonProvider` implementation replacing the `NotImplementedError` stub
- Methods: `get_daily_bars()`, `get_grouped_daily_bars()`, `get_index_quotes()`, `get_earnings_date()`
- Built-in rate limiting (5 calls/min for free tier, 12s minimum interval)
- Lazy client initialization, Decimal-safe price parsing
- Provider factory accepts both `"polygon"` and `"massive"` as `DATA_PROVIDER` values

### 2. Grouped Daily Ingestion Service
- `PolygonGroupedDailyService` fetches ALL US stocks in **1 API call** via grouped daily endpoint
- Filters response to S&P 500 constituents only (`is_sp500=True`)
- Upserts DailyBar rows using the same `bulk_create(update_conflicts=True)` pattern
- Close refresh overwrites open refresh for same date (same unique constraint)

### 3. Pipeline Audit Logging
- New `PipelineRun` model tracks every ingestion run:
  - `run_type`: GROUPED_DAILY, HISTORICAL_BACKFILL, INDICATOR_COMPUTE, SETUP_SCAN
  - `refresh_type`: OPEN, CLOSE, BACKFILL
  - `status`: RUNNING, SUCCESS, FAILED
  - Metrics: `tickers_processed`, `tickers_expected`, `api_calls_used`, `duration_seconds`
- Admin UI registered at `/admin/market_data/pipelinerun/`

### 4. S&P 500 Flag on Stock Model
- `is_sp500` boolean field with db index
- `seed_stocks` command sets `is_sp500=True` for seeded tickers, clears for non-S&P stocks
- Exposed in API serializer and filterable via `?is_sp500=true`

### 5. Dual Refresh Celery Schedule
- **Open refresh** (10:00 AM ET, weekdays): bars + indicators only, no setup discovery
- **Close refresh** (4:30 PM ET, existing): full pipeline with setup discovery + alerts
- Both `trigger_open_refresh` and `trigger_daily_pipeline` dispatch Massive vs yfinance based on `DATA_PROVIDER`

### 6. Episodic Pivot Pattern Detector
- Detects gap-up events driven by catalysts (earnings, FDA, etc.)
- **Required conditions**: gap > 4%, relative volume > 2x
- **Scoring criteria** (0-100): gap magnitude (+25), close in upper range (+20), MA alignment (+20), RSI > 50 (+15), prior consolidation (+20)
- **Trade levels**: entry = close, stop = prev close (gap fill), target = 2:1 R:R
- Registered in discovery pipeline, prefilter, scoring (baseline win rate 0.52)
- Frontend: added to SetupType union, constants, filter UI

### 7. Management Commands
- `python manage.py fetch_grouped_daily --date 2026-02-14 --refresh-type CLOSE`
- `python manage.py compute_indicators --sp500-only --limit 50`

## Files Changed

| File | Action |
|------|--------|
| `backend/requirements/base.txt` | Added `massive>=2.0` |
| `backend/config/settings/base.py` | Added `MASSIVE_API_KEY` setting |
| `backend/config/celery.py` | Added `open-refresh` beat entry |
| `backend/apps/market_data/models.py` | Added `is_sp500` to Stock, added `PipelineRun` model |
| `backend/apps/market_data/admin.py` | Added `is_sp500` to StockAdmin, registered `PipelineRunAdmin` |
| `backend/apps/market_data/serializers.py` | Added `is_sp500` to StockSerializer |
| `backend/apps/market_data/views.py` | Added `is_sp500` filter |
| `backend/apps/market_data/tasks.py` | Added `trigger_open_refresh`, updated `trigger_daily_pipeline` |
| `backend/apps/market_data/services/providers/base.py` | Added `ticker` field to `BarData` |
| `backend/apps/market_data/services/providers/polygon_provider.py` | Full implementation |
| `backend/apps/market_data/services/providers/factory.py` | Accepts `"massive"` alias |
| `backend/apps/market_data/services/grouped_ingestion.py` | **New** |
| `backend/apps/market_data/management/commands/seed_stocks.py` | Sets `is_sp500=True` |
| `backend/apps/market_data/management/commands/fetch_grouped_daily.py` | **New** |
| `backend/apps/market_data/management/commands/compute_indicators.py` | **New** |
| `backend/apps/setups/models.py` | Added `EPISODIC_PIVOT` to `SetupType` |
| `backend/apps/setups/services/pattern_detectors/episodic_pivot.py` | **New** |
| `backend/apps/setups/services/pattern_detectors/__init__.py` | Registered export |
| `backend/apps/setups/services/ranking.py` | Added to `DETECTOR_MAP` |
| `backend/apps/setups/services/prefilter.py` | Added EPISODIC_PIVOT filter |
| `backend/apps/setups/services/scoring.py` | Added baseline win rate |
| `frontend/src/types/index.ts` | Added `is_sp500`, `EPISODIC_PIVOT` |
| `frontend/src/lib/constants.ts` | Added label and color |
| `frontend/src/pages/Discover/SetupFilters.tsx` | Added to filter list |

### Migrations Generated
- `market_data/0003_pipelinerun_stock_is_sp500.py`
- `setups/0003_alter_setup_setup_type.py`

## What to Test Immediately

### 1. Grouped Daily Fetch (requires `MASSIVE_API_KEY`)
```bash
# Add to backend/.env:
DATA_PROVIDER=massive
MASSIVE_API_KEY=your_key_here

# Rebuild to pick up env changes, then:
make up
docker compose -f infra/docker-compose.yml exec backend \
  python manage.py fetch_grouped_daily --date 2026-02-14

# Check audit log:
# Visit /admin/market_data/pipelinerun/
```

### 2. Indicator Computation (standalone)
```bash
docker compose -f infra/docker-compose.yml exec backend \
  python manage.py compute_indicators --sp500-only --limit 10
```

### 3. Seed Stocks with S&P 500 Flag
```bash
make seed
# Verify: /admin/market_data/stock/?is_sp500=true should show ~500 stocks
```

### 4. yfinance Compatibility (default)
```bash
# With DATA_PROVIDER=yfinance (default):
make backfill
# Should work exactly as before — no regressions
```

### 5. Frontend Type Safety
```bash
cd frontend && bun run type-check
# Already verified passing
```

### 6. Full Pipeline (end-to-end with Massive)
```bash
# Trigger the close pipeline manually:
docker compose -f infra/docker-compose.yml exec backend \
  python -c "
from apps.market_data.tasks import trigger_daily_pipeline
trigger_daily_pipeline.delay('2026-02-14')
"
# Monitor via Flower at http://localhost:5555
```

## Considerations

### API Key & Rate Limits
- Massive.com free tier: **5 API calls/minute**. The provider enforces a 12-second
  minimum interval between calls.
- Grouped daily endpoint uses **1 API call** for all ~8,000 US stocks. This is the
  primary ingestion path — individual `get_daily_bars()` calls are only used for
  backfills or single-ticker lookups.
- `get_earnings_date()` returns `None` — Massive free tier doesn't include earnings
  calendar data. Earnings dates continue to come from yfinance enrichment during seeding.

### Data Provider Switching
- `DATA_PROVIDER` is read from environment. Changing it requires restarting backend/workers.
- The provider factory caches the instance — call `reset_provider()` in tests.
- yfinance remains the default. No existing functionality is affected unless
  `DATA_PROVIDER` is explicitly set to `massive` or `polygon`.

### Open vs Close Refresh
- **Open refresh** (10:00 AM): captures pre-market/opening bars + recomputes indicators.
  Does NOT run setup discovery (avoids noisy intraday signals).
- **Close refresh** (4:30 PM): full pipeline — bars, indicators, setup discovery, price
  alerts. This is the primary data source for the next morning's briefing.
- Both write to the same `DailyBar` rows (upsert on `stock + time`). The close refresh
  overwrites the open refresh for the same date.

### Episodic Pivot Detector
- Conservative thresholds: 4% gap + 2x volume prevents false positives on normal
  gap-ups.
- Stop at gap fill level (prev close) is aggressive — consider trailing or ATR-based
  stops for production tuning.
- Baseline win rate (0.52) is an estimate. Update after accumulating backtest data.
- The prefilter uses `relative_volume >= 1.5` as a proxy since the actual gap isn't
  available in the latest-bar subquery.

### Migration Safety
- `is_sp500` defaults to `False` — existing stocks are unaffected until `make seed` runs.
- `PipelineRun` is a new table — no impact on existing data.
- `EPISODIC_PIVOT` is additive to `SetupType` choices — no existing data migration needed.

## API Reference

### New Endpoints / Filters
| Endpoint | Change |
|----------|--------|
| `GET /api/v1/stocks/?is_sp500=true` | Filter stocks by S&P 500 membership |
| `GET /admin/market_data/pipelinerun/` | Admin UI for pipeline audit logs |

### New Management Commands
| Command | Description |
|---------|-------------|
| `python manage.py fetch_grouped_daily --date YYYY-MM-DD --refresh-type OPEN\|CLOSE` | Fetch grouped daily bars from Massive |
| `python manage.py compute_indicators --sp500-only --limit N` | Compute indicators standalone |

### New Celery Tasks
| Task | Schedule | Description |
|------|----------|-------------|
| `apps.market_data.tasks.trigger_open_refresh` | 10:00 AM ET, Mon-Fri | Morning refresh (bars + indicators) |

### Environment Variables
| Variable | Default | Description |
|----------|---------|-------------|
| `MASSIVE_API_KEY` | Falls back to `POLYGON_API_KEY` | Massive.com API key |
| `DATA_PROVIDER` | `yfinance` | `yfinance`, `polygon`, or `massive` |

### PipelineRun Model Fields
| Field | Type | Description |
|-------|------|-------------|
| `run_type` | CharField | GROUPED_DAILY, HISTORICAL_BACKFILL, INDICATOR_COMPUTE, SETUP_SCAN |
| `refresh_type` | CharField | OPEN, CLOSE, BACKFILL |
| `status` | CharField | RUNNING, SUCCESS, FAILED |
| `tickers_processed` | IntegerField | Number of tickers successfully ingested |
| `tickers_expected` | IntegerField | Number of S&P 500 tickers expected |
| `api_calls_used` | IntegerField | API calls consumed (typically 1 for grouped) |
| `duration_seconds` | FloatField | Wall-clock time for the run |
| `error_message` | TextField | Error details if status=FAILED |
| `started_at` | DateTimeField | Auto-set on creation |
| `completed_at` | DateTimeField | Set when run finishes |
