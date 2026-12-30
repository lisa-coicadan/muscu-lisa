import FriendsScreens, { type FriendsScreensProps } from './FriendsScreens';
import { useDemoSocial } from './demoFriends';

/** L'onglet avec des amis inventés ; mon profil montre mes vraies séances (`mine`). Aux amis, rien n'est envoyé ni enregistré. */
export type AccountProps = Pick<FriendsScreensProps, 'account' | 'accountReady' | 'accountBack' | 'accountSub' | 'startOnAccount' | 'onAccountClosed' | 'withMe' | 'meRoot' | 'onAdvanced' | 'advancedSections' | 'myAvatar' | 'onOpenMe' | 'onSpecify' | 'unsorted' | 'bodyweight' | 'boost' | 'planned' | 'mine'>;

const FriendsDemo = ({ notice = 'Essai : ces personnes et leurs séances sont inventées.', ...accountProps }: AccountProps & { notice?: string }) => {
  const { model, actions } = useDemoSocial(accountProps.mine?.data);
  return <FriendsScreens model={model} actions={actions} notice={notice} bells {...accountProps} />;
};

export default FriendsDemo;
