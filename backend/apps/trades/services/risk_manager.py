"""
Portfolio risk-management service for Penelope.

Evaluates the aggregate risk of a user's active and planned positions and
generates warnings when configurable thresholds are breached:

* Total portfolio risk > 6 % of account.
* Sector concentration > 3 active positions in any single sector.
* Any single position > 15 % of account capital.

These thresholds are intentionally hard-coded as sensible defaults for
swing-trading retail accounts but can easily be promoted to user
preferences or a Django setting later.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from decimal import Decimal
from typing import Optional

from django.db.models import Sum

from apps.market_data.models import DailyBar
from apps.trades.models import TradePlan, TradeStatus

logger = logging.getLogger(__name__)

# ------------------------------------------------------------------
# Risk thresholds (easily overridable in a future iteration)
# ------------------------------------------------------------------
MAX_PORTFOLIO_RISK_PERCENT = Decimal("6")
MAX_SECTOR_CONCENTRATION = 3
MAX_POSITION_SIZE_PERCENT = Decimal("15")


class RiskManagerService:
    """Evaluates portfolio-level risk for a single user."""

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    @staticmethod
    def check_portfolio_risk(user, new_plan: Optional[TradePlan] = None) -> dict:
        """
        Assess the overall risk of the user's portfolio.

        Parameters
        ----------
        user : apps.users.models.User
            The user whose portfolio to evaluate.
        new_plan : TradePlan, optional
            A prospective (not yet saved) trade plan.  When provided it is
            included in every calculation so the caller can preview the
            impact before committing.

        Returns
        -------
        dict
            ``total_risk``          -- aggregate dollar risk (Decimal).
            ``total_risk_percent``  -- aggregate risk as % of account (Decimal).
            ``active_count``        -- number of active + planned positions (int).
            ``warnings``            -- list of human-readable warning strings.
            ``sector_breakdown``    -- dict mapping sector -> count.
        """
        active_plans = list(
            TradePlan.objects.filter(
                user=user,
                status__in=[TradeStatus.ACTIVE, TradeStatus.PLANNED],
            ).select_related("stock")
        )

        # Include the prospective plan if provided.
        if new_plan is not None:
            active_plans.append(new_plan)

        account_size = Decimal(str(user.account_size))

        # ------------------------------------------------------------------
        # Aggregate metrics
        # ------------------------------------------------------------------
        total_risk = Decimal("0")
        sector_counts: dict[str, int] = defaultdict(int)
        largest_position = Decimal("0")

        for plan in active_plans:
            total_risk += plan.risk_amount

            capital_deployed = Decimal(str(plan.shares)) * Decimal(
                str(plan.entry_price),
            )
            if capital_deployed > largest_position:
                largest_position = capital_deployed

            sector = getattr(plan.stock, "sector", "") or "Unknown"
            sector_counts[sector] += 1

        total_risk_percent = (
            (total_risk / account_size * Decimal("100")).quantize(
                Decimal("0.01"),
            )
            if account_size > 0
            else Decimal("0")
        )

        largest_position_percent = (
            (largest_position / account_size * Decimal("100")).quantize(
                Decimal("0.01"),
            )
            if account_size > 0
            else Decimal("0")
        )

        # ------------------------------------------------------------------
        # Warnings
        # ------------------------------------------------------------------
        warnings: list[str] = []

        if total_risk_percent > MAX_PORTFOLIO_RISK_PERCENT:
            warnings.append(
                f"Total portfolio risk ({total_risk_percent}%) "
                f"exceeds {MAX_PORTFOLIO_RISK_PERCENT}% threshold"
            )

        for sector, count in sector_counts.items():
            if count > MAX_SECTOR_CONCENTRATION:
                warnings.append(
                    f"Sector concentration: {count} positions in {sector}"
                )

        if largest_position_percent > MAX_POSITION_SIZE_PERCENT:
            warnings.append(
                f"Position size ({largest_position_percent}%) "
                f"exceeds {MAX_POSITION_SIZE_PERCENT}% of account"
            )

        logger.debug(
            "Portfolio risk for user %s: $%s (%s%%), %d positions, %d warnings.",
            user.email,
            total_risk,
            total_risk_percent,
            len(active_plans),
            len(warnings),
        )

        return {
            "total_risk": total_risk.quantize(Decimal("0.01")),
            "total_risk_percent": total_risk_percent,
            "active_count": len(active_plans),
            "warnings": warnings,
            "sector_breakdown": dict(sector_counts),
        }

    @staticmethod
    def get_risk_summary(user) -> dict:
        """
        Return a full risk summary for the user's portfolio dashboard.

        Identical to :meth:`check_portfolio_risk` but enriched with
        ``total_active_positions`` and an estimated ``total_pnl`` based on
        the latest available closing prices.

        Parameters
        ----------
        user : apps.users.models.User

        Returns
        -------
        dict
            Everything from ``check_portfolio_risk`` plus:
            ``total_active_positions`` -- count of ACTIVE-status positions.
            ``total_pnl``              -- estimated unrealised P&L (Decimal).
        """
        # Re-use the core risk evaluation.
        summary = RiskManagerService.check_portfolio_risk(user)

        active_plans = list(
            TradePlan.objects.filter(
                user=user,
                status=TradeStatus.ACTIVE,
            ).select_related("stock")
        )

        total_pnl = Decimal("0")

        for plan in active_plans:
            latest_bar = (
                DailyBar.objects.filter(stock=plan.stock)
                .order_by("-time")
                .first()
            )
            if latest_bar is not None:
                current_price = Decimal(str(latest_bar.close))
                entry = Decimal(str(plan.actual_entry_price or plan.entry_price))
                position_pnl = (
                    (current_price - entry) * Decimal(str(plan.shares))
                ).quantize(Decimal("0.01"))
                total_pnl += position_pnl

        summary["total_active_positions"] = len(active_plans)
        summary["total_pnl"] = total_pnl.quantize(Decimal("0.01"))

        logger.debug(
            "Risk summary for user %s: %d active, estimated P&L $%s.",
            user.email,
            len(active_plans),
            total_pnl,
        )

        return summary
