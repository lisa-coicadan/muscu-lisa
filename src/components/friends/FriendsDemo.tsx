import { useState } from 'react';
import FriendsScreens, { type FriendsScreensProps } from './FriendsScreens';
import { DEMO_PINS, useDemoSocial } from './demoFriends';

/** L'onglet avec des personnes inventées : rien n'est envoyé ni enregistré. */
export type AccountProps = Pick<FriendsScreensProps, 'account' | 'accountReady' | 'accountBack' | 'accountSub' | 'startOnAccount' | 'onAccountClosed' | 'withMe' | 'meRoot' | 'onAdvanced' | 'advancedSections' | 'myAvatar' | 'onOpenMe' | 'onSpecify' | 'unsorted' | 'bodyweight' | 'boost' | 'planned' | 'mine'>;

const FriendsDemo = ({ notice = 'Essai : ces personnes et leurs séances sont inventées.', ...accountProps }: AccountProps & { notice?: string }) => {
  const { model, actions } = useDemoSocial();
  const [pins, setPins] = useState(() => DEMO_PINS.slice(0, 3).map((p) => p[0]));
  return <FriendsScreens model={model} actions={actions} pinChoices={DEMO_PINS} pins={pins} onPins={setPins} notice={notice} bells {...accountProps} />;
};

export default FriendsDemo;
