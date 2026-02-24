"""
Views for the trades app.

Provides a full ModelViewSet for TradePlan objects with lifecycle actions
(activate, close), plan generation from setups, and portfolio risk summary.
"""

import logging
from decimal import Decimal

from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.market_data.models import Stock
from apps.setups.models import Setup
from apps.trades.models import TradePlan, TradeStatus
from apps.trades.serializers import (
    ActivateSerializer,
    CloseSerializer,
    RiskSummarySerializer,
    SuggestLevelsRequestSerializer,
    SuggestLevelsResponseSerializer,
    TradeAnalyticsSerializer,
    TradePlanCreateSerializer,
    TradePlanDetailSerializer,
    TradePlanListSerializer,
    TradePlanUpdateSerializer,
)
from apps.trades.services.analytics import PortfolioAnalyticsService
from apps.trades.services.plan_generator import PlanGeneratorService
from apps.trades.services.risk_manager import RiskManagerService
from apps.trades.services.suggest_levels import SuggestLevelsService
from common.pagination import StandardResultsSetPagination

logger = logging.getLogger(__name__)


class TradePlanViewSet(viewsets.ModelViewSet):
    """
    Full CRUD viewset for TradePlan objects, scoped to the authenticated user.

    list:
        Paginated list of trade plans. Filterable by status.

    create:
        Create a new trade plan with auto-calculated position sizing.

    retrieve:
        Full trade plan detail.

    update/partial_update:
        Update editable fields (entry, stop, target, notes).

    destroy:
        Delete a trade plan (blocked for ACTIVE trades only).
    """

    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = {
        "status": ["exact"],
    }
    ordering_fields = ["created_at", "updated_at", "risk_reward_ratio", "status"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return (
            TradePlan.objects.filter(user=self.request.user)
            .select_related("stock", "setup")
        )

    def get_serializer_class(self):
        if self.action == "list":
            return TradePlanListSerializer
        if self.action == "create":
            return TradePlanCreateSerializer
        if self.action in ("update", "partial_update"):
            return TradePlanUpdateSerializer
        if self.action == "activate":
            return ActivateSerializer
        if self.action == "close":
            return CloseSerializer
        if self.action == "risk_summary":
            return RiskSummarySerializer
        if self.action == "analytics":
            return TradeAnalyticsSerializer
        if self.action == "suggest":
            return SuggestLevelsRequestSerializer
        return TradePlanDetailSerializer

    def perform_create(self, serializer):
        serializer.save()

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.status == TradeStatus.ACTIVE:
            return Response(
                {
                    "error": {
                        "code": "invalid_state",
                        "message": "Active trades cannot be deleted. Close the position first.",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        self.perform_destroy(instance)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["post"], url_path="activate")
    def activate(self, request, pk=None):
        """
        Activate a planned trade by recording the actual entry price.

        Sets status to ACTIVE.
        """
        trade_plan = self.get_object()

        if trade_plan.status != TradeStatus.PLANNED:
            return Response(
                {
                    "error": {
                        "code": "invalid_state",
                        "message": f"Cannot activate a trade with status '{trade_plan.get_status_display()}'.",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ActivateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        trade_plan.actual_entry_price = serializer.validated_data["actual_entry_price"]
        trade_plan.status = TradeStatus.ACTIVE
        trade_plan.save(update_fields=["actual_entry_price", "status", "updated_at"])

        logger.info(
            "Trade plan #%d activated for %s at %s.",
            trade_plan.pk,
            trade_plan.stock.ticker,
            trade_plan.actual_entry_price,
        )

        return Response(
            TradePlanDetailSerializer(trade_plan).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], url_path="close")
    def close(self, request, pk=None):
        """
        Close an active trade by recording the actual exit price.

        Calculates actual PnL and sets status to CLOSED_WIN or CLOSED_LOSS.
        """
        trade_plan = self.get_object()

        if trade_plan.status != TradeStatus.ACTIVE:
            return Response(
                {
                    "error": {
                        "code": "invalid_state",
                        "message": f"Cannot close a trade with status '{trade_plan.get_status_display()}'.",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = CloseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        actual_exit_price = serializer.validated_data["actual_exit_price"]
        entry_price = trade_plan.actual_entry_price or trade_plan.entry_price

        actual_pnl = (
            (actual_exit_price - entry_price) * Decimal(str(trade_plan.shares))
        ).quantize(Decimal("0.01"))

        trade_plan.actual_exit_price = actual_exit_price
        trade_plan.actual_pnl = actual_pnl
        trade_plan.status = (
            TradeStatus.CLOSED_WIN if actual_pnl >= 0 else TradeStatus.CLOSED_LOSS
        )

        closing_notes = serializer.validated_data.get("notes", "")
        if closing_notes:
            if trade_plan.notes:
                trade_plan.notes = f"{trade_plan.notes}\n\n--- Closing notes ---\n{closing_notes}"
            else:
                trade_plan.notes = closing_notes

        trade_plan.save(
            update_fields=[
                "actual_exit_price",
                "actual_pnl",
                "status",
                "notes",
                "updated_at",
            ]
        )

        logger.info(
            "Trade plan #%d closed for %s: PnL=$%s (%s).",
            trade_plan.pk,
            trade_plan.stock.ticker,
            actual_pnl,
            trade_plan.get_status_display(),
        )

        return Response(
            TradePlanDetailSerializer(trade_plan).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        """
        Cancel a planned trade.

        Only allowed from PLANNED status. Sets status to CANCELLED.
        """
        trade_plan = self.get_object()

        if trade_plan.status != TradeStatus.PLANNED:
            return Response(
                {
                    "error": {
                        "code": "invalid_state",
                        "message": f"Cannot cancel a trade with status '{trade_plan.get_status_display()}'.",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        trade_plan.status = TradeStatus.CANCELLED
        trade_plan.save(update_fields=["status", "updated_at"])

        logger.info(
            "Trade plan #%d cancelled for %s.",
            trade_plan.pk,
            trade_plan.stock.ticker,
        )

        return Response(
            TradePlanDetailSerializer(trade_plan).data,
            status=status.HTTP_200_OK,
        )

    @action(
        detail=False,
        methods=["post"],
        url_path=r"from-setup/(?P<setup_id>[^/.]+)",
    )
    def from_setup(self, request, setup_id=None):
        """
        Create a trade plan from an existing setup using PlanGeneratorService.
        """
        setup = get_object_or_404(Setup, pk=setup_id)

        try:
            trade_plan = PlanGeneratorService.generate_plan_from_setup(
                user=request.user,
                setup=setup,
            )
        except ValueError as exc:
            return Response(
                {
                    "error": {
                        "code": "validation_error",
                        "message": str(exc),
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            TradePlanDetailSerializer(trade_plan).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=["get"], url_path="risk-summary")
    def risk_summary(self, request):
        """
        Return the portfolio risk summary for the authenticated user.
        """
        summary = RiskManagerService.get_risk_summary(request.user)
        serializer = RiskSummarySerializer(summary)
        return Response(serializer.data)

    @action(detail=False, methods=["post"], url_path="suggest")
    def suggest(self, request):
        """
        Suggest stop-loss and target-price levels for a given stock and entry.
        """
        serializer = SuggestLevelsRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        ticker = serializer.validated_data["ticker"]
        entry_price = serializer.validated_data["entry_price"]
        setup_type = serializer.validated_data.get("setup_type") or None

        try:
            result = SuggestLevelsService.suggest(
                ticker=ticker,
                entry_price=entry_price,
                setup_type=setup_type,
            )
        except (Stock.DoesNotExist, ValueError) as exc:
            return Response(
                {"error": {"code": "suggest_error", "message": str(exc)}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        response_serializer = SuggestLevelsResponseSerializer(result)
        return Response(response_serializer.data)

    @action(detail=False, methods=["get"], url_path="analytics")
    def analytics(self, request):
        """
        Return portfolio analytics for the authenticated user's closed trades.
        """
        data = PortfolioAnalyticsService.get_analytics(request.user)
        serializer = TradeAnalyticsSerializer(data)
        return Response(serializer.data)
