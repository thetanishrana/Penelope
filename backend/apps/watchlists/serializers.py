"""
Serializers for the watchlists app.

Provides serialization for Watchlist and WatchlistItem models, including
a create serializer that accepts stock by ticker or id.
"""

from rest_framework import serializers

from apps.market_data.models import Stock
from apps.market_data.serializers import StockListSerializer
from apps.watchlists.models import PriceAlert, Watchlist, WatchlistItem


class WatchlistItemSerializer(serializers.ModelSerializer):
    """Read representation of a WatchlistItem with nested stock data."""

    stock = StockListSerializer(read_only=True)

    class Meta:
        model = WatchlistItem
        fields = [
            "id",
            "stock",
            "alert_price_above",
            "alert_price_below",
            "added_at",
        ]
        read_only_fields = fields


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
