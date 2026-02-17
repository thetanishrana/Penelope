from django.contrib import admin

from apps.market_data.models import DailyBar, PipelineRun, Stock


@admin.register(Stock)
class StockAdmin(admin.ModelAdmin):
    """Admin configuration for Stock."""

    list_display = (
        "ticker",
        "name",
        "exchange",
        "sector",
        "market_cap",
        "is_active",
        "is_sp500",
        "updated_at",
    )
    list_filter = ("exchange", "sector", "is_active", "is_sp500")
    search_fields = ("ticker", "name", "sector", "industry")
    ordering = ("ticker",)


@admin.register(DailyBar)
class DailyBarAdmin(admin.ModelAdmin):
    """Admin configuration for DailyBar."""

    list_display = (
        "stock",
        "time",
        "open",
        "high",
        "low",
        "close",
        "volume",
        "rsi_14",
        "relative_volume",
    )
    list_filter = ("time",)
    search_fields = ("stock__ticker",)
    ordering = ("-time",)
    raw_id_fields = ("stock",)
    date_hierarchy = "time"


@admin.register(PipelineRun)
class PipelineRunAdmin(admin.ModelAdmin):
    """Admin configuration for PipelineRun."""

    list_display = (
        "run_type",
        "refresh_type",
        "status",
        "tickers_processed",
        "tickers_expected",
        "api_calls_used",
        "duration_seconds",
        "started_at",
        "completed_at",
    )
    list_filter = ("run_type", "refresh_type", "status")
    ordering = ("-started_at",)
