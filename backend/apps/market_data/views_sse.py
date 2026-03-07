"""
Server-Sent Events stream view.

Streams two event types to authenticated clients:
  - market_indices  — every 30 s from the Redis warm-cache key
  - alert_badge     — pushed immediately via Redis pub/sub on alert creation
  - heartbeat       — comment every 15 s to prevent proxy timeouts

Auth: JWT access token passed as ``?token=`` query param because
      EventSource cannot set custom HTTP headers.

WSGI note: each open connection holds one gunicorn sync worker for up to
MAX_STREAM_DURATION seconds.  For larger scale, switch to gthread workers.
"""

from __future__ import annotations

import json
import logging
import time

from django.http import StreamingHttpResponse
from django.views import View

from common.sse import format_sse_event, heartbeat_comment

logger = logging.getLogger(__name__)

MAX_STREAM_DURATION = 300  # seconds before server closes and client reconnects
MARKET_INDICES_INTERVAL = 30  # seconds between market_indices pushes
HEARTBEAT_INTERVAL = 15  # seconds between SSE heartbeat comments


class SSEStreamView(View):
    """Single SSE endpoint multiplexing market index ticks and alert badges."""

    def get(self, request):
        token_str = request.GET.get("token", "")
        user = self._authenticate_token(token_str)
        if user is None:
            from django.http import HttpResponse
            return HttpResponse("Unauthorized", status=401)

        response = StreamingHttpResponse(
            self._event_stream(user),
            content_type="text/event-stream",
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        response["Connection"] = "keep-alive"
        return response

    # ------------------------------------------------------------------
    # Generator
    # ------------------------------------------------------------------

    def _event_stream(self, user):
        """Yield SSE-formatted strings until MAX_STREAM_DURATION elapses."""
        pubsub = None
        try:
            pubsub = self._get_pubsub()
            if pubsub is not None:
                pubsub.subscribe("sse:alert_badge")

            start = time.time()
            last_indices_push = 0.0
            last_heartbeat = 0.0

            while True:
                now = time.time()

                # Max stream duration — tell the client to reconnect
                if now - start >= MAX_STREAM_DURATION:
                    yield format_sse_event({"reason": "stream_limit"}, event="close")
                    break

                # Market indices push
                if now - last_indices_push >= MARKET_INDICES_INTERVAL:
                    indices_data = self._get_market_indices()
                    if indices_data is not None:
                        yield format_sse_event(indices_data, event="market_indices")
                    last_indices_push = now

                # Heartbeat comment
                if now - last_heartbeat >= HEARTBEAT_INTERVAL:
                    yield heartbeat_comment()
                    last_heartbeat = now

                # Alert badge via pub/sub
                if pubsub is not None:
                    try:
                        msg = pubsub.get_message(ignore_subscribe_messages=True)
                        if msg and msg.get("type") == "message":
                            payload = json.loads(msg["data"])
                            if payload.get("user_id") == user.id:
                                yield format_sse_event(
                                    {"unread_count": payload["unread_count"]},
                                    event="alert_badge",
                                )
                    except Exception:
                        logger.debug("SSE pub/sub read error.", exc_info=True)

                time.sleep(1)

        except GeneratorExit:
            pass
        except Exception:
            logger.exception("SSE stream error for user %s.", user.id)
        finally:
            if pubsub is not None:
                try:
                    pubsub.unsubscribe()
                    pubsub.close()
                except Exception:
                    pass

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _get_market_indices():
        """Fetch market indices data from the Redis warm-cache."""
        try:
            from django.core.cache import cache
            return cache.get("market_indices_data")
        except Exception:
            logger.debug("Failed to read market_indices_data from cache.", exc_info=True)
            return None

    @staticmethod
    def _get_pubsub():
        """Return a redis-py PubSub client connected via REDIS_URL."""
        try:
            import redis as redis_lib
            from django.conf import settings
            client = redis_lib.Redis.from_url(settings.REDIS_URL, decode_responses=True)
            return client.pubsub()
        except Exception:
            logger.warning(
                "SSE: could not obtain Redis pub/sub client — alert_badge events disabled.",
                exc_info=True,
            )
            return None

    @staticmethod
    def _authenticate_token(token_str: str):
        """Validate JWT access token and return the User or None."""
        if not token_str:
            return None
        try:
            from rest_framework_simplejwt.tokens import AccessToken
            from django.contrib.auth import get_user_model

            token = AccessToken(token_str)
            User = get_user_model()
            return User.objects.get(pk=token["user_id"])
        except Exception:
            logger.debug("SSE token validation failed.", exc_info=True)
            return None
