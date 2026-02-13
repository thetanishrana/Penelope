"""
Tests for the setups app.

Covers pattern detectors (PullbackMA, Breakout, MeanReversion,
BullishEngulfing), ScoringService, PreFilterService, and SetupViewSet.
"""

from datetime import date, timedelta
from decimal import Decimal

import pandas as pd
import pytest
from rest_framework import status as http_status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.market_data.factories import (
    DailyBarFactory,
    SetupFactory,
    StockFactory,
    UserFactory,
)
from apps.setups.models import Setup, SetupType
from apps.setups.services.pattern_detectors.base import PatternResult
from apps.setups.services.pattern_detectors.breakout import BreakoutDetector
from apps.setups.services.pattern_detectors.bullish_engulfing import (
    BullishEngulfingDetector,
)
from apps.setups.services.pattern_detectors.mean_reversion import (
    MeanReversionDetector,
)
from apps.setups.services.pattern_detectors.pullback_ma import (
    PullbackMADetector,
)
from apps.setups.services.prefilter import PreFilterService
from apps.setups.services.scoring import ScoringService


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
# Helper: build a DataFrame for pattern detectors
# ---------------------------------------------------------------------------


def _make_df(rows):
    """
    Build a DataFrame from a list of dicts.  Each dict must contain 'time'
    plus OHLCV and indicator fields.
    """
    df = pd.DataFrame(rows)
    if "time" in df.columns:
        df.set_index("time", inplace=True)
    return df


def _pullback_df():
    """
    Build a 55-row DataFrame that satisfies ALL PullbackMADetector conditions:
      - EMA alignment: ema_9 > ema_20 > ema_50
      - Price near EMA 20 (within 1 ATR)
      - Bullish bounce candle: close > open, low near EMA 20
      - Relative volume < 2
      - RSI between 40-65
    """
    base_date = date.today() - timedelta(days=60)
    rows = []
    for i in range(55):
        d = base_date + timedelta(days=i)
        close = 150.0 + i * 0.3
        rows.append({
            "time": d,
            "open": close - 1.0,
            "high": close + 2.0,
            "low": close - 1.5,
            "close": close,
            "volume": 1_000_000,
            "ema_9": close + 1.0,
            "ema_20": close - 0.5,
            "ema_50": close - 3.0,
            "ema_200": close - 15.0,
            "rsi_14": 52.0,
            "atr_14": 3.0,
            "bb_upper": close + 10.0,
            "bb_middle": close,
            "bb_lower": close - 10.0,
            "volume_sma_20": 1_000_000,
            "relative_volume": 1.0,
            "macd_line": 1.0,
            "macd_signal": 0.8,
            "macd_histogram": 0.2,
        })
    return _make_df(rows)


def _no_pullback_df():
    """DataFrame where EMAs are NOT aligned (no uptrend)."""
    base_date = date.today() - timedelta(days=60)
    rows = []
    for i in range(55):
        d = base_date + timedelta(days=i)
        close = 150.0 - i * 0.5
        rows.append({
            "time": d,
            "open": close + 1.0,
            "high": close + 2.0,
            "low": close - 1.0,
            "close": close,
            "volume": 1_000_000,
            "ema_9": close - 2.0,
            "ema_20": close - 1.0,
            "ema_50": close + 1.0,
            "ema_200": close + 5.0,
            "rsi_14": 35.0,
            "atr_14": 3.0,
            "bb_upper": close + 10.0,
            "bb_middle": close,
            "bb_lower": close - 10.0,
            "volume_sma_20": 1_000_000,
            "relative_volume": 1.0,
            "macd_line": -1.0,
            "macd_signal": -0.5,
            "macd_histogram": -0.5,
        })
    return _make_df(rows)


