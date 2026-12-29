// Mon pseudo, pour l'écrire sur les images partagées. Gardé sur le téléphone avec l'identifiant du
// compte : il s'affiche aussi hors réseau, et jamais celui d'un autre compte.
import { cloudAccountsAvailable, getSupabase } from './cloudSync/client';
import { hasStoredAccountSession } from './cloudSync/sharedService';
import { browserStorage } from './cloudSync/syncState';

const KEY = 'muscu-pseudo';
interface Saved { id: string; pseudo: string }

/** L'identifiant du compte ouvert sur ce téléphone, lu sans réseau. */
function accountId(): string | undefined {
  try { return JSON.parse(browserStorage()?.getItem('fitness-tracker-cloud-auth') ?? 'null')?.user?.id; } catch { return undefined; }
}

export function savedPseudo(): string | undefined {
  try {
    const saved = JSON.parse(browserStorage()?.getItem(KEY) ?? 'null') as Saved | null;
    return saved && saved.id === accountId() ? saved.pseudo : undefined;
  } catch { return undefined; }
}

/** Relit le pseudo du compte. Sans compte, hors réseau ou en cas d'échec : garde celui du téléphone. */
export async function refreshPseudo(): Promise<string | undefined> {
  try {
    if (!cloudAccountsAvailable() || !hasStoredAccountSession()) return savedPseudo();
    const client = await getSupabase();
    const id = (await client.auth.getSession()).data.session?.user.id;
    if (!id) return savedPseudo();
    const { data } = await client.from('profiles').select('pseudo').eq('user_id', id).maybeSingle();
    if (data?.pseudo) browserStorage()?.setItem(KEY, JSON.stringify({ id, pseudo: data.pseudo } satisfies Saved));
  } catch { /* hors réseau */ }
  return savedPseudo();
}
