"""
Server-Sent Events (SSE) formatting utilities.
"""

from __future__ import annotations

import json
import time
from typing import Any, Optional


def format_sse_event(
    data: Any,
    event: Optional[str] = None,
    event_id: Optional[str] = None,
) -> str:
    """
    Format a payload as an SSE message string.

    Parameters
    ----------
    data:
        JSON-serialisable payload.
    event:
        Optional event name (``event:`` field).
    event_id:
        Optional event ID (``id:`` field).

    Returns
    -------
    str
        A fully-formed SSE message ending with ``\\n\\n``.
    """
    lines = []
    if event_id is not None:
        lines.append(f"id: {event_id}")
    if event is not None:
        lines.append(f"event: {event}")
    lines.append(f"data: {json.dumps(data)}")
    return "\n".join(lines) + "\n\n"


def heartbeat_comment() -> str:
    """Return an SSE comment that keeps the connection alive."""
    return f": heartbeat {time.time()}\n\n"
