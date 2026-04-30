/**
 * Custom hook for Tauri IPC — useInvoke and useListen.
 *
 * Detects if running in Tauri context. Falls back to simulation
 * service when not in Tauri.
 */

import { useState, useEffect, useCallback, useRef } from 'react';

// ── Tauri detection ─────────────────────────────────────────────────────────

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

// ── useInvoke ───────────────────────────────────────────────────────────────

interface UseInvokeOptions<T> {
  /** Run the invoke immediately on mount. Default: true */
  immediate?: boolean;
  /** Initial data value. */
  initialData?: T;
}

interface UseInvokeResult<T> {
  data: T | null;
  error: string | null;
  isLoading: boolean;
  refetch: () => Promise<T | null>;
}

export function useInvoke<T>(
  command: string,
  args?: Record<string, unknown>,
  options: UseInvokeOptions<T> = {}
): UseInvokeResult<T> {
  const { immediate = true, initialData } = options;
  const [data, setData] = useState<T | null>(initialData ?? null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(immediate);

  const refetch = useCallback(async (): Promise<T | null> => {
    if (!isTauri()) {
      setError('Not running in Tauri context');
      setIsLoading(false);
      return null;
    }

    setIsLoading(true);
    setError(null);
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const result = await invoke<T>(command, args);
      setData(result);
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [command, JSON.stringify(args)]);

  useEffect(() => {
    if (immediate) {
      refetch();
    }
  }, [immediate, refetch]);

  return { data, error, isLoading, refetch };
}

// ── useListen ───────────────────────────────────────────────────────────────

export function useListen<T>(
  event: string,
  handler: (payload: T) => void
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!isTauri()) return;

    let unlisten: (() => void) | undefined;

    (async () => {
      const { listen } = await import('@tauri-apps/api/event');
      unlisten = await listen<T>(event, (e) => {
        handlerRef.current(e.payload);
      });
    })();

    return () => {
      unlisten?.();
    };
  }, [event]);
}
