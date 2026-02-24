"""
Django management command: fetch_grouped_daily

Fetches all US stock bars for a single date via the Massive.com grouped
daily endpoint, filters to S&P 500 constituents, and upserts DailyBar rows.
"""

from __future__ import annotations

from datetime import datetime

from django.core.management.base import BaseCommand

from apps.market_data.services.grouped_ingestion import PolygonGroupedDailyService


class Command(BaseCommand):
    help = "Fetch grouped daily bars from Massive.com for S&P 500 stocks."

    def add_arguments(self, parser):
        parser.add_argument(
            "--date",
            type=str,
            default=None,
            help="Target date in YYYY-MM-DD format. Defaults to today.",
        )
        parser.add_argument(
            "--refresh-type",
            type=str,
            choices=["OPEN", "CLOSE"],
            default="CLOSE",
            help="Refresh type for audit logging (default: CLOSE).",
        )

    def handle(self, *args, **options):
        target_date = None
        if options["date"]:
            target_date = datetime.strptime(options["date"], "%Y-%m-%d").date()

        refresh_type = options["refresh_type"]

        service = PolygonGroupedDailyService()
        result = service.ingest(target_date=target_date, refresh_type=refresh_type)

        self.stdout.write(
            self.style.SUCCESS(
                f"Grouped daily fetch complete: "
                f"{result['tickers_processed']} tickers, "
                f"{result['api_calls_used']} API call(s), "
                f"status={result['status']}."
            )
        )
