import AccountFlow from '@/components/AccountFlow';
import type { AppData } from '@/lib/types';
import type { CloudAccountService } from '@/lib/cloudSync/account';

// Onglet Amis : le compte se crée à l'accueil du premier lancement, jamais ici. L'onglet ne propose
// que la connexion et la page du compte (sauvegarde, déconnexion).
const FriendsTab = (props: { data: AppData; isDemoMode?: boolean; service?: CloudAccountService; available?: boolean }) => (
  <AccountFlow {...props} allowSignup={false} />
);

export default FriendsTab;
