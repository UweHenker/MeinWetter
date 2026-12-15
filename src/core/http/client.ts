import { ApiError, NetworkError, RateLimitError, rateLimitScope } from './fehler';

/**
 * Gemeinsamer HTTP-Client für Open-Meteo und Bright Sky (MW-02).
 *
 * Schutz gegen HTTP 429 auf drei Ebenen:
 * 1. Cache (Standard 15 min) und Zusammenführen gleichzeitiger identischer Anfragen:
 *    dieselbe URL wird nur einmal abgerufen.
 * 2. Drosselung pro Host: Anfragen an denselben Host laufen nacheinander mit Mindestabstand.
 * 3. Wiederholung bei 429/5xx mit exponentiellem Backoff und Jitter; `Retry-After` hat Vorrang.
 *    Ist das Tages- oder Monatskontingent erschöpft, wird nicht wiederholt.
 *
 * Alle Abhängigkeiten (fetch, Uhr, Warten, Zufall) werden injiziert; dadurch bleibt
 * `src/core` frei von Browser-APIs und vollständig mit Fake-Timern testbar.
 */
export interface HttpClientOptions {
  fetch: (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  /** Lebensdauer erfolgreicher Antworten im Cache. Standard 15 min. */
  cacheTtlMs?: number;
  /** Höchstzahl der Cache-Einträge (älteste fliegen zuerst raus). Standard 100. */
  cacheMaxEntries?: number;
  /** Mindestabstand zwischen zwei Anfragen an denselben Host. Standard 250 ms. */
  minIntervalMs?: number;
  /** Zusätzliche Versuche nach 429/5xx. Standard 3. */
  maxRetries?: number;
  /** Basis des Backoffs: Basis · 2^Versuch. Standard 1 s. */
  baseDelayMs?: number;
  /** Obergrenze für eine einzelne Wartezeit. Standard 30 s. */
  maxDelayMs?: number;
}

/** Optionen für eine einzelne Anfrage. */
export interface AnfrageOptionen {
  /**
   * MW-22: Höchstalter einer Antwort aus dem Cache in ms. Ältere Einträge werden neu geladen,
   * auch wenn sie laut `cacheTtlMs` noch gültig wären (z. B. automatische Aktualisierung).
   */
  maxAlterMs?: number;
}

export interface HttpClient {
  getJson<T = unknown>(url: string, optionen?: AnfrageOptionen): Promise<T>;
  /** Leert den Cache (z. B. für „Aktualisieren“). */
  clearCache(): void;
  /** Für Tests und Diagnose: Anzahl tatsächlich ausgeführter Requests. */
  readonly requestCount: number;
}

interface CacheEntry {
  /** Zeitpunkt, zu dem die Antwort geladen wurde. */
  geladen: number;
  expires: number;
  value: unknown;
}

const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);

