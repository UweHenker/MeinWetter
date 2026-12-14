import { describe, expect, it, vi } from 'vitest';
import { ApiError, getJson, JsonClient, NetworkError } from './http';
import { jsonResponse } from '../../tests/helpers/fixtures';

describe('HTTP-Client (MW-04)', () => {
  it('TC-04.3 HTTP 400 mit Grund → ApiError mit diesem Grund', async () => {
    const f = async () =>
      jsonResponse({ error: true, reason: 'Latitude must be in range of -90 to 90°.' }, 400);
    await expect(getJson('https://x', f)).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'Latitude must be in range of -90 to 90°.',
    });
  });

  it('{"error":true} trotz HTTP 200 → ApiError', async () => {
    const f = async () => jsonResponse({ error: true, reason: 'kaputt' });
    await expect(getJson('https://x', f)).rejects.toBeInstanceOf(ApiError);
  });

  it('HTTP 429 → verständliche Meldung', async () => {
    const f = async () => jsonResponse({ error: true, reason: 'limit' }, 429);
    await expect(getJson('https://x', f)).rejects.toThrow(/zu viele Anfragen/);
  });

  it('HTTP 500 ohne JSON → ApiError mit Status', async () => {
    const f = async () => new Response('Fehler', { status: 500 });
    await expect(getJson('https://x', f)).rejects.toThrow('Fehler 500');
  });

  it('ungültiges JSON → ApiError', async () => {
    const f = async () => new Response('<html>', { status: 200 });
    await expect(getJson('https://x', f)).rejects.toBeInstanceOf(ApiError);
  });

  it('TC-04.4 Netzwerkfehler → NetworkError', async () => {
    const f = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(getJson('https://x', f)).rejects.toBeInstanceOf(NetworkError);
  });

  it('TC-04.5 Cache: 2 Aufrufe in 15 min → 1 Request; nach 16 min → neuer Request', async () => {
    let now = 0;
    const f = vi.fn(async () => jsonResponse({ ok: 1 }));
    const c = new JsonClient(f, 15 * 60_000, () => now);
    await c.get('https://a');
    now = 10 * 60_000;
    await c.get('https://a');
    expect(f).toHaveBeenCalledTimes(1);
    now = 16 * 60_000;
    await c.get('https://a');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('fehlgeschlagene Anfragen werden nicht gecacht', async () => {
    let fail = true;
    const f = vi.fn(async () => {
      if (fail) throw new TypeError('offline');
      return jsonResponse({ ok: 1 });
    });
    const c = new JsonClient(f);
    await expect(c.get('https://a')).rejects.toBeInstanceOf(NetworkError);
    await Promise.resolve();
    fail = false;
    await expect(c.get('https://a')).resolves.toEqual({ ok: 1 });
    c.clear();
  });
});
