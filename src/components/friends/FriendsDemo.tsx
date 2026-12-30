import { useState } from 'react';
import FriendsScreens, { type FriendsScreensProps } from './FriendsScreens';
import { readPins, writePins } from '@/lib/social/pinChoice';
import { availablePins } from '@/lib/social/publish';
import { DEMO_PINS, useDemoSocial } from './demoFriends';

/** L'onglet avec des amis inventés ; mon profil montre mes vraies séances (`mine`). Aux amis, rien n'est envoyé ni enregistré. */
export type AccountProps = Pick<FriendsScreensProps, 'account' | 'accountReady' | 'accountBack' | 'accountSub' | 'startOnAccount' | 'onAccountClosed' | 'withMe' | 'meRoot' | 'onAdvanced' | 'advancedSections' | 'myAvatar' | 'onOpenMe' | 'onSpecify' | 'unsorted' | 'bodyweight' | 'boost' | 'planned' | 'mine'>;

const FriendsDemo = ({ notice = 'Essai : ces personnes et leurs séances sont inventées.', ...accountProps }: AccountProps & { notice?: string }) => {
  const real = accountProps.mine;
  const [phonePins, setPhonePins] = useState(readPins);
  const myPins = real?.data.profilePins ?? phonePins;
  const { model, actions } = useDemoSocial(real?.data, myPins, accountProps.meRoot);
  const [pins, setPins] = useState(() => DEMO_PINS.slice(0, 3).map((p) => p[0]));
  const saveMyPins = (next: string[]) => { writePins(next); setPhonePins(next); real?.onUpdate({ profilePins: next }); };
  return <FriendsScreens model={model} actions={actions} pinChoices={real ? availablePins(real.data) : DEMO_PINS} pins={real ? myPins : pins} onPins={real ? saveMyPins : setPins} notice={notice} bells {...accountProps} />;
};

export default FriendsDemo;
