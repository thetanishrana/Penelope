"""
Tests for the market_data app.

Covers Stock and DailyBar models, IndicatorService, StockViewSet,
bars endpoint, and health check.
"""

from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

import pytest
from django.db import IntegrityError
from rest_framework import status as http_status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.market_data.factories import (
    DailyBarFactory,
    StockFactory,
    UserFactory,
)
from apps.market_data.models import DailyBar, Stock
from apps.market_data.services.indicators import IndicatorService


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def user(db):
    return UserFactory()


@pytest.fixture
def auth_client(api_client, user):
    refresh = RefreshToken.for_user(user)
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
    return api_client


# ---------------------------------------------------------------------------
# Stock Model
# ---------------------------------------------------------------------------


class TestStockModel:

    @pytest.mark.django_db
    def test_create_stock(self):
        stock = StockFactory(ticker="AAPL", name="Apple Inc")
        assert stock.pk is not None
        assert stock.ticker == "AAPL"
        assert stock.name == "Apple Inc"
        assert stock.is_active is True

    @pytest.mark.django_db
    def test_stock_str(self):
        stock = StockFactory(ticker="MSFT", name="Microsoft Corp")
        assert str(stock) == "MSFT - Microsoft Corp"

    @pytest.mark.django_db
    def test_unique_ticker_constraint(self):
        StockFactory(ticker="GOOG")
        with pytest.raises(IntegrityError):
            StockFactory(ticker="GOOG")

    @pytest.mark.django_db
    def test_stock_ordering(self):
        StockFactory(ticker="ZZZ")
        StockFactory(ticker="AAA")
        tickers = list(Stock.objects.values_list("ticker", flat=True))
        assert tickers == sorted(tickers)


# ---------------------------------------------------------------------------
# DailyBar Model
# ---------------------------------------------------------------------------


class TestDailyBarModel:

    @pytest.mark.django_db
    def test_create_daily_bar(self):
        bar = DailyBarFactory()
        assert bar.pk is not None
        assert bar.open == Decimal("150.0000")
        assert bar.volume == 1_500_000

    @pytest.mark.django_db
    def test_daily_bar_str(self):
        stock = StockFactory(ticker="TSLA")
        today = date.today()
        bar = DailyBarFactory(stock=stock, time=today)
        assert "TSLA" in str(bar)
        assert str(today) in str(bar)

    @pytest.mark.django_db
    def test_unique_together_stock_time(self):
        stock = StockFactory(ticker="META")
        today = date.today()
        DailyBarFactory(stock=stock, time=today)
        with pytest.raises(IntegrityError):
            DailyBarFactory(stock=stock, time=today)

    @pytest.mark.django_db
    def test_different_stocks_same_date_ok(self):
        today = date.today()
        DailyBarFactory(stock=StockFactory(ticker="FB"), time=today)
        DailyBarFactory(stock=StockFactory(ticker="TWTR"), time=today)
        assert DailyBar.objects.filter(time=today).count() == 2


# ---------------------------------------------------------------------------
# IndicatorService
# ---------------------------------------------------------------------------


