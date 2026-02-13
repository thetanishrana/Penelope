import logging

from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def custom_exception_handler(exc, context):
    """Custom exception handler that returns consistent JSON error responses.

    All error responses follow the format::

        {
            "error": {
                "code": "validation_error",
                "message": "Human-readable message.",
                "details": { ... }
            }
        }
    """
    response = exception_handler(exc, context)

    if response is None:
        logger.exception("Unhandled exception in %s", context.get("view", "unknown"))
        return None

    error_code = _get_error_code(exc, response)
    error_message = _get_error_message(exc, response)
    error_details = _get_error_details(exc, response)

    response.data = {
        "error": {
            "code": error_code,
            "message": error_message,
            "details": error_details,
        }
    }

    return response


def _get_error_code(exc, response):
    """Derive a machine-readable error code from the exception."""
    if hasattr(exc, "default_code"):
        return exc.default_code

    status_code = response.status_code

    code_map = {
        status.HTTP_400_BAD_REQUEST: "bad_request",
        status.HTTP_401_UNAUTHORIZED: "not_authenticated",
        status.HTTP_403_FORBIDDEN: "permission_denied",
        status.HTTP_404_NOT_FOUND: "not_found",
        status.HTTP_405_METHOD_NOT_ALLOWED: "method_not_allowed",
        status.HTTP_429_TOO_MANY_REQUESTS: "throttled",
        status.HTTP_500_INTERNAL_SERVER_ERROR: "server_error",
    }

    return code_map.get(status_code, "error")


def _get_error_message(exc, response):
    """Derive a human-readable error message from the exception."""
    if hasattr(exc, "detail"):
        detail = exc.detail

        if isinstance(detail, str):
            return detail

        if isinstance(detail, list):
            return detail[0] if detail else "An error occurred."

        if isinstance(detail, dict):
            # For validation errors, build a summary message
            messages = []
            for field, errors in detail.items():
                if isinstance(errors, list):
                    for error in errors:
                        messages.append(f"{field}: {error}")
                else:
                    messages.append(f"{field}: {errors}")
            return "; ".join(messages) if messages else "Validation error."

    return "An error occurred."


def _get_error_details(exc, response):
    """Extract structured details from the exception."""
    if hasattr(exc, "detail"):
        detail = exc.detail

        if isinstance(detail, dict):
            return detail

        if isinstance(detail, list):
            return {"errors": detail}

    return {}


class ServiceUnavailable(APIException):
    """Raised when an external service is temporarily unavailable."""

    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "Service temporarily unavailable. Please try again later."
    default_code = "service_unavailable"


class ExternalAPIError(APIException):
    """Raised when an external API call fails."""

    status_code = status.HTTP_502_BAD_GATEWAY
    default_detail = "An error occurred while communicating with an external service."
    default_code = "external_api_error"
