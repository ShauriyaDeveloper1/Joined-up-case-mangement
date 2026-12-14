import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Runs an async loader on mount (and whenever `deps` change) and exposes
 * { data, error, loading, reload, setData }.
 * A 404 is surfaced as `notFound: true` with `data: null` so callers can show
 * an empty state instead of an error for "not created yet" resources.
 */
export function useAsync(loader, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: enabled, notFound: false });
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const mounted = useRef(true);

  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }));
    return loaderRef
      .current()
      .then((data) => {
        if (mounted.current)
          setState({ data, error: null, loading: false, notFound: false });
        return data;
      })
      .catch((error) => {
        if (mounted.current)
          setState({
            data: null,
            error,
            loading: false,
            notFound: error?.status === 404,
          });
        return null;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(deps)]);

  useEffect(() => {
    mounted.current = true;
    if (enabled) run();
    return () => {
      mounted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, enabled]);

  const setData = useCallback((updater) => {
    setState((s) => ({
      ...s,
      data: typeof updater === "function" ? updater(s.data) : updater,
    }));
  }, []);

  return { ...state, reload: run, setData };
}
