import { currentChannel } from '@/lib/appChannel';

// Repère permanent de la version d'essai. Ne capte aucun toucher : il ne gêne aucun bouton.
const DevBadge = () => {
  if (currentChannel() !== 'dev') return null;
  return (
    <div
      role="img"
      aria-label="Version d'essai"
      style={{ top: 'calc(env(safe-area-inset-top) + 2px)' }}
      className="pointer-events-none fixed left-1/2 z-[200] -translate-x-1/2 rounded-full bg-warning px-2 py-0.5 text-[10px] font-bold tracking-widest text-black"
    >
      DEV
    </div>
  );
};

export default DevBadge;
