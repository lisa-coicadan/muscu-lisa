// Le petit clin d'œil sous la coche « Séance enregistrée ». Une seule phrase, et souvent aucune.
import { AppData, SessionLog } from './types';
import { isSimpleMode } from './experienceMode';
import { sessionPost } from './social/publish';
import { mondayOf } from './statsPage';
import { computeSessionTonnage, resolveBodyWeightAtDate } from './tonnage';

const MILESTONES: Record<number, string> = {
  10: '10 séances. C’est officiel, tu as un casier à la salle 🔑',
  20: '20 séances. Les machines te reconnaissent 👋',
  50: '50 séances. L’excuse « je commence lundi » est à la retraite 🎓',
  75: '75 séances. Tes courbatures ont leurs habitudes 🥲',
  100: '100 séances. Ton canapé demande de tes nouvelles 🛋️',
  150: '150 séances. Tes t-shirts commencent à serrer 👕',
  200: '200 séances. La salle devrait porter ton nom 🏛️',
};
const milestone = (n: number) => MILESTONES[n] ?? (n > 200 && n % 100 === 0 ? `${n} séances. On ne compte plus, enfin si 😌` : undefined);

/** Du plus lourd au plus léger ; chacun ne se dit que la première fois. */
const TONNAGES: [number, string][] = [
  [10_000, '10 tonnes, l’équivalent d’un bus 🚌'],
  [5_000, '5 tonnes, l’équivalent d’un éléphant 🐘'],
];

const localDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** Faite le jour où elle est notée : une séance ajoutée après coup ne dit rien de l'heure. */
const live = (s: SessionLog) => !!s.endTime && [s.startTime, s.endTime].some((t) => localDate(t) === s.date);
const moment = (s: SessionLog) => {
  if (!live(s)) return undefined;
  const h = new Date(s.endTime!).getHours();
  return h >= 22 || h < 4 ? 'late' : h < 8 ? 'early' : undefined;
};
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** La phrase à montrer pour cette séance, `data` pouvant déjà la contenir ou non. */
export function sessionWink(session: SessionLog, data: AppData): string | undefined {
  const others = data.sessions.filter((s) => s.id !== session.id);

  const reached = milestone(others.length + 1);
  if (reached) return reached;

  // Le cardio compte comme une présence : on n'est pas « de retour » si on a couru hier.
  const last = [...others, ...(data.cardioSessions ?? [])].map((s) => s.date).filter((d) => d <= session.date).sort().pop();
  if (live(session) && last && daysBetween(last, session.date) >= 14) return 'Tes haltères commençaient à s’inquiéter 🥹';

  if (!isSimpleMode(data) && sessionPost(session, { ...data, sessions: [...others, session] }).record) return 'Ton toi du mois dernier est jaloux 😏';

  const kilos = (s: SessionLog) => computeSessionTonnage(s.sets, resolveBodyWeightAtDate(data.bodyWeightLogs, s.date));
  const heavy = TONNAGES.find(([kg]) => kilos(session) >= kg);
  if (heavy && !others.some((s) => kilos(s) >= heavy[0])) return heavy[1];

  // L'heure : seulement la première fois de la semaine.
  const when = moment(session);
  if (when && !others.some((s) => mondayOf(s.date) === mondayOf(session.date) && moment(s) === when)) {
    return when === 'late' ? 'La salle va te demander un loyer 🌙' : 'Même le réveil est impressionné ☀️';
  }
  return undefined;
}
