from django.contrib import admin

from apps.setups.models import Setup


@admin.register(Setup)
class SetupAdmin(admin.ModelAdmin):
    """Admin configuration for Setup."""

    list_display = (
        "stock",
        "scan_date",
        "setup_type",
        "composite_score",
        "confidence_score",
        "risk_reward_ratio",
        "rank",
        "created_at",
    )
    list_filter = ("setup_type", "scan_date")
    search_fields = ("stock__ticker", "stock__name", "explanation")
    ordering = ("-scan_date", "-composite_score")
    raw_id_fields = ("stock",)
    date_hierarchy = "scan_date"
