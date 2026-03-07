import { useEffect, useRef } from "react";
import { useAuthStore } from "@/stores/authStore";
import type { MarketIndex } from "@/types";

// SSE sends the same shape as MarketIndex
type SSEMarketIndex = MarketIndex;

interface UseSSECallbacks {
  onMarketIndices?: (indices: SSEMarketIndex[]) => void;
  onAlertBadge?: (data: { unread_count: number }) => void;
}

// EventSource cannot use apiClient (no custom headers), so full path is used directly.
const SSE_URL = "/api/v1/sse/stream/";
const MAX_BACKOFF_MS = 30_000;

export function useSSE({ onMarketIndices, onAlertBadge }: UseSSECallbacks) {
  const token = useAuthStore((s) => s.token);
  const callbacksRef = useRef({ onMarketIndices, onAlertBadge });
  callbacksRef.current = { onMarketIndices, onAlertBadge };

  useEffect(() => {
    if (!token) return;

    let es: EventSource | null = null;
    let retryTimeout: ReturnType<typeof setTimeout> | null = null;
    let backoffMs = 1_000;
    let destroyed = false;

    function connect() {
      if (destroyed) return;

      es = new EventSource(`${SSE_URL}?token=${encodeURIComponent(token!)}`);

      es.addEventListener("market_indices", (e: MessageEvent) => {
        backoffMs = 1_000; // reset on successful message
        try {
          const data = JSON.parse(e.data) as SSEMarketIndex[];
          callbacksRef.current.onMarketIndices?.(data);
        } catch {
          // malformed payload — ignore
        }
      });

      es.addEventListener("alert_badge", (e: MessageEvent) => {
        backoffMs = 1_000;
        try {
          const data = JSON.parse(e.data) as { unread_count: number };
          callbacksRef.current.onAlertBadge?.(data);
        } catch {
          // malformed payload — ignore
        }
      });

      es.addEventListener("close", () => {
        es?.close();
        backoffMs = 1_000; // planned server close, not a failure — reconnect immediately
        scheduleReconnect();
      });

      es.onerror = () => {
        es?.close();
        scheduleReconnect();
      };
    }

    function scheduleReconnect() {
      if (destroyed) return;
      retryTimeout = setTimeout(() => {
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        connect();
      }, backoffMs);
    }

    connect();

    return () => {
      destroyed = true;
      if (retryTimeout !== null) clearTimeout(retryTimeout);
      es?.close();
    };
  }, [token]);
}
