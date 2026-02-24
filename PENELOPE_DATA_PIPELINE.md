# Penelope — Data Pipeline & Architecture Reference

> **Purpose**: This document defines the data pipeline architecture, API integration strategy, database schema, and scheduling logic for Penelope's market data layer. It is intended to be read by developers (or AI coding agents) integrating this into the existing Django + React + TypeScript + AWS codebase.

---

## 1. Project Context

Penelope is a swing trading assistant for part-time traders (6–18 months experience) who currently stitch together 4–6 disconnected tools (Finviz, TradingView, spreadsheets, broker platforms, news feeds) to execute what is fundamentally one workflow. Penelope consolidates this into a single platform with a 15-minute daily workflow constraint.

### Core Features (Build Order)

1. **Daily Briefing** — Personalized morning summary with portfolio status, overnight moves, and top setups
2. **Setup Discovery** — Rules-based scoring engine that scans the market and surfaces swing trade candidates
3. **Trade Planning** — Auto-suggested stop-loss, position sizing, and risk/reward visualization

### Tech Stack

- **Backend**: Django (Python 3.11+), Django REST Framework
- **Frontend**: React, TypeScript
- **Database**: PostgreSQL
- **Infrastructure**: AWS
- **Data Source**: Polygon.io (free tier, sole provider)

---

## 2. Data Source: Polygon.io Free Tier

### Why Polygon (and Only Polygon)

This is a portfolio project. Using a single provider eliminates multi-API stitching complexity while still demonstrating professional data pipeline architecture. Polygon was chosen because:

- The **Grouped Daily endpoint** returns OHLCV for every US stock in a single API call
- Free tier includes historical data, reference data, and basic technical indicators
- Well-documented REST API with official Python client
- Used by production companies (Revolut, Google, Kraken)

### Free Tier Constraints


| Constraint          | Value                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| Rate Limit          | 5 API calls per minute                                                                            |
| Data Recency        | End-of-day (delayed, not real-time)                                                               |
| Historical Depth    | Available on free tier (exact depth may vary)                                                     |
| Endpoints Available | Aggregates, Grouped Daily, Previous Close, Ticker Details, Splits, Dividends, SMA, EMA, RSI, MACD |
| Real-time Streaming | Not available on free tier                                                                        |
| News/Sentiment      | Not available on free tier                                                                        |


### Key Endpoints Used

#### Grouped Daily (Bars) — Primary Data Source

```
GET /v2/aggs/grouped/locale/us/market/stocks/{date}
```

Returns daily OHLCV + VWAP for **every US stock** in one call. This is the backbone of the pipeline.

Response fields per ticker: `T` (ticker), `o` (open), `h` (high), `l` (low), `c` (close), `v` (volume), `vw` (VWAP), `t` (timestamp), `n` (number of trades).

#### Aggregates (Bars) — Per-Ticker Historical

```
GET /v2/aggs/ticker/{ticker}/range/{multiplier}/{timespan}/{from}/{to}
```

Used for historical backfill of individual tickers. Supports `day`, `hour`, `minute` timespans.

#### Previous Close

```
GET /v2/aggs/ticker/{ticker}/prev
```

Returns the previous day's OHLCV for a single ticker.

#### Ticker Details

```
GET /v3/reference/tickers/{ticker}
```

Returns metadata: name, market cap, SIC code, locale, primary exchange, etc.

#### Reference Tickers (List)

```
GET /v3/reference/tickers?market=stocks&active=true&limit=1000
```

Paginated endpoint to retrieve all active tickers. Use to build and maintain the ticker universe.

#### Technical Indicators (SMA, EMA, RSI, MACD)

```
GET /v1/indicators/sma/{ticker}
GET /v1/indicators/ema/{ticker}
GET /v1/indicators/rsi/{ticker}
GET /v1/indicators/macd/{ticker}
```

Available on free tier but consume API calls. **Recommendation**: Compute indicators locally with `pandas-ta` instead to conserve rate limits. Only use these endpoints for validation/spot-checking.

### Python Client

```bash
pip install polygon-api-client
```

```python
from polygon import RESTClient

client = RESTClient(api_key="YOUR_API_KEY")

# Grouped daily — all stocks, one call
grouped = client.get_grouped_daily_aggs(date="2025-02-14")

# Single ticker history
aggs = client.get_aggs(
    ticker="AAPL",
    multiplier=1,
    timespan="day",
    from_="2024-01-01",
    to="2025-02-14"
)
```

---

## 3. Data Scope: S&P 500

### Why S&P 500 Only

- 500 tickers is manageable within the 5 calls/min rate limit for per-ticker operations
- Covers the most liquid, widely-traded stocks — ideal for swing trading
- Reduces data storage, computation time, and pipeline complexity
- Sufficient for a portfolio project demonstration

### Maintaining the S&P 500 List

The S&P 500 constituent list changes periodically (additions/removals). Options for maintaining the list:

