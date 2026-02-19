from django.conf import settings
from django.db import models

from apps.market_data.models import Stock


class BacktestStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    RUNNING = "RUNNING", "Running"
    COMPLETED = "COMPLETED", "Completed"
    FAILED = "FAILED", "Failed"


class ExitReason(models.TextChoices):
    TARGET_HIT = "TARGET_HIT", "Target Hit"
    STOP_HIT = "STOP_HIT", "Stop Hit"
    MAX_HOLD = "MAX_HOLD", "Max Holding Days"
    END_OF_PERIOD = "END_OF_PERIOD", "End of Period"
    TRAILING_STOP = "TRAILING_STOP", "Trailing Stop"


class StockUniverseMode(models.TextChoices):
    SP500 = "sp500", "S&P 500"
    WATCHLIST = "watchlist", "Watchlist"
    CUSTOM = "custom", "Custom"


class StopMethod(models.TextChoices):
    PATTERN_BASED = "pattern_based", "Pattern Based"
    ATR_BASED = "atr_based", "ATR Based"
    FIXED_PCT = "fixed_pct", "Fixed Percentage"


class TrailingStopMethod(models.TextChoices):
    NONE = "none", "None"
    ATR_TRAIL = "atr_trail", "ATR Trailing"
    PCT_TRAIL = "pct_trail", "Percentage Trailing"


class PositionSizingMethod(models.TextChoices):
    PERCENT_RISK = "percent_risk", "Percent Risk"
    FIXED_DOLLAR = "fixed_dollar", "Fixed Dollar"
    FIXED_SHARES = "fixed_shares", "Fixed Shares"


class CommissionModel(models.TextChoices):
    NONE = "none", "None"
    PER_SHARE = "per_share", "Per Share"
    FLAT = "flat", "Flat Fee"
    PCT = "pct", "Percentage"


class EntryTiming(models.TextChoices):
    NEXT_OPEN = "next_open", "Next Day Open"
    SIGNAL_CLOSE = "signal_close", "Signal Day Close"


