import {
  useEffect,
  useMemo,
  useState,
} from "react";

// ==========================================
// TYPES
// ==========================================

export interface PollingResult<T> {
  data: T | null;
  loading: boolean;
  error: boolean;
}

interface PollingOptions {
  pauseWhenHidden?: boolean;
  onError?: (error: unknown) => boolean | void;
}

// ==========================================
// REUSABLE POLLING HOOK
// ==========================================

export function usePolling<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  interval: number,
  options: PollingOptions = {}
): PollingResult<T> {

  const {
    pauseWhenHidden = false,
    onError,
  } = options;

  const [data, setData] =
    useState<T | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState(false);

  // ========================================
  // POLLING LIFECYCLE
  // ========================================

  useEffect(() => {

    let active = true;
    let stopped = false;
    let inFlight = false;

    let controller: AbortController | null = null;

    let timer:
      ReturnType<typeof setTimeout> | undefined;

    // ======================================
    // POLLING VALIDATION
    // ======================================

    function canPoll(): boolean {

      return (
        active &&
        !stopped &&
        (
          !pauseWhenHidden ||
          !document.hidden
        )
      );

    }

    // ======================================
    // TIMER CLEANUP
    // ======================================

    function clearTimer() {

      if (timer !== undefined) {

        clearTimeout(timer);
        timer = undefined;

      }

    }

    // ======================================
    // SCHEDULE NEXT REQUEST
    // ======================================

    function scheduleNext() {

      clearTimer();

      if (!canPoll()) return;

      timer = setTimeout(() => {

        timer = undefined;

        void fetchData();

      }, interval);

    }

    // ======================================
    // FETCH DATA
    // ======================================

    async function fetchData() {

      if (!canPoll() || inFlight) {
        return;
      }

      inFlight = true;

      clearTimer();

      const requestController =
        new AbortController();

      controller = requestController;

      try {

        const result = await loader(
          requestController.signal
        );

        if (
          !canPoll() ||
          requestController.signal.aborted
        ) {
          return;
        }

        setData(result);

        setError(false);

      } catch (requestError) {

        // Ignore cancelled or outdated requests.

        if (
          !active ||
          requestController.signal.aborted
        ) {
          return;
        }

        // Never display previous data
        // after a failed request.

        setData(null);

        setError(true);

        setLoading(false);

        // Returning true from onError
        // permanently stops this lifecycle.

        if (onError?.(requestError) === true) {

          stopped = true;

          clearTimer();

        }

      } finally {

        inFlight = false;

        if (controller === requestController) {
          controller = null;
        }

        if (canPoll()) {

          setLoading(false);

          scheduleNext();

        }

      }

    }

    // ======================================
    // PAGE VISIBILITY
    // ======================================

    function handleVisibilityChange() {

      clearTimer();

      if (document.hidden) {
        return;
      }

      void fetchData();

    }

    if (pauseWhenHidden) {

      document.addEventListener(
        "visibilitychange",
        handleVisibilityChange
      );

    }

    // INITIAL REQUEST

    void fetchData();

    // ======================================
    // CLEANUP
    // ======================================

    return () => {

      active = false;

      stopped = true;

      clearTimer();

      // Cancel supported HTTP requests.

      controller?.abort();

      controller = null;

      if (pauseWhenHidden) {

        document.removeEventListener(
          "visibilitychange",
          handleVisibilityChange
        );

      }

    };

  }, [
    loader,
    interval,
    pauseWhenHidden,
    onError,
  ]);

  // ========================================
  // MEMOIZED RESULT
  // ========================================

  return useMemo(
    () => ({
      data,
      loading,
      error,
    }),
    [
      data,
      loading,
      error,
    ]
  );

}
