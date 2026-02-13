"""
Tests for the briefings app.

Covers PortfolioStatusService, AlertsEngine, BriefingGeneratorService
(including caching), and the BriefingView endpoint.
"""

from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

import pytest
from django.core.cache import cache
from django.utils import timezone
from rest_framework import status as http_status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.briefings.models import Catalyst, CatalystType
from apps.briefings.services.alerts import AlertsEngine
from apps.briefings.services.briefing_generator import BriefingGeneratorService
from apps.briefings.services.portfolio_status import PortfolioStatusService
from apps.market_data.factories import (
    CatalystFactory,
    DailyBarFactory,
    SetupFactory,
    StockFactory,
    TradePlanFactory,
    UserFactory,
    WatchlistFactory,
    WatchlistItemFactory,
)
from apps.trades.models import TradeStatus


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


@pytest.fixture(autouse=True)
def clear_cache():
    """Clear Django cache before every test."""
    cache.clear()
    yield
    cache.clear()


# ---------------------------------------------------------------------------
# PortfolioStatusService
# ---------------------------------------------------------------------------


class TestPortfolioStatusService:

    @pytest.mark.django_db
    def test_no_active_trades_returns_empty(self, user):
        """User with no active trades gets an empty list."""
        result = PortfolioStatusService.get_portfolio_status(user)
        assert result == []

    @pytest.mark.django_db
    def test_active_trade_pnl_calculation(self, user):
        """Active trade with daily bar data returns correct P&L."""
        stock = StockFactory(ticker="PF1")
        today = date.today()

        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            actual_entry_price=Decimal("100.0000"),
            entry_price=Decimal("100.0000"),
            stop_loss=Decimal("95.0000"),
            target_price=Decimal("110.0000"),
            shares=10,
            setup=None,
        )

        # Current price is $105.
        DailyBarFactory(
            stock=stock,
            time=today,
            close=Decimal("105.0000"),
        )

        result = PortfolioStatusService.get_portfolio_status(user)
        assert len(result) == 1

        pos = result[0]
        assert pos["ticker"] == "PF1"
        assert pos["entry_price"] == 100.0
        assert pos["current_price"] == 105.0
        # P&L = (105 - 100) * 10 = $50
        assert pos["current_pnl"] == 50.0

    @pytest.mark.django_db
    def test_status_color_green(self, user):
        """Price well above stop gets green status."""
        stock = StockFactory(ticker="PF2")
        today = date.today()

        TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            actual_entry_price=Decimal("100.0000"),
            entry_price=Decimal("100.0000"),
            stop_loss=Decimal("90.0000"),
            target_price=Decimal("120.0000"),
            shares=10,
            setup=None,
        )
        DailyBarFactory(stock=stock, time=today, close=Decimal("105.0000"))

        result = PortfolioStatusService.get_portfolio_status(user)
        assert result[0]["status_color"] == "green"

    @pytest.mark.django_db
    def test_status_color_red_when_below_stop(self, user):
        """Price at or below stop gets red status."""
        stock = StockFactory(ticker="PF3")
        today = date.today()

        TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            actual_entry_price=Decimal("100.0000"),
            entry_price=Decimal("100.0000"),
            stop_loss=Decimal("95.0000"),
            target_price=Decimal("110.0000"),
            shares=10,
            setup=None,
        )
        DailyBarFactory(stock=stock, time=today, close=Decimal("94.0000"))

        result = PortfolioStatusService.get_portfolio_status(user)
        assert result[0]["status_color"] == "red"

    @pytest.mark.django_db
    def test_status_color_yellow_near_stop(self, user):
        """Price within 2% of stop gets yellow status."""
        stock = StockFactory(ticker="PF4")
        today = date.today()

        TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            actual_entry_price=Decimal("100.0000"),
            entry_price=Decimal("100.0000"),
            stop_loss=Decimal("98.0000"),
            target_price=Decimal("110.0000"),
            shares=10,
            setup=None,
        )
        # Close = 99.0, stop = 98.0 => distance = (99-98)/99*100 = 1.01%
        DailyBarFactory(stock=stock, time=today, close=Decimal("99.0000"))

        result = PortfolioStatusService.get_portfolio_status(user)
        assert result[0]["status_color"] == "yellow"