class TestIndicatorService:

    @pytest.mark.django_db
    def test_compute_all_indicators_with_sufficient_data(self):
        """With 60+ bars, indicators should be computed and persisted."""
        stock = StockFactory(ticker="IND1")
        base_date = date.today() - timedelta(days=100)

        # Create 60 bars with incrementing close prices.
        for i in range(60):
            bar_date = base_date + timedelta(days=i)
            close = Decimal(str(100 + i * 0.5))
            DailyBarFactory(
                stock=stock,
                time=bar_date,
                open=close - Decimal("1"),
                high=close + Decimal("2"),
                low=close - Decimal("2"),
                close=close,
                volume=1_000_000 + i * 10000,
                # Clear indicator fields so we can verify they get populated.
                ema_9=None,
                ema_20=None,
                ema_50=None,
                ema_200=None,
                rsi_14=None,
                macd_line=None,
                macd_signal=None,
                macd_histogram=None,
                bb_upper=None,
                bb_middle=None,
                bb_lower=None,
                atr_14=None,
                volume_sma_20=None,
                relative_volume=None,
            )

        service = IndicatorService()
        updated_count = service.compute_all_indicators(stock)

        assert updated_count > 0

        # Verify the last bar has indicator values populated.
        last_bar = DailyBar.objects.filter(stock=stock).order_by("-time").first()
        assert last_bar.ema_9 is not None
        assert last_bar.ema_20 is not None
        assert last_bar.ema_50 is not None
        assert last_bar.rsi_14 is not None
        assert last_bar.macd_line is not None
        assert last_bar.bb_upper is not None
        assert last_bar.atr_14 is not None
        assert last_bar.volume_sma_20 is not None

    @pytest.mark.django_db
    def test_compute_all_indicators_insufficient_data(self):
        """With fewer than MIN_BARS_REQUIRED bars, returns 0."""
        stock = StockFactory(ticker="IND2")
        base_date = date.today() - timedelta(days=10)

        for i in range(10):
            DailyBarFactory(
                stock=stock,
                time=base_date + timedelta(days=i),
                ema_9=None,
                ema_20=None,
                ema_50=None,
                ema_200=None,
                rsi_14=None,
                macd_line=None,
                macd_signal=None,
                macd_histogram=None,
                bb_upper=None,
                bb_middle=None,
                bb_lower=None,
                atr_14=None,
                volume_sma_20=None,
                relative_volume=None,
            )

        service = IndicatorService()
        count = service.compute_all_indicators(stock)
        assert count == 0

    @pytest.mark.django_db
    def test_ema_ordering_with_uptrend_data(self):
        """In a steady uptrend, shorter EMAs should be above longer ones."""
        stock = StockFactory(ticker="IND3")
        base_date = date.today() - timedelta(days=70)

        for i in range(65):
            bar_date = base_date + timedelta(days=i)
            # Strong uptrend: close increases linearly.
            close = Decimal(str(100 + i * 2))
            DailyBarFactory(
                stock=stock,
                time=bar_date,
                open=close - Decimal("1"),
                high=close + Decimal("2"),
                low=close - Decimal("2"),
                close=close,
                volume=1_000_000,
                ema_9=None,
                ema_20=None,
                ema_50=None,
                ema_200=None,
                rsi_14=None,
                macd_line=None,
                macd_signal=None,
                macd_histogram=None,
                bb_upper=None,
                bb_middle=None,
                bb_lower=None,
                atr_14=None,
                volume_sma_20=None,
                relative_volume=None,
            )

        service = IndicatorService()
        service.compute_all_indicators(stock)

        last_bar = DailyBar.objects.filter(stock=stock).order_by("-time").first()
        # In an uptrend, EMA 9 > EMA 20 > EMA 50.
        assert last_bar.ema_9 > last_bar.ema_20
        assert last_bar.ema_20 > last_bar.ema_50

    @pytest.mark.django_db
    def test_compute_indicators_batch(self):
        """compute_indicators_batch processes multiple stocks."""
        stock1 = StockFactory(ticker="BATCH1")
        stock2 = StockFactory(ticker="BATCH2")
        base_date = date.today() - timedelta(days=100)

        for stock in [stock1, stock2]:
            for i in range(55):
                DailyBarFactory(
                    stock=stock,
                    time=base_date + timedelta(days=i),
                    close=Decimal(str(100 + i)),
                    open=Decimal(str(99 + i)),
                    high=Decimal(str(102 + i)),
                    low=Decimal(str(98 + i)),
                    volume=1_000_000,
                    ema_9=None,
                    ema_20=None,
                    ema_50=None,
                    ema_200=None,
                    rsi_14=None,
                    macd_line=None,
                    macd_signal=None,
                    macd_histogram=None,
                    bb_upper=None,
                    bb_middle=None,
                    bb_lower=None,
                    atr_14=None,
                    volume_sma_20=None,
                    relative_volume=None,
                )

        service = IndicatorService()
        result = service.compute_indicators_batch([stock1.pk, stock2.pk])
        assert result["processed"] == 2
        assert result["errors"] == 0


# ---------------------------------------------------------------------------
# StockViewSet
# ---------------------------------------------------------------------------


class TestStockViewSet:

    STOCKS_URL = "/api/v1/stocks/"

    @pytest.mark.django_db
    def test_list_stocks_paginated(self, auth_client):
        for i in range(25):
            StockFactory(ticker=f"S{i:03d}")

        response = auth_client.get(self.STOCKS_URL)
        assert response.status_code == http_status.HTTP_200_OK
        assert "results" in response.data
        assert "count" in response.data
        assert response.data["count"] == 25
        # Default page size is 20.
        assert len(response.data["results"]) == 20

    @pytest.mark.django_db
    def test_search_by_ticker(self, auth_client):
        StockFactory(ticker="AAPL", name="Apple Inc")
        StockFactory(ticker="MSFT", name="Microsoft Corp")

        response = auth_client.get(self.STOCKS_URL, {"search": "AAPL"})
        assert response.status_code == http_status.HTTP_200_OK
        tickers = [s["ticker"] for s in response.data["results"]]
        assert "AAPL" in tickers
        assert "MSFT" not in tickers

    @pytest.mark.django_db
    def test_search_by_name(self, auth_client):
        StockFactory(ticker="AAPL", name="Apple Inc")
        StockFactory(ticker="MSFT", name="Microsoft Corp")

        response = auth_client.get(self.STOCKS_URL, {"search": "Apple"})
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["count"] == 1
        assert response.data["results"][0]["ticker"] == "AAPL"

    @pytest.mark.django_db
    def test_retrieve_by_ticker(self, auth_client):
        StockFactory(ticker="NVDA", name="NVIDIA Corp")

        response = auth_client.get(f"{self.STOCKS_URL}NVDA/")
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["ticker"] == "NVDA"
        assert response.data["name"] == "NVIDIA Corp"

    @pytest.mark.django_db
    def test_retrieve_nonexistent_ticker_404(self, auth_client):
        response = auth_client.get(f"{self.STOCKS_URL}NONE/")
        assert response.status_code == http_status.HTTP_404_NOT_FOUND

    @pytest.mark.django_db
    def test_filter_by_sector(self, auth_client):
        StockFactory(ticker="TECH1", sector="Technology")
        StockFactory(ticker="HLTH1", sector="Healthcare")

        response = auth_client.get(self.STOCKS_URL, {"sector": "Technology"})
        assert response.status_code == http_status.HTTP_200_OK
        assert all(
            s["sector"] == "Technology" for s in response.data["results"]
        )


