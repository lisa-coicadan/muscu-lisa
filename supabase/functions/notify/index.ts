// Envoie la notification correspondant à une action que l'appelant vient de faire.
// Secret à définir : VAPID_PRIVATE_KEY. L'adresse et la clé de service sont fournies par Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';
import { plan, type Db } from './logic.ts';

// Une paire de clés par base : essai (muscu-dev) et vraie app (muscu-prod).
const VAPID_PUBLIC = Deno.env.get('SUPABASE_URL')?.includes('ieahlafvjkxshdpozyee')
  ? 'BCbHcIKbJg0tgFz7tdDKVAsajYeMnZrmkfWyvO82sBCgNYFSJyq2mL4ssTGwwVDa6ZDnyg3xbzZiGtEuHBoiFqY'
  : 'BGK5K6Mspm3X2paqRsgtrbNm-1gSZjkntEHz_agkrOjZKYeBXNpnGb9G_gOW8IXznnHCvIOqycebTp4rK1J9XBs';
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};
const reply = (status: number, sent = 0) => new Response(JSON.stringify({ sent }), { status, headers });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  const me = (await admin.auth.getUser(token)).data.user?.id;
  if (!me) return reply(401);

  const one = async (table: string, cols: string, match: Record<string, string>, latest = false) => {
    let q = admin.from(table).select(cols).match(match);
    if (latest) q = q.order('created_at', { ascending: false });
    return ((await q.limit(1)).data?.[0] ?? null) as never;
  };
  const db: Db = {
    like: async (u, pu, p) => !!(await one('likes', 'user_id', { user_id: u, post_user: pu, post_id: p })),
    lastComment: (u, pu, p) => one('comments', 'id,body', { user_id: u, post_user: pu, post_id: p }, true),
    lastMotivation: (from, to) => one('motivations', 'id,body,reply_to,kind,ref', { from_user: from, to_user: to }, true),
    motivationBody: async (id) => (await one('motivations', 'body', { id }) as { body: string } | null)?.body ?? null,
    requestPending: async (from, to) => !!(await one('friendships', 'user_a', { user_a: from, user_b: to, accepted: 'false' })),
    joined: async (host, guest) => !!(await one('friendships', 'user_a', { user_a: host, user_b: guest, accepted: 'true', via_invite: 'true' })),
    post: (u, p) => one('posts', 'post_date,visible,data', { user_id: u, id: p }),
    muted: async (users, kind) => ((await admin.from('notif_prefs').select('user_id').in('user_id', users).eq(kind, false)).data ?? []).map((r: { user_id: string }) => r.user_id),
    bellListeners: async (friend) => ((await admin.from('bells').select('user_id').eq('friend_id', friend)).data ?? []).map((r: { user_id: string }) => r.user_id),
  };
  const name = (await admin.from('profiles').select('pseudo').eq('user_id', me).maybeSingle()).data?.pseudo ?? 'Un ami';
  const push = await plan(me, name, await req.json(), db);
  if (!push) return reply(200);
  // La clé existe déjà : déjà envoyée.
  if ((await admin.from('push_log').insert({ key: push.key })).error) return reply(200);

  webpush.setVapidDetails('https://muscu-lisa.fr', VAPID_PUBLIC, Deno.env.get('VAPID_PRIVATE_KEY')!);
  const subs = (await admin.from('push_subscriptions').select('endpoint,p256dh,auth').in('user_id', push.to)).data ?? [];
  let sent = 0;
  await Promise.all(subs.map(async (s: { endpoint: string; p256dh: string; auth: string }) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: push.title, body: push.body, open: push.open }));
      sent++;
    } catch (e) {
      const err = e as { statusCode?: number };
      if (err.statusCode === 404 || err.statusCode === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    }
  }));
  return reply(200, sent);
});
