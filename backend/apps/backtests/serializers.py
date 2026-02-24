from rest_framework import serializers

from apps.backtests.models import (
    BacktestRun,
    BacktestTrade,
    CommissionModel,
    EntryTiming,
    PositionSizingMethod,
    StockUniverseMode,
    StopMethod,
    TrailingStopMethod,
)
from apps.setups.models import SetupType
from apps.watchlists.models import Watchlist


class BacktestRunCreateSerializer(serializers.Serializer):
    # ── Strategy ──
    setup_types = serializers.ListField(
        child=serializers.ChoiceField(choices=SetupType.choices),
        min_length=1,
    )

    # ── Universe & period ──
    stock_universe_mode = serializers.ChoiceField(
        choices=StockUniverseMode.choices, default=StockUniverseMode.SP500,
    )
    watchlist_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False, default=[],
    )
    custom_tickers = serializers.ListField(
        child=serializers.CharField(max_length=10), required=False, default=[],
    )
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    min_price = serializers.DecimalField(
        max_digits=8, decimal_places=2, default=10, min_value=0,
    )
    min_avg_volume = serializers.IntegerField(default=500000, min_value=0)

    # ── Risk & execution ──
    initial_capital = serializers.DecimalField(
        max_digits=12, decimal_places=2, default=100000, min_value=1000,
    )
    risk_per_trade_pct = serializers.DecimalField(
        max_digits=5, decimal_places=2, default=1.0, min_value=0.25, max_value=5,
    )
    max_concurrent_positions = serializers.IntegerField(default=10, min_value=1, max_value=50)
    stop_method = serializers.ChoiceField(
        choices=StopMethod.choices, default=StopMethod.PATTERN_BASED,
    )
    slippage_pct = serializers.DecimalField(
        max_digits=5, decimal_places=3, default=0.1, min_value=0, max_value=1,
    )
    benchmark_ticker = serializers.CharField(max_length=10, default="SPY")

    # ── Advanced: Entry config ──
    min_confidence = serializers.DecimalField(
        max_digits=5, decimal_places=2, default=50, min_value=0, max_value=100,
    )
    min_risk_reward = serializers.DecimalField(
        max_digits=5, decimal_places=2, default=1.5, min_value=0.5, max_value=5,
    )
    max_holding_days = serializers.IntegerField(default=10, min_value=1, max_value=60)
    entry_timing = serializers.ChoiceField(
        choices=EntryTiming.choices, default=EntryTiming.NEXT_OPEN,
    )
    max_entry_gap_pct = serializers.DecimalField(
        max_digits=5, decimal_places=2, default=3.0, min_value=0, max_value=10,
    )
    position_sizing_method = serializers.ChoiceField(
        choices=PositionSizingMethod.choices, default=PositionSizingMethod.PERCENT_RISK,
    )
    fixed_dollar_amount = serializers.DecimalField(
        max_digits=12, decimal_places=2, required=False, allow_null=True, default=None,
    )
    fixed_shares_amount = serializers.IntegerField(
        required=False, allow_null=True, default=None,
    )

    # ── Advanced: Exit rules ──
    atr_stop_multiplier = serializers.DecimalField(
        max_digits=4, decimal_places=1, default=2.0, min_value=1, max_value=4,
    )
    atr_stop_period = serializers.IntegerField(default=14, min_value=7, max_value=30)
    fixed_stop_pct = serializers.DecimalField(
        max_digits=5, decimal_places=2, default=5.0, min_value=1, max_value=15,
    )
    trailing_stop_method = serializers.ChoiceField(
        choices=TrailingStopMethod.choices, default=TrailingStopMethod.NONE,
    )
    trailing_atr_multiplier = serializers.DecimalField(
        max_digits=4, decimal_places=1, default=2.5, min_value=1.5, max_value=5,
    )
    trailing_pct = serializers.DecimalField(
        max_digits=5, decimal_places=2, default=5.0, min_value=2, max_value=15,
    )
    scale_out_enabled = serializers.BooleanField(default=False)
    scale_out_pct_at_1r = serializers.DecimalField(
        max_digits=5, decimal_places=2, default=50, min_value=0, max_value=100,
    )

    # ── Advanced: Costs ──
    commission_model = serializers.ChoiceField(
        choices=CommissionModel.choices, default=CommissionModel.NONE,
    )
    commission_value = serializers.DecimalField(
        max_digits=8, decimal_places=4, default=0, min_value=0,
    )
    gap_slippage_enabled = serializers.BooleanField(default=True)

    # ── Advanced: Validation ──
    walk_forward_enabled = serializers.BooleanField(default=False)
    wf_in_sample_months = serializers.IntegerField(default=12, min_value=6, max_value=36)
    wf_out_of_sample_months = serializers.IntegerField(default=3, min_value=1, max_value=12)
    monte_carlo_enabled = serializers.BooleanField(default=False)
    monte_carlo_simulations = serializers.IntegerField(default=1000, min_value=100, max_value=10000)

    def validate(self, attrs):
        if attrs["start_date"] >= attrs["end_date"]:
            raise serializers.ValidationError(
                {"end_date": "End date must be after start date."}
            )

        mode = attrs.get("stock_universe_mode", StockUniverseMode.SP500)
        user = self.context["request"].user

        if mode == StockUniverseMode.WATCHLIST:
            wl_ids = attrs.get("watchlist_ids", [])
            if not wl_ids:
                raise serializers.ValidationError(
                    {"watchlist_ids": "Select at least one watchlist."}
                )
            owned = set(
                Watchlist.objects.filter(user=user, pk__in=wl_ids)
                .values_list("pk", flat=True)
            )
            invalid = set(wl_ids) - owned
            if invalid:
                raise serializers.ValidationError(
                    {"watchlist_ids": f"Invalid watchlist IDs: {sorted(invalid)}"}
                )
        elif mode == StockUniverseMode.CUSTOM:
            tickers = attrs.get("custom_tickers", [])
            if not tickers:
                raise serializers.ValidationError(
                    {"custom_tickers": "Add at least one ticker."}
                )
            attrs["custom_tickers"] = [t.upper() for t in tickers]

        # Validate conditional fields
        sizing = attrs.get("position_sizing_method", PositionSizingMethod.PERCENT_RISK)
        if sizing == PositionSizingMethod.FIXED_DOLLAR:
            if not attrs.get("fixed_dollar_amount"):
                raise serializers.ValidationError(
                    {"fixed_dollar_amount": "Required for fixed dollar sizing."}
                )
        elif sizing == PositionSizingMethod.FIXED_SHARES:
            if not attrs.get("fixed_shares_amount"):
                raise serializers.ValidationError(
                    {"fixed_shares_amount": "Required for fixed shares sizing."}
                )

        return attrs

    def create(self, validated_data):
        validated_data["user"] = self.context["request"].user
        return BacktestRun.objects.create(**validated_data)


