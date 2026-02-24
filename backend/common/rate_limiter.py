"""
Redis-based sliding-window rate limiter.

Used by the Polygon provider to respect the free-tier limit of
5 API calls per 60-second window, keyed per API key.
"""

from __future__ import annotations

import hashlib
import logging
import time

from django.core.cache import cache

logger = logging.getLogger(__name__)

# Default Polygon free-tier limits.
DEFAULT_MAX_CALLS = 5
DEFAULT_WINDOW_SECONDS = 60


class RateLimiter:
    """
    Sliding-window rate limiter backed by Redis.

    Uses a sorted set per API key where each member is a timestamp of
    a previous call.  Before allowing a new call the set is trimmed to
    the current window and the cardinality is checked.
    """

    def __init__(
        self,
        max_calls: int = DEFAULT_MAX_CALLS,
        window_seconds: int = DEFAULT_WINDOW_SECONDS,
    ):
        self.max_calls = max_calls
        self.window_seconds = window_seconds

    def _cache_key(self, api_key: str) -> str:
        key_hash = hashlib.sha256(api_key.encode()).hexdigest()[:16]
        return f"rate_limit:polygon:{key_hash}"

    def acquire(self, api_key: str) -> bool:
        """
        Non-blocking check.  Returns True if a slot is available and
        records the call; False otherwise.
        """
        redis_client = self._get_redis()
        if redis_client is None:
            # No Redis — fall back to allowing the call (best effort).
            return True

        key = self._cache_key(api_key)
        now = time.time()
        window_start = now - self.window_seconds

        pipe = redis_client.pipeline()
        pipe.zremrangebyscore(key, 0, window_start)
        pipe.zcard(key)
        results = pipe.execute()
        current_count = results[1]

        if current_count >= self.max_calls:
            return False

        redis_client.zadd(key, {str(now): now})
        redis_client.expire(key, self.window_seconds + 10)
        return True

    def wait_and_acquire(self, api_key: str, timeout: float = 120.0) -> bool:
        """
        Blocking variant — sleeps until a slot opens or *timeout* expires.
        Returns True if acquired, False on timeout.
        """
        deadline = time.time() + timeout
        while time.time() < deadline:
            if self.acquire(api_key):
                return True
            # Sleep a fraction of the window then retry.
            time.sleep(min(2.0, deadline - time.time()))
        logger.warning("Rate limiter timed out after %.0fs for key.", timeout)
        return False

    @staticmethod
    def _get_redis():
        """Return the raw Redis client from Django's default cache, or None."""
        try:
            # Django 4.2+ RedisCache exposes ._cache (redis-py client).
            backend = cache
            if hasattr(backend, "_cache"):
                return backend._cache.get_client()
            # django-redis compatibility.
            if hasattr(backend, "client"):
                return backend.client.get_client()
        except Exception:
            logger.debug("Could not obtain raw Redis client for rate limiter.")
        return None
