import { useEffect, useState } from 'react';
import { Cloud, CloudOff, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import type { AutoSyncState } from '@/lib/cloudSync/autoSync';

// Petite pastille au-dessus de la barre d'onglets : dit si la sauvegarde en ligne est faite ou en attente.
// Rien n'est affiché sans compte, ni quand tout est déjà à jour. « Sauvegardé » disparaît après quelques secondes.
const AutoSyncBadge = ({ state, pulled = false, hideMs = 3500, onReconnect }: { state: AutoSyncState; pulled?: boolean; hideMs?: number; onReconnect?: () => void }) => {
  const [showPulled, setShowPulled] = useState(false);
  useEffect(() => {
    if (!pulled) return;
    setShowPulled(true);
    const t = setTimeout(() => setShowPulled(false), hideMs);
    return () => clearTimeout(t);
  }, [pulled, hideMs]);
  const [showSaved, setShowSaved] = useState(false);
  useEffect(() => {
    if (state !== 'saved') { setShowSaved(false); return; }
    setShowSaved(true);
    const t = setTimeout(() => setShowSaved(false), hideMs);
    return () => clearTimeout(t);
  }, [state, hideMs]);

  // Les messages d'alerte s'effacent aussi : la pastille cachait les boutons du bas de l'écran.
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    setDismissed(false);
    if (state !== 'waiting' && state !== 'attention') return;
    const t = setTimeout(() => setDismissed(true), hideMs);
    return () => clearTimeout(t);
  }, [state, hideMs]);

  if (state === 'signed-out') {
    return (
      <div className="fixed left-0 right-0 z-40 flex justify-center px-4 animate-tab-fade" style={{ bottom: 'calc(4rem + env(safe-area-inset-bottom) + 8px)' }}>
        <button type="button" onClick={onReconnect} data-testid="auto-sync-badge"
          className="touch-target flex min-h-[44px] max-w-sm items-center gap-2 rounded-full border border-destructive/60 bg-card/95 px-4 py-2 text-xs font-semibold text-foreground shadow-lg backdrop-blur">
          <CloudOff size={14} className="shrink-0 text-destructive" />
          <span role="status">Reconnecte-toi pour sauvegarder</span>
        </button>
      </div>
    );
  }

  let content: { icon: JSX.Element; text: string; tone: string } | null = null;
  if (showPulled && state !== 'waiting' && state !== 'attention') content = { icon: <Cloud size={14} />, text: 'Mis à jour depuis ton compte', tone: 'text-success' };
  else if (state === 'syncing') content = { icon: <Loader2 size={14} className="animate-spin" />, text: 'Sauvegarde en ligne…', tone: 'text-muted-foreground' };
  else if (state === 'saved' && showSaved) content = { icon: <CheckCircle2 size={14} />, text: 'Séance sauvegardée en ligne', tone: 'text-success' };
  else if (state === 'waiting') content = { icon: <CloudOff size={14} />, text: 'Sauvegarde en attente : pas de réseau pour l’instant. Tout est gardé sur ton téléphone, l’envoi repartira tout seul.', tone: 'text-foreground' };
  else if (state === 'attention') content = { icon: <AlertTriangle size={14} />, text: 'Sauvegarde en ligne à vérifier : ouvre « Mon compte ».', tone: 'text-foreground' };
  if (!content || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="auto-sync-badge"
      className="pointer-events-none fixed left-0 right-0 z-40 flex justify-center px-4 animate-tab-fade"
      style={{ bottom: 'calc(4rem + env(safe-area-inset-bottom) + 8px)' }}
    >
      <div className={`flex max-w-sm items-start gap-2 rounded-full border border-border bg-card/95 px-3 py-1.5 text-xs shadow-lg backdrop-blur ${content.tone}`}>
        <span className="mt-0.5 shrink-0">{content.icon}</span>
        <span>{content.text}</span>
      </div>
    </div>
  );
};

export default AutoSyncBadge;
