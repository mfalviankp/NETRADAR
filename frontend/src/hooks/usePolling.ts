import {
  useEffect,
  useMemo,
  useState,
} from "react";

export interface PollingResult<T> {
  data: T | null;
  loading: boolean;
  error: boolean;
}

export function usePolling<T>(
  loader: () => Promise<T>,
  interval: number
): PollingResult<T> {
  const [data, setData] =
    useState<T | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState(false);

  useEffect(() => {
    let active = true;

    let timer:
      ReturnType<typeof setTimeout> | undefined;

    async function fetchData() {
      try {
        const result = await loader();

        if (!active) return;

        setData(result);
        setError(false);

      } catch {
        if (!active) return;

        setData(null);
        setError(true);

      } finally {
        if (active) {
          setLoading(false);

          timer = setTimeout(
            fetchData,
            interval
          );
        }
      }
    }

    fetchData();

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loader, interval]);

  return useMemo(
    () => ({
      data,
      loading,
      error,
    }),
    [data, loading, error]
  );
}