1. **Static list**: Hardcode the current S&P 500 tickers as a fixture/seed. Update manually when constituents change. Simplest for a portfolio project.
2. **Wikipedia scrape**: Scrape the S&P 500 constituent list from Wikipedia's table (well-structured, updated frequently). Run as a periodic job.
3. **Polygon reference data**: Use the `/v3/reference/tickers` endpoint filtered by exchange, then cross-reference with a known S&P 500 list.

**Recommendation**: Use option 1 (static list as a Django fixture) with a management command to update it. Store the list in the `Ticker` model with an `is_sp500` boolean flag.

---

## 4. Refresh Strategy: Open + Close

### Design Decision

Two refreshes per trading day:

1. **Open Refresh** — ~10:00 AM ET (30 min after market open, letting opening volatility settle)
2. **Close Refresh** — ~4:15 PM ET (15 min after close, ensuring closing auction data is finalized)

### Why This Works

- Swing traders check the morning to see how positions opened and whether overnight gaps changed anything
- They check after close to scan for new setups and evaluate the full daily candle
- Two snapshots capture the complete daily story: "how did it open?" and "how did it close?"
- 500 tickers × 2 cycles = 1,000 API calls/day (well within free tier budget)
- No hourly updates needed — swing trade decisions operate on daily timeframes

### Rate Limit Math

- 500 tickers at 5 calls/minute = 100 minutes per refresh cycle
- Open refresh: 10:00 AM → ~11:40 AM ET
- Close refresh: 4:15 PM → ~5:55 PM ET
- No overlap, 4+ hours of buffer between cycles

### Server-Side Caching for Multiple Users

All Polygon calls happen server-side on a schedule. Users never hit Polygon directly.

```
[Cron Job] → [Polygon API] → [PostgreSQL Database] → [Django REST API] → [React Frontend]
```

Any number of testers/users can access the same cached data simultaneously with zero additional API calls.

---

## 5. Database Schema

### Core Models