# ---------------------------------------------------------------------------
# AlertsEngine
# ---------------------------------------------------------------------------


class TestAlertsEngine:

    @pytest.mark.django_db
    def test_stop_breached_alert(self, user):
        """Close below stop generates a STOP_BREACHED alert."""
        stock = StockFactory(ticker="AL1")
        today = date.today()

        TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            stop_loss=Decimal("50.0000"),
            target_price=Decimal("60.0000"),
            setup=None,
        )
        DailyBarFactory(stock=stock, time=today, close=Decimal("48.0000"))

        alerts = AlertsEngine.generate_alerts(user)
        stop_alerts = [a for a in alerts if a["alert_type"] == "STOP_BREACHED"]
        assert len(stop_alerts) == 1
        assert stop_alerts[0]["priority"] == 1
        assert "STOP BREACHED" in stop_alerts[0]["message"]

    @pytest.mark.django_db
    def test_target_hit_alert(self, user):
        """Close at or above target generates a TARGET_HIT alert."""
        stock = StockFactory(ticker="AL2")
        today = date.today()

        TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            stop_loss=Decimal("45.0000"),
            target_price=Decimal("55.0000"),
            setup=None,
        )
        DailyBarFactory(stock=stock, time=today, close=Decimal("56.0000"))

        alerts = AlertsEngine.generate_alerts(user)
        target_alerts = [a for a in alerts if a["alert_type"] == "TARGET_HIT"]
        assert len(target_alerts) == 1
        assert target_alerts[0]["priority"] == 2

    @pytest.mark.django_db
    def test_earnings_alert_within_5_days(self, user):
        """Upcoming earnings within 5 trading days generates an alert."""
        stock = StockFactory(ticker="AL3")
        today = date.today()

        TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            stop_loss=Decimal("45.0000"),
            target_price=Decimal("60.0000"),
            setup=None,
        )
        # Price is between stop and target -- no stop/target alert.
        DailyBarFactory(stock=stock, time=today, close=Decimal("52.0000"))

        # Earnings in 3 days.
        CatalystFactory(
            stock=stock,
            catalyst_type=CatalystType.EARNINGS,
            event_date=today + timedelta(days=3),
        )

        alerts = AlertsEngine.generate_alerts(user)
        earnings_alerts = [
            a for a in alerts if a["alert_type"] == "EARNINGS_ALERT"
        ]
        assert len(earnings_alerts) == 1
        assert earnings_alerts[0]["priority"] == 4

    @pytest.mark.django_db
    def test_no_alerts_when_price_in_safe_zone(self, user):
        """No alerts when price is between stop and target, no catalysts."""
        stock = StockFactory(ticker="AL4")
        today = date.today()

        TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            stop_loss=Decimal("40.0000"),
            target_price=Decimal("60.0000"),
            setup=None,
        )
        DailyBarFactory(stock=stock, time=today, close=Decimal("50.0000"))

        alerts = AlertsEngine.generate_alerts(user)
        # Only trade-related alerts; should be none since price is safe.
        trade_alerts = [
            a for a in alerts if a.get("trade_plan_id") is not None
        ]
        assert len(trade_alerts) == 0


# ---------------------------------------------------------------------------
# BriefingGeneratorService
# ---------------------------------------------------------------------------


class TestBriefingGeneratorService:

    @pytest.mark.django_db
    @patch("apps.briefings.services.briefing_generator._build_market_overview")
    def test_generate_briefing_returns_all_sections(self, mock_overview, user):
        """Briefing dict should contain all required keys."""
        mock_overview.return_value = {
            "indices": {},
            "sentiment": "bullish",
        }

        briefing = BriefingGeneratorService.generate_briefing(user)

        assert "generated_at" in briefing
        assert "market_overview" in briefing
        assert "portfolio_status" in briefing
        assert "action_items" in briefing
        assert "top_setups" in briefing
        assert "watchlist_alerts" in briefing
        assert "catalysts" in briefing

    @pytest.mark.django_db
    @patch("apps.briefings.services.briefing_generator._build_market_overview")
    def test_cached_briefing(self, mock_overview, user):
        """Second call should use the cache and not regenerate."""
        mock_overview.return_value = {
            "indices": {},
            "sentiment": "mixed",
        }

        first = BriefingGeneratorService.get_cached_briefing(user)
        second = BriefingGeneratorService.get_cached_briefing(user)

        # Both calls should return the same data.
        assert first == second
        # _build_market_overview should only be called once (cache hit).
        assert mock_overview.call_count == 1


