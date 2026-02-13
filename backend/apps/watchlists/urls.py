"""
URL configuration for the watchlists app.

Registers the WatchlistViewSet router.
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.watchlists.views import PriceAlertViewSet, WatchlistViewSet

app_name = "watchlists"

router = DefaultRouter()
router.register("watchlists", WatchlistViewSet, basename="watchlist")
router.register("price-alerts", PriceAlertViewSet, basename="price-alert")

urlpatterns = router.urls
