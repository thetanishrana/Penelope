from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """
    Custom user model for Penelope.

    Extends Django's AbstractUser to use email as the primary identifier
    and store trading-related preferences such as account size,
    default risk percentage, and preferred sectors.
    """

    email = models.EmailField("email address", unique=True)
    username = models.CharField(max_length=150, blank=True, default="")

    account_size = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=10000,
        help_text="Account size in USD used for position-sizing calculations.",
    )
    default_risk_percent = models.DecimalField(
        max_digits=4,
        decimal_places=2,
        default=1.50,
        help_text="Default percentage of account to risk per trade.",
    )
    preferred_sectors = models.JSONField(
        default=list,
        blank=True,
        help_text="List of sector strings the user is interested in.",
    )
    onboarding_completed = models.BooleanField(
        default=False,
        help_text="Whether the user has finished the onboarding flow.",
    )
    polygon_api_key = models.CharField(
        max_length=255,
        blank=True,
        default="",
        help_text="User's personal Massive (formerly Polygon.io) API key.",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    class Meta:
        verbose_name = "user"
        verbose_name_plural = "users"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.email
