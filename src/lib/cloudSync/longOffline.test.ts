import { describe, it, expect, vi, afterEach } from 'vitest';
import { createClient } from '@supabase/supabase-js';

// Avec la VRAIE bibliothèque : un jeton périmé pendant une longue coupure (plusieurs heures à la salle) ne doit pas
// faire oublier la connexion ; seul un refus du serveur le doit.
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (exp: number) => `${b64({ alg: 'HS256' })}.${b64({ sub: 'u1', exp })}.sig`;
const user = { id: 'u1', email: 'a@b.fr', aud: 'authenticated' };

function phone() {
  const past = Math.floor(Date.now() / 1000) - 3 * 3600;
  const m = new Map<string, string>([['k', JSON.stringify({ access_token: jwt(past), refresh_token: 'r1', expires_at: past, expires_in: 3600, token_type: 'bearer', user })]]);
  const storage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
  const make = () => createClient('https://exemple.supabase.co', 'sb_publishable_x', { auth: { storage, storageKey: 'k', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
  return { m, make };
}

describe('longue coupure réseau', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('hors ligne avec un jeton périmé : la connexion reste gardée, puis revient avec le réseau', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { m, make } = phone();
    let online = false;
    vi.stubGlobal('fetch', vi.fn(async () => {
      if (!online) throw new TypeError('Failed to fetch');
      const exp = Math.floor(Date.now() / 1000) + 3600;
      return new Response(JSON.stringify({ access_token: jwt(exp), refresh_token: 'r2', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }), { status: 200, headers: { 'content-type': 'application/json' } });
    }));
    const c = make();
    const offline = c.auth.getSession();
    await vi.advanceTimersByTimeAsync(60_000);
    expect((await offline).data.session).toBeNull();
    expect(m.has('k')).toBe(true);
    online = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect((await c.auth.getSession()).data.session?.user.id).toBe('u1');
  }, 30000);

  it('jeton refusé par le serveur : la connexion est oubliée', async () => {
    const { m, make } = phone();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'refresh_token_not_found', error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }), { status: 400, headers: { 'content-type': 'application/json' } })));
    expect((await make().auth.getSession()).data.session).toBeNull();
    expect(m.has('k')).toBe(false);
  }, 30000);
});
