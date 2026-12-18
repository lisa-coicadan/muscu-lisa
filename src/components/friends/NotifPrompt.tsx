// Rappel d'activation des notifications : revient à chaque ouverture tant qu'elles ne sont pas
// activées, sauf si la personne a choisi de ne pas en vouloir. Déjà autorisées sur l'iPhone : réabonnement silencieux.
import { useEffect, useState } from 'react';
import { cloudAccountsAvailable, getSupabase } from '@/lib/cloudSync/client';
import { hasStoredAccountSession } from '@/lib/cloudSync/sharedService';
import { friendsEnabled } from '@/lib/friendsLaunch';
import { enablePush, pushState, type PushState } from '@/lib/social/push';

const OPT_OUT = 'notif-optout';
const signedIn = () => friendsEnabled() && cloudAccountsAvailable() && hasStoredAccountSession();

/** `recheck` : change quand on navigue, pour voir un compte qui vient d'être créé. */
const NotifPrompt = ({ recheck }: { recheck?: unknown }) => {
  const [state, setState] = useState<PushState>();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let live = true;
    if (signedIn() && !localStorage.getItem(OPT_OUT)) {
      pushState().then(async (s) => {
        // L'iPhone a déjà dit oui mais l'abonnement a disparu (mise à jour forcée) : on le refait sans rien demander.
        if (s === 'off' && typeof Notification !== 'undefined' && Notification.permission === 'granted') s = await enablePush(getSupabase);
        if (live) setState(s);
      }).catch(() => {});
    }
    return () => { live = false; };
  }, [recheck]);

  if (hidden || (state !== 'off' && state !== 'denied')) return null;
  const refuse = () => { try { localStorage.setItem(OPT_OUT, '1'); } catch { /* stockage plein */ } setHidden(true); };
  const enable = async () => {
    try { setState(await enablePush(getSupabase)); } catch { setHidden(true); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6 animate-fade-in">
      <div role="dialog" aria-modal="true" aria-label="Activer les notifications" className="popup-card">
        <h3 className="popup-title">Activer les notifications</h3>
        <p className="popup-text">
          {state === 'off'
            ? 'Pour savoir quand un ami aime ou commente ta séance, ou te motive.'
            : 'Elles sont bloquées : autorise-les dans les Réglages de ton téléphone.'}
        </p>
        <div className="popup-actions">
          {state === 'off'
            ? <button type="button" className="popup-main btn-neon" onClick={enable}>Activer</button>
            : <button type="button" className="popup-main btn-neon" onClick={() => setHidden(true)}>Fermer</button>}
          <button type="button" className="popup-quiet" onClick={refuse}>Je n’en veux pas</button>
        </div>
      </div>
    </div>
  );
};

export default NotifPrompt;
