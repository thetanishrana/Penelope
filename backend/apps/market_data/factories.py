"""
Factory Boy factories for the Penelope project.

Shared across all test modules. Import individual factories as needed:

    from apps.market_data.factories import UserFactory, StockFactory
"""

from datetime import date, timedelta
from decimal import Decimal

import factory
from factory.django import DjangoModelFactory

from apps.briefings.models import Catalyst, CatalystType
from apps.market_data.models import DailyBar, Stock
from apps.setups.models import Setup, SetupType
from apps.trades.models import TradePlan, TradeStatus
from apps.users.models import User
from apps.watchlists.models import Watchlist, WatchlistItem


# ---------------------------------------------------------------------------
# User
# ---------------------------------------------------------------------------


class UserFactory(DjangoModelFactory):
    class Meta:
        model = User

    email = factory.LazyAttribute(lambda obj: f"user{obj.username_seq}@penelope.test")
    username = factory.LazyAttribute(lambda obj: f"user{obj.username_seq}")
    password = factory.PostGenerationMethodCall("set_password", "TestPass123!")
    account_size = Decimal("10000.00")
    default_risk_percent = Decimal("1.50")
    preferred_sectors = factory.LazyFunction(list)
    onboarding_completed = True

    class Params:
        username_seq = factory.Sequence(lambda n: n)


# ---------------------------------------------------------------------------
# Market Data
# ---------------------------------------------------------------------------


class StockFactory(DjangoModelFactory):
    class Meta:
        model = Stock

    ticker = factory.Sequence(lambda n: f"TEST{n}")
    name = factory.LazyAttribute(lambda obj: f"{obj.ticker} Corp")
    exchange = "NASDAQ"
    sector = "Technology"
    industry = "Software"
    market_cap = 5_000_000_000
    is_active = True


class DailyBarFactory(DjangoModelFactory):
    class Meta:
        model = DailyBar

    stock = factory.SubFactory(StockFactory)
    time = factory.LazyFunction(date.today)
    open = Decimal("150.0000")
    high = Decimal("155.0000")
    low = Decimal("148.0000")
    close = Decimal("153.0000")
    volume = 1_500_000

    # EMAs
    ema_9 = Decimal("152.0000")
    ema_20 = Decimal("150.0000")
    ema_50 = Decimal("145.0000")
    ema_200 = Decimal("135.0000")

    # RSI
    rsi_14 = Decimal("55.0000")

    # MACD
    macd_line = Decimal("2.5000")
    macd_signal = Decimal("1.8000")
    macd_histogram = Decimal("0.7000")

    # Bollinger Bands
    bb_upper = Decimal("160.0000")
    bb_middle = Decimal("150.0000")
    bb_lower = Decimal("140.0000")

    # ATR
    atr_14 = Decimal("3.5000")

    # Volume indicators
    volume_sma_20 = 1_200_000
    relative_volume = Decimal("1.2500")


# ---------------------------------------------------------------------------
# Setups
# ---------------------------------------------------------------------------


class SetupFactory(DjangoModelFactory):
    class Meta:
        model = Setup

    stock = factory.SubFactory(StockFactory)
    scan_date = factory.LazyFunction(date.today)
    setup_type = SetupType.PULLBACK_MA
    confidence_score = Decimal("75.00")
    pattern_quality = Decimal("70.00")
    historical_win_rate = Decimal("0.55")
    risk_reward_ratio = Decimal("2.00")
    composite_score = Decimal("65.00")
    suggested_entry = Decimal("153.0000")
    suggested_stop = Decimal("148.0000")
    suggested_target = Decimal("163.0000")
    explanation = "Test pullback setup detected."
    features = factory.LazyFunction(dict)
    rank = 1


# ---------------------------------------------------------------------------
# Trades
# ---------------------------------------------------------------------------


class TradePlanFactory(DjangoModelFactory):
    class Meta:
        model = TradePlan

    user = factory.SubFactory(UserFactory)
    stock = factory.SubFactory(StockFactory)
    setup = factory.SubFactory(SetupFactory, stock=factory.SelfAttribute("..stock"))
    entry_price = Decimal("50.0000")
    stop_loss = Decimal("48.0000")
    target_price = Decimal("54.0000")
    shares = 50
    risk_amount = Decimal("100.00")
    risk_reward_ratio = Decimal("2.00")
    status = TradeStatus.PLANNED
    notes = ""


# ---------------------------------------------------------------------------
# Watchlists
# ---------------------------------------------------------------------------


class WatchlistFactory(DjangoModelFactory):
    class Meta:
        model = Watchlist

    user = factory.SubFactory(UserFactory)
    name = factory.Sequence(lambda n: f"Watchlist {n}")


class WatchlistItemFactory(DjangoModelFactory):
    class Meta:
        model = WatchlistItem

    watchlist = factory.SubFactory(WatchlistFactory)
    stock = factory.SubFactory(StockFactory)
    alert_price_above = None
    alert_price_below = None


# ---------------------------------------------------------------------------
# Briefings
# ---------------------------------------------------------------------------


class CatalystFactory(DjangoModelFactory):
    class Meta:
        model = Catalyst

    stock = factory.SubFactory(StockFactory)
    catalyst_type = CatalystType.EARNINGS
    event_date = factory.LazyFunction(lambda: date.today() + timedelta(days=3))
    description = factory.LazyAttribute(
        lambda obj: f"{obj.stock.ticker} earnings report"
    )
