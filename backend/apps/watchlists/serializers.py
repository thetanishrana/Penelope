"""
Serializers for the watchlists app.

Provides serialization for Watchlist and WatchlistItem models, including
a create serializer that accepts stock by ticker or id.
"""

from rest_framework import serializers

from apps.market_data.models import DailyBar, Stock
from apps.market_data.serializers import StockListSerializer
from apps.watchlists.models import PriceAlert, Watchlist, WatchlistItem


class WatchlistItemSerializer(serializers.ModelSerializer):
    """Read representation of a WatchlistItem with nested stock data."""

    stock = StockListSerializer(read_only=True)

    # Annotated market data fields (set by the view's queryset)
    latest_close = serializers.DecimalField(
        max_digits=10, decimal_places=4, read_only=True, default=None,
    )
    latest_open = serializers.DecimalField(
        max_digits=10, decimal_places=4, read_only=True, default=None,
    )
    latest_high = serializers.DecimalField(
        max_digits=10, decimal_places=4, read_only=True, default=None,
    )
    latest_low = serializers.DecimalField(
        max_digits=10, decimal_places=4, read_only=True, default=None,
    )
    latest_volume = serializers.IntegerField(read_only=True, default=None)
    prev_close = serializers.DecimalField(
        max_digits=10, decimal_places=4, read_only=True, default=None,
    )
    latest_bar_date = serializers.DateField(read_only=True, default=None)
    rsi_14 = serializers.FloatField(
        source="latest_rsi_14", read_only=True, default=None,
    )
    ema_50 = serializers.DecimalField(
        source="latest_ema_50", max_digits=10, decimal_places=4,
        read_only=True, default=None,
    )
    relative_volume = serializers.FloatField(
        source="latest_relative_volume", read_only=True, default=None,
    )
    sparkline_data = serializers.SerializerMethodField()
    change_percent = serializers.SerializerMethodField()
    performance_since_added = serializers.SerializerMethodField()

    class Meta:
        model = WatchlistItem
        fields = [
            "id",
            "stock",
            "alert_price_above",
            "alert_price_below",
            "added_at",
            "added_price",
            "latest_close",
            "latest_open",
            "latest_high",
            "latest_low",
            "latest_volume",
            "prev_close",
            "latest_bar_date",
            "rsi_14",
            "ema_50",
            "relative_volume",
            "sparkline_data",
            "change_percent",
            "performance_since_added",
        ]
        read_only_fields = fields

    def get_sparkline_data(self, obj):
        closes = list(
            DailyBar.objects.filter(stock=obj.stock)
            .order_by("-time")
            .values_list("close", flat=True)[:20]
        )
        # Reverse to chronological order and convert to float
        return [float(c) for c in reversed(closes)]

    def get_change_percent(self, obj):
        latest = getattr(obj, "latest_close", None)
        prev = getattr(obj, "prev_close", None)
        if latest is not None and prev is not None and prev != 0:
            return round(float((latest - prev) / prev * 100), 2)
        return None

    def get_performance_since_added(self, obj):
        latest = getattr(obj, "latest_close", None)
        added = obj.added_price
        if latest is not None and added is not None and added != 0:
            return round(float((latest - added) / added * 100), 2)
        return None


class WatchlistSerializer(serializers.ModelSerializer):
    """Full representation of a Watchlist with nested items."""

    items = WatchlistItemSerializer(many=True, read_only=True)

    class Meta:
        model = Watchlist
        fields = [
            "id",
            "name",
            "items",
            "created_at",
        ]
        read_only_fields = ["id", "items", "created_at"]

    def validate_name(self, value):
        request = self.context.get("request")
        if request and request.user:
            qs = Watchlist.objects.filter(user=request.user, name=value)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    "A watchlist with this name already exists."
                )
        return value


class WatchlistItemCreateSerializer(serializers.Serializer):
    """
    Serializer for adding a stock to a watchlist.

    Accepts stock by ticker or id, plus optional alert price levels.
    """

    stock_id = serializers.IntegerField(required=False, help_text="Stock database ID.")
    stock_ticker = serializers.CharField(required=False, help_text="Stock ticker symbol.")
    alert_price_above = serializers.DecimalField(
        max_digits=10, decimal_places=4, required=False, allow_null=True
    )
    alert_price_below = serializers.DecimalField(
        max_digits=10, decimal_places=4, required=False, allow_null=True
    )

    def validate(self, attrs):
        stock_id = attrs.get("stock_id")
        stock_ticker = attrs.get("stock_ticker")

        if not stock_id and not stock_ticker:
            raise serializers.ValidationError(
                "Either 'stock_id' or 'stock_ticker' must be provided."
            )

        if stock_ticker:
            try:
                attrs["stock"] = Stock.objects.get(ticker__iexact=stock_ticker)
            except Stock.DoesNotExist:
                raise serializers.ValidationError(
                    {"stock_ticker": f"Stock with ticker '{stock_ticker}' not found."}
                )
        else:
            try:
                attrs["stock"] = Stock.objects.get(pk=stock_id)
            except Stock.DoesNotExist:
                raise serializers.ValidationError(
                    {"stock_id": f"Stock with id '{stock_id}' not found."}
                )

        return attrs


class WatchlistItemUpdateSerializer(serializers.Serializer):
    """Serializer for updating alert prices on a watchlist item."""

    alert_price_above = serializers.DecimalField(
        max_digits=10, decimal_places=4, required=False, allow_null=True
    )
    alert_price_below = serializers.DecimalField(
        max_digits=10, decimal_places=4, required=False, allow_null=True
    )

    def validate(self, attrs):
        above = attrs.get("alert_price_above")
        below = attrs.get("alert_price_below")

        if above is not None and above <= 0:
            raise serializers.ValidationError(
                {"alert_price_above": "Must be a positive number."}
            )
        if below is not None and below <= 0:
            raise serializers.ValidationError(
                {"alert_price_below": "Must be a positive number."}
            )
        if above is not None and below is not None and above >= below:
            raise serializers.ValidationError(
                "alert_price_above must be less than alert_price_below."
            )
        return attrs


class PriceAlertSerializer(serializers.ModelSerializer):
    """Read-only serializer for triggered price alerts."""

    stock = StockListSerializer(read_only=True)

    class Meta:
        model = PriceAlert
        fields = [
            "id",
            "stock",
            "alert_type",
            "threshold_price",
            "triggered_price",
            "is_read",
            "created_at",
        ]
        read_only_fields = fields