class BacktestRunListSerializer(serializers.ModelSerializer):
    class Meta:
        model = BacktestRun
        fields = [
            "id",
            "status",
            "progress_pct",
            "setup_types",
            "stock_universe_mode",
            "watchlist_ids",
            "custom_tickers",
            "start_date",
            "end_date",
            "total_trades",
            "win_rate",
            "profit_factor",
            "total_return_pct",
            "sharpe_ratio",
            "cagr",
            "max_drawdown_pct",
            "created_at",
        ]
        read_only_fields = fields


class BacktestRunDetailSerializer(serializers.ModelSerializer):
    class Meta:
        model = BacktestRun
        fields = [
            "id",
            "status",
            "progress_pct",
            "error_message",
            # Params - basic
            "setup_types",
            "stock_universe_mode",
            "watchlist_ids",
            "custom_tickers",
            "start_date",
            "end_date",
            "min_price",
            "min_avg_volume",
            "initial_capital",
            "risk_per_trade_pct",
            "max_concurrent_positions",
            "stop_method",
            "slippage_pct",
            "benchmark_ticker",
            # Params - advanced entry
            "min_confidence",
            "min_risk_reward",
            "max_holding_days",
            "entry_timing",
            "max_entry_gap_pct",
            "position_sizing_method",
            "fixed_dollar_amount",
            "fixed_shares_amount",
            # Params - advanced exit
            "atr_stop_multiplier",
            "atr_stop_period",
            "fixed_stop_pct",
            "trailing_stop_method",
            "trailing_atr_multiplier",
            "trailing_pct",
            "scale_out_enabled",
            "scale_out_pct_at_1r",
            # Params - costs
            "commission_model",
            "commission_value",
            "gap_slippage_enabled",
            # Params - validation
            "walk_forward_enabled",
            "wf_in_sample_months",
            "wf_out_of_sample_months",
            "monte_carlo_enabled",
            "monte_carlo_simulations",
            # Results - existing
            "total_trades",
            "win_count",
            "loss_count",
            "win_rate",
            "profit_factor",
            "avg_r_multiple",
            "max_drawdown_pct",
            "total_return_pct",
            "sharpe_ratio",
            # Results - new scalar
            "cagr",
            "sortino_ratio",
            "calmar_ratio",
            "max_drawdown_duration_days",
            "recovery_factor",
            "expectancy_r",
            "expectancy_dollars",
            "payoff_ratio",
            "largest_win",
            "largest_loss",
            "avg_hold_winners",
            "avg_hold_losers",
            "max_consecutive_wins",
            "max_consecutive_losses",
            "sqn",
            "exposure_pct",
            "total_commissions",
            "total_slippage_cost",
            "alpha",
            "beta",
            "gross_profit",
            "gross_loss",
            # JSON blobs
            "equity_curve",
            "performance_by_setup",
            "monthly_returns",
            "drawdown_series",
            "benchmark_curve",
            "yearly_returns",
            "trade_distribution",
            "rolling_sharpe",
            "monte_carlo_results",
            "walk_forward_results",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class BacktestTradeSerializer(serializers.ModelSerializer):
    stock_ticker = serializers.CharField(source="stock.ticker", read_only=True)
    stock_name = serializers.CharField(source="stock.name", read_only=True)

    class Meta:
        model = BacktestTrade
        fields = [
            "id",
            "stock_ticker",
            "stock_name",
            "setup_type",
            "signal_date",
            "entry_date",
            "entry_price",
            "stop_price",
            "target_price",
            "exit_date",
            "exit_price",
            "exit_reason",
            "shares",
            "pnl",
            "r_multiple",
            "confidence_score",
            "is_short",
            "commission",
            "slippage_cost",
            "net_pnl",
            "hold_days",
            "direction",
        ]
        read_only_fields = fields
