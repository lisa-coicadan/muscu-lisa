import type { CloudSource } from './cloudData';
import { rebuildAppData } from './cloudData';
import type { AppData } from '../types';

export interface RestReaderOptions {
  url: string;
  publishableKey: string;
  getAccessToken: () => Promise<string>;
  userId: string;
  fetchImpl?: typeof fetch;
  pageSize?: number;
}

const PAGE = 500;

/** Lecture des données de la personne connectée (les règles RLS font le reste). Ne fait que des GET, plus l'ajout d'un instantané. */
export function createRestReader(opts: RestReaderOptions) {
  const f = opts.fetchImpl ?? fetch;
  const base = opts.url.replace(/\/+$/, '');
  const page = opts.pageSize ?? PAGE;

  async function get(path: string, range?: [number, number]): Promise<unknown[]> {
    const token = await opts.getAccessToken();
    const res = await f(`${base}/rest/v1/${path}`, {
      headers: { apikey: opts.publishableKey, Authorization: `Bearer ${token}`, ...(range ? { Range: `${range[0]}-${range[1]}`, 'Range-Unit': 'items' } : {}) },
    });
    if (!res.ok) throw new Error(`Cloud : refus HTTP ${res.status}`);
    return (await res.json()) as unknown[];
  }

  async function all(path: string): Promise<unknown[]> {
    const out: unknown[] = [];
    for (let from = 0; ; from += page) {
      const rows = await get(path, [from, from + page - 1]);
      out.push(...rows);
      if (rows.length < page) return out;
    }
  }

  return {
    /** Copie en ligne actuelle : réglages + séances non supprimées + cardio non supprimé. */
    async readLive(): Promise<AppData | null> {
      const [settings, sessions, cardio] = await Promise.all([
        get(`app_settings?select=data&user_id=eq.${opts.userId}`) as Promise<{ data: Record<string, unknown> }[]>,
        all('sessions?select=data&deleted_at=is.null&order=session_date.asc.nullslast,id.asc') as Promise<{ data: unknown }[]>,
        all('cardio_sessions?select=data&deleted_at=is.null&order=session_date.asc.nullslast,id.asc') as Promise<{ data: unknown }[]>,
      ]);
      return rebuildAppData(settings[0]?.data ?? null, sessions.map((r) => r.data), cardio.map((r) => r.data));
    },
    async listSnapshots(): Promise<string[]> {
      const rows = (await get('backups?select=created_at&order=created_at.desc')) as { created_at: string }[];
      return rows.map((r) => r.created_at);
    },
    async readSnapshot(createdAt: string): Promise<AppData | null> {
      const rows = (await get(`backups?select=data&created_at=eq.${encodeURIComponent(createdAt)}`)) as { data: AppData }[];
      return rows[0]?.data ?? null;
    },
    async read(source: CloudSource): Promise<AppData | null> {
      return source.kind === 'live' ? this.readLive() : this.readSnapshot(source.createdAt);
    },
    async latestSnapshotAt(): Promise<string | null> {
      const rows = (await get('backups?select=created_at&order=created_at.desc&limit=1')) as { created_at: string }[];
      return rows[0]?.created_at ?? null;
    },
    async insertSnapshot(data: Record<string, unknown>, createdAt: string): Promise<void> {
      const token = await opts.getAccessToken();
      const res = await f(`${base}/rest/v1/backups`, {
        method: 'POST',
        headers: { apikey: opts.publishableKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ user_id: opts.userId, created_at: createdAt, data }),
      });
      if (!res.ok) throw new Error(`Cloud : refus HTTP ${res.status}`);
    },
  };
}
export type RestReader = ReturnType<typeof createRestReader>;
