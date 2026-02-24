from django.contrib import admin

from apps.backtests.models import BacktestRun, BacktestTrade


@admin.register(BacktestRun)
class BacktestRunAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "status",
        "setup_types",
        "start_date",
        "end_date",
        "total_trades",
        "win_rate",
        "created_at",
    )
    list_filter = ("status", "created_at")
    search_fields = ("user__email",)
    ordering = ("-created_at",)
    raw_id_fields = ("user",)
    date_hierarchy = "created_at"


@admin.register(BacktestTrade)
class BacktestTradeAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "run",
        "stock",
        "setup_type",
        "entry_date",
        "exit_date",
        "exit_reason",
        "pnl",
        "r_multiple",
    )
    list_filter = ("setup_type", "exit_reason")
    search_fields = ("stock__ticker",)
    raw_id_fields = ("run", "stock")
