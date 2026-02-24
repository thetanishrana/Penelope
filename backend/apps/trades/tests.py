"""
Tests for the trades app.

Covers PositionSizingService, PlanGeneratorService, RiskManagerService,
and TradePlanViewSet (CRUD, activate, close, from-setup).
"""

from datetime import date, timedelta
from decimal import Decimal

import pytest
from rest_framework import status as http_status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.market_data.factories import (
    DailyBarFactory,
    SetupFactory,
    StockFactory,
    TradePlanFactory,
    UserFactory,
)
from apps.trades.models import TradePlan, TradeStatus
from apps.trades.services.analytics import PortfolioAnalyticsService
from apps.trades.services.plan_generator import PlanGeneratorService
from apps.trades.services.position_sizing import PositionSizingService
from apps.trades.services.risk_manager import RiskManagerService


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
# PositionSizingService
# ---------------------------------------------------------------------------


class TestPositionSizingService:

    def test_basic_position_sizing(self):
        """$10,000 account, 1% risk, entry $50, stop $48 => risk=$100, shares=50."""
        result = PositionSizingService.calculate_position_size(
            account_size=10000,
            risk_percent=1,
            entry_price=50,
            stop_loss=48,
        )
        assert result["risk_amount"] == Decimal("100.00")
        assert result["shares"] == 50

    def test_entry_equal_to_stop_raises_value_error(self):
        """Entry <= stop should raise ValueError."""
        with pytest.raises(ValueError, match="above stop loss"):
            PositionSizingService.calculate_position_size(
                account_size=10000,
                risk_percent=1,
                entry_price=50,
                stop_loss=50,
            )

    def test_entry_below_stop_raises_value_error(self):
        """Entry below stop should raise ValueError."""
        with pytest.raises(ValueError, match="above stop loss"):
            PositionSizingService.calculate_position_size(
                account_size=10000,
                risk_percent=1,
                entry_price=48,
                stop_loss=50,
            )

    def test_risk_above_5_percent_raises_value_error(self):
        """Risk > 5% should raise ValueError."""
        with pytest.raises(ValueError, match="between 0 and 5"):
            PositionSizingService.calculate_position_size(
                account_size=10000,
                risk_percent=6,
                entry_price=50,
                stop_loss=48,
            )

    def test_zero_risk_percent_raises_value_error(self):
        """Risk percent = 0 should raise ValueError."""
        with pytest.raises(ValueError, match="between 0 and 5"):
            PositionSizingService.calculate_position_size(
                account_size=10000,
                risk_percent=0,
                entry_price=50,
                stop_loss=48,
            )

    def test_with_target_price(self):
        """Including target_price should yield a risk_reward_ratio."""
        result = PositionSizingService.calculate_position_size(
            account_size=10000,
            risk_percent=1,
            entry_price=50,
            stop_loss=48,
            target_price=54,
        )
        assert result["risk_reward_ratio"] == Decimal("2.00")

    def test_capital_deployed(self):
        """Capital deployed should be shares * entry_price."""
        result = PositionSizingService.calculate_position_size(
            account_size=10000,
            risk_percent=1,
            entry_price=50,
            stop_loss=48,
        )
        expected_capital = Decimal("50") * Decimal("50")
        assert result["capital_deployed"] == expected_capital.quantize(Decimal("0.01"))

    def test_negative_account_size_raises(self):
        with pytest.raises(ValueError, match="positive"):
            PositionSizingService.calculate_position_size(
                account_size=-1000,
                risk_percent=1,
                entry_price=50,
                stop_loss=48,
            )


# ---------------------------------------------------------------------------
# PlanGeneratorService
# ---------------------------------------------------------------------------


class TestPlanGeneratorService:

    @pytest.mark.django_db
    def test_generate_plan_from_setup(self, user):
        """Creates a TradePlan from a Setup with correct values."""
        stock = StockFactory(ticker="PLAN1")
        setup = SetupFactory(
            stock=stock,
            suggested_entry=Decimal("100.0000"),
            suggested_stop=Decimal("95.0000"),
            suggested_target=Decimal("110.0000"),
        )

        plan = PlanGeneratorService.generate_plan_from_setup(user, setup)

        assert plan.pk is not None
        assert plan.stock == stock
        assert plan.setup == setup
        assert plan.entry_price == Decimal("100.0000")
        assert plan.stop_loss == Decimal("95.0000")
        assert plan.target_price == Decimal("110.0000")
        assert plan.status == TradeStatus.PLANNED
        assert plan.shares > 0
        assert plan.risk_amount > 0
        assert plan.risk_reward_ratio == Decimal("2.00")
        assert plan.user == user



# ---------------------------------------------------------------------------
# RiskManagerService
# ---------------------------------------------------------------------------


