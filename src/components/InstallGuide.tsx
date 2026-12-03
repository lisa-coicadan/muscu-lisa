import { AlignLeft, Share } from 'lucide-react';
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
        <Share size={28} className="shrink-0 text-accent-blue" aria-hidden="true" />
        <DialogTitle className="text-xl font-bold leading-snug">Installe l’app sur ton écran d’accueil</DialogTitle>
      </div>
      <DialogDescription className="text-base text-foreground">
        Elle s’ouvre alors en plein écran, comme une vraie app.
      </DialogDescription>
      <ol className="list-decimal space-y-3 pl-6 text-base leading-snug text-foreground">
        <li>
          Touche l’icône{' '}
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-secondary align-middle" role="img" aria-label="trois traits">
            <AlignLeft size={16} aria-hidden="true" />
          </span>{' '}
          à gauche de l’adresse, en bas de Safari, puis <b>Partager</b>.
          <span className="mt-1 block text-sm text-muted-foreground">Sur un iPhone plus ancien : le carré avec une flèche.</span>
        </li>
        <li>Choisis <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</li>
        <li>Ouvre la <b>nouvelle icône</b> : c’est elle qu’il faut utiliser ensuite.</li>
      </ol>
      <p className="text-sm text-muted-foreground">
        Tu as déjà une sauvegarde venue d’une autre adresse ? Importe-la depuis la nouvelle icône, pas dans Safari :
        les deux ne partagent pas leurs données.
      </p>
    </DialogContent>
  </Dialog>
);

export default InstallDialog;
