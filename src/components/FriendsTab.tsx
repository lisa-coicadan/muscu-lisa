import { friendsEnabled } from '@/lib/friendsLaunch';
import { useRef, useState } from 'react';
import { ChevronLeft, UserRound, Users } from 'lucide-react';
import AccountFlow from '@/components/AccountFlow';
import SwipeBackScreen from '@/components/SwipeBackScreen';
import FriendsLive from '@/components/friends/FriendsLive';
import type { SessionEdits } from '@/components/friends/FriendsScreens';
import { currentChannel } from '@/lib/appChannel';
import { cloudAccountsAvailable } from '@/lib/cloudSync/client';
import { rememberScreen, type ScreenId } from '@/lib/screenMemory';
import type { AppData } from '@/lib/types';
import type { CloudAccountService } from '@/lib/cloudSync/account';

// Onglet Amis : le compte se crée à l'accueil du premier lancement, jamais ici. Tout ce qui touche au compte
// (dernière sauvegarde, déconnexion, données personnelles, sauvegardes, suppression) est dans la feuille
// « Mon compte », ouverte par l'icône en haut à droite : elle s'ouvre et se ferme comme Réglages (flèche retour, ou glisser depuis le bord gauche).
const FriendsTab = (props: { data: AppData; /** Modifier ou supprimer une séance depuis mon profil. */ sessionEdits?: SessionEdits; isDemoMode?: boolean; /** Onglet Moi (version d'essai) : la page du compte est sa page de départ. */ me?: boolean; /** L'onglet Moi existe : Amis n'a plus de bouton « Mon compte ». */ withMe?: boolean; onAdvanced?: (section: string) => void; /** Ouvre « Trier mes anciennes séances ». */ onSpecify?: () => void; advancedSections?: import('@/lib/settingsSections').SettingsSections; service?: CloudAccountService; available?: boolean; reconnect?: boolean; channel?: 'prod' | 'dev'; /** Enregistre un changement des données (icône de profil). */ onUpdateData?: (partial: Partial<AppData>) => void; /** Va dans l'onglet Moi. */ onOpenMe?: () => void }) => {
  const [open, setOpen] = useState(!!props.reconnect);
  // Page secondaire du compte ouverte : la flèche et le glissement reviennent d'abord à « Mon compte ».
  const subBack = useRef<((immediate?: boolean) => void) | null>(null);
  const [onSub, setOnSub] = useState<ScreenId | null>(null);
  const onSubPage = (back: ((immediate?: boolean) => void) | null, under: ScreenId = 'compte:main') => { subBack.current = back; setOnSub(back ? under : null); };
  const [onAccount, setOnAccount] = useState(false);
  const goBack = (immediate?: boolean) => { if (subBack.current) subBack.current(immediate); else setOpen(false); };
  const available = props.available ?? cloudAccountsAvailable();
  // Comptes indisponibles (version de tout le monde) ou mode démo : l'ancien écran « à venir » / « démo ».
  // Version « Muscu DEV » : les écrans Amis en essai (données inventées) remplacent l'annonce « à venir ».
  // La vraie page du compte reste la même, ouverte depuis « Mon compte ».
  const channel = props.channel ?? currentChannel();
  const trial = friendsEnabled(channel);
  if (props.isDemoMode || (!trial && !props.service && !available)) return <AccountFlow {...props} allowSignup={false} />;
  return (
    <>
    {trial && (
      <FriendsLive data={props.data} sessionEdits={props.sessionEdits} invented={channel === 'dev'} accountBack={subBack} accountSub={onSub} accountReady={onAccount} startOnAccount={!!props.reconnect} withMe={props.withMe} meRoot={props.me} onAdvanced={props.onAdvanced} onSpecify={props.onSpecify} advancedSections={props.advancedSections}
        onOpenMe={props.onOpenMe} myAvatar={props.onUpdateData ? { icon: props.data.profileIcon, color: props.data.profileColor, onChange: props.onUpdateData } : undefined} account={(extra) => (
        <div className="onb mt-3">
          <AccountFlow {...props} meLayout={!!props.withMe} allowSignup embedded hideTitle extra={extra} onAccountView={setOnAccount}
            onSubPage={onSubPage} variant="onboarding" initialView={props.reconnect ? 'login' : undefined} />
        </div>
      )} />
    )}
    {!trial && (
    <div className="px-4 pt-screen pb-24 max-w-lg mx-auto min-h-[100dvh] flex flex-col gap-4 animate-tab-fade">
      <div className="relative z-10 flex justify-end">
        <button type="button" onClick={() => setOpen(true)}
          className="touch-target h-11 rounded-full bg-accent-blue/10 border border-accent-blue/30 flex items-center gap-2 pl-3 pr-4 text-sm font-semibold text-accent-blue">
          <UserRound size={22} aria-hidden="true" />
          Mon compte
        </button>
      </div>
      {/* L'icône Amis et la phrase au milieu de l'écran ; seule l'icône du compte reste en haut à droite. */}
      <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 -mt-16 px-4">
        <div className="w-20 h-20 rounded-full bg-accent-purple/10 border border-accent-purple/30 flex items-center justify-center text-accent-purple" aria-hidden="true">
          <Users size={36} />
        </div>
        <h1 className="text-xl font-bold text-foreground">Amis</h1>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
          À venir : mise à jour en cours…
        </p>
      </div>
    </div>
    )}
      {!trial && open && (
        <SwipeBackScreen
          className="fixed inset-0 z-40 bg-background overflow-y-auto px-4 pt-screen pb-24 animate-page-in motion-reduce:animate-none"
          onClose={() => goBack(true)}
          under={onSub ?? undefined}
          fixed
        >
          <button type="button" aria-label="Retour" onClick={() => goBack()} className="touch-target -ml-2 mb-1 p-2 text-muted-foreground">
            <ChevronLeft size={22} />
          </button>
          <div className="onb" onClickCapture={(e) => { if (!subBack.current) rememberScreen('compte:main', e.currentTarget.parentElement!); }}>
            <AccountFlow {...props} allowSignup embedded onSubPage={onSubPage} variant="onboarding" initialView={props.reconnect ? 'login' : undefined} />
          </div>
        </SwipeBackScreen>
      )}
    </>
  );
};

export default FriendsTab;
