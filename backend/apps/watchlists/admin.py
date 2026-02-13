from django.contrib import admin

from apps.watchlists.models import PriceAlert, Watchlist, WatchlistItem


class WatchlistItemInline(admin.TabularInline):
    """Inline editor for watchlist items inside the Watchlist admin."""

    model = WatchlistItem
    extra = 0
    raw_id_fields = ("stock",)


@admin.register(Watchlist)
class WatchlistAdmin(admin.ModelAdmin):
    """Admin configuration for Watchlist."""

    list_display = ("user", "name", "created_at", "updated_at")
    list_filter = ("created_at",)
    search_fields = ("user__email", "name")
    ordering = ("user", "name")
    raw_id_fields = ("user",)
    inlines = [WatchlistItemInline]


@admin.register(WatchlistItem)
class WatchlistItemAdmin(admin.ModelAdmin):
    """Admin configuration for WatchlistItem."""

    list_display = (
        "watchlist",
        "stock",
        "alert_price_above",
        "alert_price_below",
        "added_at",
    )
    list_filter = ("added_at",)
    search_fields = (
        "watchlist__name",
        "watchlist__user__email",
        "stock__ticker",
    )
    ordering = ("-added_at",)
    raw_id_fields = ("watchlist", "stock")


@admin.register(PriceAlert)
class PriceAlertAdmin(admin.ModelAdmin):
    """Admin configuration for PriceAlert."""

    list_display = (
        "stock",
        "user",
        "alert_type",
        "threshold_price",
        "triggered_price",
        "is_read",
        "created_at",
    )
    list_filter = ("alert_type", "is_read", "created_at")
    search_fields = ("stock__ticker", "user__email")
    ordering = ("-created_at",)
    raw_id_fields = ("user", "watchlist_item", "stock")
