// Banque d'icônes de profil : au lieu de l'initiale, on peut choisir un dessin (comme sur une console).
// Logique pure, sans React. Le dessin lui-même (lucide) est associé à l'id dans ProfileAvatar.tsx.
// Toutes les icônes ont le même look : fond sombre avec une lueur intérieure de leur couleur.

export type ProfileIconGroup = 'animaux' | 'muscu' | 'nourriture' | 'discipline' | 'legende';
export type ProfileIconTone = 'cyan' | 'blue' | 'violet' | 'magenta' | 'red' | 'amber' | 'green' | 'white';

export interface ProfileIcon {
  id: string;
  label: string;
  group: ProfileIconGroup;
  tone: ProfileIconTone;
}

// Les familles ne servent qu'à ranger la grille du sélecteur.
export const PROFILE_GROUPS: { id: ProfileIconGroup; label: string }[] = [
  { id: 'muscu', label: 'Muscu' },
  { id: 'animaux', label: 'Animaux' },
  { id: 'nourriture', label: 'Nourriture' },
  { id: 'discipline', label: 'Discipline' },
  { id: 'legende', label: 'Légende' },
];

export const PROFILE_ICONS: ProfileIcon[] = [
  { id: 'dumbbell', label: 'Haltère', group: 'muscu', tone: 'cyan' },
  { id: 'barbell', label: 'Barre chargée', group: 'muscu', tone: 'magenta' },
  { id: 'person-standing', label: 'Athlète', group: 'muscu', tone: 'amber' },
  { id: 'bike', label: 'Vélo', group: 'muscu', tone: 'violet' },
  { id: 'biceps-flexed', label: 'Bras fléchi', group: 'muscu', tone: 'amber' },
  { id: 'weight', label: 'Kettlebell', group: 'muscu', tone: 'blue' },
  { id: 'trophy', label: 'Trophée', group: 'muscu', tone: 'amber' },
  { id: 'medal', label: 'Médaille', group: 'muscu', tone: 'violet' },
  { id: 'award', label: 'Récompense', group: 'muscu', tone: 'magenta' },
  { id: 'crown', label: 'Couronne', group: 'muscu', tone: 'amber' },
  { id: 'heart-pulse', label: 'Cardio', group: 'muscu', tone: 'red' },
  { id: 'activity', label: 'Rythme', group: 'muscu', tone: 'green' },
  { id: 'gauge', label: 'Intensité', group: 'muscu', tone: 'cyan' },
  { id: 'notebook-pen', label: 'Carnet d\'entraînement', group: 'muscu', tone: 'blue' },
  { id: 'headphones', label: 'Casque', group: 'muscu', tone: 'violet' },
  { id: 'bed', label: 'Récupération', group: 'muscu', tone: 'blue' },
  { id: 'battery-charging', label: 'Énergie', group: 'muscu', tone: 'green' },
  { id: 'brain', label: 'Mental', group: 'muscu', tone: 'magenta' },
  { id: 'egg', label: 'Œuf', group: 'nourriture', tone: 'amber' },
  { id: 'beef', label: 'Viande', group: 'nourriture', tone: 'red' },
  { id: 'apple', label: 'Pomme', group: 'nourriture', tone: 'green' },
  { id: 'flame', label: 'Flamme', group: 'muscu', tone: 'amber' },
  { id: 'zap', label: 'Éclair', group: 'muscu', tone: 'cyan' },
  { id: 'trending-up', label: 'Progression', group: 'muscu', tone: 'green' },
  { id: 'bear', label: 'Ours', group: 'animaux', tone: 'amber' },
  { id: 'turtle', label: 'Tortue', group: 'animaux', tone: 'green' },
  { id: 'bird', label: 'Faucon', group: 'animaux', tone: 'cyan' },
  { id: 'cat', label: 'Panthère', group: 'animaux', tone: 'violet' },
  { id: 'dog', label: 'Chien', group: 'animaux', tone: 'amber' },
  { id: 'fish', label: 'Poisson', group: 'animaux', tone: 'blue' },
  { id: 'squirrel', label: 'Écureuil', group: 'animaux', tone: 'amber' },
  { id: 'bug', label: 'Scarabée', group: 'animaux', tone: 'green' },
  { id: 'paw-print', label: 'Empreinte de patte', group: 'animaux', tone: 'magenta' },
  { id: 'compass', label: 'Boussole', group: 'discipline', tone: 'cyan' },
  { id: 'hourglass', label: 'Sablier', group: 'discipline', tone: 'amber' },
  { id: 'footprints', label: 'Empreintes de pas', group: 'discipline', tone: 'green' },
  { id: 'flag', label: 'Drapeau', group: 'discipline', tone: 'red' },
  { id: 'shield', label: 'Bouclier', group: 'discipline', tone: 'blue' },
  { id: 'lock-open', label: 'Cadenas ouvert', group: 'discipline', tone: 'magenta' },
  { id: 'skull', label: 'Crâne', group: 'legende', tone: 'white' },
  { id: 'bot', label: 'Robot athlète', group: 'legende', tone: 'cyan' },
  { id: 'castle', label: 'Forteresse', group: 'legende', tone: 'amber' },
  { id: 'gem', label: 'Diamant', group: 'legende', tone: 'cyan' },
  { id: 'rocket', label: 'Fusée', group: 'legende', tone: 'magenta' },
  { id: 'feather', label: 'Plume', group: 'legende', tone: 'white' },
  { id: 'sprout', label: 'Pousse', group: 'legende', tone: 'green' },
  { id: 'banana', label: 'Banane', group: 'nourriture', tone: 'amber' },
  { id: 'pizza', label: 'Pizza', group: 'nourriture', tone: 'amber' },
  { id: 'sandwich', label: 'Sandwich', group: 'nourriture', tone: 'green' },
  { id: 'drumstick', label: 'Cuisse de poulet', group: 'nourriture', tone: 'amber' },
  { id: 'donut', label: 'Donut', group: 'nourriture', tone: 'magenta' },
  { id: 'croissant', label: 'Croissant', group: 'nourriture', tone: 'amber' },
  { id: 'ice-cream-cone', label: 'Glace', group: 'nourriture', tone: 'cyan' },
  { id: 'ghost', label: 'Fantôme', group: 'legende', tone: 'violet' },
  { id: 'laugh', label: 'Mort de rire', group: 'legende', tone: 'amber' },
  { id: 'party-popper', label: 'Fête', group: 'legende', tone: 'magenta' },
  { id: 'snail', label: 'Escargot', group: 'animaux', tone: 'green' },
  { id: 'bone', label: 'Os', group: 'animaux', tone: 'white' },
  { id: 'bomb', label: 'Bombe', group: 'muscu', tone: 'red' },
  { id: 'siren', label: 'Sirène', group: 'discipline', tone: 'red' },
  { id: 'popcorn', label: 'Pop-corn', group: 'nourriture', tone: 'amber' },
];

