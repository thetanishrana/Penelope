"""
Serializers for the setups app.

Provides list and detail representations of detected trading setups,
plus a lightweight sector-summary serializer for aggregated views.
"""

from rest_framework import serializers

from apps.market_data.serializers import StockListSerializer
from apps.setups.models import Setup


class SetupListSerializer(serializers.ModelSerializer):
    """
    Compact representation of a Setup for list views.

    Nests a lightweight StockListSerializer for the related stock.
    """

    stock = StockListSerializer(read_only=True)

    class Meta:
        model = Setup
        fields = [
            "id",
            "stock",
            "scan_date",
            "setup_type",
            "confidence_score",
            "risk_reward_ratio",
            "composite_score",
            "suggested_entry",
            "suggested_stop",
            "suggested_target",
            "rank",
        ]
        read_only_fields = fields


class SetupDetailSerializer(serializers.ModelSerializer):
    """
    Full representation of a Setup including explanation, features,
    pattern quality, and historical win rate.
    """

    stock = StockListSerializer(read_only=True)

    class Meta:
        model = Setup
        fields = [
            "id",
            "stock",
            "scan_date",
            "setup_type",
            "confidence_score",
            "pattern_quality",
            "historical_win_rate",
            "risk_reward_ratio",
            "composite_score",
            "suggested_entry",
            "suggested_stop",
            "suggested_target",
            "explanation",
            "features",
            "rank",
            "created_at",
        ]
        read_only_fields = fields


class SectorSummarySerializer(serializers.Serializer):
    """Aggregated count of setups grouped by sector."""

    sector = serializers.CharField()
    count = serializers.IntegerField()