def _breakout_df():
    """
    Build a 25-row DataFrame for breakout detection:
      - 20 bars of tight consolidation (range < 15%)
      - Last bar closes above range_high with rel_vol > 1.5
      - Close > ema_20
      - Not overextended (< 3% above range high)
    """
    base_date = date.today() - timedelta(days=30)
    rows = []
    for i in range(24):
        d = base_date + timedelta(days=i)
        rows.append({
            "time": d,
            "open": 101.0,
            "high": 105.0,
            "low": 100.0,
            "close": 103.0,
            "volume": 800_000,
            "ema_9": 102.5,
            "ema_20": 101.0,
            "ema_50": 98.0,
            "ema_200": 90.0,
            "rsi_14": 55.0,
            "atr_14": 2.0,
            "bb_upper": 108.0,
            "bb_middle": 103.0,
            "bb_lower": 98.0,
            "volume_sma_20": 800_000,
            "relative_volume": 1.0,
            "macd_line": 0.5,
            "macd_signal": 0.3,
            "macd_histogram": 0.2,
        })
    # Last bar: breakout above 105 on high volume.
    d = base_date + timedelta(days=24)
    rows.append({
        "time": d,
        "open": 104.0,
        "high": 107.0,
        "low": 103.5,
        "close": 106.5,
        "volume": 1_600_000,
        "ema_9": 104.0,
        "ema_20": 102.0,
        "ema_50": 98.0,
        "ema_200": 90.0,
        "rsi_14": 62.0,
        "atr_14": 2.0,
        "bb_upper": 108.0,
        "bb_middle": 103.0,
        "bb_lower": 98.0,
        "volume_sma_20": 800_000,
        "relative_volume": 2.0,
        "macd_line": 1.0,
        "macd_signal": 0.5,
        "macd_histogram": 0.5,
    })
    return _make_df(rows)


def _mean_reversion_df():
    """
    Build a 55-row DataFrame for mean-reversion detection:
      - RSI <= 30 (oversold)
      - Close <= BB lower
      - Close > EMA 200 (long-term uptrend)
      - Bullish reversal candle (close > open)
    """
    base_date = date.today() - timedelta(days=60)
    rows = []
    for i in range(54):
        d = base_date + timedelta(days=i)
        rows.append({
            "time": d,
            "open": 100.0,
            "high": 102.0,
            "low": 98.0,
            "close": 100.0,
            "volume": 1_000_000,
            "ema_9": 101.0,
            "ema_20": 102.0,
            "ema_50": 103.0,
            "ema_200": 90.0,
            "rsi_14": 45.0,
            "atr_14": 2.5,
            "bb_upper": 110.0,
            "bb_middle": 102.0,
            "bb_lower": 94.0,
            "volume_sma_20": 1_000_000,
            "relative_volume": 1.0,
            "macd_line": -0.5,
            "macd_signal": -0.3,
            "macd_histogram": -0.2,
        })
    d = base_date + timedelta(days=54)
    rows.append({
        "time": d,
        "open": 92.0,
        "high": 94.0,
        "low": 91.0,
        "close": 93.5,
        "volume": 1_500_000,
        "ema_9": 96.0,
        "ema_20": 98.0,
        "ema_50": 100.0,
        "ema_200": 88.0,
        "rsi_14": 25.0,
        "atr_14": 2.5,
        "bb_upper": 108.0,
        "bb_middle": 100.0,
        "bb_lower": 94.0,
        "volume_sma_20": 1_000_000,
        "relative_volume": 1.5,
        "macd_line": -2.0,
        "macd_signal": -1.5,
        "macd_histogram": -0.5,
    })
    return _make_df(rows)


def _bullish_engulfing_df():
    """
    Build a 55-row DataFrame for bullish engulfing detection:
      - Yesterday: bearish (close < open)
      - Today: bullish (close > open), body engulfs yesterday
      - At support: near EMA 50
      - Close > EMA 200
    """
    base_date = date.today() - timedelta(days=60)
    rows = []
    for i in range(53):
        d = base_date + timedelta(days=i)
        rows.append({
            "time": d,
            "open": 100.0,
            "high": 102.0,
            "low": 98.0,
            "close": 100.0,
            "volume": 1_000_000,
            "ema_9": 100.0,
            "ema_20": 100.0,
            "ema_50": 99.0,
            "ema_200": 90.0,
            "rsi_14": 45.0,
            "atr_14": 2.0,
            "bb_upper": 108.0,
            "bb_middle": 100.0,
            "bb_lower": 92.0,
            "volume_sma_20": 1_000_000,
            "relative_volume": 1.0,
            "macd_line": 0.0,
            "macd_signal": 0.0,
            "macd_histogram": 0.0,
        })
    # Yesterday: bearish candle at support (EMA 50 = 99).
    d_yesterday = base_date + timedelta(days=53)
    rows.append({
        "time": d_yesterday,
        "open": 100.0,
        "high": 101.0,
        "low": 98.5,
        "close": 98.8,
        "volume": 900_000,
        "ema_9": 100.0,
        "ema_20": 100.0,
        "ema_50": 99.0,
        "ema_200": 90.0,
        "rsi_14": 42.0,
        "atr_14": 2.0,
        "bb_upper": 108.0,
        "bb_middle": 100.0,
        "bb_lower": 92.0,
        "volume_sma_20": 1_000_000,
        "relative_volume": 0.9,
        "macd_line": -0.2,
        "macd_signal": -0.1,
        "macd_histogram": -0.1,
    })
    # Today: bullish engulfing candle.
    d_today = base_date + timedelta(days=54)
    rows.append({
        "time": d_today,
        "open": 98.5,
        "high": 101.5,
        "low": 98.3,
        "close": 100.5,
        "volume": 1_400_000,
        "ema_9": 99.8,
        "ema_20": 100.0,
        "ema_50": 99.0,
        "ema_200": 90.0,
        "rsi_14": 48.0,
        "atr_14": 2.0,
        "bb_upper": 108.0,
        "bb_middle": 100.0,
        "bb_lower": 92.0,
        "volume_sma_20": 1_000_000,
        "relative_volume": 1.4,
        "macd_line": 0.1,
        "macd_signal": 0.0,
        "macd_histogram": 0.1,
    })
    return _make_df(rows)


