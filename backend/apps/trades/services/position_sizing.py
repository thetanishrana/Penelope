"""
Position-sizing service for Penelope trade plans.

Calculates the number of shares to trade based on a fixed-percentage risk
model: the user risks a fixed percentage of their account on every trade,
and the per-share risk (entry - stop) determines the share count.
"""

from __future__ import annotations

import logging
from decimal import Decimal, ROUND_DOWN

logger = logging.getLogger(__name__)


class PositionSizingService:
    """Pure-calculation service -- no database access required."""

    @staticmethod
    def calculate_position_size(
        account_size,
        risk_percent,
        entry_price,
        stop_loss,
        target_price=None,
    ) -> dict:
        """
        Calculate position size based on risk management.

        Parameters
        ----------
        account_size : numeric
            Total account value in USD.
        risk_percent : numeric
            Risk per trade as a percentage (e.g. ``1.5`` means 1.5 %).
        entry_price : numeric
            Planned entry price.
        stop_loss : numeric
            Planned stop-loss price.
        target_price : numeric, optional
            Planned profit-target price.  When provided the result will
            include the ``risk_reward_ratio``.

        Returns
        -------
        dict
            ``shares``               -- number of shares to trade (int).
            ``risk_amount``          -- actual dollar risk (Decimal).
            ``capital_deployed``     -- total capital used (Decimal).
            ``capital_percent``      -- capital as % of account (Decimal).
            ``risk_reward_ratio``    -- reward-to-risk ratio (Decimal or None).

        Raises
        ------
        ValueError
            If any of the inputs violate basic sanity checks.
        """
        account_size = Decimal(str(account_size))
        risk_percent = Decimal(str(risk_percent))
        entry_price = Decimal(str(entry_price))
        stop_loss = Decimal(str(stop_loss))

        # ------------------------------------------------------------------
        # Validations
        # ------------------------------------------------------------------
        if account_size <= 0:
            raise ValueError("Account size must be positive.")
        if risk_percent <= 0 or risk_percent > Decimal("5"):
            raise ValueError("Risk percent must be between 0 and 5%.")
        if entry_price <= 0:
            raise ValueError("Entry price must be positive.")
        if stop_loss <= 0:
            raise ValueError("Stop loss must be positive.")
        if entry_price <= stop_loss:
            raise ValueError(
                "Entry price must be above stop loss for long positions."
            )

        # ------------------------------------------------------------------
        # Core calculation
        # ------------------------------------------------------------------
        risk_per_share = entry_price - stop_loss
        max_risk_amount = (
            account_size * risk_percent / Decimal("100")
        ).quantize(Decimal("0.01"))

        shares = int(
            (max_risk_amount / risk_per_share).to_integral_value(
                rounding=ROUND_DOWN,
            )
        )
        if shares <= 0:
            shares = 0

        actual_risk = (Decimal(str(shares)) * risk_per_share).quantize(
            Decimal("0.01"),
        )
        capital_deployed = (Decimal(str(shares)) * entry_price).quantize(
            Decimal("0.01"),
        )
        capital_percent = (
            (capital_deployed / account_size) * Decimal("100")
        ).quantize(Decimal("0.01")) if account_size > 0 else Decimal("0")

        # ------------------------------------------------------------------
        # Risk / reward ratio (optional)
        # ------------------------------------------------------------------
        risk_reward_ratio = None
        if target_price is not None:
            target_price = Decimal(str(target_price))
            if target_price <= entry_price:
                raise ValueError(
                    "Target price must be above entry price for long positions."
                )
            reward_per_share = target_price - entry_price
            risk_reward_ratio = (reward_per_share / risk_per_share).quantize(
                Decimal("0.01"),
            )

        logger.debug(
            "Position size: %d shares | risk $%s | capital $%s (%.2f%%) | R:R %s",
            shares,
            actual_risk,
            capital_deployed,
            capital_percent,
            risk_reward_ratio or "N/A",
        )

        return {
            "shares": shares,
            "risk_amount": actual_risk,
            "capital_deployed": capital_deployed,
            "capital_percent": capital_percent,
            "risk_reward_ratio": risk_reward_ratio,
        }
