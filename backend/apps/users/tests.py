"""
Tests for the users app.

Covers registration, login, JWT lifecycle, and the /me profile endpoint.
"""

from datetime import timedelta
from decimal import Decimal

import pytest
from rest_framework import status as http_status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.market_data.factories import UserFactory
from apps.users.models import User


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def user(db):
    return UserFactory(email="alice@penelope.test")


@pytest.fixture
def auth_client(api_client, user):
    """An APIClient already authenticated with *user*."""
    refresh = RefreshToken.for_user(user)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
    return api_client


# ---------------------------------------------------------------------------
# Registration
# ---------------------------------------------------------------------------


class TestRegistration:
    """Tests for user registration via the /auth/register/ endpoint."""

    REGISTER_URL = "/api/v1/auth/register/"

    @pytest.mark.django_db
    def test_valid_registration_creates_user(self, api_client):
        """POST valid data creates a user and returns tokens."""
        response = api_client.post(
            self.REGISTER_URL,
            {
                "email": "newuser@penelope.test",
                "password": "StrongPass123!",
                "password_confirm": "StrongPass123!",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_201_CREATED
        assert "tokens" in response.data
        assert "access" in response.data["tokens"]
        assert "refresh" in response.data["tokens"]
        assert response.data["user"]["email"] == "newuser@penelope.test"
        assert User.objects.filter(email="newuser@penelope.test").exists()

    @pytest.mark.django_db
    def test_duplicate_email_fails(self, api_client, user):
        """Registration with an existing email returns 400."""
        response = api_client.post(
            self.REGISTER_URL,
            {
                "email": user.email,
                "password": "StrongPass123!",
                "password_confirm": "StrongPass123!",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_password_mismatch_fails(self, api_client):
        """Mismatched passwords return 400."""
        response = api_client.post(
            self.REGISTER_URL,
            {
                "email": "mismatch@penelope.test",
                "password": "StrongPass123!",
                "password_confirm": "DifferentPass456!",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_create_user_via_factory(self):
        """Sanity check: UserFactory creates a valid User."""
        u = UserFactory()
        assert u.pk is not None
        assert u.email
        assert u.check_password("TestPass123!")
        assert u.onboarding_completed is True

    @pytest.mark.django_db
    def test_user_str_is_email(self, user):
        assert str(user) == "alice@penelope.test"

    @pytest.mark.django_db
    def test_user_default_values(self):
        u = UserFactory()
        assert u.account_size == Decimal("10000.00")
        assert u.default_risk_percent == Decimal("1.50")
        assert u.preferred_sectors == []


# ---------------------------------------------------------------------------
# Login
# ---------------------------------------------------------------------------


class TestLogin:
    """Tests for the /auth/login/ endpoint."""

    LOGIN_URL = "/api/v1/auth/token/"

    @pytest.mark.django_db
    def test_valid_credentials_returns_tokens(self, api_client, user):
        """POST valid credentials returns access + refresh tokens."""
        response = api_client.post(
            self.LOGIN_URL,
            {"email": user.email, "password": "TestPass123!"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        assert "tokens" in response.data
        assert "access" in response.data["tokens"]
        assert "refresh" in response.data["tokens"]

    @pytest.mark.django_db
    def test_invalid_password_returns_400(self, api_client, user):
        """POST with wrong password returns 400."""
        response = api_client.post(
            self.LOGIN_URL,
            {"email": user.email, "password": "WrongPassword!"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_nonexistent_user_returns_400(self, api_client):
        """POST with unknown email returns 400."""
        response = api_client.post(
            self.LOGIN_URL,
            {"email": "nobody@penelope.test", "password": "anything"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST


# ---------------------------------------------------------------------------
# Me Endpoint
# ---------------------------------------------------------------------------


class TestMeEndpoint:
    """Tests for the /auth/me/ profile endpoint."""

    ME_URL = "/api/v1/auth/me/"

    @pytest.mark.django_db
    def test_get_returns_user_profile(self, auth_client, user):
        """GET /me returns the authenticated user's profile."""
        response = auth_client.get(self.ME_URL)
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["email"] == user.email
        assert "account_size" in response.data
        assert "default_risk_percent" in response.data
        assert "onboarding_completed" in response.data

    @pytest.mark.django_db
    def test_get_unauthenticated_returns_401(self, api_client):
        """GET /me without a token returns 401."""
        response = api_client.get(self.ME_URL)
        assert response.status_code == http_status.HTTP_401_UNAUTHORIZED

    @pytest.mark.django_db
    def test_patch_updates_profile(self, auth_client, user):
        """PATCH /me updates user preferences."""
        response = auth_client.patch(
            self.ME_URL,
            {
                "account_size": "25000.00",
                "default_risk_percent": "2.00",
                "onboarding_completed": True,
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK

        user.refresh_from_db()
        assert user.account_size == Decimal("25000.00")
        assert user.default_risk_percent == Decimal("2.00")

    @pytest.mark.django_db
    def test_patch_invalid_risk_percent_rejected(self, auth_client):
        """PATCH with risk percent > 5 should fail."""
        response = auth_client.patch(
            self.ME_URL,
            {"default_risk_percent": "10.00"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST


# ---------------------------------------------------------------------------
# JWT Lifecycle
# ---------------------------------------------------------------------------


class TestJWT:
    """Tests for JWT access / refresh token behaviour."""

    REFRESH_URL = "/api/v1/auth/token/refresh/"

    @pytest.mark.django_db
    def test_access_token_authenticates(self, auth_client):
        """A valid access token allows authenticated requests."""
        response = auth_client.get("/api/v1/health/")
        assert response.status_code == http_status.HTTP_200_OK

    @pytest.mark.django_db
    def test_no_token_returns_401_on_protected_endpoint(self, api_client):
        """Requests without a token to a protected endpoint get 401."""
        response = api_client.get("/api/v1/stocks/")
        assert response.status_code == http_status.HTTP_401_UNAUTHORIZED

    @pytest.mark.django_db
    def test_refresh_token_returns_new_access(self, api_client, user):
        """POST a valid refresh token returns a new access token."""
        refresh = RefreshToken.for_user(user)
        response = api_client.post(
            self.REFRESH_URL,
            {"refresh": str(refresh)},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        assert "access" in response.data

    @pytest.mark.django_db
    def test_invalid_refresh_token_returns_401(self, api_client):
        """POST an invalid refresh token returns 401."""
        response = api_client.post(
            self.REFRESH_URL,
            {"refresh": "invalid.token.value"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_401_UNAUTHORIZED

    @pytest.mark.django_db
    def test_expired_access_token_returns_401(self, api_client, user):
        """An expired access token should be rejected."""
        token = AccessToken.for_user(user)
        token.set_exp(lifetime=-timedelta(seconds=1))
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {str(token)}")
        response = api_client.get("/api/v1/stocks/")
        assert response.status_code == http_status.HTTP_401_UNAUTHORIZED


# ---------------------------------------------------------------------------
# Logout
# ---------------------------------------------------------------------------


class TestLogout:
    LOGOUT_URL = "/api/v1/auth/logout/"

    @pytest.mark.django_db
    def test_logout_blacklists_token(self, auth_client, user):
        """POST with valid refresh token blacklists it."""
        refresh = RefreshToken.for_user(user)
        response = auth_client.post(
            self.LOGOUT_URL, {"refresh": str(refresh)}, format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK

    @pytest.mark.django_db
    def test_logout_missing_token_returns_400(self, auth_client):
        """POST without refresh token returns 400."""
        response = auth_client.post(self.LOGOUT_URL, {}, format="json")
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_logout_invalid_token_returns_400(self, auth_client):
        """POST with invalid token returns 400."""
        response = auth_client.post(
            self.LOGOUT_URL, {"refresh": "invalid.token"}, format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_logout_unauthenticated_returns_401(self, api_client):
        """Unauthenticated logout request returns 401."""
        response = api_client.post(self.LOGOUT_URL, {"refresh": "any"}, format="json")
        assert response.status_code == http_status.HTTP_401_UNAUTHORIZED


# ---------------------------------------------------------------------------
# Change Password
# ---------------------------------------------------------------------------


class TestChangePassword:
    CHANGE_PW_URL = "/api/v1/auth/change-password/"

    @pytest.mark.django_db
    def test_change_password_unauthenticated_returns_401(self, api_client):
        """Unauthenticated request returns 401."""
        response = api_client.post(
            self.CHANGE_PW_URL,
            {"old_password": "a", "new_password": "b", "new_password_confirm": "b"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_401_UNAUTHORIZED
