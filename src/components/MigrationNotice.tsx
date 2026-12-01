import { useEffect, useState, useSyncExternalStore } from 'react';
import { Download, Share } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EXPORT_MESSAGES, exportBackup } from '@/lib/backupFile';
import { loadData } from '@/lib/storage';
import {
  MIGRATION_NOTICE_ENABLED, NEW_ADDRESS, SESSION_START_EVENT,
  hasRecentDraft, isSessionInProgress, shouldAdviseHomeScreen, shouldAnnounceMove, subscribeToSession,
} from '@/lib/migration';

// Au retour au premier plan, la fenêtre ne revient qu'après cette absence : iOS garde l'app
// en mémoire, et un simple aller-retour vers une autre app ne doit pas la rouvrir.
const AWAY_BEFORE_REOPEN_MS = 30 * 60 * 1000;

const currentPlace = () => ({ hostname: window.location.hostname, search: window.location.search, dev: import.meta.env.DEV });
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;
const midSession = () => isSessionInProgress() || hasRecentDraft(loadData().draftSession, Date.now());

const ExportButton = ({ label, className }: { label: string; className: string }) => {
  const [status, setStatus] = useState('');
  const handleClick = async () => {
    try {
      const { title, description } = EXPORT_MESSAGES[await exportBackup(loadData())];
      setStatus(`${title}. ${description}`);
    } catch (e) {
      setStatus(`Erreur pendant l’export : ${String(e)}`);
    }
  };
  return (
    <div className="contents">
      <button type="button" onClick={handleClick} className={className}>
        <Download size={16} /> {label}
      </button>
      <p role="status" className="basis-full text-xs text-accent-blue empty:hidden">{status}</p>
    </div>
  );
};

// La nouvelle adresse, cliquable. Elle s'ouvre hors de l'app, qui reste en place pour l'export.
const NewAddressLink = () => (
  <a
    href={`https://${NEW_ADDRESS}`}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-block font-bold text-accent-blue underline underline-offset-4"
  >
    {NEW_ADDRESS}
  </a>
);

interface MigrationNoticeProps {
  /** Ancienne adresse : bandeau et fenêtre d'annonce. */
  announce?: boolean;
  /** Nouvelle adresse ouverte dans Safari : installer avant d'importer. */
  advise?: boolean;
}

const MigrationNotice = ({
  announce = shouldAnnounceMove({ ...currentPlace(), enabled: MIGRATION_NOTICE_ENABLED }),
  advise = shouldAdviseHomeScreen({ ...currentPlace(), userAgent: navigator.userAgent, standalone: isStandalone() }),
}: MigrationNoticeProps) => {
  const [open, setOpen] = useState(() => announce && !midSession());
  const inSession = useSyncExternalStore(subscribeToSession, isSessionInProgress);

  useEffect(() => {
    if (!announce) return;
    let hiddenAt: number | null = null;
    const show = () => setOpen(true);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
      } else if (hiddenAt !== null && Date.now() - hiddenAt >= AWAY_BEFORE_REOPEN_MS && !midSession()) {
        show();
      }
    };
    window.addEventListener(SESSION_START_EVENT, show);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener(SESSION_START_EVENT, show);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [announce]);

  const secondary = 'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-secondary px-3 text-sm font-medium text-foreground active:scale-95 transition-transform';
  const topPadding = { paddingTop: 'calc(env(safe-area-inset-top) + 0.75rem)' };

  return (
    <>
      {advise && (
        <div role="note" style={topPadding} className="mx-auto max-w-lg border-b-2 border-accent-blue bg-card px-5 pb-6 text-foreground">
          <div className="mb-4 flex items-center gap-3">
            <Share size={32} className="shrink-0 text-accent-blue" />
            <p className="text-xl font-bold leading-snug">Installe l’app avant d’importer ta sauvegarde</p>
          </div>
          <ol className="list-decimal space-y-3 pl-8 text-lg leading-snug">
            <li>Touche <b>Partager</b>.</li>
            <li>Choisis <b>Sur l’écran d’accueil</b>.</li>
            <li>Ouvre la <b>nouvelle icône</b> et importe ton fichier dedans, pas dans Safari.</li>
          </ol>
        </div>
      )}

      {announce && !inSession && (
        <div role="region" aria-label="Changement d'adresse" style={topPadding} className="mx-auto max-w-lg border-b border-primary/50 bg-card px-4 pb-3">
          <p className="mb-2 text-sm text-foreground">L’app déménage sur <NewAddressLink />.</p>
          <div className="flex flex-wrap gap-2">
            <ExportButton label="Exporter" className={secondary} />
            <button type="button" onClick={() => setOpen(true)} className={`${secondary} order-first`}>
              Voir les étapes
            </button>
          </div>
        </div>
      )}

      {announce && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent
            onInteractOutside={e => e.preventDefault()}
            className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border-primary/60"
          >
            <DialogTitle className="pr-6 text-2xl font-bold">L’app change d’adresse</DialogTitle>
            <DialogDescription className="text-base text-foreground">
              Nouvelle adresse : <NewAddressLink />. Tes séances ne suivent pas toutes seules. Fais le changement
              hors séance.
            </DialogDescription>
            <ol className="list-decimal space-y-3 pl-5 text-sm text-foreground">
              <li>
                Exporte ta sauvegarde et garde le fichier dans « Fichiers ».
                <div className="mt-2 flex flex-wrap gap-2">
                  <ExportButton label="Exporter ma sauvegarde" className="btn-neon flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold" />
                </div>
              </li>
              <li>
                Ouvre <NewAddressLink /> <b>dans Safari</b> (si la page s’ouvre par-dessus l’app, passe-la dans
                Safari), puis Partager &gt; <b>Sur l’écran d’accueil</b>.
              </li>
              <li>Ouvre la <b>nouvelle icône</b> et importe ton fichier dès le premier écran (pas dans Safari).</li>
              <li>Vérifie tes séances, et n’enregistre plus rien ici.</li>
            </ol>
            <button type="button" onClick={() => setOpen(false)} className={`${secondary} w-full`}>
              Fermer
            </button>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
};

export default MigrationNotice;