# ---------------------------------------------------------------------------
# PullbackMADetector
# ---------------------------------------------------------------------------


class TestPullbackMADetector:

    def test_pullback_detected(self):
        detector = PullbackMADetector()
        df = _pullback_df()
        result = detector.detect(df, "TEST")
        assert result.detected is True
        assert result.pattern_quality > 0
        assert result.suggested_entry is not None
        assert result.suggested_stop is not None
        assert result.suggested_target is not None
        assert result.suggested_entry > result.suggested_stop

    def test_no_pullback_when_emas_not_aligned(self):
        detector = PullbackMADetector()
        df = _no_pullback_df()
        result = detector.detect(df, "TEST")
        assert result.detected is False

    def test_insufficient_data_returns_false(self):
        detector = PullbackMADetector()
        rows = [
            {"time": date.today() - timedelta(days=i),
             "open": 100, "high": 102, "low": 98, "close": 100,
             "volume": 1_000_000, "ema_9": 101, "ema_20": 100,
             "ema_50": 99, "ema_200": 90, "rsi_14": 50, "atr_14": 2,
             "bb_upper": 110, "bb_middle": 100, "bb_lower": 90,
             "volume_sma_20": 1_000_000, "relative_volume": 1.0,
             "macd_line": 0, "macd_signal": 0, "macd_histogram": 0}
            for i in range(10)
        ]
        df = _make_df(rows)
        result = detector.detect(df, "TEST")
        assert result.detected is False


# ---------------------------------------------------------------------------
# BreakoutDetector
# ---------------------------------------------------------------------------


class TestBreakoutDetector:

    def test_breakout_detected(self):
        detector = BreakoutDetector()
        df = _breakout_df()
        result = detector.detect(df, "TEST")
        assert result.detected is True
        assert result.pattern_quality > 0
        assert result.suggested_entry > result.suggested_stop

    def test_no_breakout_when_no_volume_surge(self):
        detector = BreakoutDetector()
        df = _breakout_df()
        df.iloc[-1, df.columns.get_loc("relative_volume")] = 0.8
        df.iloc[-1, df.columns.get_loc("volume")] = 400_000
        df.iloc[-1, df.columns.get_loc("volume_sma_20")] = 800_000
        result = detector.detect(df, "TEST")
        assert result.detected is False

    def test_no_breakout_when_close_below_range(self):
        detector = BreakoutDetector()
        df = _breakout_df()
        df.iloc[-1, df.columns.get_loc("close")] = 104.0
        result = detector.detect(df, "TEST")
        assert result.detected is False


# ---------------------------------------------------------------------------
# MeanReversionDetector
# ---------------------------------------------------------------------------


class TestMeanReversionDetector:

    def test_mean_reversion_detected(self):
        detector = MeanReversionDetector()
        df = _mean_reversion_df()
        result = detector.detect(df, "TEST")
        assert result.detected is True
        assert result.pattern_quality > 0
        assert result.suggested_entry is not None

    def test_no_mean_reversion_when_not_oversold(self):
        detector = MeanReversionDetector()
        df = _mean_reversion_df()
        df.iloc[-1, df.columns.get_loc("rsi_14")] = 50.0
        result = detector.detect(df, "TEST")
        assert result.detected is False

    def test_no_mean_reversion_when_below_ema_200(self):
        detector = MeanReversionDetector()
        df = _mean_reversion_df()
        df.iloc[-1, df.columns.get_loc("ema_200")] = 200.0
        result = detector.detect(df, "TEST")
        assert result.detected is False


