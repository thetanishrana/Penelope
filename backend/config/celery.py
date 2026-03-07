import os

from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")

app = Celery("penelope")

app.config_from_object("django.conf:settings", namespace="CELERY")

app.autodiscover_tasks()

app.conf.beat_schedule = {
    # Morning open refresh: bars + indicators only (no setup discovery).
    "open-refresh": {
        "task": "apps.market_data.tasks.trigger_open_refresh",
        "schedule": crontab(minute=0, hour=10, day_of_week="1-5"),
    },
    # Post-market pipeline: ingest -> indicators -> discovery + alerts (chained).
    "daily-pipeline": {
        "task": "apps.market_data.tasks.trigger_daily_pipeline",
        "schedule": crontab(minute=30, hour=16, day_of_week="1-5"),
    },
    "generate-briefings": {
        "task": "apps.briefings.tasks.generate_briefings",
        "schedule": crontab(minute=0, hour=6, day_of_week="1-5"),
    },
    "refresh-morning-data": {
        "task": "apps.briefings.tasks.refresh_morning_data",
        "schedule": crontab(minute=35, hour=9, day_of_week="1-5"),
    },
    "refresh-catalysts": {
        "task": "apps.briefings.tasks.refresh_catalysts",
        "schedule": crontab(minute=0, hour=18, day_of_week="0"),  # Sunday 6 PM ET
    },
    "warm-market-indices": {
        "task": "apps.market_data.tasks.warm_market_indices_cache",
        "schedule": crontab(minute="*/4", hour="6-20", day_of_week="1-5"),
    },
    "retrain-ml-model": {
        "task": "apps.setups.tasks.retrain_ml_model",
        "schedule": crontab(minute=0, hour=19, day_of_week="0"),  # Sunday 7 PM ET
    },
}

app.conf.timezone = "America/New_York"
