import { Users } from 'lucide-react';

// Écran provisoire de l'onglet Amis : la place est réservée dans la barre, le contenu
// (comptes, recherche d'amis, séances partagées) viendra avec le chantier backend.
const FriendsTab = () => {
  return (
    <div className="px-4 pt-screen pb-24 max-w-lg mx-auto min-h-[100dvh] flex flex-col items-center justify-center text-center gap-4">
      <div className="w-16 h-16 rounded-full bg-accent-blue/10 border border-accent-blue/30 flex items-center justify-center">
        <Users size={28} className="text-accent-blue drop-shadow-[0_0_8px_hsl(var(--accent-blue)/0.7)]" />
      </div>
      <h1 className="text-xl font-bold text-foreground">Amis</h1>
      <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
        Onglet à venir : tu pourras partager tes séances entre amis.
      </p>
    </div>
  );
};

export default FriendsTab;