# ---------------------------------------------------------------------------
# BullishEngulfingDetector
# ---------------------------------------------------------------------------


class TestBullishEngulfingDetector:

    def test_engulfing_detected(self):
        detector = BullishEngulfingDetector()
        df = _bullish_engulfing_df()
        result = detector.detect(df, "TEST")
        assert result.detected is True
        assert result.pattern_quality > 0
        assert result.suggested_entry is not None
        assert "engulf" in result.explanation.lower()

    def test_no_engulfing_when_yesterday_bullish(self):
        detector = BullishEngulfingDetector()
        df = _bullish_engulfing_df()
        y_idx = -2
        df.iloc[y_idx, df.columns.get_loc("open")] = 97.0
        df.iloc[y_idx, df.columns.get_loc("close")] = 100.0
        result = detector.detect(df, "TEST")
        assert result.detected is False

    def test_no_engulfing_when_not_at_support(self):
        detector = BullishEngulfingDetector()
        df = _bullish_engulfing_df()
        df.iloc[-1, df.columns.get_loc("ema_50")] = 80.0
        df.iloc[-1, df.columns.get_loc("ema_200")] = 70.0
        df.iloc[-1, df.columns.get_loc("bb_lower")] = 70.0
        result = detector.detect(df, "TEST")
        assert result.detected is False


# ---------------------------------------------------------------------------
# ScoringService
# ---------------------------------------------------------------------------


class TestScoringService:

    def test_score_computation(self):
        """Verify the composite formula: 40% quality + 30% win_rate + 30% norm_rr."""
        pattern = PatternResult(
            detected=True,
            pattern_quality=80.0,
            suggested_entry=100.0,
            suggested_stop=95.0,
            suggested_target=110.0,
        )
        service = ScoringService()
        result = service.score(pattern, SetupType.PULLBACK_MA)

        assert result["pattern_quality"] == 80.0
        assert result["historical_win_rate"] == 0.55
        assert result["risk_reward_ratio"] == 2.0
        assert result["normalized_rr"] == 50.0
        # Composite = 0.4*80 + 0.3*(0.55*100) + 0.3*50 = 32 + 16.5 + 15 = 63.5
        assert result["composite_score"] == 63.5

    def test_score_with_zero_risk(self):
        """When stop == entry, risk_reward should be 0."""
        pattern = PatternResult(
            detected=True,
            pattern_quality=50.0,
            suggested_entry=100.0,
            suggested_stop=100.0,
            suggested_target=110.0,
        )
        service = ScoringService()
        result = service.score(pattern, SetupType.BREAKOUT)
        assert result["risk_reward_ratio"] == 0.0

    def test_score_caps_at_100(self):
        """Pattern quality > 100 should be capped."""
        pattern = PatternResult(
            detected=True,
            pattern_quality=150.0,
            suggested_entry=100.0,
            suggested_stop=90.0,
            suggested_target=200.0,
        )
        service = ScoringService()
        result = service.score(pattern, SetupType.MEAN_REVERSION)
        assert result["pattern_quality"] == 100.0

    def test_score_unknown_setup_type_uses_default(self):
        """Unknown setup type uses DEFAULT_WIN_RATE = 0.50."""
        pattern = PatternResult(
            detected=True,
            pattern_quality=60.0,
            suggested_entry=100.0,
            suggested_stop=95.0,
            suggested_target=110.0,
        )
        service = ScoringService()
        result = service.score(pattern, "UNKNOWN_TYPE")
        assert result["historical_win_rate"] == 0.50


# ---------------------------------------------------------------------------
# PreFilterService
# ---------------------------------------------------------------------------