```python
# models.py

from django.db import models
from django.contrib.auth.models import User


class Ticker(models.Model):
    """
    Reference data for each stock in the universe.
    """
    symbol = models.CharField(max_length=10, unique=True, db_index=True)
    name = models.CharField(max_length=255)
    sector = models.CharField(max_length=100, blank=True, null=True)
    industry = models.CharField(max_length=200, blank=True, null=True)
    market_cap = models.BigIntegerField(blank=True, null=True)
    primary_exchange = models.CharField(max_length=20, blank=True, null=True)
    is_sp500 = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True)
    last_updated = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['symbol']

    def __str__(self):
        return f"{self.symbol} - {self.name}"


class DailyOHLCV(models.Model):
    """
    Daily price and volume data. One row per ticker per date.
    Primary data source: Polygon Grouped Daily endpoint.
    """
    ticker = models.ForeignKey(Ticker, on_delete=models.CASCADE, related_name='daily_prices')
    date = models.DateField(db_index=True)
    open = models.DecimalField(max_digits=12, decimal_places=4)
    high = models.DecimalField(max_digits=12, decimal_places=4)
    low = models.DecimalField(max_digits=12, decimal_places=4)
    close = models.DecimalField(max_digits=12, decimal_places=4)
    volume = models.BigIntegerField()
    vwap = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    num_trades = models.IntegerField(blank=True, null=True)
    refresh_type = models.CharField(
        max_length=10,
        choices=[('open', 'Open'), ('close', 'Close')],
        default='close',
        help_text="Whether this data was captured at market open or close refresh"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['ticker', 'date', 'refresh_type']
        ordering = ['-date']
        indexes = [
            models.Index(fields=['ticker', 'date']),
            models.Index(fields=['date', 'refresh_type']),
        ]

    def __str__(self):
        return f"{self.ticker.symbol} {self.date} ({self.refresh_type})"


class TechnicalIndicator(models.Model):
    """
    Computed technical indicators. Generated locally from DailyOHLCV data
    using pandas-ta. Recomputed after each refresh cycle.
    """
    ticker = models.ForeignKey(Ticker, on_delete=models.CASCADE, related_name='indicators')
    date = models.DateField(db_index=True)

    # Moving Averages
    ema_10 = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    ema_20 = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    ema_50 = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    sma_200 = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)

    # Momentum
    rsi_14 = models.DecimalField(max_digits=8, decimal_places=4, blank=True, null=True)
    macd = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    macd_signal = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    macd_histogram = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)

    # Volatility
    atr_14 = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    bollinger_upper = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    bollinger_lower = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    bollinger_mid = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)

    # Volume
    volume_sma_20 = models.BigIntegerField(blank=True, null=True)
    relative_volume = models.DecimalField(
        max_digits=8, decimal_places=4, blank=True, null=True,
        help_text="Today's volume / 20-day average volume"
    )

    # Average Daily Range (for position sizing)
    adr_percent = models.DecimalField(
        max_digits=8, decimal_places=4, blank=True, null=True,
        help_text="Average daily range as percentage over 14 days"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['ticker', 'date']
        ordering = ['-date']
        indexes = [
            models.Index(fields=['ticker', 'date']),
        ]


class SetupCandidate(models.Model):
    """
    Stocks flagged by the rules-based scoring engine as potential swing trade setups.
    Generated after each close refresh cycle.
    """
    SETUP_TYPES = [
        ('pullback_to_ma', 'Pullback to Moving Average'),
        ('breakout', 'Breakout'),
        ('mean_reversion', 'Mean Reversion'),
        ('episodic_pivot', 'Episodic Pivot'),
    ]

    ticker = models.ForeignKey(Ticker, on_delete=models.CASCADE, related_name='setups')
    date = models.DateField(db_index=True)
    setup_type = models.CharField(max_length=30, choices=SETUP_TYPES)
    score = models.DecimalField(
        max_digits=5, decimal_places=2,
        help_text="Composite score 0-100 based on weighted technical criteria"
    )
    criteria_met = models.JSONField(
        default=dict,
        help_text="Dict of criteria name -> bool/value for transparency"
    )
    suggested_stop = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    suggested_target = models.DecimalField(max_digits=12, decimal_places=4, blank=True, null=True)
    risk_reward_ratio = models.DecimalField(max_digits=6, decimal_places=2, blank=True, null=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['ticker', 'date', 'setup_type']
        ordering = ['-date', '-score']
        indexes = [
            models.Index(fields=['date', 'setup_type']),
            models.Index(fields=['-score']),
        ]


class Watchlist(models.Model):
    """
    User-specific watchlist. Tickers here get priority in briefings.
    """
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='watchlists')
    name = models.CharField(max_length=100, default='Default')
    tickers = models.ManyToManyField(Ticker, related_name='watchlists', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ['user', 'name']


class TradePlan(models.Model):
    """
    User's planned trade with entry, stop, target, and position sizing.
    """
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='trade_plans')
    ticker = models.ForeignKey(Ticker, on_delete=models.CASCADE, related_name='trade_plans')
    setup = models.ForeignKey(
        SetupCandidate, on_delete=models.SET_NULL,
        blank=True, null=True, related_name='trade_plans'
    )

    # Plan details
    entry_price = models.DecimalField(max_digits=12, decimal_places=4)
    stop_loss = models.DecimalField(max_digits=12, decimal_places=4)
    target_price = models.DecimalField(max_digits=12, decimal_places=4)
    shares = models.IntegerField()
    risk_per_share = models.DecimalField(max_digits=12, decimal_places=4)
    total_risk = models.DecimalField(max_digits=12, decimal_places=2)
    risk_reward_ratio = models.DecimalField(max_digits=6, decimal_places=2)

    # Position sizing inputs
    account_size = models.DecimalField(max_digits=14, decimal_places=2)
    risk_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=2.00,
        help_text="Percentage of account risked on this trade (default 2%)"
    )

    # Status tracking
    STATUS_CHOICES = [
        ('planned', 'Planned'),
        ('active', 'Active'),
        ('closed_win', 'Closed — Win'),
        ('closed_loss', 'Closed — Loss'),
        ('cancelled', 'Cancelled'),
    ]
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='planned')
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']


class PipelineRun(models.Model):
    """
    Audit log for data pipeline executions. Track success/failure,
    data completeness, and timing for reliability monitoring.
    """
    RUN_TYPES = [
        ('grouped_daily', 'Grouped Daily Fetch'),
        ('historical_backfill', 'Historical Backfill'),
        ('indicator_compute', 'Technical Indicator Computation'),
        ('setup_scan', 'Setup Discovery Scan'),
        ('ticker_refresh', 'Ticker Reference Refresh'),
    ]

    run_type = models.CharField(max_length=30, choices=RUN_TYPES)
    refresh_type = models.CharField(
        max_length=10,
        choices=[('open', 'Open'), ('close', 'Close'), ('backfill', 'Backfill')],
        default='close'
    )
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(blank=True, null=True)
    status = models.CharField(
        max_length=20,
        choices=[('running', 'Running'), ('success', 'Success'), ('failed', 'Failed')],
        default='running'
    )
    tickers_processed = models.IntegerField(default=0)
    tickers_expected = models.IntegerField(default=500)
    error_message = models.TextField(blank=True, null=True)
    api_calls_used = models.IntegerField(default=0)
    duration_seconds = models.FloatField(blank=True, null=True)

    class Meta:
        ordering = ['-started_at']
```

---

## 6. Data Pipeline Implementation

### 6.1 Polygon Client Wrapper

Build a thin wrapper around the Polygon client that handles rate limiting, retries, and logging.

