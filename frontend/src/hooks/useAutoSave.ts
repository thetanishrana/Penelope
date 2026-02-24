import { useState, useEffect, useRef, useCallback } from "react";

type SaveStatus = "idle" | "saving" | "saved";

interface UseAutoSaveOptions {
  debounceMs?: number;
}

export function useAutoSave<T extends Record<string, unknown>>(
  data: T,
  mutationFn: (data: T) => Promise<unknown>,
  options: UseAutoSaveOptions = {},
) {
  const { debounceMs = 1000 } = options;
  const [status, setStatus] = useState<SaveStatus>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedSnapshotRef = useRef<string>(JSON.stringify(data));
  const mountedRef = useRef(true);
  const isFirstRender = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      savedSnapshotRef.current = JSON.stringify(data);
      return;
    }

    const currentJson = JSON.stringify(data);
    if (currentJson === savedSnapshotRef.current) return;

    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(async () => {
      if (!mountedRef.current) return;
      setStatus("saving");
      try {
        await mutationFn(data);
        if (!mountedRef.current) return;
        savedSnapshotRef.current = JSON.stringify(data);
        setStatus("saved");
        setTimeout(() => {
          if (mountedRef.current) setStatus("idle");
        }, 2000);
      } catch {
        if (mountedRef.current) setStatus("idle");
      }
    }, debounceMs);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [data, mutationFn, debounceMs]);

  const resetSnapshot = useCallback((newData: T) => {
    savedSnapshotRef.current = JSON.stringify(newData);
  }, []);

  return { status, resetSnapshot };
}
