"""
Views for the market_data app.

Provides read-only endpoints for stocks and daily bars, a real-time market
indices endpoint backed by yfinance, and a public health-check endpoint.
"""

import logging
from datetime import date, timedelta
from decimal import Decimal

from django.core.cache import cache
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.briefings.models import Catalyst
from apps.briefings.serializers import CatalystSerializer
from apps.market_data.models import DailyBar, Stock
from apps.market_data.serializers import (
    DailyBarSerializer,
    MarketIndexSerializer,
    StockListSerializer,
    StockSerializer,
)
from common.pagination import StandardResultsSetPagination

logger = logging.getLogger(__name__)


class StockViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Read-only viewset for Stock objects.

    list:
        Paginated list of stocks. Searchable by ticker and name.
        Filterable by sector, exchange, and is_active.

    retrieve:
        Retrieve a single stock by its ticker symbol.
    """

    queryset = Stock.objects.all()
    lookup_field = "ticker"
    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = {
        "sector": ["exact"],
        "exchange": ["exact"],
        "is_active": ["exact"],
        "is_sp500": ["exact"],
    }
    search_fields = ["ticker", "name"]
    ordering_fields = ["ticker", "name", "market_cap", "sector"]
    ordering = ["ticker"]

    def get_serializer_class(self):
        if self.action == "list":
            return StockListSerializer
        return StockSerializer

    @action(detail=True, methods=["get"], url_path="bars")
    def bars(self, request, ticker=None):
        """
        Return daily bars for a stock, filterable by date range.

        Query Parameters:
            start_date (YYYY-MM-DD): Start of date range. Default: 90 days ago.
            end_date (YYYY-MM-DD): End of date range. Default: today.
        """
        stock = self.get_object()

        end_date_str = request.query_params.get("end_date")
        start_date_str = request.query_params.get("start_date")

        try:
            end_date = (
                date.fromisoformat(end_date_str) if end_date_str else date.today()
            )
            start_date = (
                date.fromisoformat(start_date_str)
                if start_date_str
                else end_date - timedelta(days=90)
            )
        except ValueError:
            return Response(
                {"error": {"code": "invalid_date", "message": "Date must be YYYY-MM-DD format."}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        bars = (
            DailyBar.objects.filter(
                stock=stock,
                time__gte=start_date,
                time__lte=end_date,
            )
            .select_related("stock")
            .order_by("time")
        )

        serializer = DailyBarSerializer(bars, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=["get"], url_path="catalysts")
    def catalysts(self, request, ticker=None):
        """
        Return upcoming catalysts for a stock (next 30 days).
        """
        stock = self.get_object()
        today = date.today()
        end_date = today + timedelta(days=30)

        catalysts = Catalyst.objects.filter(
            stock=stock,
            event_date__gte=today,
            event_date__lte=end_date,
        ).order_by("event_date")

        serializer = CatalystSerializer(catalysts, many=True)
        return Response(serializer.data)


class MarketIndicesView(APIView):
    """
    Fetch current market index data for S&P 500, NASDAQ, and VIX.

    Responses are cached in Redis for 5 minutes.  When yfinance is
    unavailable, falls back to the last successful fetch (stale cache
    with 24-hour TTL) so the frontend always shows closing data.
    """

    CACHE_KEY = "market_indices_data"
    CACHE_TIMEOUT = 300  # 5 minutes

    STALE_CACHE_KEY = "market_indices_stale"
    STALE_CACHE_TIMEOUT = 86400  # 24 hours

    INDEX_TICKERS = {
        "^GSPC": "S&P 500",
        "^IXIC": "NASDAQ Composite",
        "^VIX": "VIX",
    }

    def get(self, request):
        cached = cache.get(self.CACHE_KEY)
        if cached is not None:
            return Response(cached)

        try:
            import yfinance as yf

            indices_data = []
            for symbol, name in self.INDEX_TICKERS.items():
                ticker = yf.Ticker(symbol)
                hist = ticker.history(period="2d", timeout=10)

                if hist is None or hist.empty or len(hist) < 1:
                    indices_data.append({
                        "symbol": symbol,
                        "name": name,
                        "price": Decimal("0"),
                        "change": Decimal("0"),
                        "change_percent": Decimal("0"),
                    })
                    continue

                current_price = Decimal(str(float(hist["Close"].iloc[-1])))

                if len(hist) >= 2:
                    previous_close = Decimal(str(float(hist["Close"].iloc[-2])))
                    change = current_price - previous_close
                    change_percent = (
                        (change / previous_close * Decimal("100")).quantize(Decimal("0.01"))
                        if previous_close
                        else Decimal("0")
                    )
                else:
                    change = Decimal("0")
                    change_percent = Decimal("0")

                indices_data.append({
                    "symbol": symbol,
                    "name": name,
                    "price": current_price.quantize(Decimal("0.01")),
                    "change": change.quantize(Decimal("0.01")),
                    "change_percent": change_percent,
                })

            serializer = MarketIndexSerializer(indices_data, many=True)
            response_data = serializer.data

            cache.set(self.CACHE_KEY, response_data, self.CACHE_TIMEOUT)
            cache.set(self.STALE_CACHE_KEY, response_data, self.STALE_CACHE_TIMEOUT)

            return Response(response_data)

        except Exception:
            logger.exception("Failed to fetch live market index data, trying stale cache.")

            stale = cache.get(self.STALE_CACHE_KEY)
            if stale is not None:
                return Response(stale)

            return Response(
                {"error": {"code": "external_api_error", "message": "Failed to fetch market index data."}},
                status=status.HTTP_502_BAD_GATEWAY,
            )


class HealthCheckView(APIView):
    """
    Public health-check endpoint.

    Checks database and Redis connectivity and returns a JSON payload
    with the status of each dependency.
    No authentication required.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        checks = {}
        overall_healthy = True

        # Database check
        try:
            from django.db import connection

            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
            checks["database"] = "ok"
        except Exception as e:
            checks["database"] = f"error: {e}"
            overall_healthy = False

        # Redis check
        try:
            cache.set("_health_check", "1", timeout=5)
            cache.get("_health_check")
            checks["redis"] = "ok"
        except Exception as e:
            checks["redis"] = f"error: {e}"
            overall_healthy = False

        return Response(
            {
                "status": "ok" if overall_healthy else "degraded",
                "timestamp": timezone.now().isoformat(),
                "checks": checks,
            },
            status=status.HTTP_200_OK if overall_healthy else status.HTTP_503_SERVICE_UNAVAILABLE,
        )
