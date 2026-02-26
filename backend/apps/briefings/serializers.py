"""
Serializers for the briefings app.

Provides serialization for Catalyst model objects and the pre-computed
morning briefing payload with typed nested serializers.
"""

from rest_framework import serializers

from apps.briefings.models import Catalyst


class CatalystSerializer(serializers.ModelSerializer):
    """Full representation of a Catalyst event."""

    stock_ticker = serializers.CharField(
        source="stock.ticker", read_only=True, default=None
    )
    stock_name = serializers.CharField(
        source="stock.name", read_only=True, default=None
    )

    class Meta:
        model = Catalyst
        fields = [
            "id",
            "stock",
            "stock_ticker",
            "stock_name",
            "catalyst_type",
            "event_date",
            "description",
            "created_at",
        ]
        read_only_fields = fields


# --- Nested serializers for BriefingSerializer ---


class IndexDataSerializer(serializers.Serializer):
    current_price = serializers.FloatField(allow_null=True)
    daily_change = serializers.FloatField(allow_null=True)
    daily_change_percent = serializers.FloatField(allow_null=True)


class MarketOverviewSerializer(serializers.Serializer):
    indices = serializers.DictField(child=IndexDataSerializer(), required=False, default=dict)
    sentiment = serializers.CharField(required=False, default="mixed")
    vix = serializers.FloatField(required=False, default=0)


class PortfolioStatusSerializer(serializers.Serializer):
    total_value = serializers.FloatField(required=False, default=0.0)
    daily_pnl = serializers.FloatField(required=False, default=0.0)
    daily_pnl_percent = serializers.FloatField(required=False, default=0.0)
    open_positions = serializers.IntegerField(required=False, default=0)
    available_risk = serializers.FloatField(required=False, default=0.0)


class ActionItemSerializer(serializers.Serializer):
    type = serializers.CharField()
    priority = serializers.CharField()
    message = serializers.CharField()
    ticker = serializers.CharField(allow_null=True, required=False)


class BriefingStockSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    ticker = serializers.CharField()
    name = serializers.CharField()
    exchange = serializers.CharField(required=False, default="", allow_blank=True)
    sector = serializers.CharField(required=False, default="", allow_blank=True)
    industry = serializers.CharField(required=False, default="", allow_blank=True)
    market_cap = serializers.FloatField(required=False, default=0)
    is_active = serializers.BooleanField(required=False, default=True)


class WatchlistAlertSerializer(serializers.Serializer):
    stock = BriefingStockSerializer(required=False)
    alert_type = serializers.CharField()
    message = serializers.CharField()


class BriefingCatalystSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    stock = BriefingStockSerializer(allow_null=True, required=False)
    catalyst_type = serializers.CharField()
    event_date = serializers.CharField()
    description = serializers.CharField()


class TradeSummarySerializer(serializers.Serializer):
    ticker = serializers.CharField()
    stock_name = serializers.CharField()
    pnl = serializers.FloatField()
    r_multiple = serializers.FloatField(allow_null=True)
    status = serializers.CharField()


class WeeklyPerformanceSerializer(serializers.Serializer):
    week_start = serializers.CharField(required=False, default="")
    week_end = serializers.CharField(required=False, default="")
    closed_trades_count = serializers.IntegerField(required=False, default=0)
    win_count = serializers.IntegerField(required=False, default=0)
    loss_count = serializers.IntegerField(required=False, default=0)
    win_rate_percent = serializers.FloatField(required=False, default=0)
    total_pnl = serializers.FloatField(required=False, default=0)
    best_trade = TradeSummarySerializer(allow_null=True, required=False)
    worst_trade = TradeSummarySerializer(allow_null=True, required=False)
    avg_r_multiple = serializers.FloatField(allow_null=True, required=False)


class BriefingSerializer(serializers.Serializer):
    """
    Serializer for the morning briefing payload.

    The briefing is pre-computed by the BriefingGeneratorService and stored
    as a structured dict.  This serializer validates and formats the output
    using typed nested serializers.
    """

    market_overview = MarketOverviewSerializer(required=False, default=dict)
    portfolio_status = PortfolioStatusSerializer(required=False, default=dict)
    action_items = serializers.ListField(
        child=ActionItemSerializer(), required=False, default=list
    )
    top_setups = serializers.ListField(
        child=serializers.DictField(), required=False, default=list
    )
    watchlist_alerts = serializers.ListField(
        child=WatchlistAlertSerializer(), required=False, default=list
    )
    catalysts = serializers.ListField(
        child=BriefingCatalystSerializer(), required=False, default=list
    )
    weekly_performance = WeeklyPerformanceSerializer(required=False, default=dict)
    generated_at = serializers.DateTimeField(required=False)