```python
# services/polygon_client.py

import time
import logging
from polygon import RESTClient
from django.conf import settings

logger = logging.getLogger('penelope.data')


class PenelopePolygonClient:
    """
    Wrapper around Polygon's REST client with built-in rate limiting
    and retry logic for the free tier (5 calls/minute).
    """

    CALLS_PER_MINUTE = 5
    SECONDS_BETWEEN_CALLS = 60 / CALLS_PER_MINUTE  # 12 seconds

    def __init__(self):
        self.client = RESTClient(api_key=settings.POLYGON_API_KEY)
        self._last_call_time = 0

    def _rate_limit(self):
        """Enforce minimum interval between API calls."""
        elapsed = time.time() - self._last_call_time
        if elapsed < self.SECONDS_BETWEEN_CALLS:
            sleep_time = self.SECONDS_BETWEEN_CALLS - elapsed
            logger.debug(f"Rate limiting: sleeping {sleep_time:.1f}s")
            time.sleep(sleep_time)
        self._last_call_time = time.time()

    def get_grouped_daily(self, date: str):
        """
        Fetch OHLCV for ALL US stocks for a given date.
        Single API call. This is the primary data ingestion method.

        Args:
            date: Format 'YYYY-MM-DD'

        Returns:
            List of agg results with fields: T, o, h, l, c, v, vw, t, n
        """
        self._rate_limit()
        try:
            response = self.client.get_grouped_daily_aggs(date=date)
            logger.info(f"Grouped daily {date}: {len(response)} tickers returned")
            return response
        except Exception as e:
            logger.error(f"Grouped daily failed for {date}: {e}")
            raise

    def get_ticker_history(self, ticker: str, from_date: str, to_date: str,
                           timespan: str = "day", multiplier: int = 1):
        """
        Fetch historical OHLCV for a single ticker.
        Uses 1 API call. Used for backfill and per-ticker deep history.

        Args:
            ticker: Stock symbol (e.g., 'AAPL')
            from_date: Start date 'YYYY-MM-DD'
            to_date: End date 'YYYY-MM-DD'
            timespan: 'day', 'hour', 'minute'
            multiplier: Timespan multiplier (e.g., 1 for 1-day bars)

        Returns:
            List of agg bars
        """
        self._rate_limit()
        try:
            aggs = self.client.get_aggs(
                ticker=ticker,
                multiplier=multiplier,
                timespan=timespan,
                from_=from_date,
                to=to_date
            )
            logger.info(f"History {ticker} ({from_date} to {to_date}): {len(aggs)} bars")
            return aggs
        except Exception as e:
            logger.error(f"History fetch failed for {ticker}: {e}")
            raise

    def get_ticker_details(self, ticker: str):
        """Fetch reference data for a single ticker."""
        self._rate_limit()
        try:
            details = self.client.get_ticker_details(ticker=ticker)
            return details
        except Exception as e:
            logger.error(f"Ticker details failed for {ticker}: {e}")
            raise

    def get_all_tickers(self, market: str = "stocks", active: bool = True):
        """
        Fetch all active stock tickers from Polygon reference data.
        Handles pagination internally. Uses multiple API calls.

        Returns:
            List of ticker reference objects
        """
        all_tickers = []
        for ticker in self.client.list_tickers(
            market=market, active=active, limit=1000
        ):
            all_tickers.append(ticker)
        logger.info(f"Retrieved {len(all_tickers)} active tickers")
        return all_tickers
```

### 6.2 Data Ingestion Service