class BacktestRun(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="backtest_runs",
    )

    # ── Strategy parameters ──
    setup_types = models.JSONField(default=list, help_text="List of SetupType strings")
    min_confidence = models.DecimalField(max_digits=5, decimal_places=2, default=50)
    min_risk_reward = models.DecimalField(max_digits=5, decimal_places=2, default=1.5)
    max_holding_days = models.PositiveIntegerField(default=10)

    # ── Universe & period ──
    start_date = models.DateField()
    end_date = models.DateField()
    stock_universe_mode = models.CharField(
        max_length=10,
        choices=StockUniverseMode.choices,
        default=StockUniverseMode.SP500,
    )
    watchlist_ids = models.JSONField(default=list, help_text="List of watchlist PKs (for watchlist mode)")
    custom_tickers = models.JSONField(default=list, help_text="List of ticker strings (for custom mode)")
    min_price = models.DecimalField(max_digits=8, decimal_places=2, default=10)
    min_avg_volume = models.IntegerField(default=500000)

    # ── Risk & execution ──
    initial_capital = models.DecimalField(max_digits=12, decimal_places=2, default=100000)
    risk_per_trade_pct = models.DecimalField(max_digits=5, decimal_places=2, default=1.0)
    max_concurrent_positions = models.IntegerField(default=10)
    position_sizing_method = models.CharField(
        max_length=20,
        choices=PositionSizingMethod.choices,
        default=PositionSizingMethod.PERCENT_RISK,
    )
    fixed_dollar_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    fixed_shares_amount = models.IntegerField(null=True, blank=True)

    # ── Entry configuration ──
    entry_timing = models.CharField(
        max_length=15,
        choices=EntryTiming.choices,
        default=EntryTiming.NEXT_OPEN,
    )
    max_entry_gap_pct = models.DecimalField(max_digits=5, decimal_places=2, default=3.0)

    # ── Stop / exit configuration ──
    stop_method = models.CharField(
        max_length=15,
        choices=StopMethod.choices,
        default=StopMethod.PATTERN_BASED,
    )
    atr_stop_multiplier = models.DecimalField(max_digits=4, decimal_places=1, default=2.0)
    atr_stop_period = models.IntegerField(default=14)
    fixed_stop_pct = models.DecimalField(max_digits=5, decimal_places=2, default=5.0)
    trailing_stop_method = models.CharField(
        max_length=10,
        choices=TrailingStopMethod.choices,
        default=TrailingStopMethod.NONE,
    )
    trailing_atr_multiplier = models.DecimalField(max_digits=4, decimal_places=1, default=2.5)
    trailing_pct = models.DecimalField(max_digits=5, decimal_places=2, default=5.0)
    scale_out_enabled = models.BooleanField(default=False)
    scale_out_pct_at_1r = models.DecimalField(max_digits=5, decimal_places=2, default=50)

    # ── Costs ──
    commission_model = models.CharField(
        max_length=10,
        choices=CommissionModel.choices,
        default=CommissionModel.NONE,
    )
    commission_value = models.DecimalField(max_digits=8, decimal_places=4, default=0)
    slippage_pct = models.DecimalField(max_digits=5, decimal_places=3, default=0.1)
    gap_slippage_enabled = models.BooleanField(default=True)

    # ── Validation ──
    benchmark_ticker = models.CharField(max_length=10, default="SPY")
    walk_forward_enabled = models.BooleanField(default=False)
    wf_in_sample_months = models.IntegerField(default=12)
    wf_out_of_sample_months = models.IntegerField(default=3)
    monte_carlo_enabled = models.BooleanField(default=False)
    monte_carlo_simulations = models.IntegerField(default=1000)

    # ── Status ──
    status = models.CharField(
        max_length=10,
        choices=BacktestStatus.choices,
        default=BacktestStatus.PENDING,
    )
    progress_pct = models.PositiveIntegerField(default=0)
    celery_task_id = models.CharField(max_length=255, blank=True, default="")
    error_message = models.TextField(blank=True, default="")

    # ── Aggregate results (null until COMPLETED) ──
    total_trades = models.IntegerField(null=True, blank=True)
    win_count = models.IntegerField(null=True, blank=True)
    loss_count = models.IntegerField(null=True, blank=True)
    win_rate = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    profit_factor = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    avg_r_multiple = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    max_drawdown_pct = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    total_return_pct = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    sharpe_ratio = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)

    # ── New scalar metrics ──
    cagr = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    sortino_ratio = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    calmar_ratio = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    max_drawdown_duration_days = models.IntegerField(null=True, blank=True)
    recovery_factor = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    expectancy_r = models.DecimalField(max_digits=8, decimal_places=4, null=True, blank=True)
    expectancy_dollars = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    payoff_ratio = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    largest_win = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    largest_loss = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    avg_hold_winners = models.DecimalField(max_digits=6, decimal_places=1, null=True, blank=True)
    avg_hold_losers = models.DecimalField(max_digits=6, decimal_places=1, null=True, blank=True)
    max_consecutive_wins = models.IntegerField(null=True, blank=True)
    max_consecutive_losses = models.IntegerField(null=True, blank=True)
    sqn = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    exposure_pct = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    total_commissions = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    total_slippage_cost = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    alpha = models.DecimalField(max_digits=8, decimal_places=4, null=True, blank=True)
    beta = models.DecimalField(max_digits=8, decimal_places=4, null=True, blank=True)
    gross_profit = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    gross_loss = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)

    # ── JSON blobs ──
    equity_curve = models.JSONField(default=list)
    performance_by_setup = models.JSONField(default=dict)
    monthly_returns = models.JSONField(default=dict)
    drawdown_series = models.JSONField(default=list)
    benchmark_curve = models.JSONField(default=list)
    yearly_returns = models.JSONField(default=dict)
    trade_distribution = models.JSONField(default=list)
    rolling_sharpe = models.JSONField(default=list)
    monte_carlo_results = models.JSONField(default=dict)
    walk_forward_results = models.JSONField(default=dict)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"BacktestRun #{self.pk} ({self.status})"


class BacktestTrade(models.Model):
    run = models.ForeignKey(
        BacktestRun,
        on_delete=models.CASCADE,
        related_name="trades",
    )
    stock = models.ForeignKey(Stock, on_delete=models.CASCADE)
    setup_type = models.CharField(max_length=30)
    signal_date = models.DateField()
    entry_date = models.DateField()
    entry_price = models.DecimalField(max_digits=10, decimal_places=4)
    stop_price = models.DecimalField(max_digits=10, decimal_places=4)
    target_price = models.DecimalField(max_digits=10, decimal_places=4)
    exit_date = models.DateField(null=True, blank=True)
    exit_price = models.DecimalField(max_digits=10, decimal_places=4, null=True, blank=True)
    exit_reason = models.CharField(
        max_length=20,
        choices=ExitReason.choices,
        blank=True,
        default="",
    )
    shares = models.IntegerField()
    pnl = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    r_multiple = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    confidence_score = models.DecimalField(max_digits=5, decimal_places=2)
    is_short = models.BooleanField(default=False)

    # ── New fields ──
    commission = models.DecimalField(max_digits=10, decimal_places=4, default=0)
    slippage_cost = models.DecimalField(max_digits=10, decimal_places=4, default=0)
    net_pnl = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    hold_days = models.IntegerField(null=True, blank=True)
    direction = models.CharField(max_length=5, default="long")

    class Meta:
        ordering = ["entry_date"]

    def __str__(self):
        return f"{self.stock.ticker} {self.setup_type} {self.entry_date}"
