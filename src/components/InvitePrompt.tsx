// Lien d'invitation ouvert par quelqu'un qui utilise déjà l'app : on lui demande. La personne qui vient de créer
// son compte depuis l'invitation a déjà dit oui : l'amitié se fait sans rien afficher.
import { useEffect, useState } from 'react';
import ProfileAvatar from '@/components/ProfileAvatar';
import { hasStoredAccountSession } from '@/lib/cloudSync/sharedService';
import { acceptInvite, closeInvite, pendingInvite, readInviter, type Inviter } from '@/lib/invite';

/** `recheck` : change quand on navigue, pour réessayer un envoi raté ou voir un compte qui vient d'être créé. */
const InvitePrompt = ({ recheck }: { recheck?: unknown }) => {
  const [from, setFrom] = useState<Inviter | null>(null);
  const [state, setState] = useState<'ask' | 'busy' | 'failed'>('ask');
  useEffect(() => {
    let live = true;
    const waiting = pendingInvite();
    if (!waiting || !hasStoredAccountSession()) return;
    if (waiting.agreed) void acceptInvite().catch(() => {}); // sans réseau : au prochain changement d'onglet
    else readInviter(waiting.code).then((who) => { if (!who) closeInvite(); else if (live) { setFrom(who); setState('ask'); } }).catch(() => {});
    return () => { live = false; };
  }, [recheck]);
  if (!from) return null;
  const refuse = () => { closeInvite(); setFrom(null); };
  const accept = async () => {
    setState('busy');
    try { await acceptInvite(); if (pendingInvite()) setState('failed'); else setFrom(null); } catch { setState('failed'); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6 animate-fade-in">
      <div role="dialog" aria-modal="true" aria-label={`${from.name} t’invite`} className="popup-card">
        <div className="mb-3 flex justify-center"><ProfileAvatar icon={from.icon} name={from.name} color={from.iconColor} size={64} /></div>
        <h3 className="popup-title">{from.name} t’invite</h3>
        <p className="popup-text">Vous serez amis tout de suite</p>
        {state === 'failed' && <p role="alert" className="popup-text !text-destructive">Ça n’a pas marché. Réessaie.</p>}
        <div className="popup-actions">
          <button type="button" className="popup-main bg-primary text-primary-foreground disabled:opacity-40" disabled={state === 'busy'} onClick={accept}>Devenir amis</button>
          <button type="button" className="popup-quiet" onClick={refuse}>Non merci</button>
        </div>
      </div>
    </div>
  );
};

export default InvitePrompt;