# ---------------------------------------------------------------------------
# Bars Endpoint
# ---------------------------------------------------------------------------


class TestBarsEndpoint:

    @pytest.mark.django_db
    def test_bars_returns_ohlcv_data(self, auth_client):
        stock = StockFactory(ticker="BAR1")
        today = date.today()
        DailyBarFactory(stock=stock, time=today)

        response = auth_client.get(
            f"/api/v1/stocks/BAR1/bars/",
            {"start_date": (today - timedelta(days=1)).isoformat(),
             "end_date": today.isoformat()},
        )
        assert response.status_code == http_status.HTTP_200_OK
        assert len(response.data) >= 1
        bar = response.data[0]
        assert "open" in bar
        assert "high" in bar
        assert "low" in bar
        assert "close" in bar
        assert "volume" in bar

    @pytest.mark.django_db
    def test_bars_date_filtering(self, auth_client):
        stock = StockFactory(ticker="BAR2")
        today = date.today()
        DailyBarFactory(stock=stock, time=today)
        DailyBarFactory(stock=stock, time=today - timedelta(days=30))
        DailyBarFactory(stock=stock, time=today - timedelta(days=100))

        # Only request the last 10 days.
        response = auth_client.get(
            f"/api/v1/stocks/BAR2/bars/",
            {
                "start_date": (today - timedelta(days=10)).isoformat(),
                "end_date": today.isoformat(),
            },
        )
        assert response.status_code == http_status.HTTP_200_OK
        # Only the bar within the date range should be returned.
        assert len(response.data) == 1

    @pytest.mark.django_db
    def test_bars_invalid_date_format(self, auth_client):
        stock = StockFactory(ticker="BAR3")
        response = auth_client.get(
            f"/api/v1/stocks/BAR3/bars/",
            {"start_date": "not-a-date"},
        )
        assert response.status_code == http_status.HTTP_400_BAD_REQUEST

    @pytest.mark.django_db
    def test_bars_default_date_range(self, auth_client):
        """Without date params, defaults to last 90 days."""
        stock = StockFactory(ticker="BAR4")
        today = date.today()
        DailyBarFactory(stock=stock, time=today)
        DailyBarFactory(stock=stock, time=today - timedelta(days=50))

        response = auth_client.get(
            f"/api/v1/stocks/BAR4/bars/"
        )
        assert response.status_code == http_status.HTTP_200_OK
        assert len(response.data) == 2


# ---------------------------------------------------------------------------
# Health Check Endpoint
# ---------------------------------------------------------------------------


class TestHealthCheckEndpoint:

    @pytest.mark.django_db
    def test_health_returns_200(self, api_client):
        """Health check requires no authentication."""
        response = api_client.get("/api/v1/health/")
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["status"] == "ok"
        assert "timestamp" in response.data

    @pytest.mark.django_db
    def test_health_no_auth_required(self):
        """Unauthenticated requests to health should succeed."""
        client = APIClient()
        response = client.get("/api/v1/health/")
        assert response.status_code == http_status.HTTP_200_OK


# ---------------------------------------------------------------------------
# Health Check Enhanced
# ---------------------------------------------------------------------------


class TestHealthCheckEnhanced:

    @pytest.mark.django_db
    def test_health_check_includes_db_and_redis(self, api_client):
        """Health check should verify database and redis connectivity."""
        response = api_client.get("/api/v1/health/")
        assert response.status_code == http_status.HTTP_200_OK
        assert "checks" in response.data
        assert "database" in response.data["checks"]
        assert "redis" in response.data["checks"]