class TestRiskManagerService:

    @pytest.mark.django_db
    def test_no_positions_no_warnings(self, user):
        """No active positions should produce no warnings."""
        result = RiskManagerService.check_portfolio_risk(user)
        assert result["warnings"] == []
        assert result["active_count"] == 0
        assert result["total_risk"] == Decimal("0.00")

    @pytest.mark.django_db
    def test_total_risk_exceeds_6_percent_warning(self, user):
        """When total risk > 6%, a warning is generated."""
        StockFactory(ticker="RISK1")
        # Create trades with total risk > $600 (6% of $10,000).
        for i in range(4):
            TradePlanFactory(
                user=user,
                stock=StockFactory(ticker=f"R{i}"),
                entry_price=Decimal("100.0000"),
                stop_loss=Decimal("90.0000"),
                shares=20,
                risk_amount=Decimal("200.00"),
                status=TradeStatus.ACTIVE,
            )

        result = RiskManagerService.check_portfolio_risk(user)
        risk_warnings = [w for w in result["warnings"] if "risk" in w.lower()]
        assert len(risk_warnings) >= 1

    @pytest.mark.django_db
    def test_sector_concentration_warning(self, user):
        """More than 3 positions in the same sector triggers a warning."""
        for i in range(4):
            TradePlanFactory(
                user=user,
                stock=StockFactory(ticker=f"SC{i}", sector="Technology"),
                entry_price=Decimal("50.0000"),
                stop_loss=Decimal("48.0000"),
                shares=10,
                risk_amount=Decimal("20.00"),
                status=TradeStatus.ACTIVE,
            )

        result = RiskManagerService.check_portfolio_risk(user)
        sector_warnings = [
            w for w in result["warnings"] if "concentration" in w.lower()
        ]
        assert len(sector_warnings) >= 1

    @pytest.mark.django_db
    def test_position_size_exceeds_15_percent_warning(self, user):
        """A single position > 15% of account capital triggers a warning."""
        # Account = $10,000. Position = 50 shares * $50 = $2,500 (25%).
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="BIG1"),
            entry_price=Decimal("50.0000"),
            stop_loss=Decimal("48.0000"),
            shares=50,
            risk_amount=Decimal("100.00"),
            status=TradeStatus.ACTIVE,
        )

        result = RiskManagerService.check_portfolio_risk(user)
        size_warnings = [
            w for w in result["warnings"] if "position size" in w.lower()
        ]
        assert len(size_warnings) >= 1


# ---------------------------------------------------------------------------
# TradePlanViewSet
# ---------------------------------------------------------------------------


