"""
Request tracing middleware.

Adds a unique request ID to every request for end-to-end tracing
across services. The ID is included in logs and response headers.
"""

import logging
import uuid

logger = logging.getLogger(__name__)


class RequestIDMiddleware:
    """
    Middleware that generates a unique request ID for each request.

    - Checks for an incoming X-Request-ID header (from upstream proxy)
    - Generates a new UUID if none is present
    - Stores the ID on the request object for use in logging
    - Adds X-Request-ID to the response headers
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request_id = request.META.get("HTTP_X_REQUEST_ID", str(uuid.uuid4()))
        request.request_id = request_id

        response = self.get_response(request)
        response["X-Request-ID"] = request_id

        return response