```python
# services/data_ingestion.py

import logging
from datetime import date, datetime, timedelta
from decimal import Decimal
from django.utils import timezone

from .polygon_client import PenelopePolygonClient
from ..models import Ticker, DailyOHLCV, PipelineRun

logger = logging.getLogger('penelope.data')


class DataIngestionService:
    """
    Handles fetching data from Polygon and writing to the database.
    """

    def __init__(self):
        self.polygon = PenelopePolygonClient()

    def run_grouped_daily(self, target_date: str, refresh_type: str = 'close'):
        """
        Fetch grouped daily data for all stocks, filter to S&P 500,
        and upsert into DailyOHLCV.

        Args:
            target_date: 'YYYY-MM-DD'
            refresh_type: 'open' or 'close'
        """
        run = PipelineRun.objects.create(
            run_type='grouped_daily',
            refresh_type=refresh_type,
        )

        try:
            # Get S&P 500 symbols
            sp500_symbols = set(
                Ticker.objects.filter(is_sp500=True, is_active=True)
                .values_list('symbol', flat=True)
            )
            run.tickers_expected = len(sp500_symbols)

            # Fetch grouped daily — one API call for all stocks
            all_aggs = self.polygon.get_grouped_daily(target_date)

            # Filter to S&P 500 and upsert
            processed = 0
            ticker_cache = {
                t.symbol: t
                for t in Ticker.objects.filter(is_sp500=True, is_active=True)
            }

            for agg in all_aggs:
                symbol = agg.ticker
                if symbol not in sp500_symbols:
                    continue

                ticker_obj = ticker_cache.get(symbol)
                if not ticker_obj:
                    continue

                DailyOHLCV.objects.update_or_create(
                    ticker=ticker_obj,
                    date=target_date,
                    refresh_type=refresh_type,
                    defaults={
                        'open': Decimal(str(agg.open)),
                        'high': Decimal(str(agg.high)),
                        'low': Decimal(str(agg.low)),
                        'close': Decimal(str(agg.close)),
                        'volume': agg.volume,
                        'vwap': Decimal(str(agg.vwap)) if agg.vwap else None,
                        'num_trades': getattr(agg, 'transactions', None),
                    }
                )
                processed += 1

            run.tickers_processed = processed
            run.status = 'success'
            run.completed_at = timezone.now()
            run.api_calls_used = 1  # Grouped daily = 1 call
            run.duration_seconds = (
                run.completed_at - run.started_at
            ).total_seconds()
            run.save()

            logger.info(
                f"Grouped daily {refresh_type} complete: "
                f"{processed}/{len(sp500_symbols)} S&P 500 tickers"
            )
            return processed

        except Exception as e:
            run.status = 'failed'
            run.error_message = str(e)
            run.completed_at = timezone.now()
            run.save()
            logger.error(f"Grouped daily {refresh_type} failed: {e}")
            raise

    def backfill_ticker_history(self, ticker_symbol: str,
                                from_date: str, to_date: str):
        """
        Backfill historical daily data for a single ticker.
        Uses 1 API call per ticker.
        """
        try:
            ticker_obj = Ticker.objects.get(symbol=ticker_symbol)
        except Ticker.DoesNotExist:
            logger.warning(f"Ticker {ticker_symbol} not found in database")
            return 0

        aggs = self.polygon.get_ticker_history(
            ticker=ticker_symbol,
            from_date=from_date,
            to_date=to_date,
            timespan='day'
        )

        created_count = 0
        for agg in aggs:
            agg_date = datetime.fromtimestamp(
                agg.timestamp / 1000
            ).strftime('%Y-%m-%d')

            _, created = DailyOHLCV.objects.update_or_create(
                ticker=ticker_obj,
                date=agg_date,
                refresh_type='close',
                defaults={
                    'open': Decimal(str(agg.open)),
                    'high': Decimal(str(agg.high)),
                    'low': Decimal(str(agg.low)),
                    'close': Decimal(str(agg.close)),
                    'volume': agg.volume,
                    'vwap': Decimal(str(agg.vwap)) if agg.vwap else None,
                    'num_trades': getattr(agg, 'transactions', None),
                }
            )
            if created:
                created_count += 1

        logger.info(f"Backfilled {ticker_symbol}: {created_count} new bars")
        return created_count

    def backfill_sp500_history(self, from_date: str, to_date: str):
        """
        Backfill history for all S&P 500 tickers.
        At 5 calls/min, 500 tickers takes ~100 minutes.
        Run this as a one-time job or management command.
        """
        run = PipelineRun.objects.create(
            run_type='historical_backfill',
            refresh_type='backfill',
        )

        sp500 = Ticker.objects.filter(
            is_sp500=True, is_active=True
        ).values_list('symbol', flat=True)

        run.tickers_expected = len(sp500)
        total_processed = 0

        try:
            for symbol in sp500:
                count = self.backfill_ticker_history(symbol, from_date, to_date)
                total_processed += 1
                run.tickers_processed = total_processed
                run.api_calls_used = total_processed
                run.save()

                if total_processed % 50 == 0:
                    logger.info(
                        f"Backfill progress: {total_processed}/{len(sp500)}"
                    )

            run.status = 'success'
            run.completed_at = timezone.now()
            run.duration_seconds = (
                run.completed_at - run.started_at
            ).total_seconds()
            run.save()

        except Exception as e:
            run.status = 'failed'
            run.error_message = str(e)
            run.completed_at = timezone.now()
            run.save()
            raise
```

### 6.3 Technical Indicator Computation

