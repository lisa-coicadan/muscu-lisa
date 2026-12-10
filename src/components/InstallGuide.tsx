import { AlignLeft } from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;

// Les étapes pour mettre l'app sur l'écran d'accueil de l'iPhone : le même texte dans le pop-up
// d'ouverture (nouvelle adresse, dans Safari) et dans Réglages (« Comment installer l'app »).
// Une croix de 44 px la referme : on peut la fermer sans faire exprès, Réglages la rouvre.
const InstallDialog = ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent
      className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border-accent-blue/60 [&>button:last-child]:right-2 [&>button:last-child]:top-2 [&>button:last-child]:flex [&>button:last-child]:h-11 [&>button:last-child]:w-11 [&>button:last-child]:items-center [&>button:last-child]:justify-center"
    >
      <div className="flex items-center gap-3 pr-8">
        <BrandMark size={48} className="shrink-0" />
        <div className="leading-none">
          <span className="block text-xs font-medium uppercase tracking-[0.3em] text-muted-foreground">muscu</span>
          <span className="block text-3xl font-bold tracking-tight text-foreground text-glow-primary">lisa</span>
        </div>
      </div>
      <DialogTitle className="text-xl font-bold leading-snug">
        Bienvenue ! Commence par installer l’app sur ton écran d’accueil
      </DialogTitle>
      <DialogDescription className="sr-only">Les étapes pour ajouter l’app à l’écran d’accueil de l’iPhone.</DialogDescription>
      <ol className="list-decimal space-y-3 pl-6 text-base leading-snug text-foreground">
        <li>
          Touche l’icône{' '}
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-secondary align-middle" role="img" aria-label="trois traits">
            <AlignLeft size={16} aria-hidden="true" />
          </span>{' '}
          à gauche de l’adresse, en bas de Safari, puis <b>Partager</b>.
        </li>
        <li>Choisis <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</li>
        <li>Ouvre la <b>nouvelle icône</b>.</li>
      </ol>
      <p className="text-sm text-muted-foreground">Une sauvegarde ? Importe-la depuis l’app installée.</p>
    </DialogContent>
  </Dialog>
);

export default InstallDialog;
