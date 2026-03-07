"""
URL configuration for the market_data app.

Registers the StockViewSet router and standalone views for market indices
and health check.
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.market_data.views import HealthCheckView, MarketIndicesView, StockViewSet
from apps.market_data.views_sse import SSEStreamView

app_name = "market_data"

router = DefaultRouter()
router.register("stocks", StockViewSet, basename="stock")

urlpatterns = [
    path("", include(router.urls)),
    path("market-data/indices/", MarketIndicesView.as_view(), name="market-indices"),
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("sse/stream/", SSEStreamView.as_view(), name="sse-stream"),
]
