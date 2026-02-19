from rest_framework.routers import DefaultRouter

from apps.backtests.views import BacktestRunViewSet

app_name = "backtests"

router = DefaultRouter()
router.register("backtests", BacktestRunViewSet, basename="backtest")

urlpatterns = router.urls
