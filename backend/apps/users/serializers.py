"""
Serializers for the users app.

Provides serializers for user profile read/update, registration, login,
and Google OAuth login.
"""

import logging

import requests as http_requests
from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from rest_framework import serializers

from apps.users.models import User

logger = logging.getLogger(__name__)


class UserSerializer(serializers.ModelSerializer):
    """Read-only representation of a user profile."""

    has_polygon_key = serializers.SerializerMethodField()
    polygon_key_hint = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "account_size",
            "default_risk_percent",
            "preferred_sectors",
            "onboarding_completed",
            "has_polygon_key",
            "polygon_key_hint",
            "created_at",
        ]
        read_only_fields = fields

    def get_has_polygon_key(self, obj) -> bool:
        return bool(obj.polygon_api_key)

    def get_polygon_key_hint(self, obj) -> str:
        key = obj.polygon_api_key
        if key and len(key) >= 4:
            return "••••••••" + key[-4:]
        return ""


class UserUpdateSerializer(serializers.ModelSerializer):
    """Serializer for updating user profile / trading preferences."""

    polygon_api_key = serializers.CharField(
        write_only=True, required=False, allow_blank=True,
    )

    class Meta:
        model = User
        fields = [
            "account_size",
            "default_risk_percent",
            "preferred_sectors",
            "onboarding_completed",
            "polygon_api_key",
        ]

    def validate_polygon_api_key(self, value):
        if not value:
            return value
        try:
            resp = http_requests.get(
                "https://api.polygon.io/v1/marketstatus/now",
                headers={"Authorization": f"Bearer {value}"},
                timeout=10,
            )
            if resp.status_code == 401 or resp.status_code == 403:
                raise serializers.ValidationError(
                    "Invalid API key. Please check your key and try again."
                )
            resp.raise_for_status()
        except http_requests.ConnectionError:
            raise serializers.ValidationError(
                "Could not reach Polygon.io. Please check your connection."
            )
        except http_requests.Timeout:
            raise serializers.ValidationError(
                "Could not reach Polygon.io. Please check your connection."
            )
        except serializers.ValidationError:
            raise
        except http_requests.RequestException:
            raise serializers.ValidationError(
                "Could not reach Polygon.io. Please check your connection."
            )
        return value

    def validate_default_risk_percent(self, value):
        if value <= 0 or value > 20:
            raise serializers.ValidationError(
                "Risk percent must be between 0 and 20."
            )
        return value

    def validate_account_size(self, value):
        if value <= 0:
            raise serializers.ValidationError(
                "Account size must be a positive number."
            )
        return value


class RegisterSerializer(serializers.Serializer):
    """
    Serializer for user registration.

    Validates that passwords match and meet Django's password requirements.
    Creates a new user with email as the primary identifier.
    """

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    password_confirm = serializers.CharField(write_only=True, min_length=8)

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "A user with this email already exists."
            )
        return value.lower()

    def validate(self, attrs):
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError(
                {"password_confirm": "Passwords do not match."}
            )

        # Run Django's built-in password validators
        validate_password(attrs["password"])

        return attrs

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data["email"],
            email=validated_data["email"],
            password=validated_data["password"],
        )
        return user


class LoginSerializer(serializers.Serializer):
    """
    Serializer for user login.

    Authenticates the user with email and password.
    """

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        email = attrs.get("email", "").lower()
        password = attrs.get("password")

        user = authenticate(
            request=self.context.get("request"),
            username=email,
            password=password,
        )

        if user is None:
            raise serializers.ValidationError(
                "Invalid email or password."
            )

        if not user.is_active:
            raise serializers.ValidationError(
                "This account has been disabled."
            )

        attrs["user"] = user
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value):
        validate_password(value, user=self.context["request"].user)
        return value

    def save(self):
        user = self.context["request"].user
        user.set_password(self.validated_data["new_password"])
        user.save(update_fields=["password"])
        return user


class GoogleLoginSerializer(serializers.Serializer):
    """
    Serializer for Google OAuth ID-token login.

    Verifies the Google-signed ID token, then finds or creates a local user.
    """

    credential = serializers.CharField(write_only=True)

    def validate_credential(self, value):
        client_id = settings.GOOGLE_CLIENT_ID
        if not client_id:
            raise serializers.ValidationError(
                "Google login is not configured on this server."
            )

        try:
            idinfo = google_id_token.verify_oauth2_token(
                value,
                google_requests.Request(),
                client_id,
            )
        except ValueError as exc:
            logger.warning("Google OAuth token verification failed: %s", exc)
            raise serializers.ValidationError(
                "Invalid Google credential."
            )

        if idinfo.get("iss") not in (
            "accounts.google.com",
            "https://accounts.google.com",
        ):
            raise serializers.ValidationError(
                "Invalid token issuer."
            )

        if not idinfo.get("email_verified"):
            raise serializers.ValidationError(
                "Google email is not verified."
            )

        return idinfo

    def validate(self, attrs):
        idinfo = attrs["credential"]
        email = idinfo["email"].lower()

        user = User.objects.filter(email__iexact=email).first()

        if user is None:
            user = User.objects.create_user(
                username=email,
                email=email,
            )
            user.set_unusable_password()
            user.save(update_fields=["password"])
            logger.info("Created new user via Google sign-in: %s", email)

        if not user.is_active:
            raise serializers.ValidationError(
                "This account has been disabled."
            )

        attrs["user"] = user
        return attrs
