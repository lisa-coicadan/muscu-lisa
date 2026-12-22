// Faux serveur de compte, en mémoire, un par « téléphone » : aucune vraie base n'est jamais contactée.
// L'app est construite avec l'adresse inventée ci-dessous (voir playwright.config.ts) et tout appel vers un
// autre site est coupé. Il ne sait faire que ce dont les parcours ont besoin : créer un compte, puis lire et
// écrire des lignes comme le vrai serveur. Il n'applique aucune règle de sécurité (testées dans supabase/tests).
import type { BrowserContext, Route } from '@playwright/test';

export const FAUX_COMPTE_URL = 'http://compte-fictif.test';
export const CODE = '123456';

type Row = Record<string, unknown>;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, apikey, content-type, prefer, range, range-unit, x-client-info, x-supabase-api-version, content-profile, accept-profile',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, HEAD, OPTIONS',
  'access-control-expose-headers': 'content-range',
};

const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** Lignes retenues par les filtres de l'adresse : `eq.`, `gte.`, `is.null`, `not.is.null`, `in.(a,"b")`. */
const matching = (rows: Row[], query: URLSearchParams) => {
  const filters = [...query].filter(([k]) => !['select', 'order', 'limit', 'on_conflict', 'columns'].includes(k));
  return rows.filter(row => filters.every(([k, f]) => {
    const value = row[k];
    if (f === 'is.null') return value == null;
    if (f === 'not.is.null') return value != null;
    if (f.startsWith('eq.')) return String(value) === f.slice(3);
    if (f.startsWith('gte.')) return String(value) >= f.slice(4);
    if (f.startsWith('in.(')) return f.slice(4, -1).split(',').map(v => v.replace(/^"|"$/g, '')).includes(String(value));
    throw new Error(`Faux compte : filtre inconnu ${k}=${f}`);
  }));
};

export async function installFauxCompte(context: BrowserContext) {
  const tables: Record<string, Row[]> = {};
  const problems: string[] = [];
  let user: Row | null = null;

  const session = () => {
    const expires_at = Math.floor(Date.now() / 1000) + 3600;
    const access_token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: user!.id, exp: expires_at, role: 'authenticated' })}.${part({})}`;
    return { access_token, refresh_token: 'renouvellement-fictif', token_type: 'bearer', expires_in: 3600, expires_at, user };
  };

  const answer = (route: Route, status: number, body?: unknown, headers: Record<string, string> = {}) =>
    route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json', ...headers }, body: body === undefined ? '' : JSON.stringify(body) });

  const auth = (route: Route, path: string, body: Row) => {
    if (path === 'signup') {
      const now = new Date().toISOString();
      user = {
        id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: body.email,
        user_metadata: body.data ?? {}, app_metadata: {}, identities: [{ id: 'identite-fictive' }], created_at: now, updated_at: now,
      };
      return answer(route, 200, user); // pas de session : il faut d'abord taper le code
    }
    if (path === 'verify') {
      if (!user || body.token !== CODE) return answer(route, 403, { code: 'otp_expired', message: 'Token has expired or is invalid' });
      return answer(route, 200, session());
    }
    if (path === 'user' && user) return answer(route, 200, user);
    if (path === 'token' && user) return answer(route, 200, session());
    if (path === 'logout') return answer(route, 204);
    problems.push(`auth/${path}`);
    return answer(route, 400, { message: 'non simulé' });
  };

  const rest = (route: Route, table: string, query: URLSearchParams, body: Row | Row[]) => {
    const request = route.request();
    const headers = request.headers();
    const rows = (tables[table] ??= []);
    if (request.method() === 'POST') {
      const keys = query.get('on_conflict')?.split(',');
      for (const row of [body].flat()) {
        const old = keys && rows.find(r => keys.every(k => r[k] === row[k]));
        if (old) Object.assign(old, row); else rows.push(row);
      }
      return answer(route, 201);
    }
    const found = matching(rows, query);
    if (request.method() === 'PATCH') { found.forEach(r => Object.assign(r, body)); return answer(route, 204); }
    if (request.method() === 'DELETE') { tables[table] = rows.filter(r => !found.includes(r)); return answer(route, 204); }

    const [column, direction] = (query.get('order') ?? '').split(',')[0].split('.');
    if (column) found.sort((a, b) => String(a[column]).localeCompare(String(b[column])) * (direction === 'desc' ? -1 : 1));
    const [from, to] = headers.range ? headers.range.split('-').map(Number) : [0, Number(query.get('limit') ?? found.length) - 1];
    const page = found.slice(from, to + 1);
    const range = `${page.length ? `${from}-${from + page.length - 1}` : '*'}/${found.length}`;
    if (headers.accept?.includes('vnd.pgrst.object')) return page.length ? answer(route, 200, page[0]) : answer(route, 406, { code: 'PGRST116', details: 'The result contains 0 rows' });
    return answer(route, 200, page, { 'content-range': range });
  };

  // Rien ne sort : seuls l'app (127.0.0.1) et le faux compte répondent.
  await context.route(url => url.hostname !== '127.0.0.1', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== FAUX_COMPTE_URL) return route.abort();
    if (request.method() === 'OPTIONS') return answer(route, 204);
    try {
      const body = (request.postData() ? request.postDataJSON() : {}) as Row;
      const [, service, , ...path] = url.pathname.split('/');
      if (service === 'auth') return await auth(route, path.join('/'), body);
      if (service === 'rest' && path[0] === 'rpc') return await answer(route, 200, path[1] === 'is_admin' ? false : []);
      if (service === 'rest') return await rest(route, path[0], url.searchParams, body);
      return await answer(route, 200, {}); // envoi de notifications : sans effet
    } catch (error) {
      problems.push(String(error));
      return answer(route, 500, { message: String(error) });
    }
  });
  // Nouveautés d'Amis en direct : la ligne s'ouvre et ne dit rien.
  await context.routeWebSocket(/.*/, () => {});

  return {
    /** Séances présentes dans le compte (non effacées). */
    sessions: () => (tables.sessions ?? []).filter(r => r.deleted_at == null).map(r => r.data),
    /** Appels que ce faux serveur n'a pas su traiter : doit rester vide. */
    problems,
  };
}
