"""
URL configuration for the trades app.

Registers the TradePlanViewSet router.
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.trades.views import TradePlanViewSet

app_name = "trades"

router = DefaultRouter()
router.register("trade-plans", TradePlanViewSet, basename="tradeplan")

urlpatterns = router.urls
