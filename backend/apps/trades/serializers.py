"""
Serializers for the trades app.

Provides list, detail, create, update, and action-specific serializers
for TradePlan objects, plus a risk-summary serializer for the portfolio
dashboard.
"""

from decimal import Decimal

from rest_framework import serializers

from apps.market_data.models import Stock
from apps.market_data.serializers import StockListSerializer
from apps.setups.models import Setup
from apps.setups.serializers import SetupListSerializer
from apps.trades.models import TradePlan, TradeStatus
from apps.trades.services.position_sizing import PositionSizingService


class TradePlanListSerializer(serializers.ModelSerializer):
    """Compact representation of a TradePlan for list views."""

    stock = StockListSerializer(read_only=True)
    setup_type = serializers.SerializerMethodField()

    class Meta:
        model = TradePlan
        fields = [
            "id",
            "stock",
            "setup_type",
            "entry_price",
            "stop_loss",
            "target_price",
            "shares",
            "risk_amount",
            "risk_reward_ratio",
            "status",
            "actual_entry_price",
            "actual_exit_price",
            "actual_pnl",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_setup_type(self, obj):
        if obj.setup:
            return obj.setup.setup_type
        return None


class TradePlanDetailSerializer(serializers.ModelSerializer):
    """Full representation of a TradePlan including notes and setup detail."""

    stock = StockListSerializer(read_only=True)
    setup = SetupListSerializer(read_only=True)
    r_multiple = serializers.DecimalField(
        max_digits=8, decimal_places=2, read_only=True
    )

    class Meta:
        model = TradePlan
        fields = [
            "id",
            "stock",
            "setup",
            "entry_price",
            "stop_loss",
            "target_price",
            "shares",
            "risk_amount",
            "risk_reward_ratio",
            "status",
            "actual_entry_price",
            "actual_exit_price",
            "actual_pnl",
            "r_multiple",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class TradePlanCreateSerializer(serializers.Serializer):
    """
    Serializer for creating a TradePlan from manually provided levels.

    Accepts stock by ticker or id. Validates that entry > stop.
    Auto-calculates shares, risk_amount, and risk_reward_ratio using
    the PositionSizingService.
    """

    stock_ticker = serializers.CharField(required=False, help_text="Stock ticker symbol.")
    stock_id = serializers.IntegerField(required=False, help_text="Stock database ID.")
    entry_price = serializers.DecimalField(max_digits=10, decimal_places=4)
    stop_loss = serializers.DecimalField(max_digits=10, decimal_places=4)
    target_price = serializers.DecimalField(max_digits=10, decimal_places=4)
    risk_percent = serializers.DecimalField(
        max_digits=4,
        decimal_places=2,
        required=False,
        help_text="Override user's default risk percent.",
    )
    setup_id = serializers.IntegerField(
        required=False,
        help_text="Optional setup ID to associate with this trade plan.",
    )
    notes = serializers.CharField(required=False, default="", allow_blank=True)

    def validate(self, attrs):
        # Reject zero/negative prices
        for field in ("entry_price", "stop_loss", "target_price"):
            if attrs[field] <= 0:
                raise serializers.ValidationError(
                    {field: f"{field.replace('_', ' ').title()} must be positive."}
                )

        # Resolve the stock
        stock_ticker = attrs.get("stock_ticker")
        stock_id = attrs.get("stock_id")

        if not stock_ticker and not stock_id:
            raise serializers.ValidationError(
                "Either 'stock_ticker' or 'stock_id' must be provided."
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

        # Validate entry > stop
        if attrs["entry_price"] <= attrs["stop_loss"]:
            raise serializers.ValidationError(
                {"entry_price": "Entry price must be greater than stop loss."}
            )

        # Validate target > entry
        if attrs["target_price"] <= attrs["entry_price"]:
            raise serializers.ValidationError(
                {"target_price": "Target price must be greater than entry price."}
            )

        # Resolve optional setup
        setup_id = attrs.pop("setup_id", None)
        if setup_id is not None:
            try:
                attrs["setup"] = Setup.objects.get(pk=setup_id)
            except Setup.DoesNotExist:
                raise serializers.ValidationError(
                    {"setup_id": f"Setup with id '{setup_id}' not found."}
                )

        return attrs

    def create(self, validated_data):
        user = self.context["request"].user
        stock = validated_data["stock"]
        entry_price = validated_data["entry_price"]
        stop_loss = validated_data["stop_loss"]
        target_price = validated_data["target_price"]
        risk_percent = validated_data.get("risk_percent") or user.default_risk_percent
        notes = validated_data.get("notes", "")

        try:
            sizing = PositionSizingService.calculate_position_size(
                account_size=user.account_size,
                risk_percent=risk_percent,
                entry_price=entry_price,
                stop_loss=stop_loss,
                target_price=target_price,
            )
        except ValueError as exc:
            raise serializers.ValidationError({"detail": str(exc)})

        if sizing["shares"] == 0:
            raise serializers.ValidationError(
                {"shares": "Account too small to afford even 1 share at this risk level."}
            )

        trade_plan = TradePlan.objects.create(
            user=user,
            stock=stock,
            setup=validated_data.get("setup"),
            entry_price=entry_price,
            stop_loss=stop_loss,
            target_price=target_price,
            shares=sizing["shares"],
            risk_amount=sizing["risk_amount"],
            risk_reward_ratio=sizing["risk_reward_ratio"] or Decimal("0"),
            status=TradeStatus.PLANNED,
            notes=notes,
        )

        return trade_plan


class TradePlanUpdateSerializer(serializers.ModelSerializer):
    """Serializer for updating a TradePlan's editable fields."""

    class Meta:
        model = TradePlan
        fields = [
            "entry_price",
            "stop_loss",
            "target_price",
            "notes",
            "status",
        ]
        read_only_fields = ["status"]

    def validate(self, attrs):
        entry_price = attrs.get("entry_price", self.instance.entry_price)
        stop_loss = attrs.get("stop_loss", self.instance.stop_loss)
        target_price = attrs.get("target_price", self.instance.target_price)

        if entry_price <= stop_loss:
            raise serializers.ValidationError(
                {"entry_price": "Entry price must be greater than stop loss."}
            )

        if target_price <= entry_price:
            raise serializers.ValidationError(
                {"target_price": "Target price must be greater than entry price."}
            )

        return attrs

    def update(self, instance, validated_data):
        entry_price = validated_data.get("entry_price", instance.entry_price)
        stop_loss = validated_data.get("stop_loss", instance.stop_loss)
        target_price = validated_data.get("target_price", instance.target_price)

        # Recalculate sizing if price levels changed
        prices_changed = (
            entry_price != instance.entry_price
            or stop_loss != instance.stop_loss
            or target_price != instance.target_price
        )

        if prices_changed:
            user = instance.user
            sizing = PositionSizingService.calculate_position_size(
                account_size=user.account_size,
                risk_percent=user.default_risk_percent,
                entry_price=entry_price,
                stop_loss=stop_loss,
                target_price=target_price,
            )
            instance.shares = sizing["shares"]
            instance.risk_amount = sizing["risk_amount"]
            instance.risk_reward_ratio = sizing["risk_reward_ratio"] or Decimal("0")

        instance.entry_price = entry_price
        instance.stop_loss = stop_loss
        instance.target_price = target_price
        instance.notes = validated_data.get("notes", instance.notes)
        instance.save()

        return instance

    def to_representation(self, instance):
        return TradePlanDetailSerializer(instance).data


class ActivateSerializer(serializers.Serializer):
    """Serializer for the activate action -- requires actual entry price."""

    actual_entry_price = serializers.DecimalField(
        max_digits=10, decimal_places=4, required=True
    )

    def validate_actual_entry_price(self, value):
        if value <= 0:
            raise serializers.ValidationError("Actual entry price must be positive.")
        return value


class CloseSerializer(serializers.Serializer):
    """Serializer for the close action -- requires actual exit price."""

    actual_exit_price = serializers.DecimalField(
        max_digits=10, decimal_places=4, required=True
    )
    notes = serializers.CharField(required=False, default="", allow_blank=True)

    def validate_actual_exit_price(self, value):
        if value <= 0:
            raise serializers.ValidationError("Actual exit price must be positive.")
        return value


class RiskSummarySerializer(serializers.Serializer):
    """Serializer for the portfolio risk summary."""

    total_risk = serializers.DecimalField(max_digits=12, decimal_places=2)
    total_risk_percent = serializers.DecimalField(max_digits=8, decimal_places=2)
    active_count = serializers.IntegerField()
    warnings = serializers.ListField(child=serializers.CharField())
    sector_breakdown = serializers.DictField(child=serializers.IntegerField())
    total_active_positions = serializers.IntegerField(required=False)
    total_pnl = serializers.DecimalField(
        max_digits=12, decimal_places=2, required=False
    )


class TradeAnalyticsSerializer(serializers.Serializer):
    """Serializer for portfolio analytics response."""

    total_trades = serializers.IntegerField()
    total_pnl = serializers.FloatField()
    win_count = serializers.IntegerField()
    loss_count = serializers.IntegerField()
    win_rate = serializers.FloatField()
    avg_r_multiple = serializers.FloatField(allow_null=True)
    profit_factor = serializers.FloatField(allow_null=True)
    avg_holding_days = serializers.FloatField(allow_null=True)
    best_trade = serializers.DictField(allow_null=True)
    worst_trade = serializers.DictField(allow_null=True)
    performance_by_setup = serializers.DictField()
    performance_by_sector = serializers.DictField()
    equity_curve = serializers.ListField(child=serializers.DictField())


class SuggestLevelsRequestSerializer(serializers.Serializer):
    """Serializer for the suggest-levels request."""

    ticker = serializers.CharField(max_length=10)
    entry_price = serializers.DecimalField(max_digits=10, decimal_places=4)
    setup_type = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_entry_price(self, value):
        if value <= 0:
            raise serializers.ValidationError("Entry price must be positive.")
        return value


class SuggestLevelsResponseSerializer(serializers.Serializer):
    """Serializer for the suggest-levels response."""

    suggested_stop = serializers.DecimalField(max_digits=10, decimal_places=4)
    suggested_target = serializers.DecimalField(max_digits=10, decimal_places=4)
    stop_reasoning = serializers.CharField()
    target_reasoning = serializers.CharField()
