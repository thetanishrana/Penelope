from django.db import models


class Stock(models.Model):
    """
    Represents a publicly traded equity.

    Stores static reference data for a stock, including its ticker symbol,
    exchange, sector, and industry classification. Acts as the central
    foreign-key target for bars, setups, trades, and watchlist items.
    """

    ticker = models.CharField(
        max_length=10,
        unique=True,
        db_index=True,
        help_text="Ticker symbol (e.g. AAPL, MSFT).",
    )
    name = models.CharField(
        max_length=255,
        help_text="Full company name.",
    )
    exchange = models.CharField(
        max_length=20,
        blank=True,
        default="",
        help_text="Exchange where the stock is listed (e.g. NYSE, NASDAQ).",
    )
    sector = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="GICS sector classification.",
    )
    industry = models.CharField(
        max_length=200,
        blank=True,
        default="",
        help_text="Industry sub-classification.",
    )
    market_cap = models.BigIntegerField(
        null=True,
        blank=True,
        help_text="Market capitalisation in USD.",
    )
    is_active = models.BooleanField(
        default=True,
        help_text="False if the stock has been delisted or should be excluded.",
    )
    is_sp500 = models.BooleanField(
        default=False,
        db_index=True,
        help_text="True if this stock is a current S&P 500 constituent.",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["ticker"]
        verbose_name = "stock"
        verbose_name_plural = "stocks"

    def __str__(self) -> str:
        return f"{self.ticker} - {self.name}"


class DailyBar(models.Model):
    """
    One OHLCV bar per stock per trading day, plus pre-computed indicators.

    The ``time`` column is a regular DateField. If you are running on
    TimescaleDB you can convert the underlying table into a hypertable
    via a raw SQL migration:

        SELECT create_hypertable('market_data_dailybar', 'time');
    """

    # --- Core OHLCV ---
    time = models.DateField(
        db_index=True,
        help_text="Trading date for this bar.",
    )
    stock = models.ForeignKey(
        Stock,
        on_delete=models.CASCADE,
        related_name="daily_bars",
    )
    open = models.DecimalField(max_digits=10, decimal_places=4)
    high = models.DecimalField(max_digits=10, decimal_places=4)
    low = models.DecimalField(max_digits=10, decimal_places=4)
    close = models.DecimalField(max_digits=10, decimal_places=4)
    volume = models.BigIntegerField()

    # --- Exponential Moving Averages ---
    ema_9 = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )
    ema_20 = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )
    ema_50 = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )
    ema_200 = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )

    # --- RSI ---
    rsi_14 = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )

    # --- MACD ---
    macd_line = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )
    macd_signal = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )
    macd_histogram = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )

    # --- Bollinger Bands ---
    bb_upper = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )
    bb_middle = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )
    bb_lower = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )

    # --- ATR ---
    atr_14 = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )

    # --- Volume indicators ---
    volume_sma_20 = models.BigIntegerField(
        null=True,
        blank=True,
        help_text="20-day simple moving average of volume.",
    )
    relative_volume = models.DecimalField(
        max_digits=8,
        decimal_places=4,
        null=True,
        blank=True,
        help_text="Today's volume / volume_sma_20.",
    )

    class Meta:
        unique_together = [["stock", "time"]]
        ordering = ["-time"]
        indexes = [
            models.Index(fields=["stock", "time"]),
        ]
        verbose_name = "daily bar"
        verbose_name_plural = "daily bars"

    def __str__(self) -> str:
        return f"{self.stock.ticker} {self.time}"


class PipelineRun(models.Model):
    """Audit log for data pipeline executions."""

    RUN_TYPE_CHOICES = [
        ("GROUPED_DAILY", "Grouped Daily Fetch"),
        ("HISTORICAL_BACKFILL", "Historical Backfill"),
        ("INDICATOR_COMPUTE", "Indicator Computation"),
        ("SETUP_SCAN", "Setup Discovery Scan"),
    ]
    STATUS_CHOICES = [
        ("RUNNING", "Running"),
        ("SUCCESS", "Success"),
        ("FAILED", "Failed"),
    ]
    REFRESH_TYPE_CHOICES = [
        ("OPEN", "Open"),
        ("CLOSE", "Close"),
        ("BACKFILL", "Backfill"),
    ]

    run_type = models.CharField(max_length=30, choices=RUN_TYPE_CHOICES)
    refresh_type = models.CharField(max_length=10, choices=REFRESH_TYPE_CHOICES, default="CLOSE")
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="RUNNING")
    tickers_processed = models.IntegerField(default=0)
    tickers_expected = models.IntegerField(default=0)
    error_message = models.TextField(blank=True, default="")
    api_calls_used = models.IntegerField(default=0)
    duration_seconds = models.FloatField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at"]
        verbose_name = "pipeline run"
        verbose_name_plural = "pipeline runs"

    def __str__(self) -> str:
        return f"{self.run_type} {self.refresh_type} @ {self.started_at:%Y-%m-%d %H:%M} [{self.status}]"
