import { FRIENDS_SEE, TEAM_SEES } from '@/lib/cloudSync/account';

// Conditions d'utilisation complètes, ouvertes par « En savoir plus » à l'inscription (demande de Lisa du 30/12/2026).
// Changer ce texte = changer CONSENT_VERSION (cloudSync/account.ts). Ne rien promettre que l'app ne fait pas.
const TERMS: [string, string][] = [
  ['Le service', 'L’app permet de noter ses séances, de suivre sa progression et de la partager avec ses amis. Elle est gratuite. Une offre payante ne te sera jamais appliquée sans ton accord.'],
  ['Ton compte', 'Tu dois avoir 15 ans ou plus. Garde ton mot de passe secret et n’utilise pas l’identité de quelqu’un d’autre.'],
  ['Ta santé', 'Les conseils, charges et estimations sont indicatifs. Ils ne remplacent ni un médecin ni un coach. En cas de douleur, de malaise ou de doute, arrête-toi et demande un avis médical.'],
  ['Respect', 'Sont interdits : insultes, harcèlement, menaces, contenus haineux, sexuels ou illégaux, publicité, et tentatives d’accéder aux données des autres. Un contenu interdit peut être retiré, et un compte suspendu ou supprimé, avec une explication.'],
  ['Tes contenus', 'Ils restent à toi. Tu autorises seulement leur enregistrement et leur affichage aux personnes prévues par l’app.'],
  ['Disponibilité', 'L’app peut connaître des pannes ou évoluer. Pense à télécharger ta sauvegarde de temps en temps.'],
  ['Responsabilité', 'Nous faisons de notre mieux pour fournir une app fiable, sans garantir l’absence d’erreur. Rien ici ne limite les droits que la loi te donne.'],
  ['Partir', 'Tu peux supprimer ton compte à tout moment dans l’app.'],
  ['Changements et loi', 'Un changement important est annoncé dans l’app. Le droit français s’applique, sans retirer les protections de ton pays de résidence.'],
];
const DATA: [string, string][] = [
  ['Ce qui est enregistré', 'Ton adresse e-mail, ton pseudo, tes séances, ton poids, tes objectifs, tes réglages, et ce que tu échanges avec tes amis. C’est nécessaire pour faire fonctionner l’app et retrouver tes séances sur un autre téléphone.'],
  ['Qui voit quoi', `${TEAM_SEES} ${FRIENDS_SEE}`],
  ['Où', 'Dans l’Union européenne, chez Supabase.'],
  ['Combien de temps', 'Jusqu’à la suppression de ton compte.'],
  ['Tes droits', 'Télécharger ta sauvegarde ou supprimer ton compte, à tout moment.'],
];

const Items = ({ items }: { items: [string, string][] }) => (
  <ul className="mt-2 space-y-3 text-sm leading-relaxed text-foreground/90">
    {items.map(([title, text]) => <li key={title}><b>{title} :</b> <span>{text}</span></li>)}
  </ul>
);

const TermsContent = () => (
  <div>
    <h3 className="mt-4 text-sm font-bold text-foreground">Les règles</h3>
    <Items items={TERMS} />
    <h3 className="mt-5 text-sm font-bold text-foreground">Tes données</h3>
    <Items items={DATA} />
  </div>
);

export default TermsContent;
