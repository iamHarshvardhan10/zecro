"use client";

import { useCallback, useEffect, useState } from "react";

/** Loads data from the API on mount; `reload()` fetches again, `setData` applies local updates. */
export function useApiData<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    load().then(
      (result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
      },
      (err) => !cancelled && setError(err instanceof Error ? err.message : "Could not load data"),
    );
    return () => {
      cancelled = true;
    };
    // `load` is expected to be a stable module-level function (e.g. api.members).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, loading: data === null && error === null, reload, setData };
}
