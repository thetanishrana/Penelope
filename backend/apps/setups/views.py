"""
Views for the setups app.

Provides a read-only viewset for trading setups with filtering, chart-data
annotation, and sector-level aggregation.
"""

import logging
from datetime import date, timedelta

from django.db.models import Count, F
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.market_data.models import DailyBar
from apps.market_data.serializers import DailyBarChartSerializer
from apps.setups.models import Setup
from apps.setups.serializers import (
    SectorSummarySerializer,
    SetupDetailSerializer,
    SetupListSerializer,
)
from common.pagination import StandardResultsSetPagination

logger = logging.getLogger(__name__)


class SetupViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Read-only viewset for detected trading setups.

    list:
        Paginated setups, filterable by scan_date (default today),
        setup_type (multi-value), sector, min_confidence, price range,
        and market_cap range.

    retrieve:
        Full setup detail by id.
    """

    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    ordering_fields = ["composite_score", "confidence_score", "risk_reward_ratio", "rank"]
    ordering = ["-composite_score"]

    def get_serializer_class(self):
        if self.action == "retrieve":
            return SetupDetailSerializer
        return SetupListSerializer

    def get_queryset(self):
        queryset = Setup.objects.select_related("stock").all()

        # --- Default scan_date to today ---
        scan_date = self.request.query_params.get("scan_date")
        if scan_date:
            try:
                queryset = queryset.filter(scan_date=date.fromisoformat(scan_date))
            except ValueError:
                pass  # Invalid date ignored; returns unfiltered by date
        elif self.action == "list":
            today = date.today()
            if Setup.objects.filter(scan_date=today).exists():
                queryset = queryset.filter(scan_date=today)
            else:
                latest = Setup.objects.order_by("-scan_date").values_list("scan_date", flat=True).first()
                if latest:
                    queryset = queryset.filter(scan_date=latest)
                else:
                    queryset = queryset.none()

        # --- Multi-value setup_type filter (e.g. ?setup_type=BREAKOUT,PULLBACK_MA) ---
        setup_types = self.request.query_params.get("setup_type")
        if setup_types:
            type_list = [t.strip() for t in setup_types.split(",") if t.strip()]
            queryset = queryset.filter(setup_type__in=type_list)

        # --- Sector filter (via stock__sector) ---
        sector = self.request.query_params.get("sector")
        if sector:
            queryset = queryset.filter(stock__sector__iexact=sector)

        # --- Minimum confidence ---
        min_confidence = self.request.query_params.get("min_confidence")
        if min_confidence:
            try:
                queryset = queryset.filter(confidence_score__gte=float(min_confidence))
            except (ValueError, TypeError):
                pass

        # --- Price range (suggested_entry) ---
        entry_gte = self.request.query_params.get("suggested_entry__gte")
        entry_lte = self.request.query_params.get("suggested_entry__lte")
        if entry_gte:
            try:
                queryset = queryset.filter(suggested_entry__gte=float(entry_gte))
            except (ValueError, TypeError):
                pass
        if entry_lte:
            try:
                queryset = queryset.filter(suggested_entry__lte=float(entry_lte))
            except (ValueError, TypeError):
                pass

        # --- Market cap range ---
        market_cap_gte = self.request.query_params.get("market_cap__gte")
        market_cap_lte = self.request.query_params.get("market_cap__lte")
        if market_cap_gte:
            try:
                queryset = queryset.filter(stock__market_cap__gte=int(market_cap_gte))
            except (ValueError, TypeError):
                pass
        if market_cap_lte:
            try:
                queryset = queryset.filter(stock__market_cap__lte=int(market_cap_lte))
            except (ValueError, TypeError):
                pass

        return queryset

    @action(detail=True, methods=["get"], url_path="chart-data")
    def chart_data(self, request, pk=None):
        """
        Return the stock's daily bars for the last 90 days plus the
        setup's annotation data (entry, stop, target) for chart overlay.
        """
        setup = self.get_object()

        end_date = date.today()
        start_date = end_date - timedelta(days=90)

        bars = DailyBar.objects.filter(
            stock=setup.stock,
            time__gte=start_date,
            time__lte=end_date,
        ).order_by("time")

        bar_serializer = DailyBarChartSerializer(bars, many=True)

        return Response(
            {
                "bars": bar_serializer.data,
                "annotations": {
                    "entry": str(setup.suggested_entry),
                    "stop": str(setup.suggested_stop),
                    "target": str(setup.suggested_target),
                    "setup_type": setup.setup_type,
                    "scan_date": str(setup.scan_date),
                },
            }
        )

    @action(detail=False, methods=["get"], url_path="sector-summary")
    def sector_summary(self, request):
        """
        Return the count of setups grouped by stock sector for a given
        scan_date (defaults to today).
        """
        scan_date_str = request.query_params.get("scan_date")
        try:
            target_date = (
                date.fromisoformat(scan_date_str) if scan_date_str else date.today()
            )
        except ValueError:
            return Response(
                {"error": {"code": "invalid_date", "message": "Date must be YYYY-MM-DD format."}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Fall back to the most recent scan_date if target has no setups
        if not scan_date_str and not Setup.objects.filter(scan_date=target_date).exists():
            latest = Setup.objects.order_by("-scan_date").values_list("scan_date", flat=True).first()
            if latest:
                target_date = latest

        summary = (
            Setup.objects.filter(scan_date=target_date)
            .values(sector=F("stock__sector"))
            .annotate(count=Count("id"))
            .order_by("-count")
        )

        serializer = SectorSummarySerializer(summary, many=True)
        return Response(serializer.data)