```python
# services/indicator_service.py

import logging
import pandas as pd
import pandas_ta as ta
from decimal import Decimal
from django.db.models import QuerySet

from ..models import Ticker, DailyOHLCV, TechnicalIndicator

logger = logging.getLogger('penelope.data')


class IndicatorService:
    """
    Computes technical indicators locally from stored OHLCV data.
    No API calls needed — all computation is done with pandas-ta.

    Required pip package: pandas-ta
    Install: pip install pandas-ta
    """

    @staticmethod
    def compute_for_ticker(ticker: Ticker, lookback_days: int = 250):
        """
        Compute all technical indicators for a single ticker
        using the most recent `lookback_days` of daily close data.

        Args:
            ticker: Ticker model instance
            lookback_days: Number of historical days to load for computation
                           (250 trading days ≈ 1 year, needed for SMA 200)
        """
        # Load OHLCV data, using close refresh data
        prices = DailyOHLCV.objects.filter(
            ticker=ticker,
            refresh_type='close'
        ).order_by('date').values(
            'date', 'open', 'high', 'low', 'close', 'volume'
        )[:lookback_days]

        if len(prices) < 50:
            logger.warning(
                f"{ticker.symbol}: Only {len(prices)} days of data, "
                f"skipping indicator computation (need ≥50)"
            )
            return None

        # Build DataFrame
        df = pd.DataFrame(list(prices))
        df = df.astype({
            'open': float, 'high': float, 'low': float,
            'close': float, 'volume': float
        })

        # Compute indicators
        df['ema_10'] = ta.ema(df['close'], length=10)
        df['ema_20'] = ta.ema(df['close'], length=20)
        df['ema_50'] = ta.ema(df['close'], length=50)
        df['sma_200'] = ta.sma(df['close'], length=200)
        df['rsi_14'] = ta.rsi(df['close'], length=14)

        macd_result = ta.macd(df['close'])
        if macd_result is not None:
            df['macd'] = macd_result.iloc[:, 0]
            df['macd_signal'] = macd_result.iloc[:, 2]
            df['macd_histogram'] = macd_result.iloc[:, 1]

        df['atr_14'] = ta.atr(df['high'], df['low'], df['close'], length=14)

        bbands = ta.bbands(df['close'], length=20)
        if bbands is not None:
            df['bollinger_upper'] = bbands.iloc[:, 2]
            df['bollinger_mid'] = bbands.iloc[:, 1]
            df['bollinger_lower'] = bbands.iloc[:, 0]

        df['volume_sma_20'] = ta.sma(df['volume'], length=20)
        df['relative_volume'] = df['volume'] / df['volume_sma_20']

        # Average Daily Range %
        df['daily_range'] = (df['high'] - df['low']) / df['close'] * 100
        df['adr_percent'] = df['daily_range'].rolling(window=14).mean()

        # Save latest day's indicators
        latest = df.iloc[-1]
        latest_date = latest['date']

        def to_decimal(val):
            if pd.isna(val):
                return None
            return Decimal(str(round(val, 4)))

        TechnicalIndicator.objects.update_or_create(
            ticker=ticker,
            date=latest_date,
            defaults={
                'ema_10': to_decimal(latest.get('ema_10')),
                'ema_20': to_decimal(latest.get('ema_20')),
                'ema_50': to_decimal(latest.get('ema_50')),
                'sma_200': to_decimal(latest.get('sma_200')),
                'rsi_14': to_decimal(latest.get('rsi_14')),
                'macd': to_decimal(latest.get('macd')),
                'macd_signal': to_decimal(latest.get('macd_signal')),
                'macd_histogram': to_decimal(latest.get('macd_histogram')),
                'atr_14': to_decimal(latest.get('atr_14')),
                'bollinger_upper': to_decimal(latest.get('bollinger_upper')),
                'bollinger_mid': to_decimal(latest.get('bollinger_mid')),
                'bollinger_lower': to_decimal(latest.get('bollinger_lower')),
                'volume_sma_20': int(latest['volume_sma_20'])
                    if not pd.isna(latest.get('volume_sma_20')) else None,
                'relative_volume': to_decimal(latest.get('relative_volume')),
                'adr_percent': to_decimal(latest.get('adr_percent')),
            }
        )

        return latest_date

    @classmethod
    def compute_all_sp500(cls):
        """
        Compute indicators for all S&P 500 tickers.
        Pure local computation — zero API calls.
        """
        tickers = Ticker.objects.filter(is_sp500=True, is_active=True)
        processed = 0
        errors = 0

        for ticker in tickers:
            try:
                cls.compute_for_ticker(ticker)
                processed += 1
            except Exception as e:
                logger.error(f"Indicator computation failed for {ticker.symbol}: {e}")
                errors += 1

        logger.info(
            f"Indicator computation complete: {processed} success, {errors} errors"
        )
        return processed, errors
```

---

## 7. Scheduling & Management Commands

### Django Management Commands

```python
# management/commands/fetch_daily_data.py

from django.core.management.base import BaseCommand
from ...services.data_ingestion import DataIngestionService


class Command(BaseCommand):
    help = 'Fetch grouped daily OHLCV data from Polygon for S&P 500 tickers'

    def add_arguments(self, parser):
        parser.add_argument('--date', type=str, help='Date in YYYY-MM-DD format')
        parser.add_argument(
            '--refresh-type', type=str, default='close',
            choices=['open', 'close'],
            help='Whether this is an open or close refresh'
        )

    def handle(self, *args, **options):
        from datetime import date
        target_date = options['date'] or date.today().isoformat()
        refresh_type = options['refresh_type']

        service = DataIngestionService()
        count = service.run_grouped_daily(target_date, refresh_type)
        self.stdout.write(self.style.SUCCESS(
            f'Fetched {count} tickers for {target_date} ({refresh_type})'
        ))
```

```python
# management/commands/backfill_history.py

from django.core.management.base import BaseCommand
from ...services.data_ingestion import DataIngestionService


class Command(BaseCommand):
    help = 'Backfill historical data for all S&P 500 tickers (one-time job)'

    def add_arguments(self, parser):
        parser.add_argument('--from-date', type=str, required=True)
        parser.add_argument('--to-date', type=str, required=True)

    def handle(self, *args, **options):
        service = DataIngestionService()
        service.backfill_sp500_history(
            from_date=options['from_date'],
            to_date=options['to_date']
        )
        self.stdout.write(self.style.SUCCESS('Backfill complete'))
```

