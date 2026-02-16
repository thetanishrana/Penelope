"""
Test settings for Penelope project.

Optimized for fast test execution.
"""

import environ

from .base import *  # noqa: F401, F403

env = environ.Env()

# ---------------------------------------------------------------------------
# General
# ---------------------------------------------------------------------------

DEBUG = False

SECRET_KEY = "test-secret-key-not-for-production-use"

ALLOWED_HOSTS = ["localhost", "127.0.0.1", "testserver"]

# ---------------------------------------------------------------------------
# Database - fast PostgreSQL config or SQLite fallback
# ---------------------------------------------------------------------------

if env("DATABASE_URL", default=""):
    DATABASES = {
        "default": env.db("DATABASE_URL"),
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": ":memory:",
        }
    }

# ---------------------------------------------------------------------------
# Password hashing - use fast hasher for tests
# ---------------------------------------------------------------------------

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]

# ---------------------------------------------------------------------------
# Email
# ---------------------------------------------------------------------------

EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

# ---------------------------------------------------------------------------
# django-allauth
# ---------------------------------------------------------------------------

ACCOUNT_EMAIL_VERIFICATION = "none"

# ---------------------------------------------------------------------------
# Celery - synchronous in tests
# ---------------------------------------------------------------------------

CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True

# ---------------------------------------------------------------------------
# REST Framework - disable throttling in tests
# ---------------------------------------------------------------------------

REST_FRAMEWORK["DEFAULT_THROTTLE_CLASSES"] = ()  # noqa: F405
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"] = {}  # noqa: F405

# ---------------------------------------------------------------------------
# Caches - local memory for tests
# ---------------------------------------------------------------------------

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    },
    "briefings": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    },
}

# ---------------------------------------------------------------------------
# Logging - minimal in tests
# ---------------------------------------------------------------------------

LOGGING = {
    "version": 1,
    "disable_existing_loggers": True,
    "handlers": {
        "null": {
            "class": "logging.NullHandler",
        },
    },
    "root": {
        "handlers": ["null"],
        "level": "CRITICAL",
    },
}
