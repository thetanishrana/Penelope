"""
Serializers for the market_data app.

Provides serialization for Stock and DailyBar models, including lightweight
variants optimised for list views and charting.
"""

from rest_framework import serializers

from apps.market_data.models import DailyBar, Stock


class StockSerializer(serializers.ModelSerializer):
    """Full representation of a Stock, used for detail views."""

    class Meta:
        model = Stock
        fields = [
            "id",
            "ticker",
            "name",
            "exchange",
            "sector",
            "industry",
            "market_cap",
            "is_active",
            "is_sp500",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class StockListSerializer(serializers.ModelSerializer):
    """Lightweight Stock representation for list views and nested usage."""

    class Meta:
        model = Stock
        fields = [
            "id",
            "ticker",
            "name",
            "sector",
            "exchange",
            "market_cap",
        ]
        read_only_fields = fields


class DailyBarSerializer(serializers.ModelSerializer):
    """Full representation of a DailyBar, including all indicator fields."""

    ticker = serializers.CharField(source="stock.ticker", read_only=True)

    class Meta:
        model = DailyBar
        fields = [
            "id",
            "time",
            "stock",
            "ticker",
            "open",
            "high",
            "low",
            "close",
            "volume",
            "ema_9",
            "ema_20",
            "ema_50",
            "ema_200",
            "rsi_14",
            "macd_line",
            "macd_signal",
            "macd_histogram",
            "bb_upper",
            "bb_middle",
            "bb_lower",
            "atr_14",
            "volume_sma_20",
            "relative_volume",
        ]
        read_only_fields = fields


class DailyBarChartSerializer(serializers.ModelSerializer):
    """Lightweight bar data optimised for front-end charting libraries."""

    class Meta:
        model = DailyBar
        fields = [
            "time",
            "open",
            "high",
            "low",
            "close",
            "volume",
        ]
        read_only_fields = fields


class MarketIndexSerializer(serializers.Serializer):
    """Serializer for real-time market index data (non-model)."""

    symbol = serializers.CharField()
    name = serializers.CharField()
    price = serializers.DecimalField(max_digits=12, decimal_places=2)
    change = serializers.DecimalField(max_digits=10, decimal_places=2)
    change_percent = serializers.DecimalField(max_digits=8, decimal_places=2)
