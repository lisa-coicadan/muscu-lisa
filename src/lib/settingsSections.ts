// Les réglages avancés, rangés en groupes comme les réglages d'Instagram (page Moi > Réglages).
// Les clés sont celles des pages de SettingsPanel ; le mode Simple cache l'entraînement avancé.
export type SettingsSections = [group: string, rows: [key: string, label: string][]][];

/** `toSort` : d'anciennes séances sans matériel, ou qui mélangent plusieurs machines (sortSessions.ts). */
export function advancedSections(simple: boolean, toSort = false): SettingsSections {
  const training: SettingsSections[number][1] = [
    ...(simple ? [] : [['force', 'Exercices en Force'], ['deload', 'Semaine de deload']] as [string, string][]),
    ...(toSort ? [['machines', 'Trier mes anciennes séances']] as [string, string][] : []),
  ];
  return [
    ['Mon profil', [
      ['profile', 'Profil'],
      ['goals', 'Objectifs'],
      ['mode', 'Mode d’utilisation'],
      ['rpe', 'Effort (RPE)'],
    ]],
    ...(training.length ? [['Entraînement', training] as SettingsSections[number]] : []),
  ];
}