class TestPreFilterService:

    @pytest.mark.django_db
    def test_pullback_filter_requires_ema_alignment(self):
        """Stocks without EMA alignment should be excluded for PULLBACK_MA."""
        stock_aligned = StockFactory(ticker="ALIGNED", market_cap=1_000_000_000)
        stock_misaligned = StockFactory(ticker="MISALIGN", market_cap=1_000_000_000)

        today = date.today()
        DailyBarFactory(
            stock=stock_aligned,
            time=today,
            close=Decimal("50.0000"),
            ema_9=Decimal("52.0000"),
            ema_20=Decimal("50.0000"),
            ema_50=Decimal("48.0000"),
            rsi_14=Decimal("55.0000"),
            volume=1_000_000,
            volume_sma_20=1_000_000,
        )
        DailyBarFactory(
            stock=stock_misaligned,
            time=today,
            close=Decimal("50.0000"),
            ema_9=Decimal("48.0000"),
            ema_20=Decimal("49.0000"),
            ema_50=Decimal("52.0000"),
            rsi_14=Decimal("55.0000"),
            volume=1_000_000,
            volume_sma_20=1_000_000,
        )

        service = PreFilterService()
        qs = service.get_candidates(SetupType.PULLBACK_MA, scan_date=today)
        tickers = list(qs.values_list("ticker", flat=True))
        assert "ALIGNED" in tickers
        assert "MISALIGN" not in tickers

    @pytest.mark.django_db
    def test_base_filter_excludes_penny_stocks(self):
        """Stocks with close < $5 should be excluded."""
        stock = StockFactory(ticker="PENNY", market_cap=1_000_000_000)
        today = date.today()
        DailyBarFactory(
            stock=stock,
            time=today,
            close=Decimal("2.0000"),
            volume=1_000_000,
            volume_sma_20=1_000_000,
        )

        service = PreFilterService()
        qs = service.get_candidates(SetupType.BREAKOUT, scan_date=today)
        tickers = list(qs.values_list("ticker", flat=True))
        assert "PENNY" not in tickers


# ---------------------------------------------------------------------------
# SetupViewSet
# ---------------------------------------------------------------------------


class TestSetupViewSet:

    SETUPS_URL = "/api/v1/setups/"

    @pytest.mark.django_db
    def test_list_setups(self, auth_client):
        today = date.today()
        SetupFactory(stock=StockFactory(ticker="SV1"), scan_date=today)
        SetupFactory(
            stock=StockFactory(ticker="SV2"),
            scan_date=today,
            setup_type=SetupType.BREAKOUT,
        )

        response = auth_client.get(self.SETUPS_URL, {"scan_date": today.isoformat()})
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["count"] == 2

    @pytest.mark.django_db
    def test_list_setups_filter_by_type(self, auth_client):
        today = date.today()
        SetupFactory(
            stock=StockFactory(ticker="SV3"),
            scan_date=today,
            setup_type=SetupType.PULLBACK_MA,
        )
        SetupFactory(
            stock=StockFactory(ticker="SV4"),
            scan_date=today,
            setup_type=SetupType.BREAKOUT,
        )

        response = auth_client.get(
            self.SETUPS_URL,
            {"scan_date": today.isoformat(), "setup_type": "BREAKOUT"},
        )
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["count"] == 1
        assert response.data["results"][0]["setup_type"] == "BREAKOUT"

    @pytest.mark.django_db
    def test_retrieve_setup_detail(self, auth_client):
        today = date.today()
        stock = StockFactory(ticker="SV5")
        setup = SetupFactory(stock=stock, scan_date=today)

        response = auth_client.get(f"{self.SETUPS_URL}{setup.pk}/")
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["id"] == setup.pk
        assert response.data["stock"]["ticker"] == "SV5"
        assert "explanation" in response.data
        assert "features" in response.data

    @pytest.mark.django_db
    def test_sector_summary(self, auth_client):
        today = date.today()
        SetupFactory(
            stock=StockFactory(ticker="SS1", sector="Technology"),
            scan_date=today,
        )
        SetupFactory(
            stock=StockFactory(ticker="SS2", sector="Technology"),
            scan_date=today,
            setup_type=SetupType.BREAKOUT,
        )
        SetupFactory(
            stock=StockFactory(ticker="SS3", sector="Healthcare"),
            scan_date=today,
            setup_type=SetupType.MEAN_REVERSION,
        )

        response = auth_client.get(
            f"{self.SETUPS_URL}sector-summary/",
            {"scan_date": today.isoformat()},
        )
        assert response.status_code == http_status.HTTP_200_OK
        sectors = {item["sector"]: item["count"] for item in response.data}
        assert sectors["Technology"] == 2
        assert sectors["Healthcare"] == 1

    @pytest.mark.django_db
    def test_list_setups_min_confidence_filter(self, auth_client):
        today = date.today()
        SetupFactory(
            stock=StockFactory(ticker="MC1"),
            scan_date=today,
            confidence_score=Decimal("80.00"),
        )
        SetupFactory(
            stock=StockFactory(ticker="MC2"),
            scan_date=today,
            confidence_score=Decimal("40.00"),
        )

        response = auth_client.get(
            self.SETUPS_URL,
            {"scan_date": today.isoformat(), "min_confidence": "70"},
        )
        assert response.status_code == http_status.HTTP_200_OK
        assert response.data["count"] == 1
