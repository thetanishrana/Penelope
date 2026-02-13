import os

from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")

app = Celery("penelope")

app.config_from_object("django.conf:settings", namespace="CELERY")

app.autodiscover_tasks()

app.conf.beat_schedule = {
    "ingest-daily-bars": {
        "task": "apps.market_data.tasks.ingest_daily_bars",
        "schedule": crontab(minute=30, hour=16, day_of_week="1-5"),
    },
    "run-setup-discovery": {
        "task": "apps.setups.tasks.run_setup_discovery",
        "schedule": crontab(minute=0, hour=17, day_of_week="1-5"),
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
    "check-price-alerts": {
        "task": "apps.watchlists.tasks.check_price_alerts",
        "schedule": crontab(minute=35, hour=16, day_of_week="1-5"),  # After bar ingestion
    },
}

app.conf.timezone = "America/New_York"
