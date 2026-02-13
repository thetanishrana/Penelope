"""
URL configuration for the setups app.

Registers the SetupViewSet router.
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.setups.views import SetupViewSet

app_name = "setups"

router = DefaultRouter()
router.register("setups", SetupViewSet, basename="setup")

urlpatterns = router.urls
