import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { canCopyImage, loadShareFonts, useSessionShare } from '@/hooks/useSessionShare';
import { currentChannel } from '@/lib/appChannel';
import { refreshPseudo, savedPseudo } from '@/lib/myPseudo';
import { sessionShareColor } from '@/lib/sessionShareCard';
import { storyCards, type StoryCard, type StoryInput } from '@/lib/storyCards';
import { drawStoryCard } from '@/lib/storyDraw';
import { useScrollLock } from '@/lib/useScrollLock';

interface ShareScreenProps extends Omit<StoryInput, 'today' | 'neon'> {
  female: boolean;
  onClose: () => void;
}

const localToday = () => new Date().toLocaleDateString('sv-SE');

/** Les images d'une séance. */
const ShareScreen = ({ onClose, female, ...input }: ShareScreenProps) => {
  // L'image ne change pas pendant qu'on choisit.
  const [frozen] = useState(input);
  const cards = useMemo(() => storyCards({ ...frozen, today: localToday(), neon: currentChannel() === 'dev' }), [frozen]);
  return <ShareImages cards={cards} female={female} onClose={onClose} label="Partager la séance"
    accent={sessionShareColor(frozen.session, frozen.workoutTypes)} filename={`${frozen.session.workoutTypeName}-${frozen.session.date}.png`} />;
};

interface ShareImagesProps { cards: StoryCard[]; female: boolean; accent: string; filename: string; label: string; onClose: () => void }

/** Choisir son image, puis la partager, l'enregistrer ou la copier. Le damier veut dire « sans fond ». */
export const ShareImages = ({ cards, female, accent, filename, label, onClose }: ShareImagesProps) => {
  const { logo, share, copy } = useSessionShare();
  const [index, setIndex] = useState(0);
  const [pseudo, setPseudo] = useState(savedPseudo);
  const [fontsReady, setFontsReady] = useState(0);
  const [copied, setCopied] = useState<'oui' | 'non' | null>(null);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const strip = useRef<HTMLDivElement>(null);
  // Modèle choisi par un point, le temps que la bande glisse jusqu'à lui.
  const target = useRef<number | null>(null);
  const release = () => { target.current = null; };
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useScrollLock(true);

  useEffect(() => {
    let alive = true;
    void refreshPseudo().then(p => { if (alive) setPseudo(p); });
    void loadShareFonts().then(() => { if (alive) setFontsReady(1); });
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', onKeyDown);
    return () => { alive = false; document.removeEventListener('keydown', onKeyDown); };
  }, []);

  // Dessinées dès l'ouverture (police de secours sur un réseau lent), redessinées quand la police
  // ou le pseudo arrive : ce qu'on voit est exactement ce qui part.
  useEffect(() => {
    if (!logo) return;
    const raw = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const theme = {
      background: raw('--background'), foreground: raw('--foreground'), muted: raw('--muted-foreground'),
      success: raw('--success'), muscle: raw('--muscle'), body: raw('--body'),
      accent, strength: raw('--primary'), cardio: raw('--accent-blue'), deload: raw('--warning'),
    };
    cards.forEach((card, i) => {
      const canvas = canvases.current[i];
      if (canvas) drawStoryCard(canvas, card, { theme, logo, pseudo, female });
    });
  }, [logo, cards, pseudo, female, accent, fontsReady]);

  const goTo = (i: number) => {
    if (i === index) return;
    target.current = i;
    setIndex(i);
    setCopied(null);
    strip.current?.children[i]?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };
  const onScroll = () => {
    const el = strip.current;
    if (!el || !el.clientWidth) return;
    const i = Math.min(cards.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)));
    // En route vers le point touché : les images traversées ne doivent pas redevenir le choix,
    // sinon un « Partager » rapide enverrait la mauvaise.
    if (target.current !== null) {
      if (Math.abs(el.scrollLeft - target.current * el.clientWidth) < 2) release();
      return;
    }
    if (i !== index) { setIndex(i); setCopied(null); }
  };

  const card = cards[index];
  const onShare = () => {
    const canvas = canvases.current[index];
    if (canvas) void share(canvas, filename, card.kind);
  };
  const onCopy = async () => {
    const canvas = canvases.current[index];
    if (canvas) setCopied(await copy(canvas, card.kind) ? 'oui' : 'non');
  };

  // Au-dessus de la barre d'onglets, comme les autres fenêtres.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={label}
      className="fixed inset-0 z-[60] flex flex-col bg-background pt-screen animate-fade-in motion-reduce:animate-none">
      <div className="relative flex h-11 shrink-0 items-center justify-center px-4">
        <button type="button" onClick={onClose} aria-label="Fermer"
          className="absolute left-4 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-foreground"><X size={20} /></button>
        <h2 aria-live="polite" className="text-lg font-bold text-foreground">{card.name}</h2>
      </div>

      <div ref={strip} onScroll={onScroll} onPointerDown={release} onTouchStart={release} onWheel={release} data-testid="modeles"
        className="my-3 flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {cards.map((c, i) => (
          <div key={c.kind} aria-hidden={i !== index} className="flex h-full w-full shrink-0 snap-center items-center justify-center px-5">
            <canvas ref={el => { canvases.current[i] = el; }} role="img" aria-label={`Image ${c.name}`}
              className={`max-h-full max-w-full rounded-2xl ${c.kind === 'neon' ? '' : 'share-checker'}`} />
          </div>
        ))}
      </div>

      <div className="flex shrink-0 justify-center">
        {cards.length > 1 && cards.map((c, i) => (
          <button key={c.kind} type="button" onClick={() => goTo(i)} aria-label={c.name} aria-current={i === index}
            className="flex h-11 w-11 items-center justify-center">
            <span className={`h-2 w-2 rounded-full ${i === index ? 'bg-foreground' : 'bg-muted-foreground/40'}`} />
          </button>
        ))}
      </div>

      <div className="shrink-0 px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <button type="button" onClick={onShare} disabled={!logo} className="btn-neon min-h-[52px] w-full rounded-2xl text-base font-bold">Partager ou enregistrer</button>
        {canCopyImage() && (
          <button type="button" onClick={onCopy} disabled={!logo} className="btn-secondary-outline mt-2.5 min-h-[48px] w-full rounded-2xl text-base font-semibold">
            <span aria-live="polite">{copied === 'oui' ? 'Copié, colle-le dans ta story' : copied === 'non' ? 'Copie refusée, enregistre l’image' : 'Copier'}</span>
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
};

export default ShareScreen;
