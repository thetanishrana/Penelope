from django.contrib import admin

from apps.briefings.models import Catalyst


@admin.register(Catalyst)
class CatalystAdmin(admin.ModelAdmin):
    """Admin configuration for Catalyst."""

    list_display = (
        "stock",
        "catalyst_type",
        "event_date",
        "description_short",
        "created_at",
    )
    list_filter = ("catalyst_type", "event_date")
    search_fields = ("stock__ticker", "description")
    ordering = ("event_date",)
    raw_id_fields = ("stock",)
    date_hierarchy = "event_date"

    @admin.display(description="Description")
    def description_short(self, obj: Catalyst) -> str:
        """Return a truncated description for the list view."""
        if len(obj.description) > 80:
            return obj.description[:77] + "..."
        return obj.description
