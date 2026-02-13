"""
URL configuration for the briefings app.

Registers the BriefingView endpoint.
"""

from django.urls import path

from apps.briefings.views import BriefingView

app_name = "briefings"

urlpatterns = [
    path("briefing/", BriefingView.as_view(), name="briefing"),
]
