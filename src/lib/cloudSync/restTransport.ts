import type { CardioRow, CloudTransport, SessionRow, SettingsRow, SyncKind } from './types';

export interface RestTransportOptions {
  /** Adresse du projet, ex. https://xxxx.supabase.co (variable publique VITE_SUPABASE_URL). */
  url: string;
  /** Clé PUBLIQUE (sb_publishable_…). Jamais une clé d'administration. */
  publishableKey: string;
  /** Jeton de la personne connectée (les règles RLS font le reste : elle n'écrit que chez elle). */
  getAccessToken: () => Promise<string>;
  userId: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const DELETE_BATCH = 100;

// Valeur à citer dans un filtre PostgREST `in.(...)` : entre guillemets, \ et " échappés.
const quote = (id: string) => `"${id.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** Transport « PostgREST par fetch » : pas de dépendance supplémentaire, vérifié contre la vraie base muscu-dev. */
export function createRestTransport(opts: RestTransportOptions): CloudTransport {
  const f = opts.fetchImpl ?? fetch;
  const base = opts.url.replace(/\/+$/, '');
  const timeoutMs = opts.timeoutMs ?? 20000;

  async function request(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<Response> {
    const token = await opts.getAccessToken();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await f(`${base}/rest/v1/${path}`, {
        method,
        headers: { apikey: opts.publishableKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...extra },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        // Message court et sans secret : le code d'erreur de la base si on peut le lire.
        let code = '';
        try { code = (await res.json())?.code ?? ''; } catch { /* corps illisible */ }
        throw new Error(`Cloud : refus HTTP ${res.status}${code ? ` (${code})` : ''}`);
      }
      return res;
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') throw new Error('Cloud : délai dépassé');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  const withUser = <T extends object>(rows: T[]) => rows.map((r) => ({ ...r, user_id: opts.userId }));
  const upsertHeaders = { Prefer: 'resolution=merge-duplicates,return=minimal' };

  return {
    async upsertSessions(rows: SessionRow[]) {
      if (rows.length) await request('POST', 'sessions?on_conflict=user_id,id', withUser(rows), upsertHeaders);
    },
    async upsertCardio(rows: CardioRow[]) {
      if (rows.length) await request('POST', 'cardio_sessions?on_conflict=user_id,id', withUser(rows), upsertHeaders);
    },
    async upsertSettings(row: SettingsRow) {
      await request('POST', 'app_settings?on_conflict=user_id', withUser([row]), upsertHeaders);
    },
    async readSettings() {
      const rows = (await (await request('GET', `app_settings?select=data&user_id=eq.${opts.userId}`)).json()) as { data: Record<string, unknown> | null }[];
      return rows[0]?.data ?? null;
    },
    async markDeleted(kind: SyncKind, ids: string[], deletedAt: string) {
      const table = kind === 'sessions' ? 'sessions' : 'cardio_sessions';
      for (let i = 0; i < ids.length; i += DELETE_BATCH) {
        const list = ids.slice(i, i + DELETE_BATCH).map(quote).join(',');
        const filter = encodeURIComponent(`(${list})`);
        await request('PATCH', `${table}?user_id=eq.${opts.userId}&id=in.${filter}`, { deleted_at: deletedAt, updated_at: deletedAt }, { Prefer: 'return=minimal' });
      }
    },
    async countRemote() {
      const count = async (table: string) => {
        const res = await request('GET', `${table}?select=id&user_id=eq.${opts.userId}&deleted_at=is.null`, undefined, {
          Prefer: 'count=exact', Range: '0-0', 'Range-Unit': 'items',
        });
        const total = (res.headers.get('content-range') ?? '').split('/')[1];
        const n = Number(total);
        if (!Number.isFinite(n)) throw new Error('Cloud : comptage illisible');
        return n;
      };
      return { sessions: await count('sessions'), cardio: await count('cardio_sessions') };
    },
  };
}