# ---------------------------------------------------------------------------
# BriefingView
# ---------------------------------------------------------------------------


class TestBriefingView:

    BRIEFING_URL = "/api/v1/briefing/"

    @pytest.mark.django_db
    def test_briefing_endpoint_returns_200(self, auth_client):
        """GET /briefing/ returns 200 with briefing data."""
        response = auth_client.get(self.BRIEFING_URL)
        assert response.status_code == http_status.HTTP_200_OK
        assert "market_overview" in response.data
        assert "portfolio_status" in response.data
        assert "action_items" in response.data

    @pytest.mark.django_db
    def test_briefing_endpoint_unauthenticated_401(self, api_client):
        """Unauthenticated request to briefing returns 401."""
        response = api_client.get(self.BRIEFING_URL)
        assert response.status_code == http_status.HTTP_401_UNAUTHORIZED

    @pytest.mark.django_db
    def test_briefing_caching(self, auth_client, user):
        """Second request should use cache."""
        response1 = auth_client.get(self.BRIEFING_URL)
        assert response1.status_code == http_status.HTTP_200_OK

        response2 = auth_client.get(self.BRIEFING_URL)
        assert response2.status_code == http_status.HTTP_200_OK

        # Both should have the same generated_at (cached).
        assert response1.data["generated_at"] == response2.data["generated_at"]


# ---------------------------------------------------------------------------
# Watchlist Alerts
# ---------------------------------------------------------------------------


class TestWatchlistAlerts:

    @pytest.mark.django_db
    def test_watchlist_setup_triggered_alert(self, user):
        """Setup on a watchlist stock generates priority 5 alert."""
        stock = StockFactory(ticker="WL1")
        watchlist = WatchlistFactory(user=user)
        WatchlistItemFactory(watchlist=watchlist, stock=stock)
        SetupFactory(stock=stock, scan_date=date.today())

        alerts = AlertsEngine.generate_alerts(user)
        wl_alerts = [a for a in alerts if a["alert_type"] == "WATCHLIST_SETUP"]
        assert len(wl_alerts) == 1
        assert wl_alerts[0]["priority"] == 5

    @pytest.mark.django_db
    def test_no_watchlist_alerts_without_setup(self, user):
        """Watchlist stock without today's setup generates no alert."""
        stock = StockFactory(ticker="WL2")
        watchlist = WatchlistFactory(user=user)
        WatchlistItemFactory(watchlist=watchlist, stock=stock)

        alerts = AlertsEngine.generate_alerts(user)
        wl_alerts = [a for a in alerts if a["alert_type"] == "WATCHLIST_SETUP"]
        assert len(wl_alerts) == 0

    @pytest.mark.django_db
    def test_stop_warning_alert(self, user):
        """Price within 3% of stop generates STOP_WARNING."""
        stock = StockFactory(ticker="WL3")
        TradePlanFactory(
            user=user, stock=stock, status=TradeStatus.ACTIVE,
            stop_loss=Decimal("48.0000"), target_price=Decimal("60.0000"),
            setup=None,
        )
        DailyBarFactory(stock=stock, time=date.today(), close=Decimal("49.0000"))

        alerts = AlertsEngine.generate_alerts(user)
        warnings = [a for a in alerts if a["alert_type"] == "STOP_WARNING"]
        assert len(warnings) == 1
        assert warnings[0]["priority"] == 3


# ---------------------------------------------------------------------------
# Weekly Performance
# ---------------------------------------------------------------------------


class TestWeeklyPerformance:

    @pytest.mark.django_db
    def test_no_trades_returns_empty_summary(self, user):
        """No closed trades returns zero summary."""
        from apps.briefings.services.weekly_performance import WeeklyPerformanceService
        result = WeeklyPerformanceService.get_weekly_summary(user)
        assert result["closed_trades_count"] == 0
        assert result["total_pnl"] == 0
        assert result["best_trade"] is None