```python
# management/commands/compute_indicators.py

from django.core.management.base import BaseCommand
from ...services.indicator_service import IndicatorService


class Command(BaseCommand):
    help = 'Compute technical indicators for all S&P 500 tickers'

    def handle(self, *args, **options):
        processed, errors = IndicatorService.compute_all_sp500()
        self.stdout.write(self.style.SUCCESS(
            f'Indicators computed: {processed} success, {errors} errors'
        ))
```

### Cron / Celery Beat Schedule

```python
# Schedule (all times ET)
# Use django-celery-beat, cron, or APScheduler

SCHEDULE = {
    # Open refresh: 10:00 AM ET weekdays
    'open_refresh': {
        'task': 'fetch_daily_data --refresh-type open',
        'schedule': '0 10 * * 1-5',  # cron: Mon-Fri 10:00 AM ET
        'notes': 'Waits 30 min after open for volatility to settle'
    },

    # Close refresh: 4:15 PM ET weekdays
    'close_refresh': {
        'task': 'fetch_daily_data --refresh-type close',
        'schedule': '15 16 * * 1-5',  # cron: Mon-Fri 4:15 PM ET
        'notes': '15 min after close to ensure auction data is final'
    },

    # Indicator computation: 4:20 PM ET weekdays (runs after close refresh)
    'compute_indicators': {
        'task': 'compute_indicators',
        'schedule': '20 16 * * 1-5',
        'notes': 'Runs immediately after close data is ingested'
    },

    # Setup discovery scan: 4:30 PM ET weekdays (runs after indicators)
    'scan_setups': {
        'task': 'scan_setups',
        'schedule': '30 16 * * 1-5',
        'notes': 'Depends on fresh indicators being computed first'
    },
}
```

---

## 8. Setup Discovery Engine (Rules-Based)

### Design Philosophy

Start rules-based, not ML. This is intentional:

1. Rules-based scoring is transparent — users see exactly why a setup was flagged
2. Real user behavior on rules-based outputs generates labeled training data for future ML
3. Ships faster and is easier to debug
4. ML can be layered in Phase 2 once you have real data

### Setup Types & Criteria

#### Pullback to Moving Average

Trend is up, price pulls back to a key moving average, offering a lower-risk entry.


| Criterion                    | Condition                             | Weight   |
| ---------------------------- | ------------------------------------- | -------- |
| Price above SMA 200          | `close > sma_200`                     | Required |
| EMA 10 > EMA 20              | `ema_10 > ema_20`                     | 15       |
| Price within 3% of EMA 20    | `abs(close - ema_20) / ema_20 < 0.03` | 25       |
| RSI between 40-60            | `40 < rsi_14 < 60`                    | 20       |
| Volume declining on pullback | `relative_volume < 0.8`               | 15       |
| ATR not expanding            | `atr_14` stable or declining          | 10       |
| Above 50 EMA                 | `close > ema_50`                      | 15       |


#### Breakout

Price breaks above a consolidation range or resistance level with volume confirmation.


| Criterion                | Condition                      | Weight   |
| ------------------------ | ------------------------------ | -------- |
| Price above SMA 200      | `close > sma_200`              | Required |
| New 20-day high          | `close >= max(close, 20 days)` | 25       |
| Volume surge             | `relative_volume > 1.5`        | 25       |
| RSI between 50-70        | `50 < rsi_14 < 70`             | 15       |
| EMA 10 > EMA 20 > EMA 50 | Stacked moving averages        | 20       |
| MACD histogram positive  | `macd_histogram > 0`           | 15       |


#### Mean Reversion

Oversold condition with signs of reversal, betting on a return to the mean.


| Criterion                              | Condition                              | Weight   |
| -------------------------------------- | -------------------------------------- | -------- |
| Price above SMA 200                    | `close > sma_200`                      | Required |
| RSI below 30                           | `rsi_14 < 30`                          | 25       |
| Price at or below Bollinger lower band | `close <= bollinger_lower`             | 25       |
| Price within 5% of EMA 50              | `abs(close - ema_50) / ema_50 < 0.05`  | 15       |
| Volume spike on down day               | `relative_volume > 1.3`                | 15       |
| MACD histogram improving               | Histogram less negative than prior day | 20       |


#### Episodic Pivot

Post-earnings or news gap with strong follow-through. Inspired by Qullamaggie's methodology.


| Criterion                     | Condition                                              | Weight   |
| ----------------------------- | ------------------------------------------------------ | -------- |
| Large gap up (>4%)            | `open > prev_close * 1.04`                             | Required |
| Volume > 2x average           | `relative_volume > 2.0`                                | 25       |
| Closes in upper half of range | `close > (high + low) / 2`                             | 20       |
| Price above all key MAs       | `close > ema_10 and close > ema_20 and close > ema_50` | 20       |
| RSI above 50                  | `rsi_14 > 50`                                          | 15       |
| Prior consolidation (low ADR) | `adr_percent < 3.0` over prior 14 days                 | 20       |


### Scoring

Each setup type has required criteria (must be True) and weighted criteria (0-100 composite score). Only tickers meeting all required criteria are scored. Final score = sum of met weighted criteria. Surface setups with score ≥ 60 to users.

