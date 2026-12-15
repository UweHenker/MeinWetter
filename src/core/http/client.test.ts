import { describe, expect, it, vi } from 'vitest';
import { createHttpClient, openMeteoCallWeight, parseRetryAfter } from './client';
import { ApiError, NetworkError, RateLimitError, rateLimitScope } from './fehler';

const URL_A = 'https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41';
const URL_B = 'https://api.open-meteo.com/v1/forecast?latitude=48.21&longitude=16.37';

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

/** Virtuelle Uhr: `sleep` springt sofort vor und merkt sich die Wartezeiten. */
function setup(responses: Array<Response | Error>, opts: Record<string, unknown> = {}) {
  let t = 1_000_000;
  const sleeps: number[] = [];
  const fetch = vi.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error('keine Antwort mehr vorbereitet');
    if (next instanceof Error) throw next;
    return next;
  });
  const client = createHttpClient({
    fetch,
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms);
      t += ms;
    },
    random: () => 0.5,
    ...opts,
  });
  return { client, fetch, sleeps, advance: (ms: number) => (t += ms) };
}

describe('HTTP-Client: Cache (TC-02.5)', () => {
  it('ruft dieselbe URL innerhalb von 15 min nur einmal ab, danach erneut', async () => {
    const { client, fetch, advance } = setup([json({ a: 1 }), json({ a: 2 })]);
    expect(await client.getJson(URL_A)).toEqual({ a: 1 });
    advance(14 * 60_000);
    expect(await client.getJson(URL_A)).toEqual({ a: 1 });
    advance(2 * 60_000);
    expect(await client.getJson(URL_A)).toEqual({ a: 2 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('führt gleichzeitige identische Anfragen zu einem Request zusammen', async () => {
    const { client, fetch } = setup([json({ a: 1 })]);
    const [x, y] = await Promise.all([client.getJson(URL_A), client.getJson(URL_A)]);
    expect(x).toEqual(y);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(client.requestCount).toBe(1);
  });

  it('TC-22.4: maxAlterMs lädt neu, wenn die Antwort älter ist, sonst Cache', async () => {
    const { client, fetch, advance } = setup([json({ a: 1 }), json({ a: 2 })]);
    expect(await client.getJson(URL_A)).toEqual({ a: 1 });
    advance(30_000);
    expect(await client.getJson(URL_A, { maxAlterMs: 60_000 })).toEqual({ a: 1 });
    expect(fetch).toHaveBeenCalledTimes(1);
    advance(5 * 60_000);
    expect(await client.getJson(URL_A, { maxAlterMs: 60_000 })).toEqual({ a: 2 });
    expect(fetch).toHaveBeenCalledTimes(2);
    // Ohne maxAlterMs gilt weiter die normale Lebensdauer: neue Antwort aus dem Cache.
    expect(await client.getJson(URL_A)).toEqual({ a: 2 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('clearCache erzwingt einen neuen Abruf', async () => {
    const { client, fetch } = setup([json(1), json(2)]);
    await client.getJson(URL_A);
    client.clearCache();
    expect(await client.getJson(URL_A)).toBe(2);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('begrenzt die Anzahl der Cache-Einträge', async () => {
    const { client, fetch } = setup([json(1), json(2), json(3)], { cacheMaxEntries: 1 });
    await client.getJson(URL_A);
    await client.getJson(URL_B);
    expect(await client.getJson(URL_A)).toBe(3);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('speichert Fehler nicht im Cache', async () => {
    const { client, fetch } = setup([json({ error: true, reason: 'x' }, 400), json({ ok: 1 })]);
    await expect(client.getJson(URL_A)).rejects.toBeInstanceOf(ApiError);
    expect(await client.getJson(URL_A)).toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('HTTP-Client: Drosselung pro Host (TC-02.6)', () => {
  it('hält zwischen Anfragen an denselben Host den Mindestabstand ein', async () => {
    const { client, sleeps } = setup([json(1), json(2)], { minIntervalMs: 250 });
    await Promise.all([client.getJson(URL_A), client.getJson(URL_B)]);
    expect(sleeps).toEqual([250]);
  });

  it('drosselt verschiedene Hosts unabhängig voneinander', async () => {
    const { client, sleeps } = setup([json(1), json(2)]);
    await Promise.all([
      client.getJson(URL_A),
      client.getJson('https://api.brightsky.dev/weather?lat=52.52&lon=13.41'),
    ]);
    expect(sleeps).toEqual([]);
  });
});

describe('HTTP-Client: 429 und Backoff (TC-02.7, TC-02.8)', () => {
  it('wiederholt nach 429 mit exponentiellem Backoff und hat dann Erfolg', async () => {
    const tooMany = () => json({ error: true, reason: 'Minutely API request limit exceeded' }, 429);
    const { client, fetch, sleeps } = setup([tooMany(), tooMany(), json({ ok: true })]);
    expect(await client.getJson(URL_A)).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(3);
    // Equal jitter mit random = 0,5: 0,75 · 1 s, dann 0,75 · 2 s
    expect(sleeps).toEqual([750, 1500]);
  });

  it('beachtet Retry-After in Sekunden', async () => {
    const { client, sleeps } = setup([json({}, 429, { 'retry-after': '7' }), json({ ok: 1 })]);
    await client.getJson(URL_A);
    expect(sleeps).toEqual([7000]);
  });

  it('wiederholt nicht, wenn das Tageskontingent erschöpft ist', async () => {
    const { client, fetch } = setup([
      json(
        { error: true, reason: 'Daily API request limit exceeded. Please try again tomorrow.' },
        429,
      ),
    ]);
    const err = await client.getJson(URL_A).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RateLimitError);
    expect((err as RateLimitError).scope).toBe('tag');
    expect((err as RateLimitError).message).toMatch(/kontingent/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('gibt nach maxRetries mit RateLimitError auf', async () => {
    const r = () => json({ error: true, reason: 'Too many concurrent requests' }, 429);
    const { client, fetch } = setup([r(), r(), r()], { maxRetries: 2 });
    const err = await client.getJson(URL_A).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RateLimitError);
    expect((err as RateLimitError).scope).toBe('minute');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('wartet nicht, wenn Retry-After länger als maxDelayMs ist', async () => {
    const { client, sleeps } = setup([json({}, 429, { 'retry-after': '3600' })]);
    const err = await client.getJson(URL_A).catch((e: unknown) => e);
    expect((err as RateLimitError).retryAfterMs).toBe(3_600_000);
    expect(sleeps).toEqual([]);
  });

  it('bremst nach 429 auch die nächste Anfrage an denselben Host', async () => {
    const { client, sleeps } = setup([json({}, 429, { 'retry-after': '5' }), json(1), json(2)], {
      minIntervalMs: 0,
    });
    await client.getJson(URL_A);
    await client.getJson(URL_B);
    expect(sleeps).toEqual([5000]);
  });

  it('wiederholt 503 und wirft nach Ausschöpfen ApiError', async () => {
    const { client, fetch } = setup([json({}, 503), json({}, 503)], { maxRetries: 1 });
    const err = await client.getJson(URL_A).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(503);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('HTTP-Client: Fehlertypen', () => {
  it('HTTP 400 mit reason ergibt ApiError mit diesem Grund (vgl. TC-04.3)', async () => {
    const { client, fetch } = setup([
      json({ error: true, reason: 'Latitude must be in range of -90 to 90°' }, 400),
    ]);
    const err = (await client.getJson(URL_A).catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.reason).toBe('Latitude must be in range of -90 to 90°');
    expect(err.message).toContain('Latitude');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('liest Bright-Sky-Fehler aus title/detail und Text ohne JSON', async () => {
    const { client } = setup([
      json({ title: 'Not Found', detail: 'No sources match your criteria' }, 404),
      new Response('kaputt', { status: 418 }),
      new Response('', { status: 418 }),
    ]);
    expect(((await client.getJson(URL_A).catch((e) => e)) as ApiError).reason).toBe(
      'No sources match your criteria',
    );
    expect(((await client.getJson(URL_B).catch((e) => e)) as ApiError).reason).toBe('kaputt');
    const leer = (await client.getJson(URL_A).catch((e) => e)) as ApiError;
    expect(leer.reason).toBeNull();
    expect(leer.message).toContain('HTTP 418');
  });

  it('fetch wirft TypeError → NetworkError (vgl. TC-04.4)', async () => {
    const { client } = setup([new TypeError('Failed to fetch')]);
    const err = await client.getJson(URL_A).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NetworkError);
    expect((err as NetworkError).message).toMatch(/Internetverbindung/);
  });

  it('ungültiges JSON ergibt ApiError', async () => {
    const { client } = setup([new Response('{kein json', { status: 200 })]);
    expect(await client.getJson(URL_A).catch((e) => e)).toBeInstanceOf(ApiError);
  });

  it('Standard-sleep und -Uhr funktionieren', async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json(1));
      const client = createHttpClient({ fetch, random: () => 0 });
      const p = client.getJson(URL_A);
      await vi.advanceTimersByTimeAsync(1000);
      expect(await p).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Hilfsfunktionen', () => {
  it('parseRetryAfter', () => {
    expect(parseRetryAfter(null, 0)).toBeNull();
    expect(parseRetryAfter(' ', 0)).toBeNull();
    expect(parseRetryAfter('2', 0)).toBe(2000);
    expect(parseRetryAfter('-3', 0)).toBe(0);
    expect(parseRetryAfter('Thu, 01 Jan 1970 00:00:10 GMT', 4000)).toBe(6000);
    expect(parseRetryAfter('irgendwas', 0)).toBeNull();
  });

  it('rateLimitScope', () => {
    expect(rateLimitScope(null)).toBe('unbekannt');
    expect(rateLimitScope('Hourly API request limit exceeded')).toBe('stunde');
    expect(rateLimitScope('Monthly API request limit exceeded')).toBe('monat');
    expect(rateLimitScope('Slow down')).toBe('unbekannt');
  });

  it('openMeteoCallWeight (TC-02.9)', () => {
    expect(openMeteoCallWeight(5, 7)).toBe(1);
    expect(openMeteoCallWeight(15, 14)).toBe(1.5);
    expect(openMeteoCallWeight(15, 28)).toBe(3);
    expect(openMeteoCallWeight(18, 7)).toBeCloseTo(1.8);
  });
});
