import { AppData } from './types';
import { currentChannel } from './appChannel';
import { trackUsage } from './usageLog';

// Partagé entre SettingsPanel (import depuis Réglages) et SetupWizard (import direct dès
// l'écran d'accueil, pour sauter l'initialisation quand on a déjà une sauvegarde).
export async function parseBackupFile(file: File): Promise<AppData> {
  // Retire un BOM éventuel (certains partages de fichiers iOS en ajoutent un en tête,
  // ce qui fait échouer JSON.parse sans que le fichier soit visuellement différent).
  const text = (await file.text()).replace(/^\uFEFF/, '');

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (parseErr) {
    // Erreur la plus utile à distance : dit où ça casse (souvent des guillemets
    // "intelligents" introduits par Notes/Mail/Messages si le fichier a été collé ou
    // édité comme texte quelque part avant l'import, plutôt qu'envoyé tel quel).
    console.warn('Sauvegarde illisible :', parseErr);
    throw new Error('Ce fichier est illisible. Réexporte ta sauvegarde depuis l’ancienne app, puis réessaie.');
  }

  const imported: AppData | undefined =
    parsed && typeof parsed === 'object' && 'data' in parsed && typeof (parsed as { data: unknown }).data === 'object' ? (parsed as { data: AppData }).data :
    (parsed && typeof parsed === 'object' && Array.isArray((parsed as AppData).sessions) && Array.isArray((parsed as AppData).workoutTypes)) ? (parsed as AppData) :
    undefined;

  if (!imported || !Array.isArray(imported.workoutTypes) || !Array.isArray(imported.sessions)) {
    throw new Error('Ce fichier n’est pas une sauvegarde de l’app. Choisis celui exporté depuis l’ancienne app (il se termine par .json).');
  }

  return imported;
}

// Export : la seule façon d'emporter ses séances ailleurs, le localStorage étant lié à
// l'adresse du site. Partagé entre Réglages et l'annonce de changement d'adresse.
export type ExportOutcome = 'shared' | 'downloaded' | 'cancelled';

// Aucun message n'affirme que le fichier est enregistré : l'app ne peut pas le savoir
// (la destination se choisit dans iOS, et un téléchargement peut échouer en silence).
export const EXPORT_MESSAGES: Record<ExportOutcome, { title: string; description: string }> = {
  shared: { title: 'Sauvegarde envoyée', description: 'Vérifie que le fichier est bien là où tu l’as mis, par exemple dans « Fichiers ».' },
  downloaded: { title: 'Téléchargement demandé', description: 'Vérifie que le fichier est bien arrivé dans tes téléchargements.' },
  cancelled: { title: 'Export annulé', description: 'Aucun fichier n’a été enregistré.' },
};

export function buildBackupFile(data: AppData, now = new Date()): File {
  const payload = { __app: 'fittrack', __version: 1, exportedAt: now.toISOString(), data };
  return new File(
    [JSON.stringify(payload, null, 2)],
    `muscu-lisa-${currentChannel() === 'dev' ? 'DEV-' : ''}${now.toISOString().split('T')[0]}.json`,
    { type: 'application/json' },
  );
}

function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Libéré plus tard : Safari peut lire l'adresse après le clic.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Feuille de partage d'abord (fiable dans une app installée sur iPhone), téléchargement en
// secours. Aucun `await` avant navigator.share : iOS ne l'accepte que dans la foulée du
// toucher (même piège que le partage d'image, voir SessionDetailView.tsx).
export async function exportBackup(data: AppData, now = new Date()): Promise<ExportOutcome> {
  const file = buildBackupFile(data, now);
  trackUsage('feature_use', 'export'); // journal d'usage (comptes seulement)
  if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (err) {
      // AbortError : la feuille de partage a été refermée, rien n'a été enregistré.
      if ((err as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }
  downloadFile(file);
  return 'downloaded';
}
