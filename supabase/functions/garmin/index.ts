// Lit les courses récentes du compte Garmin de sa propriétaire (essai, version dev seulement).
// Secret à définir : GARMIN_PERSONAL_API_KEY. Tout autre compte que le sien reçoit une liste vide.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { toRuns } from './logic.ts';

const GARMIN = 'https://personal.connectapi.garmin.com';
const DAYS = 30;
// Empreinte de l'identifiant du seul compte servi (la clé ne donne que ses données à elle).
const OWNER = '6f53871c69b477aedb3645b062f98a6c4eb5d6877288c325e739b0504f699139';
const sha256 = async (text: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const me = (await admin.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', '') ?? '')).data.user?.id;
  if (!me) return reply(401, { runs: [] });
  const key = Deno.env.get('GARMIN_PERSONAL_API_KEY')?.trim();
  if (!key || (await sha256(me)) !== OWNER) return reply(200, { runs: [] });

  try {
    const signal = AbortSignal.timeout(20000);
    const auth = await fetch(`${GARMIN}/personalapitoken-service/personal-api/personal-api-key/token`, { method: 'POST', headers: { Accept: '*/*', Authorization: `ApiKey ${key}` }, signal });
    // Seul le code de réponse est noté : jamais la clé, le jeton ni les données.
    if (!auth.ok) { console.error('garmin clé', auth.status); return reply(502, { runs: [] }); }
    const token = (await auth.text()).trim().replace(/^"|"$/g, '');
    const startDate = new Date(Date.now() - DAYS * 86400000).toISOString().slice(0, 10);
    const list = await fetch(`${GARMIN}/activitylist-service/activities/search/activities?start=0&limit=99&startDate=${startDate}`, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }, signal });
    if (!list.ok) { console.error('garmin activités', list.status); return reply(502, { runs: [] }); }
    return reply(200, { runs: toRuns(await list.json()) });
  } catch (e) {
    console.error('garmin', (e as Error).name);
    return reply(502, { runs: [] });
  }
});
