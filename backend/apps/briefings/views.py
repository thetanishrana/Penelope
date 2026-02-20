"""
Views for the briefings app.

Provides the morning briefing endpoint that delegates to
BriefingGeneratorService for all briefing logic.
"""

import logging

from rest_framework.response import Response
from rest_framework.views import APIView

from apps.briefings.serializers import BriefingSerializer
from apps.briefings.services.briefing_generator import BriefingGeneratorService

logger = logging.getLogger(__name__)


class BriefingView(APIView):
    """
    Morning briefing endpoint.

    GET: Returns a cached or freshly-generated briefing for the
    authenticated user, including market overview, portfolio status,
    action items, top setups, watchlist alerts, and upcoming catalysts.
    """

    def get(self, request):
        briefing = BriefingGeneratorService.get_cached_briefing(request.user)
        serializer = BriefingSerializer(data=briefing)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data)
