import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Toggle fullscreen on a target container element, falling back to a fixed
 * viewport overlay when `requestFullscreen` is blocked, unsupported, or stalls.
 */
export function useFullscreenToggle() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [nativeFull, setNativeFull] = useState(false);
  const [fallbackFull, setFallbackFull] = useState(false);

  const clearPendingTimer = useCallback((): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const onChange = (): void => {
      const target = containerRef.current;
      const active = target !== null && document.fullscreenElement === target;
      setNativeFull(active);
      if (active) {
        clearPendingTimer();
        setFallbackFull(false);
      }
    };
    const onError = (): void => {
      clearPendingTimer();
      setFallbackFull(true);
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("fullscreenerror", onError);
    return () => {
      clearPendingTimer();
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("fullscreenerror", onError);
    };
  }, [clearPendingTimer]);

  useEffect(() => {
    if (!fallbackFull) {
      return;
    }
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key === "Escape") {
        setFallbackFull(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fallbackFull]);

  const isMaximized = nativeFull || fallbackFull;

  const toggleMaximize = useCallback((): void => {
    const target = containerRef.current;
    clearPendingTimer();
    if (nativeFull) {
      void document.exitFullscreen?.().catch(() => {
        setNativeFull(false);
      });
      return;
    }
    if (fallbackFull) {
      setFallbackFull(false);
      return;
    }
    if (
      target !== null &&
      document.fullscreenEnabled !== false &&
      typeof target.requestFullscreen === "function"
    ) {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (document.fullscreenElement !== target) {
          setFallbackFull(true);
        }
      }, 120);
      try {
        const result = target.requestFullscreen();
        void Promise.resolve(result).then(
          () => {
            if (document.fullscreenElement !== target) {
              clearPendingTimer();
              setFallbackFull(true);
            }
          },
          () => {
            clearPendingTimer();
            setFallbackFull(true);
          },
        );
      } catch {
        clearPendingTimer();
        setFallbackFull(true);
      }
      return;
    }
    setFallbackFull(true);
  }, [nativeFull, fallbackFull, clearPendingTimer]);

  return { containerRef, isMaximized, fallbackFull, toggleMaximize };
}
