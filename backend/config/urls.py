from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

api_v1_patterns = [
    path("", include("apps.users.urls", namespace="users")),
    path("", include("apps.market_data.urls", namespace="market_data")),
    path("", include("apps.setups.urls", namespace="setups")),
    path("", include("apps.trades.urls", namespace="trades")),
    path("", include("apps.briefings.urls", namespace="briefings")),
    path("", include("apps.watchlists.urls", namespace="watchlists")),
    path("", include("apps.backtests.urls", namespace="backtests")),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include((api_v1_patterns, "api-v1"))),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
]