// Ordre d'affichage : les icônes d'une même famille restent côte à côte (Muscu, Animaux, Farfelu…),
// mais les familles ne sont jamais nommées à l'écran.
export const ORDERED_PROFILE_ICONS: ProfileIcon[] = PROFILE_GROUPS.flatMap(g => PROFILE_ICONS.filter(i => i.group === g.id));

// Teinte HSL de chaque couleur (les mêmes que le thème néon de l'app).
export const TONE_HSL: Record<ProfileIconTone, string> = {
  cyan: '189 94% 55%',
  blue: '217 91% 62%',
  violet: '262 83% 66%',
  magenta: '322 100% 60%',
  red: '356 88% 58%',
  amber: '38 95% 55%',
  green: '145 85% 50%',
  white: '0 0% 94%',
};

// Couleurs proposées pour l'initiale (mêmes teintes que les icônes).
export const PROFILE_COLORS: { id: ProfileIconTone; label: string }[] = [
  { id: 'cyan', label: 'Cyan' },
  { id: 'blue', label: 'Bleu' },
  { id: 'violet', label: 'Violet' },
  { id: 'magenta', label: 'Rose' },
  { id: 'red', label: 'Rouge' },
  { id: 'amber', label: 'Ambre' },
  { id: 'green', label: 'Vert' },
  { id: 'white', label: 'Blanc' },
];
export const DEFAULT_PROFILE_COLOR: ProfileIconTone = 'white';

export const isProfileColor = (id?: string | null): id is ProfileIconTone =>
  !!id && PROFILE_COLORS.some(c => c.id === id);

export const getProfileIcon = (id?: string | null): ProfileIcon | undefined =>
  id ? PROFILE_ICONS.find(i => i.id === id) : undefined;

// Initiale affichée quand aucune icône n'est choisie (ou si l'icône enregistrée n'existe plus).
export const profileInitial = (name?: string | null): string => {
  const c = (name ?? '').trim().charAt(0);
  return c ? c.toLocaleUpperCase('fr-FR') : '?';
};

// Enregistre le choix dans les données : un id connu est gardé, null ou un id inconnu efface le champ (retour à l'initiale).
export const withProfileIcon = <T extends { profileIcon?: string }>(data: T, id: string | null): T => {
  const { profileIcon: _old, ...rest } = data;
  const known = getProfileIcon(id);
  return (known ? { ...rest, profileIcon: known.id } : rest) as T;
};

// Enregistre la couleur de l'initiale : une couleur connue est gardée, sinon le champ est effacé (blanc par défaut).
export const withProfileColor = <T extends { profileColor?: string }>(data: T, id: string | null): T => {
  const { profileColor: _old, ...rest } = data;
  return (isProfileColor(id) ? { ...rest, profileColor: id } : rest) as T;
};
