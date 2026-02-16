"""
Celery tasks for Penelope morning briefings.

Scheduled tasks:
    - ``generate_briefings``: runs at 6:00 AM ET on weekdays.
      Pre-generates and caches briefings for all eligible users.
    - ``refresh_morning_data``: runs at 9:35 AM ET on weekdays.
      Clears stale caches so that the next request fetches live
      market data.
"""

from __future__ import annotations

import logging

from celery import shared_task
from django.core.cache import caches
from django.utils import timezone

logger = logging.getLogger(__name__)


@shared_task(
    name="apps.briefings.tasks.generate_briefings",
    bind=True,
    max_retries=1,
    default_retry_delay=120,
    acks_late=True,
    ignore_result=True,
)
def generate_briefings(self) -> dict:
    """
    Pre-generate and cache morning briefings for every eligible user.

    An eligible user is one who has completed onboarding **and** has
    at least one active trade plan.  This task is designed to be
    idempotent: running it multiple times on the same morning simply
    overwrites the cached briefing.

    Scheduled for 6:00 AM ET, Monday--Friday.
    """
    from apps.briefings.services.briefing_generator import BriefingGeneratorService
    from apps.trades.models import TradePlan, TradeStatus
    from apps.users.models import User

    # Find users who have completed onboarding and hold active trades.
    active_user_ids = (
        TradePlan.objects.filter(status=TradeStatus.ACTIVE)
        .values_list("user_id", flat=True)
        .distinct()
    )

    users = User.objects.filter(
        pk__in=active_user_ids,
        onboarding_completed=True,
    )

    if not users.exists():
        logger.info("No eligible users for briefing generation.")
        return {"users_processed": 0, "errors": 0}

    generated = 0
    errors = 0
    today = timezone.localdate()

    for user in users:
        try:
            briefing = BriefingGeneratorService.generate_briefing(user)

            # Cache the briefing so that get_cached_briefing() picks it up.
            cache_key = f"briefing:{user.id}:{today.isoformat()}"
            caches["briefings"].set(cache_key, briefing)

            generated += 1
            logger.debug("Cached briefing for user %s.", user.email)
        except Exception:
            errors += 1
            logger.exception(
                "Failed to generate briefing for user %s.", user.email,
            )

    logger.info("Generated briefings for %d users (%d errors).", generated, errors)
    return {"users_processed": generated, "errors": errors}


@shared_task(
    name="apps.briefings.tasks.refresh_morning_data",
    bind=True,
    max_retries=1,
    default_retry_delay=60,
    acks_late=True,
    ignore_result=True,
)
def refresh_morning_data(self) -> dict:
    """
    Clear cached briefings for all users so that the next request
    triggers a fresh generation with live post-open market data.

    Scheduled for 9:35 AM ET, Monday--Friday (five minutes after the
    US market open).
    """
    from apps.trades.models import TradePlan, TradeStatus
    from apps.users.models import User

    today = timezone.localdate()

    # Identify all users who might have a cached briefing.
    active_user_ids = (
        TradePlan.objects.filter(status=TradeStatus.ACTIVE)
        .values_list("user_id", flat=True)
        .distinct()
    )

    users = User.objects.filter(
        pk__in=active_user_ids,
        onboarding_completed=True,
    )

    cleared = 0

    for user in users:
        cache_key = f"briefing:{user.id}:{today.isoformat()}"
        try:
            caches["briefings"].delete(cache_key)
            cleared += 1
        except Exception:
            logger.exception(
                "Failed to clear cached briefing for user %s.", user.email,
            )

    logger.info(
        "Cleared %d cached briefings -- next request will re-generate "
        "with fresh market data.",
        cleared,
    )

    return {"caches_cleared": cleared}


@shared_task(
    name="apps.briefings.tasks.refresh_catalysts",
    bind=True,
    max_retries=2,
    default_retry_delay=300,
    acks_late=True,
    ignore_result=True,
)
def refresh_catalysts(self) -> dict:
    """
    Fetch upcoming earnings dates from Yahoo Finance for all stocks
    with active trade plans and persist them as Catalyst records.

    Scheduled weekly on Sunday evenings to prepare for the trading week.
    """
    from apps.briefings.services.catalyst_tracker import CatalystTrackerService

    try:
        result = CatalystTrackerService.fetch_earnings_dates()
        logger.info(
            "Catalyst refresh complete: fetched=%d, updated=%d, errors=%d.",
            result["fetched"],
            result["updated"],
            result["errors"],
        )
        return result
    except Exception as exc:
        logger.exception("Catalyst refresh failed.")
        raise self.retry(exc=exc)