export function createHttpClient(options: HttpClientOptions): HttpClient {
  const {
    fetch,
    now = () => Date.now(),
    sleep = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    random = Math.random,
    cacheTtlMs = 15 * 60_000,
    cacheMaxEntries = 100,
    minIntervalMs = 250,
    maxRetries = 3,
    baseDelayMs = 1000,
    maxDelayMs = 30_000,
  } = options;

  const cache = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<unknown>>();
  /** Pro Host: Ende der Warteschlange und frühester Zeitpunkt für die nächste Anfrage. */
  const hostQueue = new Map<string, Promise<void>>();
  const hostNextSlot = new Map<string, number>();
  let requestCount = 0;

  async function throttled<T>(host: string, task: () => Promise<T>): Promise<T> {
    const previous = hostQueue.get(host) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => (release = resolve));
    const tail = previous.then(() => current);
    hostQueue.set(host, tail);
    await previous;
    try {
      const wait = (hostNextSlot.get(host) ?? 0) - now();
      if (wait > 0) await sleep(wait);
      hostNextSlot.set(host, now() + minIntervalMs);
      return await task();
    } finally {
      release();
      if (hostQueue.get(host) === tail) hostQueue.delete(host);
    }
  }

  function backoff(attempt: number): number {
    const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
    // „Equal jitter“: mindestens die halbe Wartezeit, damit mehrere Clients sich verteilen.
    return Math.round(exp / 2 + random() * (exp / 2));
  }

  async function fetchOnce(url: string, host: string): Promise<Response> {
    return throttled(host, async () => {
      requestCount++;
      try {
        return await fetch(url);
      } catch (cause) {
        throw new NetworkError(url, cause);
      }
    });
  }

  async function load(url: string): Promise<unknown> {
    const host = new URL(url).host;
    for (let attempt = 0; ; attempt++) {
      const response = await fetchOnce(url, host);
      if (response.ok) {
        try {
          return await response.json();
        } catch (cause) {
          throw new ApiError(url, response.status, `Ungültige Antwort (${String(cause)})`);
        }
      }

      const reason = await readReason(response);
      if (response.status === 429) {
        const scope = rateLimitScope(reason);
        const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'), now());
        const hopeless = scope === 'tag' || scope === 'monat';
        if (hopeless || attempt >= maxRetries || (retryAfterMs ?? 0) > maxDelayMs) {
          throw new RateLimitError(url, scope, retryAfterMs, reason);
        }
        const delay = retryAfterMs ?? backoff(attempt);
        // Auch andere Anfragen an diesen Host müssen warten.
        hostNextSlot.set(host, Math.max(hostNextSlot.get(host) ?? 0, now() + delay));
        await sleep(delay);
        continue;
      }
      if (RETRY_STATUS.has(response.status) && attempt < maxRetries) {
        await sleep(backoff(attempt));
        continue;
      }
      throw new ApiError(url, response.status, reason);
    }
  }

  return {
    async getJson<T>(url: string, optionen: AnfrageOptionen = {}): Promise<T> {
      const hit = cache.get(url);
      const frischGenug =
        optionen.maxAlterMs === undefined || now() - (hit?.geladen ?? 0) < optionen.maxAlterMs;
      if (hit && hit.expires > now() && frischGenug) return hit.value as T;
      if (hit) cache.delete(url);

      const running = inFlight.get(url);
      if (running) return running as Promise<T>;

      const promise = load(url)
        .then((value) => {
          cache.set(url, { value, geladen: now(), expires: now() + cacheTtlMs });
          while (cache.size > cacheMaxEntries) {
            const oldest = cache.keys().next().value as string;
            cache.delete(oldest);
          }
          return value;
        })
        .finally(() => inFlight.delete(url));
      inFlight.set(url, promise);
      return promise as Promise<T>;
    },
    clearCache() {
      cache.clear();
    },
    get requestCount() {
      return requestCount;
    },
  };
}

/** Liest `reason` aus `{"error": true, "reason": "…"}` (Open-Meteo) bzw. `title`/`detail` (Bright Sky). */
async function readReason(response: Response): Promise<string | null> {
  try {
    const text = await response.text();
    try {
      const body = JSON.parse(text) as Record<string, unknown>;
      for (const key of ['reason', 'detail', 'title', 'message']) {
        const v = body[key];
        if (typeof v === 'string' && v.length > 0) return v;
      }
    } catch {
      // kein JSON
    }
    return text.trim() || null;
  } catch {
    return null;
  }
}

/** `Retry-After` als Sekunden oder HTTP-Datum, in Millisekunden ab jetzt. */
export function parseRetryAfter(header: string | null, nowMs: number): number | null {
  if (header === null || header.trim() === '') return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds * 1000));
  const date = Date.parse(header);
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - nowMs);
}

/**
 * Gewicht einer Open-Meteo-Anfrage im freien Kontingent: über 10 Variablen oder über
 * 14 Tage pro Ort zählen anteilig mehrfach (laut open-meteo.com/en/pricing).
 */
export function openMeteoCallWeight(variableCount: number, days: number, locations = 1): number {
  return Math.max(1, variableCount / 10) * Math.max(1, days / 14) * Math.max(1, locations);
}
