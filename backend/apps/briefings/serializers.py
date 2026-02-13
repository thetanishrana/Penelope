"""
Serializers for the briefings app.

Provides serialization for Catalyst model objects and the pre-computed
morning briefing payload.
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


class BriefingSerializer(serializers.Serializer):
    """
    Serializer for the morning briefing payload.

    The briefing is pre-computed by the BriefingGeneratorService and stored
    as a structured dict.  This serializer validates and formats the output.
    """

    market_overview = serializers.DictField(required=False, default=dict)
    portfolio_status = serializers.ListField(
        child=serializers.DictField(), required=False, default=list
    )
    action_items = serializers.ListField(
        child=serializers.DictField(), required=False, default=list
    )
    top_setups = serializers.ListField(
        child=serializers.DictField(), required=False, default=list
    )
    watchlist_alerts = serializers.ListField(
        child=serializers.DictField(), required=False, default=list
    )
    catalysts = serializers.ListField(
        child=serializers.DictField(), required=False, default=list
    )
    weekly_performance = serializers.DictField(required=False, default=dict)
    generated_at = serializers.DateTimeField(required=False)
