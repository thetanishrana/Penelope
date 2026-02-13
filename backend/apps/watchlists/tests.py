"""
Tests for the watchlists app.

Covers WatchlistViewSet CRUD (create, list, retrieve, update, destroy),
item management (add-item, remove-item, update-item), unique constraints,
and user isolation.
"""

from decimal import Decimal

import pytest
from rest_framework import status as http_status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.market_data.factories import (
    StockFactory,
    UserFactory,
    WatchlistFactory,
    WatchlistItemFactory,
)
from apps.watchlists.models import Watchlist, WatchlistItem


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def user(db):
    return UserFactory(
        account_size=Decimal("10000.00"),
        default_risk_percent=Decimal("1.50"),
    )


@pytest.fixture
def auth_client(api_client, user):
    refresh = RefreshToken.for_user(user)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
    return api_client


# ---------------------------------------------------------------------------
# Watchlist Model
# ---------------------------------------------------------------------------


class TestWatchlistModel:

    @pytest.mark.django_db
    def test_create_watchlist(self, user):
        """Creating a watchlist persists it correctly."""
        wl = WatchlistFactory(user=user, name="Swing Candidates")
        assert wl.pk is not None
        assert wl.user == user
        assert wl.name == "Swing Candidates"

    @pytest.mark.django_db
    def test_watchlist_str(self, user):
        """__str__ returns 'email - name' format."""
        wl = WatchlistFactory(user=user, name="Earnings Watch")
        assert str(wl) == f"{user.email} - Earnings Watch"

    @pytest.mark.django_db
    def test_unique_together_user_name(self, user):
        """Duplicate watchlist names for the same user should raise."""
        WatchlistFactory(user=user, name="Duplicated")
        from django.db import IntegrityError

        with pytest.raises(IntegrityError):
            WatchlistFactory(user=user, name="Duplicated")

    @pytest.mark.django_db
    def test_same_name_different_users_allowed(self):
        """Two different users can have watchlists with the same name."""
        user1 = UserFactory()
        user2 = UserFactory()
        WatchlistFactory(user=user1, name="Shared Name")
        wl2 = WatchlistFactory(user=user2, name="Shared Name")
        assert wl2.pk is not None


# ---------------------------------------------------------------------------
# WatchlistItem Model
# ---------------------------------------------------------------------------


class TestWatchlistItemModel:

    @pytest.mark.django_db
    def test_create_watchlist_item(self, user):
        """Creating a WatchlistItem persists correctly."""
        wl = WatchlistFactory(user=user, name="Items Test")
        stock = StockFactory(ticker="WLI1")
        item = WatchlistItemFactory(
            watchlist=wl,
            stock=stock,
            alert_price_above=Decimal("55.0000"),
            alert_price_below=Decimal("45.0000"),
        )
        assert item.pk is not None
        assert item.watchlist == wl
        assert item.stock == stock
        assert item.alert_price_above == Decimal("55.0000")
        assert item.alert_price_below == Decimal("45.0000")

    @pytest.mark.django_db
    def test_watchlist_item_str(self, user):
        """__str__ returns 'watchlist name / ticker' format."""
        wl = WatchlistFactory(user=user, name="My List")
        stock = StockFactory(ticker="STRTEST")
        item = WatchlistItemFactory(watchlist=wl, stock=stock)
        assert str(item) == "My List / STRTEST"

    @pytest.mark.django_db
    def test_unique_together_watchlist_stock(self, user):
        """Duplicate stock in the same watchlist should raise."""
        wl = WatchlistFactory(user=user, name="No Dupes")
        stock = StockFactory(ticker="DUP1")
        WatchlistItemFactory(watchlist=wl, stock=stock)
        from django.db import IntegrityError

        with pytest.raises(IntegrityError):
            WatchlistItemFactory(watchlist=wl, stock=stock)

    @pytest.mark.django_db
    def test_same_stock_different_watchlists_allowed(self, user):
        """The same stock can exist in different watchlists."""
        wl1 = WatchlistFactory(user=user, name="List A")
        wl2 = WatchlistFactory(user=user, name="List B")
        stock = StockFactory(ticker="SHARED1")
        item1 = WatchlistItemFactory(watchlist=wl1, stock=stock)
        item2 = WatchlistItemFactory(watchlist=wl2, stock=stock)
        assert item1.pk is not None
        assert item2.pk is not None

    @pytest.mark.django_db
    def test_cascade_delete_watchlist(self, user):
        """Deleting a watchlist removes all its items."""
        wl = WatchlistFactory(user=user, name="Cascade Test")
        wl_pk = wl.pk
        stock1 = StockFactory(ticker="CAS1")
        stock2 = StockFactory(ticker="CAS2")
        WatchlistItemFactory(watchlist=wl, stock=stock1)
        WatchlistItemFactory(watchlist=wl, stock=stock2)

        assert WatchlistItem.objects.filter(watchlist_id=wl_pk).count() == 2
        wl.delete()
        assert WatchlistItem.objects.filter(watchlist_id=wl_pk).count() == 0


