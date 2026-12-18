import { currentChannel, type AppChannel } from './appChannel';

// Activation en production approuvée par Lisa après préparation de la base et de la fonction « notify ».
export const FRIENDS_ON_PROD = true;

export const friendsEnabled = (channel: AppChannel = currentChannel(), onProd: boolean = FRIENDS_ON_PROD) =>
  channel === 'dev' || onProd;