class TestTradePlanViewSet:

    TRADES_URL = "/api/v1/trade-plans/"

    @pytest.mark.django_db
    def test_create_trade_plan(self, auth_client, user):
        """POST creates a new TradePlan with auto-calculated sizing."""
        StockFactory(ticker="TC1")

        response = auth_client.post(
            self.TRADES_URL,
            {
                "stock_ticker": "TC1",
                "entry_price": "50.0000",
                "stop_loss": "48.0000",
                "target_price": "54.0000",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_201_CREATED
        assert TradePlan.objects.filter(user=user).count() == 1

    @pytest.mark.django_db
    def test_list_trade_plans(self, auth_client, user):
        """GET returns the user's trade plans."""
        stock = StockFactory(ticker="TL1")
        TradePlanFactory(user=user, stock=stock, setup=None)

        response = auth_client.get(self.TRADES_URL)
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["count"] == 1

    @pytest.mark.django_db
    def test_retrieve_trade_plan(self, auth_client, user):
        """GET detail returns full trade plan."""
        stock = StockFactory(ticker="TR1")
        plan = TradePlanFactory(user=user, stock=stock, setup=None)

        response = auth_client.get(f"{self.TRADES_URL}{plan.pk}/")
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["id"] == plan.pk

    @pytest.mark.django_db
    def test_user_isolation(self, auth_client, user):
        """Users cannot see other users' trade plans."""
        other_user = UserFactory(email="other@penelope.test")
        stock = StockFactory(ticker="ISO1")
        TradePlanFactory(user=other_user, stock=stock, setup=None)

        response = auth_client.get(self.TRADES_URL)
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["count"] == 0

    @pytest.mark.django_db
    def test_activate_trade_plan(self, auth_client, user):
        """POST /activate/ sets status to ACTIVE and records entry price."""
        stock = StockFactory(ticker="ACT1")
        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.PLANNED,
            setup=None,
        )

        response = auth_client.post(
            f"{self.TRADES_URL}{plan.pk}/activate/",
            {"actual_entry_price": "50.5000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        plan.refresh_from_db()
        assert plan.status == TradeStatus.ACTIVE
        assert plan.actual_entry_price == Decimal("50.5000")

    @pytest.mark.django_db
    def test_close_trade_plan_with_profit(self, auth_client, user):
        """POST /close/ calculates P&L and sets CLOSED_WIN."""
        stock = StockFactory(ticker="CL1")
        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            actual_entry_price=Decimal("50.0000"),
            entry_price=Decimal("50.0000"),
            shares=100,
            setup=None,
        )

        response = auth_client.post(
            f"{self.TRADES_URL}{plan.pk}/close/",
            {"actual_exit_price": "55.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        plan.refresh_from_db()
        assert plan.status == TradeStatus.CLOSED_WIN
        # P&L = (55 - 50) * 100 = $500
        assert plan.actual_pnl == Decimal("500.00")

    @pytest.mark.django_db
    def test_close_trade_plan_with_loss(self, auth_client, user):
        """POST /close/ with exit below entry sets CLOSED_LOSS."""
        stock = StockFactory(ticker="CL2")
        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            actual_entry_price=Decimal("50.0000"),
            entry_price=Decimal("50.0000"),
            shares=100,
            setup=None,
        )

        response = auth_client.post(
            f"{self.TRADES_URL}{plan.pk}/close/",
            {"actual_exit_price": "47.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        plan.refresh_from_db()
        assert plan.status == TradeStatus.CLOSED_LOSS
        # P&L = (47 - 50) * 100 = -$300
        assert plan.actual_pnl == Decimal("-300.00")

    @pytest.mark.django_db
    def test_cannot_activate_already_active(self, auth_client, user):
        """Activating an already ACTIVE plan returns 400."""
        stock = StockFactory(ticker="ACT2")
        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            setup=None,
        )

        response = auth_client.post(
            f"{self.TRADES_URL}{plan.pk}/activate/",
            {"actual_entry_price": "50.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_cannot_close_planned_trade(self, auth_client, user):
        """Closing a PLANNED trade returns 400."""
        stock = StockFactory(ticker="CL3")
        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.PLANNED,
            setup=None,
        )

        response = auth_client.post(
            f"{self.TRADES_URL}{plan.pk}/close/",
            {"actual_exit_price": "55.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_delete_planned_trade(self, auth_client, user):
        """DELETE removes a PLANNED trade."""
        stock = StockFactory(ticker="DEL1")
        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.PLANNED,
            setup=None,
        )

        response = auth_client.delete(f"{self.TRADES_URL}{plan.pk}/")
        assert response.status_code == http_status.HTTP_204_NO_CONTENT
        assert not TradePlan.objects.filter(pk=plan.pk).exists()

    @pytest.mark.django_db
    def test_cannot_delete_active_trade(self, auth_client, user):
        """DELETE of an ACTIVE trade returns 400."""
        stock = StockFactory(ticker="DEL2")
        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            setup=None,
        )

        response = auth_client.delete(f"{self.TRADES_URL}{plan.pk}/")
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_delete_closed_win_trade(self, auth_client, user):
        """DELETE removes a CLOSED_WIN trade."""
        stock = StockFactory(ticker="DEL3")
        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.CLOSED_WIN,
            actual_pnl=Decimal("100.00"),
            setup=None,
        )

        response = auth_client.delete(f"{self.TRADES_URL}{plan.pk}/")
        assert response.status_code == http_status.HTTP_204_NO_CONTENT
        assert not TradePlan.objects.filter(pk=plan.pk).exists()

    @pytest.mark.django_db
    def test_delete_closed_loss_trade(self, auth_client, user):
        """DELETE removes a CLOSED_LOSS trade."""
        stock = StockFactory(ticker="DEL4")
        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.CLOSED_LOSS,
            actual_pnl=Decimal("-50.00"),
            setup=None,
        )

        response = auth_client.delete(f"{self.TRADES_URL}{plan.pk}/")
        assert response.status_code == http_status.HTTP_204_NO_CONTENT
        assert not TradePlan.objects.filter(pk=plan.pk).exists()

    @pytest.mark.django_db
    def test_delete_cancelled_trade(self, auth_client, user):
        """DELETE removes a CANCELLED trade."""
        stock = StockFactory(ticker="DEL5")
        plan = TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.CANCELLED,
            setup=None,
        )

        response = auth_client.delete(f"{self.TRADES_URL}{plan.pk}/")
        assert response.status_code == http_status.HTTP_204_NO_CONTENT
        assert not TradePlan.objects.filter(pk=plan.pk).exists()

    @pytest.mark.django_db
    def test_from_setup_creates_plan(self, auth_client, user):
        """POST /from-setup/{id}/ creates a plan from a setup."""
        stock = StockFactory(ticker="FS1")
        setup = SetupFactory(
            stock=stock,
            suggested_entry=Decimal("100.0000"),
            suggested_stop=Decimal("95.0000"),
            suggested_target=Decimal("110.0000"),
        )

        response = auth_client.post(
            f"{self.TRADES_URL}from-setup/{setup.pk}/",
            format="json",
        )
        assert response.status_code == http_status.HTTP_201_CREATED
        assert response.data["stock"]["ticker"] == "FS1"
        assert TradePlan.objects.filter(user=user, setup=setup).exists()

    @pytest.mark.django_db
    def test_create_with_setup_id(self, auth_client, user):
        """POST with setup_id associates the setup but uses user-provided levels."""
        stock = StockFactory(ticker="SID1")
        setup = SetupFactory(
            stock=stock,
            suggested_entry=Decimal("100.0000"),
            suggested_stop=Decimal("95.0000"),
            suggested_target=Decimal("110.0000"),
        )

        response = auth_client.post(
            self.TRADES_URL,
            {
                "stock_ticker": "SID1",
                "entry_price": "102.0000",
                "stop_loss": "97.0000",
                "target_price": "115.0000",
                "setup_id": setup.pk,
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_201_CREATED
        plan = TradePlan.objects.get(user=user, setup=setup)
        assert plan.setup == setup
        # User-provided levels, not setup's original values
        assert plan.entry_price == Decimal("102.0000")
        assert plan.stop_loss == Decimal("97.0000")
        assert plan.target_price == Decimal("115.0000")

    @pytest.mark.django_db
    def test_create_with_invalid_setup_id(self, auth_client, user):
        """POST with nonexistent setup_id returns 400."""
        StockFactory(ticker="SID2")
        response = auth_client.post(
            self.TRADES_URL,
            {
                "stock_ticker": "SID2",
                "entry_price": "50.0000",
                "stop_loss": "48.0000",
                "target_price": "54.0000",
                "setup_id": 99999,
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_create_with_risk_percent(self, auth_client, user):
        """POST with custom risk_percent uses it instead of user default."""
        stock = StockFactory(ticker="RP1")
        response = auth_client.post(
            self.TRADES_URL,
            {
                "stock_ticker": "RP1",
                "entry_price": "50.0000",
                "stop_loss": "48.0000",
                "target_price": "54.0000",
                "risk_percent": "2.00",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_201_CREATED
        plan = TradePlan.objects.get(user=user, stock=stock)
        # 2% of $10,000 = $200 max risk, $2/share risk => 100 shares
        assert plan.shares == 100
        assert plan.risk_amount == Decimal("200.00")

    @pytest.mark.django_db
    def test_risk_summary_endpoint(self, auth_client, user):
        """GET /risk-summary/ returns risk metrics."""
        response = auth_client.get(f"{self.TRADES_URL}risk-summary/")
        assert response.status_code == http_status.HTTP_200_OK
        assert "total_risk" in response.data
        assert "warnings" in response.data
        assert "sector_breakdown" in response.data


# ---------------------------------------------------------------------------
# PositionSizingService -- Edge Cases
# ---------------------------------------------------------------------------


class TestPositionSizingEdgeCases:

    def test_huge_account_size(self):
        """Large account should work without overflow."""
        result = PositionSizingService.calculate_position_size(
            account_size=10_000_000, risk_percent=0.5, entry_price=500, stop_loss=490,
        )
        assert result["shares"] > 0
        assert result["risk_amount"] > 0

    def test_tiny_risk_per_share(self):
        """Very small risk per share should still compute shares."""
        result = PositionSizingService.calculate_position_size(
            account_size=10000, risk_percent=1, entry_price=100, stop_loss=99.99,
        )
        assert result["shares"] > 0

    def test_target_below_entry_raises(self):
        """Target price at or below entry should raise ValueError."""
        with pytest.raises(ValueError, match="above entry"):
            PositionSizingService.calculate_position_size(
                account_size=10000, risk_percent=1, entry_price=50, stop_loss=48,
                target_price=49,
            )

    def test_zero_account_size_raises(self):
        """Zero account size should raise ValueError."""
        with pytest.raises(ValueError, match="positive"):
            PositionSizingService.calculate_position_size(
                account_size=0, risk_percent=1, entry_price=50, stop_loss=48,
            )

    def test_negative_entry_price_raises(self):
        """Negative entry price should raise ValueError."""
        with pytest.raises(ValueError, match="positive"):
            PositionSizingService.calculate_position_size(
                account_size=10000, risk_percent=1, entry_price=-50, stop_loss=-52,
            )


# ---------------------------------------------------------------------------
# RiskManagerService -- Edge Cases
# ---------------------------------------------------------------------------


class TestRiskManagerEdgeCases:

    @pytest.mark.django_db
    def test_empty_portfolio_returns_zero_risk(self, user):
        """Empty portfolio should have zero total risk."""
        result = RiskManagerService.check_portfolio_risk(user)
        assert result["total_risk"] == Decimal("0.00")
        assert result["total_risk_percent"] == Decimal("0")
        assert result["active_count"] == 0
        assert result["sector_breakdown"] == {}

    @pytest.mark.django_db
    def test_prospective_plan_included(self, user):
        """A prospective (unsaved) plan should be included in calculations."""
        stock = StockFactory(ticker="PROSP1")
        plan = TradePlan(
            user=user, stock=stock, entry_price=Decimal("50.0000"),
            stop_loss=Decimal("48.0000"), target_price=Decimal("54.0000"),
            shares=50, risk_amount=Decimal("100.00"),
            risk_reward_ratio=Decimal("2.00"), status=TradeStatus.PLANNED,
        )
        result = RiskManagerService.check_portfolio_risk(user, new_plan=plan)
        assert result["active_count"] == 1
        assert result["total_risk"] == Decimal("100.00")

    @pytest.mark.django_db
    def test_risk_summary_includes_pnl(self, user):
        """Risk summary should include total_pnl and total_active_positions."""
        result = RiskManagerService.get_risk_summary(user)
        assert "total_pnl" in result
        assert "total_active_positions" in result

    @pytest.mark.django_db
    def test_risk_summary_skips_stock_with_no_bar_data(self, user):
        """Stocks with no DailyBar data should be skipped in PnL calculation."""
        stock = StockFactory(ticker="NOBAR")
        TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            actual_entry_price=Decimal("50.0000"),
            entry_price=Decimal("50.0000"),
            shares=100,
            risk_amount=Decimal("200.00"),
            setup=None,
        )
        result = RiskManagerService.get_risk_summary(user)
        assert result["total_active_positions"] == 1
        assert result["total_pnl"] == Decimal("0.00")

    @pytest.mark.django_db
    def test_risk_summary_with_bar_data(self, user):
        """Risk summary computes PnL from latest bar close vs entry."""
        stock = StockFactory(ticker="HASBAR")
        DailyBarFactory(stock=stock, close=Decimal("55.0000"))
        TradePlanFactory(
            user=user,
            stock=stock,
            status=TradeStatus.ACTIVE,
            actual_entry_price=Decimal("50.0000"),
            entry_price=Decimal("50.0000"),
            shares=100,
            risk_amount=Decimal("200.00"),
            setup=None,
        )
        result = RiskManagerService.get_risk_summary(user)
        assert result["total_pnl"] == Decimal("500.00")


# ---------------------------------------------------------------------------
# TradePlanCreateSerializer -- Price Validation
# ---------------------------------------------------------------------------


class TestTradePlanCreateValidation:

    @pytest.mark.django_db
    def test_zero_entry_price_rejected(self, auth_client, user):
        """Entry price of 0 should be rejected."""
        StockFactory(ticker="ZP1")
        response = auth_client.post(
            "/api/v1/trade-plans/",
            {
                "stock_ticker": "ZP1",
                "entry_price": "0.0000",
                "stop_loss": "-1.0000",
                "target_price": "5.0000",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_negative_entry_price_rejected(self, auth_client, user):
        """Negative entry price should be rejected."""
        StockFactory(ticker="NP1")
        response = auth_client.post(
            "/api/v1/trade-plans/",
            {
                "stock_ticker": "NP1",
                "entry_price": "-50.0000",
                "stop_loss": "-52.0000",
                "target_price": "10.0000",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_zero_stop_loss_rejected(self, auth_client, user):
        """Stop loss of 0 should be rejected."""
        StockFactory(ticker="ZS1")
        response = auth_client.post(
            "/api/v1/trade-plans/",
            {
                "stock_ticker": "ZS1",
                "entry_price": "50.0000",
                "stop_loss": "0.0000",
                "target_price": "54.0000",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_zero_target_price_rejected(self, auth_client, user):
        """Target price of 0 should be rejected."""
        StockFactory(ticker="ZT1")
        response = auth_client.post(
            "/api/v1/trade-plans/",
            {
                "stock_ticker": "ZT1",
                "entry_price": "50.0000",
                "stop_loss": "48.0000",
                "target_price": "0.0000",
            },
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST


# ---------------------------------------------------------------------------
# PortfolioAnalyticsService
# ---------------------------------------------------------------------------


class TestPortfolioAnalyticsService:

    @pytest.mark.django_db
    def test_empty_trades_returns_defaults(self, user):
        """No closed trades should return zero/empty analytics."""
        result = PortfolioAnalyticsService.get_analytics(user)
        assert result["total_trades"] == 0
        assert result["total_pnl"] == 0
        assert result["win_count"] == 0
        assert result["loss_count"] == 0
        assert result["win_rate"] == 0
        assert result["avg_r_multiple"] is None
        assert result["profit_factor"] is None
        assert result["avg_holding_days"] is None
        assert result["best_trade"] is None
        assert result["worst_trade"] is None
        assert result["performance_by_setup"] == {}
        assert result["performance_by_sector"] == {}
        assert result["equity_curve"] == []

    @pytest.mark.django_db
    def test_win_rate_calculation(self, user):
        """Win rate with 2 wins and 1 loss should be 66.7%."""
        for i in range(2):
            TradePlanFactory(
                user=user,
                stock=StockFactory(ticker=f"W{i}"),
                status=TradeStatus.CLOSED_WIN,
                actual_pnl=Decimal("100.00"),
                setup=None,
            )
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="L0"),
            status=TradeStatus.CLOSED_LOSS,
            actual_pnl=Decimal("-50.00"),
            setup=None,
        )

        result = PortfolioAnalyticsService.get_analytics(user)
        assert result["total_trades"] == 3
        assert result["win_count"] == 2
        assert result["loss_count"] == 1
        assert result["win_rate"] == 66.7

    @pytest.mark.django_db
    def test_profit_factor_with_zero_losses(self, user):
        """Profit factor with zero gross losses should return None."""
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="PF1"),
            status=TradeStatus.CLOSED_WIN,
            actual_pnl=Decimal("500.00"),
            setup=None,
        )

        result = PortfolioAnalyticsService.get_analytics(user)
        assert result["profit_factor"] is None

    @pytest.mark.django_db
    def test_profit_factor_calculation(self, user):
        """Profit factor = gross wins / abs(gross losses)."""
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="PF2"),
            status=TradeStatus.CLOSED_WIN,
            actual_pnl=Decimal("300.00"),
            setup=None,
        )
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="PF3"),
            status=TradeStatus.CLOSED_LOSS,
            actual_pnl=Decimal("-100.00"),
            setup=None,
        )

        result = PortfolioAnalyticsService.get_analytics(user)
        assert result["profit_factor"] == 3.0

    @pytest.mark.django_db
    def test_best_and_worst_trade(self, user):
        """Best/worst trade should reflect highest/lowest PnL."""
        stock_best = StockFactory(ticker="BEST")
        stock_worst = StockFactory(ticker="WORST")
        TradePlanFactory(
            user=user, stock=stock_best,
            status=TradeStatus.CLOSED_WIN,
            actual_pnl=Decimal("500.00"),
            setup=None,
        )
        TradePlanFactory(
            user=user, stock=stock_worst,
            status=TradeStatus.CLOSED_LOSS,
            actual_pnl=Decimal("-200.00"),
            setup=None,
        )

        result = PortfolioAnalyticsService.get_analytics(user)
        assert result["best_trade"]["ticker"] == "BEST"
        assert result["best_trade"]["pnl"] == 500.0
        assert result["worst_trade"]["ticker"] == "WORST"
        assert result["worst_trade"]["pnl"] == -200.0

    @pytest.mark.django_db
    def test_performance_by_sector(self, user):
        """Sector performance groups trades by stock sector."""
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="TECH1", sector="Technology"),
            status=TradeStatus.CLOSED_WIN,
            actual_pnl=Decimal("100.00"),
            setup=None,
        )
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="HLTH1", sector="Healthcare"),
            status=TradeStatus.CLOSED_LOSS,
            actual_pnl=Decimal("-50.00"),
            setup=None,
        )

        result = PortfolioAnalyticsService.get_analytics(user)
        assert "Technology" in result["performance_by_sector"]
        assert "Healthcare" in result["performance_by_sector"]
        assert result["performance_by_sector"]["Technology"]["count"] == 1
        assert result["performance_by_sector"]["Technology"]["wins"] == 1

    @pytest.mark.django_db
    def test_equity_curve(self, user):
        """Equity curve should show cumulative PnL progression."""
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="EC1"),
            status=TradeStatus.CLOSED_WIN,
            actual_pnl=Decimal("100.00"),
            setup=None,
        )
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="EC2"),
            status=TradeStatus.CLOSED_LOSS,
            actual_pnl=Decimal("-30.00"),
            setup=None,
        )

        result = PortfolioAnalyticsService.get_analytics(user)
        assert len(result["equity_curve"]) >= 1
        last_point = result["equity_curve"][-1]
        assert last_point["cumulative_pnl"] == 70.0

    @pytest.mark.django_db
    def test_r_multiple_averaging(self, user):
        """Average R-multiple from trades with known risk amounts."""
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="RM1"),
            status=TradeStatus.CLOSED_WIN,
            actual_pnl=Decimal("200.00"),
            risk_amount=Decimal("100.00"),
            setup=None,
        )
        TradePlanFactory(
            user=user,
            stock=StockFactory(ticker="RM2"),
            status=TradeStatus.CLOSED_LOSS,
            actual_pnl=Decimal("-100.00"),
            risk_amount=Decimal("100.00"),
            setup=None,
        )

        result = PortfolioAnalyticsService.get_analytics(user)
        # R-multiples: 2.0 and -1.0, avg = 0.5
        assert result["avg_r_multiple"] == 0.5


