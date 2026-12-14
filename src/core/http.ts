export type Fetcher = (url: string) => Promise<Response>;

/** Fehler, den der Server gemeldet hat (HTTP-Status oder `{error: true}`). */
export class ApiError extends Error {
  readonly status: number | undefined;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Keine Verbindung zum Server. */
export class NetworkError extends Error {
  constructor(message = 'Keine Verbindung zum Wetterdienst. Bitte Internetverbindung prüfen.') {
    super(message);
    this.name = 'NetworkError';
  }
}

async function readReason(res: Response): Promise<string | undefined> {
  try {
    const body: unknown = await res.json();
    if (body && typeof body === 'object' && 'reason' in body && typeof body.reason === 'string') {
      return body.reason;
    }
  } catch {
    /* kein JSON */
  }
  return undefined;
}

/** Lädt JSON und übersetzt alle Fehlerarten in `ApiError` oder `NetworkError`. */
export async function getJson<T>(url: string, fetcher: Fetcher): Promise<T> {
  let res: Response;
  try {
    res = await fetcher(url);
  } catch {
    throw new NetworkError();
  }
  if (!res.ok) {
    const reason = await readReason(res);
    if (res.status === 429) {
      throw new ApiError(
        'Der Wetterdienst meldet zu viele Anfragen. Bitte später erneut versuchen.',
        429,
      );
    }
    throw new ApiError(
      reason ?? `Der Wetterdienst antwortet mit Fehler ${res.status}.`,
      res.status,
    );
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ApiError('Die Antwort des Wetterdienstes ist ungültig.', res.status);
  }
  if (body && typeof body === 'object' && 'error' in body && body.error === true) {
    const reason = 'reason' in body && typeof body.reason === 'string' ? body.reason : undefined;
    throw new ApiError(reason ?? 'Unbekannter Fehler des Wetterdienstes.', res.status);
  }
  return body as T;
}

/**
 * HTTP-Client mit Zwischenspeicher: gleiche URL innerhalb von `ttlMs` → kein zweiter Request.
 * Fehlgeschlagene Anfragen werden nicht gespeichert.
 */
export class JsonClient {
  private readonly cache = new Map<string, { at: number; promise: Promise<unknown> }>();

  constructor(
    private readonly fetcher: Fetcher,
    private readonly ttlMs = 15 * 60 * 1000,
    private readonly now: () => number = Date.now,
  ) {}

  get<T>(url: string): Promise<T> {
    const hit = this.cache.get(url);
    if (hit && this.now() - hit.at < this.ttlMs) return hit.promise as Promise<T>;
    const promise = getJson<T>(url, this.fetcher);
    this.cache.set(url, { at: this.now(), promise });
    promise.catch(() => this.cache.delete(url));
    return promise;
  }

  clear(): void {
    this.cache.clear();
  }
}