### Auto-Suggested Stops

- **Pullback to MA**: Stop below the EMA 20 or recent swing low, whichever is tighter
- **Breakout**: Stop at the breakout level (resistance turned support) or 1 ATR below entry
- **Mean Reversion**: Stop below the recent swing low or 1.5 ATR below entry
- **Episodic Pivot**: Stop below the gap fill level (previous day's close)

---

## 9. Position Sizing Module

### Formula

```
risk_dollars = account_size * (risk_percent / 100)
distance_to_stop = entry_price - stop_loss
shares = floor(risk_dollars / distance_to_stop)
total_risk = shares * distance_to_stop
risk_reward_ratio = (target_price - entry_price) / distance_to_stop
```

### Portfolio Heat (Must-Have)

Track aggregate open risk across all active TradePlans:

```
portfolio_heat = sum(trade.total_risk for trade in active_plans) / account_size * 100
```

Surface a warning when `portfolio_heat > 6%`. Block new plans (with override) when `portfolio_heat > 10%`.

---

## 10. Daily Briefing Data Flow

The Daily Briefing is the highest-priority feature and the primary engagement driver.

### Briefing Sections

1. **Market Overview** — S&P 500 open/close change, sector performance heatmap
2. **Portfolio Status** — User's active trade plans: which hit targets, which are near stops, P&L
3. **Watchlist Moves** — Overnight gaps, volume surges, key level breaches for watchlisted tickers
4. **Top Setups** — Highest-scoring SetupCandidates from the most recent close scan
5. **Action Items** — (Phase 2) "AAPL hit your target — consider taking profits"

### Data Dependencies

- Market Overview → DailyOHLCV (close refresh)
- Portfolio Status → TradePlan + DailyOHLCV (open refresh)
- Watchlist Moves → Watchlist + DailyOHLCV (open refresh, comparing to prior close)
- Top Setups → SetupCandidate (generated from close refresh scan)

### Generation Timing

- Close refresh (4:15 PM) → indicators computed (4:20 PM) → setups scanned (4:30 PM) → briefing pre-generated overnight
- Open refresh (10:00 AM) → briefing updated with morning data → served to user

---

## 11. Configuration & Environment Variables

```env
# .env
POLYGON_API_KEY=your_polygon_api_key_here

# Data pipeline settings
PENELOPE_REFRESH_OPEN_TIME=10:00       # ET
PENELOPE_REFRESH_CLOSE_TIME=16:15      # ET
PENELOPE_SP500_TICKER_COUNT=500
PENELOPE_RATE_LIMIT_CALLS_PER_MIN=5

# Setup discovery thresholds
PENELOPE_MIN_SETUP_SCORE=60
PENELOPE_MAX_PORTFOLIO_HEAT=10.0
PENELOPE_DEFAULT_RISK_PERCENT=2.0
```

```python
# settings.py additions
POLYGON_API_KEY = env('POLYGON_API_KEY')

# Celery / scheduling config
CELERY_TIMEZONE = 'America/New_York'
```

---

## 12. Dependencies

```
# requirements.txt additions
polygon-api-client>=1.14.0
pandas>=2.0.0
pandas-ta>=0.3.14b
celery>=5.3.0          # or django-apscheduler for simpler setups
django-celery-beat>=2.5.0
```

---

## 13. Architecture Notes for Portfolio Presentation

When presenting this project, emphasize these engineering decisions:

1. **Abstract data layer**: The `PenelopePolygonClient` wrapper means swapping to a different provider (Finnhub, Massive, etc.) requires changing one file, not the entire codebase. Mention this even though only Polygon is implemented.
2. **Intelligent data tiering**: Broad daily scans via Grouped Daily (1 API call for the full market), focused per-ticker history only when needed. This reduces API consumption by ~99% compared to naive per-ticker polling.
3. **Server-side caching**: All API calls happen on a schedule. Users read from the database, never from Polygon directly. This decouples user experience from API reliability and rate limits.
4. **Rules-based before ML**: Transparent scoring builds user trust and generates labeled training data for future ML models. This is an intentional product decision, not a technical limitation.
5. **Pipeline observability**: The `PipelineRun` audit log tracks every execution with success/failure status, data completeness, timing, and API call counts. Production-grade reliability monitoring.
6. **Open + Close refresh strategy**: Aligns data freshness with actual swing trading decision points rather than arbitrary intervals. Demonstrates understanding of the user domain.

---

## 14. First Steps (Recommended Order)

1. **Seed the S&P 500 ticker list** — Create a Django fixture or management command
2. **Implement `PenelopePolygonClient**` — Get a free API key from polygon.io
3. **Run grouped daily fetch** — Verify you get ~500 S&P 500 tickers in the response
4. **Backfill 2 years of history** — Run overnight, ~100 minutes
5. **Implement indicator computation** — Verify against TradingView for a few tickers
6. **Build the setup scan** — Start with one setup type (Pullback to MA), add others iteratively
7. **Build the briefing** — Start with market overview + top setups, add personalization later

&nbsp;