# ---------------------------------------------------------------------------
# SuggestLevelsService
# ---------------------------------------------------------------------------


class TestSuggestLevelsService:

    @pytest.mark.django_db
    def test_pullback_ma_branch(self, user):
        """PULLBACK_MA uses EMA-20 minus 0.5x ATR for stop."""
        stock = StockFactory(ticker="SLS1")
        base_date = date.today()
        for i in range(10):
            DailyBarFactory(
                stock=stock,
                time=base_date - timedelta(days=i),
                close=Decimal("100.0000"),
                low=Decimal("98.0000"),
                high=Decimal("102.0000"),
                atr_14=Decimal("2.0000"),
                ema_20=Decimal("99.0000"),
                ema_50=Decimal("97.0000"),
            )
        from apps.trades.services.suggest_levels import SuggestLevelsService

        result = SuggestLevelsService.suggest(
            ticker="SLS1", entry_price=Decimal("100.0000"), setup_type="PULLBACK_MA"
        )
        assert result["suggested_stop"] > 0
        assert result["suggested_target"] > result["suggested_stop"]

    @pytest.mark.django_db
    def test_breakout_branch(self, user):
        """BREAKOUT uses breakout candle low or 1x ATR below entry."""
        stock = StockFactory(ticker="SLS2")
        base_date = date.today()
        for i in range(10):
            DailyBarFactory(
                stock=stock,
                time=base_date - timedelta(days=i),
                close=Decimal("100.0000"),
                low=Decimal("97.0000"),
                high=Decimal("103.0000"),
                atr_14=Decimal("3.0000"),
                ema_20=Decimal("99.0000"),
                ema_50=Decimal("97.0000"),
            )
        from apps.trades.services.suggest_levels import SuggestLevelsService

        result = SuggestLevelsService.suggest(
            ticker="SLS2", entry_price=Decimal("100.0000"), setup_type="BREAKOUT"
        )
        assert result["suggested_stop"] > 0
        assert "breakout" in result["stop_reasoning"].lower() or "ATR" in result["stop_reasoning"]

    @pytest.mark.django_db
    def test_clamp_logic_max_10_percent(self, user):
        """Stop should be clamped to at most 10% below entry."""
        stock = StockFactory(ticker="SLS3")
        base_date = date.today()
        for i in range(10):
            DailyBarFactory(
                stock=stock,
                time=base_date - timedelta(days=i),
                close=Decimal("100.0000"),
                low=Decimal("50.0000"),
                high=Decimal("120.0000"),
                atr_14=Decimal("20.0000"),
                ema_20=Decimal("90.0000"),
                ema_50=Decimal("85.0000"),
            )
        from apps.trades.services.suggest_levels import SuggestLevelsService

        result = SuggestLevelsService.suggest(
            ticker="SLS3", entry_price=Decimal("100.0000")
        )
        # Stop should not be more than 10% below entry
        assert float(result["suggested_stop"]) >= 90.0

    @pytest.mark.django_db
    def test_insufficient_data_raises(self, user):
        """Fewer than 5 bars should raise ValueError."""
        stock = StockFactory(ticker="SLS4")
        base_date = date.today()
        for i in range(3):
            DailyBarFactory(stock=stock, time=base_date - timedelta(days=i))
        from apps.trades.services.suggest_levels import SuggestLevelsService

        with pytest.raises(ValueError, match="Insufficient"):
            SuggestLevelsService.suggest(
                ticker="SLS4", entry_price=Decimal("100.0000")
            )