# ---------------------------------------------------------------------------
# WatchlistViewSet - CRUD
# ---------------------------------------------------------------------------


class TestWatchlistViewSet:

    WATCHLISTS_URL = "/api/v1/watchlists/"

    # --- Create ---

    @pytest.mark.django_db
    def test_create_watchlist(self, auth_client, user):
        """POST creates a new watchlist for the authenticated user."""
        response = auth_client.post(
            self.WATCHLISTS_URL,
            {"name": "My New Watchlist"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_201_CREATED
        assert response.data["name"] == "My New Watchlist"
        assert Watchlist.objects.filter(user=user, name="My New Watchlist").exists()

    @pytest.mark.django_db
    def test_create_watchlist_without_name_fails(self, auth_client):
        """POST without a name returns 400."""
        response = auth_client.post(
            self.WATCHLISTS_URL,
            {},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_create_duplicate_name_fails(self, auth_client, user):
        """POST with an already-used name returns 400."""
        WatchlistFactory(user=user, name="Existing List")
        response = auth_client.post(
            self.WATCHLISTS_URL,
            {"name": "Existing List"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    # --- List ---

    @pytest.mark.django_db
    def test_list_watchlists(self, auth_client, user):
        """GET returns all watchlists for the authenticated user."""
        WatchlistFactory(user=user, name="WL A")
        WatchlistFactory(user=user, name="WL B")

        response = auth_client.get(self.WATCHLISTS_URL)
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["count"] == 2

    @pytest.mark.django_db
    def test_list_watchlists_empty(self, auth_client):
        """GET returns empty list when user has no watchlists."""
        response = auth_client.get(self.WATCHLISTS_URL)
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["count"] == 0

    # --- Retrieve ---

    @pytest.mark.django_db
    def test_retrieve_watchlist(self, auth_client, user):
        """GET detail returns watchlist with nested items."""
        wl = WatchlistFactory(user=user, name="Detail Test")
        stock = StockFactory(ticker="DET1")
        WatchlistItemFactory(watchlist=wl, stock=stock)

        response = auth_client.get(f"{self.WATCHLISTS_URL}{wl.pk}/")
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["id"] == wl.pk
        assert response.data["name"] == "Detail Test"
        assert len(response.data["items"]) == 1
        assert response.data["items"][0]["stock"]["ticker"] == "DET1"

    @pytest.mark.django_db
    def test_retrieve_nonexistent_watchlist_404(self, auth_client):
        """GET detail for a non-existent watchlist returns 404."""
        response = auth_client.get(f"{self.WATCHLISTS_URL}99999/")
        assert response.status_code == http_status.HTTP_404_NOT_FOUND

    # --- Update ---

    @pytest.mark.django_db
    def test_update_watchlist_name(self, auth_client, user):
        """PATCH updates the watchlist name."""
        wl = WatchlistFactory(user=user, name="Old Name")

        response = auth_client.patch(
            f"{self.WATCHLISTS_URL}{wl.pk}/",
            {"name": "New Name"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        wl.refresh_from_db()
        assert wl.name == "New Name"

    @pytest.mark.django_db
    def test_full_update_watchlist(self, auth_client, user):
        """PUT updates the watchlist name."""
        wl = WatchlistFactory(user=user, name="Before Put")

        response = auth_client.put(
            f"{self.WATCHLISTS_URL}{wl.pk}/",
            {"name": "After Put"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        wl.refresh_from_db()
        assert wl.name == "After Put"

    # --- Destroy ---

    @pytest.mark.django_db
    def test_delete_watchlist(self, auth_client, user):
        """DELETE removes the watchlist."""
        wl = WatchlistFactory(user=user, name="To Delete")

        response = auth_client.delete(f"{self.WATCHLISTS_URL}{wl.pk}/")
        assert response.status_code == http_status.HTTP_204_NO_CONTENT
        assert not Watchlist.objects.filter(pk=wl.pk).exists()

    @pytest.mark.django_db
    def test_delete_watchlist_cascades_items(self, auth_client, user):
        """DELETE removes the watchlist and all its items."""
        wl = WatchlistFactory(user=user, name="Cascade Del")
        stock = StockFactory(ticker="CDEL1")
        WatchlistItemFactory(watchlist=wl, stock=stock)

        auth_client.delete(f"{self.WATCHLISTS_URL}{wl.pk}/")
        assert WatchlistItem.objects.filter(watchlist_id=wl.pk).count() == 0

    # --- Authentication ---

    @pytest.mark.django_db
    def test_unauthenticated_returns_401(self, api_client):
        """Unauthenticated requests return 401."""
        response = api_client.get(self.WATCHLISTS_URL)
        assert response.status_code == http_status.HTTP_401_UNAUTHORIZED


# ---------------------------------------------------------------------------
# User Isolation
# ---------------------------------------------------------------------------


class TestWatchlistUserIsolation:

    WATCHLISTS_URL = "/api/v1/watchlists/"

    @pytest.mark.django_db
    def test_cannot_see_other_users_watchlists(self, auth_client, user):
        """Users cannot list other users' watchlists."""
        other_user = UserFactory(email="other@penelope.test")
        WatchlistFactory(user=other_user, name="Other's WL")
        WatchlistFactory(user=user, name="My WL")

        response = auth_client.get(self.WATCHLISTS_URL)
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["count"] == 1
        names = [wl["name"] for wl in response.data["results"]]
        assert "My WL" in names
        assert "Other's WL" not in names

    @pytest.mark.django_db
    def test_cannot_retrieve_other_users_watchlist(self, auth_client):
        """Users cannot retrieve another user's watchlist by ID."""
        other_user = UserFactory(email="hidden@penelope.test")
        wl = WatchlistFactory(user=other_user, name="Hidden WL")

        response = auth_client.get(f"{self.WATCHLISTS_URL}{wl.pk}/")
        assert response.status_code == http_status.HTTP_404_NOT_FOUND

    @pytest.mark.django_db
    def test_cannot_update_other_users_watchlist(self, auth_client):
        """Users cannot update another user's watchlist."""
        other_user = UserFactory(email="locked@penelope.test")
        wl = WatchlistFactory(user=other_user, name="Locked WL")

        response = auth_client.patch(
            f"{self.WATCHLISTS_URL}{wl.pk}/",
            {"name": "Hacked Name"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_404_NOT_FOUND

    @pytest.mark.django_db
    def test_cannot_delete_other_users_watchlist(self, auth_client):
        """Users cannot delete another user's watchlist."""
        other_user = UserFactory(email="protected@penelope.test")
        wl = WatchlistFactory(user=other_user, name="Protected WL")

        response = auth_client.delete(f"{self.WATCHLISTS_URL}{wl.pk}/")
        assert response.status_code == http_status.HTTP_404_NOT_FOUND
        assert Watchlist.objects.filter(pk=wl.pk).exists()


# ---------------------------------------------------------------------------
# Add Item
# ---------------------------------------------------------------------------


class TestAddItem:

    WATCHLISTS_URL = "/api/v1/watchlists/"

    @pytest.mark.django_db
    def test_add_item_by_ticker(self, auth_client, user):
        """POST add-item with stock_ticker adds the stock to the watchlist."""
        wl = WatchlistFactory(user=user, name="Add By Ticker")
        stock = StockFactory(ticker="ABT1")

        response = auth_client.post(
            f"{self.WATCHLISTS_URL}{wl.pk}/add-item/",
            {"stock_ticker": "ABT1"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_201_CREATED
        assert response.data["stock"]["ticker"] == "ABT1"
        assert WatchlistItem.objects.filter(watchlist=wl, stock=stock).exists()

    @pytest.mark.django_db
    def test_add_item_by_id(self, auth_client, user):
        """POST add-item with stock_id adds the stock to the watchlist."""
        wl = WatchlistFactory(user=user, name="Add By ID")
        stock = StockFactory(ticker="ABI1")

        response = auth_client.post(
            f"{self.WATCHLISTS_URL}{wl.pk}/add-item/",
            {"stock_id": stock.pk},
            format="json",
        )
        assert response.status_code == http_status.HTTP_201_CREATED
        assert response.data["stock"]["ticker"] == "ABI1"

    @pytest.mark.django_db
    def test_add_item_with_alert_prices(self, auth_client, user):
        """POST add-item with alert prices persists them."""
        wl = WatchlistFactory(user=user, name="Alerts")
        StockFactory(ticker="ALRT1")

        response = auth_client.post(
            f"{self.WATCHLISTS_URL}{wl.pk}/add-item/",
            {
                "stock_ticker": "ALRT1",
                "alert_price_above": "60.0000",
                "alert_price_below": "40.0000",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_201_CREATED
        assert response.data["alert_price_above"] == Decimal("60.0000")
        assert response.data["alert_price_below"] == Decimal("40.0000")

    @pytest.mark.django_db
    def test_add_item_ticker_case_insensitive(self, auth_client, user):
        """Stock lookup by ticker should be case insensitive."""
        wl = WatchlistFactory(user=user, name="Case Test")
        StockFactory(ticker="CASE1")

        response = auth_client.post(
            f"{self.WATCHLISTS_URL}{wl.pk}/add-item/",
            {"stock_ticker": "case1"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_201_CREATED
        assert response.data["stock"]["ticker"] == "CASE1"

    @pytest.mark.django_db
    def test_add_duplicate_item_returns_400(self, auth_client, user):
        """Adding the same stock twice to a watchlist returns 400."""
        wl = WatchlistFactory(user=user, name="Dup Item Test")
        stock = StockFactory(ticker="DUP2")
        WatchlistItemFactory(watchlist=wl, stock=stock)

        response = auth_client.post(
            f"{self.WATCHLISTS_URL}{wl.pk}/add-item/",
            {"stock_ticker": "DUP2"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST
        assert "duplicate" in response.data["error"]["code"]

    @pytest.mark.django_db
    def test_add_item_nonexistent_ticker_returns_400(self, auth_client, user):
        """Adding a stock with an unknown ticker returns 400."""
        wl = WatchlistFactory(user=user, name="Bad Ticker")

        response = auth_client.post(
            f"{self.WATCHLISTS_URL}{wl.pk}/add-item/",
            {"stock_ticker": "DOESNOTEXIST"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_add_item_nonexistent_stock_id_returns_400(self, auth_client, user):
        """Adding a stock with an unknown id returns 400."""
        wl = WatchlistFactory(user=user, name="Bad ID")

        response = auth_client.post(
            f"{self.WATCHLISTS_URL}{wl.pk}/add-item/",
            {"stock_id": 99999},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_add_item_without_stock_identifier_returns_400(self, auth_client, user):
        """Adding without stock_id or stock_ticker returns 400."""
        wl = WatchlistFactory(user=user, name="No Identifier")

        response = auth_client.post(
            f"{self.WATCHLISTS_URL}{wl.pk}/add-item/",
            {},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST


# ---------------------------------------------------------------------------
# Remove Item
# ---------------------------------------------------------------------------


class TestRemoveItem:

    WATCHLISTS_URL = "/api/v1/watchlists/"

    @pytest.mark.django_db
    def test_remove_item(self, auth_client, user):
        """DELETE items/<stock_id> removes the stock from the watchlist."""
        wl = WatchlistFactory(user=user, name="Remove Test")
        stock = StockFactory(ticker="REM1")
        WatchlistItemFactory(watchlist=wl, stock=stock)

        response = auth_client.delete(
            f"{self.WATCHLISTS_URL}{wl.pk}/items/{stock.pk}/"
        )
        assert response.status_code == http_status.HTTP_204_NO_CONTENT
        assert not WatchlistItem.objects.filter(watchlist=wl, stock=stock).exists()

    @pytest.mark.django_db
    def test_remove_nonexistent_item_returns_404(self, auth_client, user):
        """DELETE items/<stock_id> for a stock not in the watchlist returns 404."""
        wl = WatchlistFactory(user=user, name="No Item")

        response = auth_client.delete(
            f"{self.WATCHLISTS_URL}{wl.pk}/items/99999/"
        )
        assert response.status_code == http_status.HTTP_404_NOT_FOUND

    @pytest.mark.django_db
    def test_remove_item_only_affects_targeted_stock(self, auth_client, user):
        """Removing one stock does not affect other items in the watchlist."""
        wl = WatchlistFactory(user=user, name="Selective Remove")
        stock1 = StockFactory(ticker="SR1")
        stock2 = StockFactory(ticker="SR2")
        WatchlistItemFactory(watchlist=wl, stock=stock1)
        WatchlistItemFactory(watchlist=wl, stock=stock2)

        auth_client.delete(f"{self.WATCHLISTS_URL}{wl.pk}/items/{stock1.pk}/")

        assert not WatchlistItem.objects.filter(watchlist=wl, stock=stock1).exists()
        assert WatchlistItem.objects.filter(watchlist=wl, stock=stock2).exists()


# ---------------------------------------------------------------------------
# Update Item
# ---------------------------------------------------------------------------


class TestUpdateItem:

    WATCHLISTS_URL = "/api/v1/watchlists/"

    @pytest.mark.django_db
    def test_update_alert_price_above(self, auth_client, user):
        """PATCH items/<stock_id>/update updates alert_price_above."""
        wl = WatchlistFactory(user=user, name="Update Above")
        stock = StockFactory(ticker="UPA1")
        WatchlistItemFactory(watchlist=wl, stock=stock)

        response = auth_client.patch(
            f"{self.WATCHLISTS_URL}{wl.pk}/items/{stock.pk}/update/",
            {"alert_price_above": "75.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["alert_price_above"] == Decimal("75.0000")

        item = WatchlistItem.objects.get(watchlist=wl, stock=stock)
        assert item.alert_price_above == Decimal("75.0000")

    @pytest.mark.django_db
    def test_update_alert_price_below(self, auth_client, user):
        """PATCH items/<stock_id>/update updates alert_price_below."""
        wl = WatchlistFactory(user=user, name="Update Below")
        stock = StockFactory(ticker="UPB1")
        WatchlistItemFactory(watchlist=wl, stock=stock)

        response = auth_client.patch(
            f"{self.WATCHLISTS_URL}{wl.pk}/items/{stock.pk}/update/",
            {"alert_price_below": "25.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["alert_price_below"] == Decimal("25.0000")

        item = WatchlistItem.objects.get(watchlist=wl, stock=stock)
        assert item.alert_price_below == Decimal("25.0000")

    @pytest.mark.django_db
    def test_update_both_alert_prices(self, auth_client, user):
        """PATCH can update both alert prices at once."""
        wl = WatchlistFactory(user=user, name="Update Both")
        stock = StockFactory(ticker="UPBOTH")
        WatchlistItemFactory(watchlist=wl, stock=stock)

        response = auth_client.patch(
            f"{self.WATCHLISTS_URL}{wl.pk}/items/{stock.pk}/update/",
            {
                "alert_price_above": "80.0000",
                "alert_price_below": "30.0000",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["alert_price_above"] == Decimal("80.0000")
        assert response.data["alert_price_below"] == Decimal("30.0000")

    @pytest.mark.django_db
    def test_update_clear_alert_price_with_null(self, auth_client, user):
        """PATCH with null clears the alert price."""
        wl = WatchlistFactory(user=user, name="Clear Alert")
        stock = StockFactory(ticker="CLR1")
        WatchlistItemFactory(
            watchlist=wl,
            stock=stock,
            alert_price_above=Decimal("70.0000"),
        )

        response = auth_client.patch(
            f"{self.WATCHLISTS_URL}{wl.pk}/items/{stock.pk}/update/",
            {"alert_price_above": None},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK

        item = WatchlistItem.objects.get(watchlist=wl, stock=stock)
        assert item.alert_price_above is None

    @pytest.mark.django_db
    def test_update_nonexistent_item_returns_404(self, auth_client, user):
        """PATCH items/<stock_id>/update for a non-existent stock returns 404."""
        wl = WatchlistFactory(user=user, name="No Stock Update")

        response = auth_client.patch(
            f"{self.WATCHLISTS_URL}{wl.pk}/items/99999/update/",
            {"alert_price_above": "50.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_404_NOT_FOUND


# ---------------------------------------------------------------------------
# Edge Cases & Integration
# ---------------------------------------------------------------------------


class TestWatchlistEdgeCases:

    WATCHLISTS_URL = "/api/v1/watchlists/"

    @pytest.mark.django_db
    def test_multiple_items_in_watchlist(self, auth_client, user):
        """A watchlist can hold multiple items and retrieve shows all."""
        wl = WatchlistFactory(user=user, name="Multi")
        for i in range(5):
            stock = StockFactory(ticker=f"MULTI{i}")
            WatchlistItemFactory(watchlist=wl, stock=stock)

        response = auth_client.get(f"{self.WATCHLISTS_URL}{wl.pk}/")
        assert response.status_code == http_status.HTTP_200_OK
        assert len(response.data["items"]) == 5

    @pytest.mark.django_db
    def test_user_can_have_multiple_watchlists(self, auth_client, user):
        """A user can create and list multiple watchlists."""
        for i in range(3):
            WatchlistFactory(user=user, name=f"WL Number {i}")

        response = auth_client.get(self.WATCHLISTS_URL)
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["count"] == 3

    @pytest.mark.django_db
    def test_add_and_then_remove_item(self, auth_client, user):
        """Full lifecycle: add an item, verify it exists, then remove it."""
        wl = WatchlistFactory(user=user, name="Lifecycle")
        stock = StockFactory(ticker="LIFE1")

        # Add
        add_response = auth_client.post(
            f"{self.WATCHLISTS_URL}{wl.pk}/add-item/",
            {"stock_ticker": "LIFE1"},
            format="json",
        )
        assert add_response.status_code == http_status.HTTP_201_CREATED

        # Verify item exists
        assert WatchlistItem.objects.filter(watchlist=wl, stock=stock).exists()

        # Remove
        remove_response = auth_client.delete(
            f"{self.WATCHLISTS_URL}{wl.pk}/items/{stock.pk}/"
        )
        assert remove_response.status_code == http_status.HTTP_204_NO_CONTENT

        # Verify item is gone
        assert not WatchlistItem.objects.filter(watchlist=wl, stock=stock).exists()

    @pytest.mark.django_db
    def test_add_update_and_retrieve_item(self, auth_client, user):
        """Full lifecycle: add an item, update alert prices, then retrieve."""
        wl = WatchlistFactory(user=user, name="Full Cycle")
        stock = StockFactory(ticker="FULL1")

        # Add
        auth_client.post(
            f"{self.WATCHLISTS_URL}{wl.pk}/add-item/",
            {"stock_ticker": "FULL1"},
            format="json",
        )

        # Update alert prices
        auth_client.patch(
            f"{self.WATCHLISTS_URL}{wl.pk}/items/{stock.pk}/update/",
            {
                "alert_price_above": "120.0000",
                "alert_price_below": "80.0000",
            },
            format="json",
        )

        # Retrieve and verify
        response = auth_client.get(f"{self.WATCHLISTS_URL}{wl.pk}/")
        assert response.status_code == http_status.HTTP_200_OK

        items = response.data["items"]
        assert len(items) == 1
        assert items[0]["stock"]["ticker"] == "FULL1"
        assert items[0]["alert_price_above"] == Decimal("120.0000")
        assert items[0]["alert_price_below"] == Decimal("80.0000")
