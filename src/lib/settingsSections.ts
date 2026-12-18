// Les réglages avancés, rangés en groupes comme les réglages d'Instagram (page Moi > Réglages).
// Les clés sont celles des pages de SettingsPanel ; le mode Simple cache l'entraînement avancé.
export type SettingsSections = [group: string, rows: [key: string, label: string][]][];

export function advancedSections(simple: boolean): SettingsSections {
  return [
    ['Mon profil', [
      ['profile', 'Profil'],
      ['goals', 'Objectifs'],
      ['mode', 'Mode d’utilisation'],
      ['rpe', 'Effort (RPE)'],
    ]],
    ...(simple ? [] : [['Entraînement', [
      ['force', 'Exercices en Force'],
      ['deload', 'Semaine de deload'],
    ]] as SettingsSections[number]]),
    ['Application', [['backup', 'Sauvegarde et mise à jour']]],
  ];
}
