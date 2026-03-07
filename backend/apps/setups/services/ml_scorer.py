"""
ML-based win probability scoring service.

Trains a RandomForestClassifier on BacktestTrade outcomes and provides
per-setup win probability estimates to replace hardcoded baseline rates.
"""

from __future__ import annotations

import logging
import os
import time
from typing import Optional

logger = logging.getLogger(__name__)

# Fixed one-hot encoding order — must never change without bumping ML_FEATURE_VERSION
_SETUP_TYPE_ORDER = [
    "PULLBACK_MA",
    "BREAKOUT",
    "MEAN_REVERSION",
    "BULLISH_ENGULFING",
    "BEARISH_ENGULFING",
    "BREAKDOWN",
    "EPISODIC_PIVOT",
]


def _build_feature_vector(
    setup_type: str,
    confidence_score: float,
    risk_reward_ratio: float,
    is_short: bool = False,
) -> list[float]:
    """Build a fixed-length feature vector for a single setup."""
    one_hot = [1.0 if setup_type == st else 0.0 for st in _SETUP_TYPE_ORDER]
    return [float(is_short), float(confidence_score), float(risk_reward_ratio)] + one_hot


class MLScoringService:
    """
    Singleton-style service that lazy-loads the trained model and uses Redis
    to detect when a newer version has been saved.
    """

    _model = None
    _model_timestamp: Optional[float] = None

    def train_and_save(self, dry_run: bool = False) -> dict:
        """
        Train a RandomForestClassifier on all BacktestTrade records that have
        a resolved r_multiple, then atomically save to disk.

        Returns a summary dict with sample counts and (if trained) metrics.
        """
        from django.conf import settings
        from apps.backtests.models import BacktestTrade

        qs = BacktestTrade.objects.filter(r_multiple__isnull=False)
        count = qs.count()
        min_samples = getattr(settings, "ML_MIN_TRAINING_SAMPLES", 50)

        if count < min_samples:
            logger.info(
                "ML training skipped: only %d samples, need %d.", count, min_samples
            )
            return {"status": "skipped", "reason": "insufficient_samples", "count": count}

        # Build X, y
        X, y = [], []
        for trade in qs.iterator():
            entry = float(trade.entry_price)
            stop = float(trade.stop_price)
            target = float(trade.target_price)
            risk = abs(entry - stop)
            if risk <= 0:
                rr = 0.0
            else:
                rr = abs(target - entry) / risk

            vec = _build_feature_vector(
                setup_type=trade.setup_type,
                confidence_score=float(trade.confidence_score),
                risk_reward_ratio=rr,
                is_short=trade.is_short,
            )
            X.append(vec)
            y.append(int(float(trade.r_multiple) > 0))

        logger.info("ML training: %d samples, feature_dim=%d.", len(X), len(X[0]))

        if dry_run:
            return {
                "status": "dry_run",
                "count": count,
                "feature_dim": len(X[0]),
                "positive_labels": sum(y),
            }

        import numpy as np
        from sklearn.ensemble import RandomForestClassifier
        from sklearn.metrics import accuracy_score, roc_auc_score
        from sklearn.model_selection import train_test_split

        X_arr = np.array(X, dtype=float)
        y_arr = np.array(y, dtype=int)

        X_train, X_test, y_train, y_test = train_test_split(
            X_arr, y_arr, test_size=0.2, stratify=y_arr, random_state=42
        )

        clf = RandomForestClassifier(
            n_estimators=100,
            max_depth=10,
            min_samples_leaf=5,
            class_weight="balanced",
            random_state=42,
            n_jobs=-1,
        )
        clf.fit(X_train, y_train)

        y_pred = clf.predict(X_test)
        y_proba = clf.predict_proba(X_test)[:, 1]
        accuracy = accuracy_score(y_test, y_pred)
        try:
            auc = roc_auc_score(y_test, y_proba)
        except ValueError:
            auc = None

        logger.info("ML model trained: accuracy=%.3f, auc=%s.", accuracy, auc)

        # Save model atomically
        import joblib

        model_dir = settings.ML_MODEL_DIR
        model_path = settings.ML_MODEL_PATH
        os.makedirs(model_dir, exist_ok=True)

        tmp_path = str(model_path) + ".tmp"
        payload = {
            "model": clf,
            "feature_version": getattr(settings, "ML_FEATURE_VERSION", 1),
        }
        joblib.dump(payload, tmp_path)
        os.replace(tmp_path, str(model_path))
        logger.info("ML model saved to %s.", model_path)

        # Notify via Redis so workers reload
        try:
            from django.core.cache import cache
            cache.set("ml_model:last_updated", time.time(), timeout=None)
        except Exception:
            logger.debug("Could not set Redis ml_model:last_updated.", exc_info=True)

        # Invalidate in-memory cache on this process
        MLScoringService._model = None
        MLScoringService._model_timestamp = None

        return {
            "status": "trained",
            "count": count,
            "accuracy": round(accuracy, 4),
            "auc": round(auc, 4) if auc is not None else None,
        }

    def predict_win_probability(
        self,
        setup_type: str,
        confidence_score: float,
        risk_reward_ratio: float,
        is_short: bool = False,
    ) -> Optional[float]:
        """
        Return predicted win probability [0, 1] or None if the model is
        unavailable or encounters any error.
        """
        try:
            model = self._load_model()
            if model is None:
                return None
            vec = _build_feature_vector(setup_type, confidence_score, risk_reward_ratio, is_short)
            import numpy as np
            arr = np.array([vec], dtype=float)
            prob = model.predict_proba(arr)[0][1]
            return float(prob)
        except Exception:
            logger.debug("ML predict_win_probability failed.", exc_info=True)
            return None

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _load_model(self):
        """Lazy-load model; invalidate if Redis timestamp is newer."""
        from django.conf import settings

        model_path = settings.ML_MODEL_PATH
        if not os.path.exists(model_path):
            return None

        # Check Redis for a newer version
        try:
            from django.core.cache import cache
            redis_ts = cache.get("ml_model:last_updated")
        except Exception:
            redis_ts = None

        needs_reload = (
            MLScoringService._model is None
            or (
                redis_ts is not None
                and MLScoringService._model_timestamp is not None
                and redis_ts > MLScoringService._model_timestamp
            )
        )

        if needs_reload:
            import joblib
            payload = joblib.load(str(model_path))
            stored_version = payload.get("feature_version", 1)
            current_version = getattr(settings, "ML_FEATURE_VERSION", 1)
            if stored_version != current_version:
                logger.warning(
                    "ML model feature version mismatch (stored=%d, current=%d). Skipping.",
                    stored_version,
                    current_version,
                )
                return None
            MLScoringService._model = payload["model"]
            MLScoringService._model_timestamp = redis_ts or time.time()
            logger.debug("ML model loaded from disk.")

        return MLScoringService._model