# ---------------------------------------------------------------------------
# SuggestLevels API
# ---------------------------------------------------------------------------


class TestSuggestLevelsAPI:

    SUGGEST_URL = "/api/v1/trade-plans/suggest/"

    @pytest.mark.django_db
    def test_suggest_happy_path(self, auth_client, user):
        """POST /suggest/ returns suggested levels."""
        stock = StockFactory(ticker="SAPI1")
        base_date = date.today()
        for i in range(10):
            DailyBarFactory(
                stock=stock,
                time=base_date - timedelta(days=i),
                close=Decimal("100.0000"),
                low=Decimal("98.0000"),
                high=Decimal("102.0000"),
                atr_14=Decimal("2.0000"),
                ema_20=Decimal("99.0000"),
                ema_50=Decimal("97.0000"),
            )
        response = auth_client.post(
            self.SUGGEST_URL,
            {"ticker": "SAPI1", "entry_price": "100.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        assert "suggested_stop" in response.data
        assert "suggested_target" in response.data

    @pytest.mark.django_db
    def test_suggest_nonexistent_ticker(self, auth_client, user):
        """POST /suggest/ with unknown ticker returns 400."""
        response = auth_client.post(
            self.SUGGEST_URL,
            {"ticker": "ZZZZZ", "entry_price": "100.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST


# ---------------------------------------------------------------------------
# TradePlan PATCH (Update)
# ---------------------------------------------------------------------------


class TestTradePlanUpdate:

    TRADES_URL = "/api/v1/trade-plans/"

    @pytest.mark.django_db
    def test_patch_happy_path(self, auth_client, user):
        """PATCH updates editable fields and recalculates sizing."""
        stock = StockFactory(ticker="UP1")
        plan = TradePlanFactory(
            user=user, stock=stock, setup=None,
            entry_price=Decimal("50.0000"),
            stop_loss=Decimal("48.0000"),
            target_price=Decimal("54.0000"),
            status=TradeStatus.PLANNED,
        )

        response = auth_client.patch(
            f"{self.TRADES_URL}{plan.pk}/",
            {"entry_price": "52.0000", "stop_loss": "49.0000", "target_price": "58.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        plan.refresh_from_db()
        assert plan.entry_price == Decimal("52.0000")
        assert plan.stop_loss == Decimal("49.0000")
        assert plan.target_price == Decimal("58.0000")
        assert plan.shares > 0

    @pytest.mark.django_db
    def test_patch_returns_full_detail(self, auth_client, user):
        """PATCH response should include full detail fields (stock nested, etc)."""
        stock = StockFactory(ticker="UP2")
        plan = TradePlanFactory(
            user=user, stock=stock, setup=None,
            entry_price=Decimal("50.0000"),
            stop_loss=Decimal("48.0000"),
            target_price=Decimal("54.0000"),
            status=TradeStatus.PLANNED,
        )

        response = auth_client.patch(
            f"{self.TRADES_URL}{plan.pk}/",
            {"notes": "Updated notes"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_200_OK
        # Should have full detail fields
        assert "stock" in response.data
        assert "id" in response.data["stock"]
        assert "risk_amount" in response.data

    @pytest.mark.django_db
    def test_patch_invalid_prices(self, auth_client, user):
        """PATCH with entry <= stop returns 400."""
        stock = StockFactory(ticker="UP3")
        plan = TradePlanFactory(
            user=user, stock=stock, setup=None,
            entry_price=Decimal("50.0000"),
            stop_loss=Decimal("48.0000"),
            target_price=Decimal("54.0000"),
            status=TradeStatus.PLANNED,
        )

        response = auth_client.patch(
            f"{self.TRADES_URL}{plan.pk}/",
            {"entry_price": "47.0000"},
            format="json",
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST


# ---------------------------------------------------------------------------
# TradePlan Cancel
# ---------------------------------------------------------------------------


class TestTradePlanCancel:

    TRADES_URL = "/api/v1/trade-plans/"

    @pytest.mark.django_db
    def test_cancel_planned_trade(self, auth_client, user):
        """POST /cancel/ sets PLANNED trade to CANCELLED."""
        stock = StockFactory(ticker="CAN1")
        plan = TradePlanFactory(
            user=user, stock=stock, setup=None,
            status=TradeStatus.PLANNED,
        )

        response = auth_client.post(f"{self.TRADES_URL}{plan.pk}/cancel/")
        assert response.status_code == http_status.HTTP_200_OK
        plan.refresh_from_db()
        assert plan.status == TradeStatus.CANCELLED

    @pytest.mark.django_db
    def test_cancel_active_trade_fails(self, auth_client, user):
        """POST /cancel/ on ACTIVE trade returns 400."""
        stock = StockFactory(ticker="CAN2")
        plan = TradePlanFactory(
            user=user, stock=stock, setup=None,
            status=TradeStatus.ACTIVE,
        )

        response = auth_client.post(f"{self.TRADES_URL}{plan.pk}/cancel/")
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_cancel_closed_trade_fails(self, auth_client, user):
        """POST /cancel/ on CLOSED_WIN trade returns 400."""
        stock = StockFactory(ticker="CAN3")
        plan = TradePlanFactory(
            user=user, stock=stock, setup=None,
            status=TradeStatus.CLOSED_WIN,
        )

        response = auth_client.post(f"{self.TRADES_URL}{plan.pk}/cancel/")
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST


# ---------------------------------------------------------------------------
# Zero Shares
# ---------------------------------------------------------------------------


class TestZeroShares:

    TRADES_URL = "/api/v1/trade-plans/"

    @pytest.mark.django_db
    def test_zero_shares_returns_400(self, auth_client, user):
        """Creating a plan where account is too small yields 400."""
        # Account = $10,000, risk 1% = $100 max risk
        # Entry $500, stop $400 => $100 risk/share => 1 share (not zero)
        # Entry $500, stop $499 => $1 risk/share => 100 shares (not zero)
        # Need entry-stop so large that shares = 0
        # Entry $500, stop $200 => $300 risk/share, $100 budget => 0 shares
        StockFactory(ticker="ZSH1")
        response = auth_client.post(
            self.TRADES_URL,
            {
                "stock_ticker": "ZSH1",
                "entry_price": "5000.0000",
                "stop_loss": "1000.0000",
                "target_price": "6000.0000",
                "risk_percent": "0.50",
            },
            format="json",
        )
        # risk = $10,000 * 0.5% = $50, risk_per_share = $4,000, shares = 0
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST
