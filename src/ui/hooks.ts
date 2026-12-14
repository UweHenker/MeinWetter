import { useCallback, useEffect, useRef, useState } from 'react';

export type AsyncState<T> =
  | { status: 'loading'; data?: T; error?: undefined }
  | { status: 'ok'; data: T; error?: undefined }
  | { status: 'error'; data?: T; error: Error };

/** Führt `fn` aus, wenn sich `key` ändert; `reload()` erzwingt einen neuen Versuch. */
export function useAsync<T>(fn: () => Promise<T>, key: string) {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    let alive = true;
    Promise.resolve()
      .then(() => {
        if (alive) setState((s) => ({ status: 'loading', data: s.data }));
        return fnRef.current();
      })
      .then(
        (data) => alive && setState({ status: 'ok', data }),
        (error: unknown) =>
          alive &&
          setState({
            status: 'error',
            error: error instanceof Error ? error : new Error(String(error)),
          }),
      );
    return () => {
      alive = false;
    };
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((a) => a + 1), []);
  return { ...state, reload };
}

/** Breite eines Elements in Pixeln (für Diagramme in echter Größe). */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Hash-Route: #vorhersage, #rueckblick, #ort */
export function useHashRoute<R extends string>(
  routes: readonly R[],
  fallback: R,
): [R, (r: R) => void] {
  const read = () => {
    const h = window.location.hash.slice(1) as R;
    return routes.includes(h) ? h : fallback;
  };
  const [route, setRoute] = useState<R>(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  });
  const go = useCallback((r: R) => {
    if (window.location.hash !== `#${r}`) window.location.hash = r;
    setRoute(r);
  }, []);
  return [route, go];
}
