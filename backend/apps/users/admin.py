from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from apps.users.models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    """Admin configuration for the custom User model."""

    list_display = (
        "email",
        "username",
        "account_size",
        "default_risk_percent",
        "onboarding_completed",
        "is_active",
        "date_joined",
    )
    list_filter = (
        "is_active",
        "is_staff",
        "onboarding_completed",
    )
    search_fields = ("email", "username", "first_name", "last_name")
    ordering = ("-date_joined",)

    fieldsets = BaseUserAdmin.fieldsets + (
        (
            "Trading Preferences",
            {
                "fields": (
                    "account_size",
                    "default_risk_percent",
                    "preferred_sectors",
                    "onboarding_completed",
                ),
            },
        ),
    )

    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        (
            "Trading Preferences",
            {
                "fields": (
                    "email",
                    "account_size",
                    "default_risk_percent",
                ),
            },
        ),
    )
