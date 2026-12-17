import { currentChannel, type AppChannel } from './appChannel';

// Interrupteur de sortie de l'onglet Amis dans la version de tout le monde. Ne le passer à true qu'avec l'accord
// de Lisa, APRÈS avoir installé les tables, la fonction « notify » et son secret sur muscu-prod.
export const FRIENDS_ON_PROD = false;

export const friendsEnabled = (channel: AppChannel = currentChannel(), onProd: boolean = FRIENDS_ON_PROD) =>
  channel === 'dev' || onProd;
