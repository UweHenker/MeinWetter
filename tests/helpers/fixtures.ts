import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function fixture<T = unknown>(name: string): T {
  const path = fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Fake-fetch: wählt die Antwort nach Hostname. */
export function fakeFetch(routes: Record<string, unknown | (() => Response)>) {
  const calls: string[] = [];
  const fn = async (url: string) => {
    calls.push(url);
    const host = new URL(url).host;
    const r = routes[host];
    if (r === undefined) throw new TypeError(`Kein Mock für ${host}`);
    return typeof r === 'function' ? (r as () => Response)() : jsonResponse(r);
  };
  return Object.assign(fn, { calls });
}
