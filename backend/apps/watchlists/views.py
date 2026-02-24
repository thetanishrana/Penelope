"""
Views for the watchlists app.

Provides a ModelViewSet for Watchlist objects with item management actions.
"""

import logging

from django.db.models import DecimalField, FloatField, Prefetch, Subquery, OuterRef
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.market_data.models import DailyBar
from apps.watchlists.models import PriceAlert, Watchlist, WatchlistItem
from apps.watchlists.serializers import (
    PriceAlertSerializer,
    WatchlistItemCreateSerializer,
    WatchlistItemSerializer,
    WatchlistItemUpdateSerializer,
    WatchlistSerializer,
)
from common.pagination import StandardResultsSetPagination

logger = logging.getLogger(__name__)


class WatchlistViewSet(viewsets.ModelViewSet):
    """
    Full CRUD viewset for Watchlist objects, scoped to the authenticated user.

    list:
        All watchlists for the current user.

    create:
        Create a new watchlist (name required).

    retrieve:
        Watchlist detail with nested items.

    update/partial_update:
        Update watchlist name.

    destroy:
        Delete a watchlist and all its items.
    """

    serializer_class = WatchlistSerializer
    pagination_class = StandardResultsSetPagination

    def get_queryset(self):
        latest_bar = DailyBar.objects.filter(
            stock=OuterRef("stock"),
        ).order_by("-time")

        annotated_items = (
            WatchlistItem.objects.select_related("stock")
            .annotate(
                latest_close=Subquery(
                    latest_bar.values("close")[:1],
                    output_field=DecimalField(),
                ),
                latest_open=Subquery(
                    latest_bar.values("open")[:1],
                    output_field=DecimalField(),
                ),
                latest_high=Subquery(
                    latest_bar.values("high")[:1],
                    output_field=DecimalField(),
                ),
                latest_low=Subquery(
                    latest_bar.values("low")[:1],
                    output_field=DecimalField(),
                ),
                latest_volume=Subquery(latest_bar.values("volume")[:1]),
                prev_close=Subquery(
                    latest_bar.values("close")[1:2],
                    output_field=DecimalField(),
                ),
                latest_bar_date=Subquery(latest_bar.values("time")[:1]),
                latest_rsi_14=Subquery(
                    latest_bar.values("rsi_14")[:1],
                    output_field=FloatField(),
                ),
                latest_ema_50=Subquery(
                    latest_bar.values("ema_50")[:1],
                    output_field=DecimalField(),
                ),
                latest_relative_volume=Subquery(
                    latest_bar.values("relative_volume")[:1],
                    output_field=FloatField(),
                ),
            )
        )

        return Watchlist.objects.filter(user=self.request.user).prefetch_related(
            Prefetch("items", queryset=annotated_items),
        )

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=True, methods=["post"], url_path="add-item")
    def add_item(self, request, pk=None):
        """
        Add a stock to this watchlist.

        Accepts stock_id or stock_ticker, plus optional alert prices.
        """
        watchlist = self.get_object()

        serializer = WatchlistItemCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        stock = serializer.validated_data["stock"]

        # Check for duplicate
        if WatchlistItem.objects.filter(watchlist=watchlist, stock=stock).exists():
            return Response(
                {
                    "error": {
                        "code": "duplicate",
                        "message": f"{stock.ticker} is already in this watchlist.",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Record the stock's latest close as added_price
        latest_bar = (
            DailyBar.objects.filter(stock=stock)
            .order_by("-time")
            .values_list("close", flat=True)
            .first()
        )

        item = WatchlistItem.objects.create(
            watchlist=watchlist,
            stock=stock,
            alert_price_above=serializer.validated_data.get("alert_price_above"),
            alert_price_below=serializer.validated_data.get("alert_price_below"),
            added_price=latest_bar,
        )

        logger.info(
            "Added %s to watchlist '%s' for user %s.",
            stock.ticker,
            watchlist.name,
            request.user.email,
        )

        return Response(
            WatchlistItemSerializer(item).data,
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=["delete"],
        url_path=r"items/(?P<stock_id>[^/.]+)",
    )
    def remove_item(self, request, pk=None, stock_id=None):
        """
        Remove a stock from this watchlist by stock ID.
        """
        watchlist = self.get_object()

        item = get_object_or_404(
            WatchlistItem,
            watchlist=watchlist,
            stock_id=stock_id,
        )

        ticker = item.stock.ticker
        item.delete()

        logger.info(
            "Removed %s from watchlist '%s' for user %s.",
            ticker,
            watchlist.name,
            request.user.email,
        )

        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(
        detail=True,
        methods=["patch"],
        url_path=r"items/(?P<stock_id>[^/.]+)/update",
    )
    def update_item(self, request, pk=None, stock_id=None):
        """
        Update alert prices for a stock in this watchlist.
        """
        watchlist = self.get_object()

        item = get_object_or_404(
            WatchlistItem,
            watchlist=watchlist,
            stock_id=stock_id,
        )

        serializer = WatchlistItemUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if "alert_price_above" in serializer.validated_data:
            item.alert_price_above = serializer.validated_data["alert_price_above"]
        if "alert_price_below" in serializer.validated_data:
            item.alert_price_below = serializer.validated_data["alert_price_below"]

        item.save()

        logger.info(
            "Updated alerts for %s in watchlist '%s' for user %s.",
            item.stock.ticker,
            watchlist.name,
            request.user.email,
        )

        return Response(
            WatchlistItemSerializer(item).data,
            status=status.HTTP_200_OK,
        )


class PriceAlertViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Read-only viewset for triggered price alerts.

    list:
        All price alerts for the authenticated user (newest first).

    retrieve:
        A single price alert.
    """

    serializer_class = PriceAlertSerializer
    pagination_class = StandardResultsSetPagination

    def get_queryset(self):
        qs = PriceAlert.objects.filter(
            user=self.request.user
        ).select_related("stock")
        # Optional filter: unread only
        unread = self.request.query_params.get("unread")
        if unread and unread.lower() in ("true", "1"):
            qs = qs.filter(is_read=False)
        return qs

    @action(detail=False, methods=["post"], url_path="mark-read")
    def mark_read(self, request):
        """Mark all unread alerts as read for the current user."""
        updated = PriceAlert.objects.filter(
            user=request.user, is_read=False
        ).update(is_read=True)

        return Response(
            {"marked_read": updated},
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], url_path="read")
    def mark_single_read(self, request, pk=None):
        """Mark a single alert as read."""
        alert = self.get_object()
        alert.is_read = True
        alert.save(update_fields=["is_read"])
        return Response(
            PriceAlertSerializer(alert).data,
            status=status.HTTP_200_OK,
        )
