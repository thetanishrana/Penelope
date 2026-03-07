"""
Celery tasks for watchlist price-alert checking.

Runs on a schedule to compare the latest closing prices against each
user's watchlist alert thresholds and creates notification records for
any triggered alerts.
"""

from __future__ import annotations

import logging
from datetime import date
from typing import Optional

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(
    name="apps.watchlists.tasks.check_price_alerts",
    bind=True,
    max_retries=2,
    default_retry_delay=60,
    acks_late=True,
    ignore_result=True,
)
def check_price_alerts(self, target_date_str: Optional[str] = None) -> dict:
    """
    Check all watchlist items with alert thresholds against the latest
    closing price and create :class:`PriceAlert` records for any that
    have triggered.

    Parameters
    ----------
    target_date_str : str, optional
        ISO-formatted date (``YYYY-MM-DD``).  Defaults to today.
    """
    from datetime import datetime

    from django.db.models import OuterRef, Subquery, Q

    from apps.market_data.models import DailyBar
    from apps.watchlists.models import PriceAlert, WatchlistItem

    if target_date_str:
        try:
            target_date = datetime.strptime(target_date_str, "%Y-%m-%d").date()
        except ValueError:
            logger.error("Invalid date '%s', using today.", target_date_str)
            target_date = date.today()
    else:
        target_date = date.today()

    # Items that have at least one alert threshold set.
    items = WatchlistItem.objects.filter(
        Q(alert_price_above__isnull=False) | Q(alert_price_below__isnull=False)
    ).select_related("stock", "watchlist", "watchlist__user")

    if not items.exists():
        logger.info("No watchlist items with alert thresholds.")
        return {"checked": 0, "triggered": 0}

    # Annotate each item with its stock's latest close price.
    latest_close_sq = (
        DailyBar.objects.filter(stock=OuterRef("stock"), time__lte=target_date)
        .order_by("-time")
        .values("close")[:1]
    )
    items = items.annotate(latest_close=Subquery(latest_close_sq))

    checked = 0
    triggered = 0
    alerts_to_create: list[PriceAlert] = []

    for item in items:
        if item.latest_close is None:
            continue

        checked += 1
        price = float(item.latest_close)

        # Check above threshold.
        if item.alert_price_above is not None and price >= float(item.alert_price_above):
            alerts_to_create.append(
                PriceAlert(
                    user=item.watchlist.user,
                    watchlist_item=item,
                    stock=item.stock,
                    alert_type="ABOVE",
                    threshold_price=item.alert_price_above,
                    triggered_price=item.latest_close,
                )
            )
            triggered += 1

        # Check below threshold.
        if item.alert_price_below is not None and price <= float(item.alert_price_below):
            alerts_to_create.append(
                PriceAlert(
                    user=item.watchlist.user,
                    watchlist_item=item,
                    stock=item.stock,
                    alert_type="BELOW",
                    threshold_price=item.alert_price_below,
                    triggered_price=item.latest_close,
                )
            )
            triggered += 1

    if alerts_to_create:
        PriceAlert.objects.bulk_create(alerts_to_create, ignore_conflicts=True)
        _publish_alert_events(alerts_to_create)

    logger.info(
        "Price alert check complete: checked=%d, triggered=%d.",
        checked,
        triggered,
    )

    return {"checked": checked, "triggered": triggered, "date": str(target_date)}


def _publish_alert_events(new_alerts: list) -> None:
    """
    Publish alert badge counts to the SSE Redis pub/sub channel.
    One message per affected user, containing the total unread count.
    Errors are swallowed so they never abort the alert task.
    """
    try:
        import json
        import redis as redis_lib
        from django.conf import settings
        from apps.watchlists.models import PriceAlert

        user_ids = {alert.user_id for alert in new_alerts}
        client = redis_lib.Redis.from_url(settings.REDIS_URL, decode_responses=True)

        for uid in user_ids:
            unread_count = PriceAlert.objects.filter(
                user_id=uid, is_read=False
            ).count()
            payload = json.dumps({"user_id": uid, "unread_count": unread_count})
            client.publish("sse:alert_badge", payload)
            logger.debug(
                "Published SSE alert_badge for user %s: unread=%d.", uid, unread_count
            )
    except Exception:
        logger.debug("Failed to publish SSE alert badge events.", exc_info=True)
