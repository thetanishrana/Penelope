"""
Django management command: compute_indicators

Standalone command to compute technical indicators for all active stocks
(or S&P 500 only). Useful for running after a grouped daily fetch.
"""

from __future__ import annotations

from django.core.management.base import BaseCommand

from apps.market_data.models import Stock
from apps.market_data.services.indicators import IndicatorService


class Command(BaseCommand):
    help = "Compute technical indicators for active stocks."

    def add_arguments(self, parser):
        parser.add_argument(
            "--sp500-only",
            action="store_true",
            default=False,
            help="Only compute indicators for S&P 500 constituents.",
        )
        parser.add_argument(
            "--limit",
            type=int,
            default=None,
            help="Limit the number of stocks to process.",
        )

    def handle(self, *args, **options):
        qs = Stock.objects.filter(is_active=True)
        if options["sp500_only"]:
            qs = qs.filter(is_sp500=True)

        stock_ids = list(qs.values_list("id", flat=True).order_by("id"))

        if options["limit"]:
            stock_ids = stock_ids[: options["limit"]]

        if not stock_ids:
            self.stdout.write(self.style.WARNING("No stocks found matching criteria."))
            return

        self.stdout.write(f"Computing indicators for {len(stock_ids)} stocks...")

        service = IndicatorService()
        result = service.compute_indicators_batch(stock_ids)

        self.stdout.write(
            self.style.SUCCESS(
                f"Indicator computation complete: "
                f"processed={result['processed']}, errors={result['errors']}."
            )
        )
