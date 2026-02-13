"""
Trade-plan generation service for Penelope.

Provides two entry points:

* ``generate_plan_from_setup`` -- creates a TradePlan from a detected Setup,
  pulling suggested entry / stop / target from the setup and sizing the
  position according to the user's risk preferences.

* ``generate_manual_plan`` -- creates a TradePlan from manually provided
  price levels.

Both methods persist the new TradePlan to the database and return it.
"""

from __future__ import annotations

import logging
from decimal import Decimal

from apps.market_data.models import Stock
from apps.setups.models import Setup
from apps.trades.models import TradePlan, TradeStatus
from apps.trades.services.position_sizing import PositionSizingService

logger = logging.getLogger(__name__)


class PlanGeneratorService:
    """Creates and persists TradePlan objects."""

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    @staticmethod
    def generate_plan_from_setup(user, setup: Setup) -> TradePlan:
        """
        Build a TradePlan from a detected Setup.

        The entry, stop-loss, and target are taken from the setup's
        ``suggested_entry``, ``suggested_stop``, and ``suggested_target``
        fields.  Position sizing uses the user's ``account_size`` and
        ``default_risk_percent``.

        Parameters
        ----------
        user : apps.users.models.User
            The user who owns the trade plan.
        setup : apps.setups.models.Setup
            The setup that originated the trade idea.

        Returns
        -------
        TradePlan
            The newly created (and saved) trade plan.

        Raises
        ------
        ValueError
            If the setup's suggested levels are invalid for position-sizing.
        """
        entry_price = Decimal(str(setup.suggested_entry))
        stop_loss = Decimal(str(setup.suggested_stop))
        target_price = Decimal(str(setup.suggested_target))

        sizing = PositionSizingService.calculate_position_size(
            account_size=user.account_size,
            risk_percent=user.default_risk_percent,
            entry_price=entry_price,
            stop_loss=stop_loss,
            target_price=target_price,
        )

        trade_plan = TradePlan(
            user=user,
            stock=setup.stock,
            setup=setup,
            entry_price=entry_price,
            stop_loss=stop_loss,
            target_price=target_price,
            shares=sizing["shares"],
            risk_amount=sizing["risk_amount"],
            risk_reward_ratio=sizing["risk_reward_ratio"] or Decimal("0"),
            status=TradeStatus.PLANNED,
        )
        trade_plan.full_clean()
        trade_plan.save()

        logger.info(
            "Created trade plan #%d from setup #%d for %s (%d shares, R:R %s).",
            trade_plan.pk,
            setup.pk,
            setup.stock.ticker,
            sizing["shares"],
            sizing["risk_reward_ratio"],
        )

        return trade_plan

    @staticmethod
    def generate_manual_plan(
        user,
        stock: Stock,
        entry_price,
        stop_loss,
        target_price,
        notes: str = "",
    ) -> TradePlan:
        """
        Build a TradePlan from manually provided price levels.

        Parameters
        ----------
        user : apps.users.models.User
            The user who owns the trade plan.
        stock : apps.market_data.models.Stock
            The stock to trade.
        entry_price : numeric
            Planned entry price.
        stop_loss : numeric
            Planned stop-loss price.
        target_price : numeric
            Planned profit-target price.
        notes : str, optional
            Free-form notes about the trade idea.

        Returns
        -------
        TradePlan
            The newly created (and saved) trade plan.

        Raises
        ------
        ValueError
            If the provided levels are invalid for position-sizing.
        """
        entry_price = Decimal(str(entry_price))
        stop_loss = Decimal(str(stop_loss))
        target_price = Decimal(str(target_price))

        sizing = PositionSizingService.calculate_position_size(
            account_size=user.account_size,
            risk_percent=user.default_risk_percent,
            entry_price=entry_price,
            stop_loss=stop_loss,
            target_price=target_price,
        )

        trade_plan = TradePlan(
            user=user,
            stock=stock,
            setup=None,
            entry_price=entry_price,
            stop_loss=stop_loss,
            target_price=target_price,
            shares=sizing["shares"],
            risk_amount=sizing["risk_amount"],
            risk_reward_ratio=sizing["risk_reward_ratio"] or Decimal("0"),
            status=TradeStatus.PLANNED,
            notes=notes,
        )
        trade_plan.full_clean()
        trade_plan.save()

        logger.info(
            "Created manual trade plan #%d for %s (%d shares, R:R %s).",
            trade_plan.pk,
            stock.ticker,
            sizing["shares"],
            sizing["risk_reward_ratio"],
        )

        return trade_plan
