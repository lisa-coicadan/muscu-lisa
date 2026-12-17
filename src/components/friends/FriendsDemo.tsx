import { useState } from 'react';
import FriendsScreens from './FriendsScreens';
import { DEMO_PINS, useDemoSocial } from './demoFriends';

/** L'onglet avec des personnes inventées : rien n'est envoyé ni enregistré. */
const FriendsDemo = ({ onAccount, notice = 'Essai : ces personnes et leurs séances sont inventées.' }: { onAccount: () => void; notice?: string }) => {
  const { model, actions } = useDemoSocial();
  const [pins, setPins] = useState(() => DEMO_PINS.slice(0, 3).map((p) => p[0]));
  return <FriendsScreens model={model} actions={actions} pinChoices={DEMO_PINS} pins={pins} onPins={setPins} onAccount={onAccount} notice={notice} bells />;
};

export default FriendsDemo;
