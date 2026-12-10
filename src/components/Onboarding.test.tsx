import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, waitFor, within } from '@testing-library/react';
import Onboarding from './Onboarding';
import { jeuAncienFormat } from '../../donnees-test/jeux';

const NOTES = 'PUSH\nDéveloppé couché 3 × 6–10\nTractions ou tirage vertical 3x8\nLeg curl — EMOM 6 min : 8 répétitions\nCourse 30min\nUne phrase pas comprise\nPULL\nRowing 3x10';
const BEFORE = new Date('2026-12-15T12:00:00');
const AFTER = new Date('2027-01-10T12:00:00');

const setup = (props: Partial<React.ComponentProps<typeof Onboarding>> = {}) => {
  const onComplete = vi.fn();
  const utils = render(<Onboarding onComplete={onComplete} onDemoRequest={vi.fn()} now={BEFORE} cloudAvailable={false} {...props} />);
  return { onComplete, ...utils };
};

const toNotes = (u: ReturnType<typeof setup>) => {
  fireEvent.click(u.getByText('Commencer'));
  fireEvent.click(u.getByText('Partir de mes notes'));
};
/** Colle les notes puis règle tout ce que la vérification impose : lignes supprimées, « A ou B » choisi, matériel confirmé. */
const pasteAndContinue = (u: ReturnType<typeof setup>, text = NOTES, resolve = true) => {
  fireEvent.change(u.getByLabelText('Tes notes'), { target: { value: text } });
  fireEvent.click(u.getByText('Voir mes séances'));
  if (!resolve) return;
  u.queryAllByText('Supprimer').forEach(b => fireEvent.click(b));
  u.queryAllByRole('radiogroup').forEach(g => {
    const radios = within(g).queryAllByRole('radio');
    if (radios.length && radios.every(r => r.getAttribute('aria-checked') === 'false')) fireEvent.click(radios[0]);
  });
  u.queryAllByRole('button', { name: /^Valider le matériel/ }).forEach(b => fireEvent.click(b));
};

describe('onboarding — Prochaine séance en Cluster', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('uniforme : reps à gauche, charge à droite ; Wave Loading : « 2 85 kg - 2 87,5 kg - 1 90 kg - 1 92,5 kg » (sans « à »)', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nDips en cluster');
    fireEvent.click(u.getByText('Continuer'));
    fireEvent.change(u.getByLabelText(/Training Max :/), { target: { value: '100' } });
    const first = () => within(u.getByRole('group', { name: 'Prochaine séance' })).getAllByRole('listitem')[0].textContent;
    expect(first()).toMatch(/^2 - 2 - 2à \d/);
    fireEvent.click(u.getByRole('radio', { name: /Wave Loading/ }));
    expect(first()).toMatch(/^2 [\d,]+ kg-2 [\d,]+ kg-1 [\d,]+ kg-1 [\d,]+ kg$/);
  });
});

describe('onboarding — carte d’un exercice', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('« Tu avais écrit 8-10 reps » sous les reps, « Configuré à la page suivante » sous la méthode', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nSquat 5/3/1\nFentes bulgares 3x8-10');
    expect(u.getByText('Tu avais écrit 8-10 reps')).toBeTruthy();
    expect(u.getByText('Configuré à la page suivante')).toBeTruthy();
  });
});

describe('onboarding — charges des notes', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('explique qu’elles ne sont pas reprises, seulement quand il y en a', () => {
    const u = setup({ now: AFTER });
    fireEvent.click(u.getByText('Commencer'));
    pasteAndContinue(u, 'Push\nDéveloppé 3x8 60kg');
    expect(u.getByText(/Charges non reprises/)).toBeTruthy();
    u.unmount();
    localStorage.clear(); // deux départs distincts : sans cela le brouillon du premier serait repris
    const v = setup({ now: AFTER });
    fireEvent.click(v.getByText('Commencer'));
    pasteAndContinue(v, 'Push\nDips 3x8');
    expect(v.queryByText(/Charges non reprises/)).toBeNull();
  });
});

describe('onboarding — « max »', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('la case des répétitions affiche « max » sans rien réclamer', () => {
    const u = setup({ now: AFTER });
    fireEvent.click(u.getByText('Commencer'));
    pasteAndContinue(u, 'Push\nTractions 3 x max');
    expect(u.getByLabelText('Répétitions : Tractions').getAttribute('placeholder')).toBe('max');
    expect(u.queryByText(/Remplis les cases/)).toBeNull();
  });
});

describe('onboarding — accueil', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('affiche la phrase choisie, sans sous-phrase', () => {
    const u = setup();
    expect(u.getByText('Ton programme, tes charges, tes progrès.')).toBeTruthy();
    expect(u.queryByText(/Tes séances, ta progression/)).toBeNull();
  });

  it('sans compte en ligne, un seul bouton « Commencer » ; avec, « Créer un compte » et « Se connecter »', () => {
    const a = setup();
    expect(a.queryByText('Se connecter')).toBeNull();
    expect(a.getByText('Commencer')).toBeTruthy();
    a.unmount();
    const b = setup({ cloudAvailable: true });
    expect(b.getByText('Créer un compte')).toBeTruthy();
    expect(b.getByText('Se connecter')).toBeTruthy();
    expect(b.queryByText('Voir une démo')).toBeNull();
  });
});

describe('onboarding — sauvegarde', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('met en avant « Reprendre mes séances » avec « Comment l’exporter ? », sans parler de JSON dans la même carte', () => {
    const u = setup();
    fireEvent.click(u.getByText('Commencer'));
    expect(u.getByText('Crée tes séances')).toBeTruthy();
    const card = u.getByText('Reprendre mes séances').closest('div')!;
    expect(within(card).getByText('Comment l’exporter ?')).toBeTruthy();
    expect(u.queryByText(/json/i)).toBeNull();
    fireEvent.click(within(card).getByText('Comment l’exporter ?'));
    expect(u.getByText(/Ouvre l’ancienne app/)).toBeTruthy();
  });

  it('à partir du 3 janvier 2027, l’écran disparaît : seul un petit lien reste sous les notes', () => {
    const u = setup({ now: AFTER });
    fireEvent.click(u.getByText('Commencer'));
    expect(u.queryByText('Crée tes séances')).toBeNull();
    expect(u.getByText('Colle tes notes')).toBeTruthy();
    expect(u.getByText('J’ai une sauvegarde de l’ancienne app')).toBeTruthy();
  });

  it('reprendre un fichier : affiche ce qu’il contient, puis « Démarrer » rend tout le fichier, sans choix du mode', async () => {
    const u = setup();
    fireEvent.click(u.getByText('Commencer'));
    const texte = JSON.stringify(jeuAncienFormat(new Date()));
    fireEvent.change(u.container.querySelector('input[type=file]')!, { target: { files: [{ text: async () => texte }] } });
    await waitFor(() => expect(u.getByText('Sauvegarde lue')).toBeTruthy());
    fireEvent.click(u.getByText('Continuer'));
    expect(u.getByText('C’est prêt.')).toBeTruthy();
    fireEvent.click(u.getByText('Démarrer'));
    const data = u.onComplete.mock.calls[0][0];
    expect(data.workoutTypes[0].exercises[0].name).toBe('5/3/1 Squat');
    expect(data.sessions.length).toBeGreaterThan(0);
  });
});

describe('onboarding — notes et vérification', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('compte les séances et exercices au fil de la frappe ; le bouton reste fermé tant que rien n’est reconnu', () => {
    const u = setup();
    toNotes(u);
    expect((u.getByText('Voir mes séances').closest('button') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(u.getByLabelText('Tes notes'), { target: { value: NOTES } });
    expect(u.getByRole('status').textContent).toBe('2 séances · 4 exercices détectés');
    expect((u.getByText('Voir mes séances').closest('button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('l’exemple grisé ne montre aucune charge en kg', () => {
    const u = setup();
    toNotes(u);
    expect(u.getByLabelText('Tes notes').getAttribute('placeholder')).not.toMatch(/kg/i);
  });

  it('refuse un texte sans exercice', () => {
    const u = setup();
    toNotes(u);
    fireEvent.change(u.getByLabelText('Tes notes'), { target: { value: 'juste une phrase' } });
    expect((u.getByText('Voir mes séances').closest('button') as HTMLButtonElement).disabled).toBe(true);
    expect(u.getByRole('status').textContent).toMatch(/Aucun exercice reconnu/);
  });

  it('ouvre la feuille « Comment écrire mes notes ? » sans parler de charges ni de cardio à qui n’en a pas écrit (Lisa, 07/12)', () => {
    const u = setup();
    toNotes(u);
    fireEvent.click(u.getByText('Comment écrire mes notes ?'));
    expect(u.getByText(/Copie simplement ton programme/)).toBeTruthy();
    expect(u.queryByText(/cardio/i)).toBeNull();
    expect(u.queryByText(/charges sont/i)).toBeNull();
  });

  it('des notes de cardio seul : on explique pourquoi rien n’est créé', () => {
    const u = setup();
    toNotes(u);
    fireEvent.change(u.getByLabelText('Tes notes'), { target: { value: 'Course 30min' } });
    expect(u.getByRole('status').textContent).toMatch(/ton cardio se note au fil de tes séances/);
  });

  it('montre ce qui a été compris, les lignes non comprises, le cardio non ajouté', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, NOTES, false);
    expect(u.getByText('Vérifions ensemble')).toBeTruthy();
    expect(u.getByDisplayValue('Développé couché')).toBeTruthy();
    expect(u.getAllByDisplayValue('6').length).toBeGreaterThan(0); // 6–10 → on arrondit en bas
    expect(u.getByText('Lignes à corriger')).toBeTruthy();
    expect(u.getByDisplayValue('Une phrase pas comprise')).toBeTruthy();
    expect(u.getByText('Cardio non ajouté')).toBeTruthy();
    expect(u.getByText('Course 30min')).toBeTruthy();
  });

  it('« A ou B » : la question reste en suspens, rien n’est retenu d’office, on choisit', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, NOTES, false);
    expect(u.getByRole('radio', { name: 'Tractions' }).getAttribute('aria-checked')).toBe('false');
    expect(u.getByRole('radio', { name: 'Tirage vertical' }).getAttribute('aria-checked')).toBe('false');
    fireEvent.click(u.getByRole('radio', { name: 'Tirage vertical' }));
    expect(u.getByRole('radio', { name: 'Tirage vertical' }).getAttribute('aria-checked')).toBe('true');
    expect(u.getAllByText('Tirage vertical').length).toBeGreaterThan(1); // le nom de l'exercice a changé
  });

  it('une ligne non comprise peut être corrigée puis ajoutée, ou supprimée', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, NOTES, false);
    fireEvent.change(u.getByDisplayValue('Une phrase pas comprise'), { target: { value: 'Gainage 3x10' } });
    fireEvent.click(u.getByText('Ajouter'));
    expect(u.getByDisplayValue('Gainage')).toBeTruthy();
    expect(u.queryByText(/Lignes à corriger/)).toBeNull();
  });

  it('une correction toujours incomprise affiche une aide', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, NOTES, false);
    fireEvent.change(u.getByDisplayValue('Une phrase pas comprise'), { target: { value: 'toujours rien' } });
    fireEvent.click(u.getByText('Ajouter'));
    expect(u.getByRole('alert').textContent).toMatch(/Toujours pas compris/);
  });
});

const remplirProfil = (u: ReturnType<typeof setup>) => {
  fireEvent.click(u.getByText('Femme'));
  fireEvent.change(u.getByLabelText('Poids (kg)'), { target: { value: '61' } });
  fireEvent.click(u.getByText('Continuer'));
};

describe('onboarding — mode et démarrage (sans compte en ligne)', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  const toMode = () => {
    const u = setup();
    toNotes(u);
    // Sans méthode (sinon le mode Complet est pris d'office) ; le drop set reste réservé à Complet.
    pasteAndContinue(u, 'PUSH\nLeg curl 3x10+10\nPULL\nRowing 3x10');
    fireEvent.click(u.getByText('Continuer'));
    remplirProfil(u);
    return u;
  };

  it('propose les deux modes en listes cochées, Simple par défaut, et rappelle Réglages', () => {
    const u = toMode();
    expect(u.getByText('Comment tu t’entraînes ?')).toBeTruthy();
    expect(u.getByRole('radio', { name: /Simple/ }).getAttribute('aria-checked')).toBe('true');
    expect(u.getByText('Records de force')).toBeTruthy();
    expect(u.getByText('Tu pourras changer à tout moment dans Réglages.')).toBeTruthy();
    expect(u.queryByText(/⚙/)).toBeNull();
  });

  it('« Conseillé » sur Complet quand les notes contiennent un drop set, avec ce qui la demande', () => {
    const u = toMode();
    expect(u.getByText('Conseillé')).toBeTruthy();
    expect(u.getByText(/Ton programme contient dropset, qui demande le mode Complet/)).toBeTruthy();
  });

  it('pas de « Conseillé » quand Simple suffit', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'PUSH\nDips 3x8\nPULL\nTractions 3x6');
    fireEvent.click(u.getByText('Continuer'));
    remplirProfil(u);
    expect(u.queryByText('Conseillé')).toBeNull();
  });

  it('Simple : « Démarrer » crée le programme sans drop set', () => {
    const u = toMode();
    fireEvent.click(u.getByText('Continuer'));
    expect(u.getByText('C’est prêt.')).toBeTruthy();
    fireEvent.click(u.getByText('Démarrer'));
    const d = u.onComplete.mock.calls[0][0];
    expect(d.setupComplete).toBe(true);
    expect(d.experienceMode).toBe('simple');
    expect(d.workoutTypes.map((t: { name: string }) => t.name)).toEqual(['Push', 'Pull']);
    expect(d.workoutTypes.flatMap((t: { exercises: { method?: unknown }[] }) => t.exercises).some((e: { method?: unknown }) => e.method)).toBe(false);
    expect(d.workoutTypes[0].exercises[0].dropSet).toBeUndefined();
    expect(d.programs).toHaveLength(1);
    expect(d.activeProgramId).toBe(d.programs[0].id);
  });

  it('Complet : la méthode reconnue (EMOM) est appliquée', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u);
    fireEvent.click(u.getByText('Continuer')); // vérification
    fireEvent.change(u.getByLabelText(/Training Max :/), { target: { value: '0' } }); // rempli (0 permis)
    fireEvent.click(u.getByText('Continuer')); // Training Max, avant le profil
    remplirProfil(u);
    fireEvent.click(u.getByText('Continuer')); // exercices en Force
    fireEvent.click(u.getByText('Démarrer'));
    const d = u.onComplete.mock.calls[0][0];
    expect(d.experienceMode).toBe('complete');
    const leg = d.workoutTypes[0].exercises.find((e: { name: string }) => e.name === 'Leg curl');
    expect(leg.method).toMatchObject({ type: 'emom', durationMinutes: 6 });
  });

  it('une méthode dans les notes : Complet d’office sans question, Training Max obligatoire en 5/3/1', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nSquat 5/3/1');
    fireEvent.click(u.getByText('Continuer'));
    expect(u.getByText('Ton Training Max')).toBeTruthy(); // tout de suite après la vérification
    expect((u.getByText('Continuer').closest('button') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(u.getByLabelText(/Training Max :/), { target: { value: '80' } });
    fireEvent.click(u.getByText('Continuer'));
    remplirProfil(u);
    expect(u.queryByRole('radiogroup', { name: "Mode d'utilisation" })).toBeNull();
    expect(u.getByText('Les records à suivre')).toBeTruthy();
  });

  it('l’exercice choisi à « A ou B » part dans le programme', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u);
    fireEvent.click(u.getByRole('radio', { name: 'Tirage vertical' }));
    u.queryAllByRole('button', { name: /^Valider le matériel/ }).forEach(b => fireEvent.click(b));
    fireEvent.click(u.getByText('Continuer')); // vérification
    fireEvent.change(u.getByLabelText(/Training Max :/), { target: { value: '0' } }); // rempli (0 permis)
    fireEvent.click(u.getByText('Continuer')); // Training Max, avant le profil
    remplirProfil(u);
    fireEvent.click(u.getByText('Continuer')); // exercices en Force
    fireEvent.click(u.getByText('Démarrer'));
    const names = u.onComplete.mock.calls[0][0].workoutTypes[0].exercises.map((e: { name: string }) => e.name);
    expect(names).toContain('Tirage vertical');
    expect(names).not.toContain('Tractions ou tirage vertical');
  });
});

describe('onboarding — matériel et lignes à corriger', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });
  it('« Continuer » reste bloqué tant que le matériel, les « A ou B » et les lignes à corriger ne sont pas réglés ; la séance passe au vert ensuite', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nDéveloppé couché 4x8\nHack squat ou squat barre 3x10\nUne phrase pas comprise', false);
    const continuer = () => u.getByText('Continuer').closest('button') as HTMLButtonElement;
    expect(continuer().disabled).toBe(true);
    expect(u.getByText('Remplis les champs manquants pour continuer.')).toBeTruthy();
    expect(u.getByLabelText('Push').getAttribute('data-done')).toBe('false');
    u.getAllByRole('button', { name: /^Valider le matériel/ }).forEach(b => fireEvent.click(b));
    expect(continuer().disabled).toBe(true);
    fireEvent.click(u.getByRole('radio', { name: 'Squat barre' }));
    fireEvent.click(u.getByText('Supprimer'));
    u.getAllByRole('button', { name: /^Valider le matériel/ }).forEach(b => fireEvent.click(b));
    expect(continuer().disabled).toBe(false);
    expect(u.getByLabelText('Push').getAttribute('data-done')).toBe('true');
  });
});

describe('onboarding — questions rouges', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });
  it('sans répétitions, « Max de reps ? » est proposé à côté de l’exercice et un toucher suffit', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nTractions libres 4x', false);
    fireEvent.click(u.getByRole('button', { name: /^Max de reps : / }));
    expect(u.queryByRole('button', { name: /^Max de reps : / })).toBeNull();
    expect(u.getByPlaceholderText('max')).toBeTruthy();
  });
  it('le matériel n’est demandé qu’après le choix « A ou B »', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nSquat ou leg curl 4x8', false);
    expect(u.queryByText('Que vas-tu utiliser ?')).toBeNull();
    fireEvent.click(u.getByRole('radio', { name: 'Squat' }));
    expect(u.getByText('Que vas-tu utiliser ?')).toBeTruthy();
  });
  it('clavier ouvert, le champ de notes se raccourcit pour garder le titre visible', () => {
    const u = setup();
    toNotes(u);
    const champ = u.getByLabelText('Tes notes');
    fireEvent.focus(champ);
    expect(champ.className).toContain('h-[26dvh]');
    fireEvent.blur(champ);
    expect(champ.className).not.toContain('h-[26dvh]');
  });
  it('le matériel en doute pose la question « Que vas-tu utiliser ? » ; la réponse la fait disparaître', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nDéveloppé couché 4x8', false);
    expect(u.getByText('Que vas-tu utiliser ?')).toBeTruthy();
    fireEvent.click(u.getByRole('button', { name: /^Valider le matériel/ }));
    expect(u.queryByText('Que vas-tu utiliser ?')).toBeNull();
  });
  it('« A ou B » : une fois choisi, la question se replie', async () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nHack squat ou squat barre 3x10', false);
    expect(u.getByText('Lequel veux-tu garder dans ton programme ?')).toBeTruthy();
    fireEvent.click(u.getByRole('radio', { name: 'Squat barre' }));
    await waitFor(() => expect(u.queryByText('Lequel veux-tu garder dans ton programme ?')).toBeNull());
  });
});

describe('onboarding — ligne incomplète', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('« Leg press 3x » : la case des répétitions est bleue et vide, et bloque Continuer', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'PUSH\nLeg press 3x\nDips 3x8');
    const reps = u.getByLabelText('Répétitions : Leg press') as HTMLInputElement;
    expect(reps.value).toBe('');
    expect(reps.className).toContain('missing');
    const bloque = () => (u.getByText('Continuer').closest('button') as HTMLButtonElement).disabled;
    expect(bloque()).toBe(true);
    fireEvent.click(u.getByRole('button', { name: 'Options de Leg press' }));
    fireEvent.click(u.getByRole('button', { name: 'Max de reps' }));
    fireEvent.keyDown(u.getByRole('button', { name: 'Max de reps' }), { key: 'Escape' });
    expect(bloque()).toBe(false);
    fireEvent.change(reps, { target: { value: '12' } });
    expect(reps.value).toBe('12');
    expect(bloque()).toBe(false);
  });
});

describe('onboarding — profil, objectifs et exercices en Force', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  const toProfil = () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nSquat 3x8\nDips 3x8');
    fireEvent.click(u.getByText('Continuer'));
    return u;
  };

  it('sexe, poids et objectifs partent avec « Démarrer » ; Simple ne demande pas la Force', () => {
    const u = toProfil();
    fireEvent.click(u.getByText('Femme'));
    fireEvent.change(u.getByLabelText('Poids (kg)'), { target: { value: '61,5' } });
    fireEvent.change(u.getByLabelText('Objectif hebdomadaire de séances'), { target: { value: '3' } });
    fireEvent.change(u.getByLabelText('Objectif hebdomadaire d’activités cardio'), { target: { value: '0' } });
    fireEvent.click(u.getByText('Continuer'));
    fireEvent.click(u.getByText('Continuer'));
    fireEvent.click(u.getByText('Démarrer'));
    const d = u.onComplete.mock.calls[0][0];
    expect(d).toMatchObject({ gender: 'F', weeklyGoal: 3, cardioWeeklyGoal: 0 });
    expect(d.bodyWeightLogs[0].weight).toBe(61.5);
    expect(d.forceExercises).toBeUndefined();
  });

  it('sexe et poids obligatoires : « Continuer » reste bloqué tant qu’il en manque un', () => {
    const u = toProfil();
    const bloque = () => (u.getByText('Continuer').closest('button') as HTMLButtonElement).disabled;
    expect(bloque()).toBe(true);
    fireEvent.click(u.getByText('Femme'));
    expect(bloque()).toBe(true);
    fireEvent.change(u.getByLabelText('Poids (kg)'), { target: { value: '61' } });
    expect(bloque()).toBe(false);
  });

  it('Complet : les mouvements du programme sont précochés, et le choix est gardé', () => {
    const u = toProfil();
    remplirProfil(u);
    fireEvent.click(u.getByRole('radio', { name: /Complet/ }));
    fireEvent.click(u.getByText('Continuer'));
    expect(u.getByRole('checkbox', { name: 'Squat' }).getAttribute('aria-checked')).toBe('true');
    expect(u.getByRole('checkbox', { name: 'Soulevé de terre' }).getAttribute('aria-checked')).toBe('false');
    fireEvent.click(u.getByRole('checkbox', { name: 'Soulevé de terre' }));
    fireEvent.click(u.getByText('Continuer'));
    fireEvent.click(u.getByText('Démarrer'));
    expect(u.onComplete.mock.calls[0][0].forceExercises).toEqual(['Squat', 'Dips lestés', 'Soulevé de terre']);
  });
});

describe('onboarding — renommer et ajouter à la vérification', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('le nom s’écrit sur la carte, « Ajouter un exercice » ajoute', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nDips 3x8');
    fireEvent.change(u.getByLabelText('Nom de l’exercice : Dips'), { target: { value: 'Dips machine' } });
    fireEvent.click(u.getByRole('button', { name: 'Ajouter un exercice à Push' }));
    fireEvent.change(u.getByLabelText('Nouvel exercice de Push'), { target: { value: 'Squat 3x5' } });
    fireEvent.click(u.getByText('Ajouter'));
    expect(u.getByDisplayValue('Dips machine')).toBeTruthy();
    expect(u.getByDisplayValue('Squat')).toBeTruthy();
  });
});

describe('onboarding — vérification épurée', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('tout est ouvert, point rouge devant l’exercice à corriger (jamais sur le titre), drop set retiré depuis « ⋯ »', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\n3x10+10 leg press\nPull\ntractions 4x');
    expect(u.getByDisplayValue('tractions')).toBeVisible();
    const titre = (nom: string) => u.getByRole('heading', { name: new RegExp(`^${nom}`) });
    expect(titre('Pull').querySelector('[aria-label="à corriger"]')).toBeNull();
    expect(u.getByLabelText('Pull').querySelectorAll('[aria-label="à régler"]')).toHaveLength(1);
    expect(u.getByLabelText('Push').querySelectorAll('[aria-label="à régler"]')).toHaveLength(0);
    expect(u.getByText('Drop set')).toBeTruthy();
    fireEvent.click(u.getByRole('button', { name: 'Options de leg press' }));
    fireEvent.click(u.getByRole('button', { name: 'Drop set' }));
    fireEvent.keyDown(u.getByRole('button', { name: 'Drop set' }), { key: 'Escape' });
    expect(u.queryByText('Drop set')).toBeNull();
  });

  it('✓ valide le matériel proposé, qui disparaît', async () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nSquat 3x5');
    fireEvent.click(u.getByRole('button', { name: 'Valider le matériel : Squat' }));
    await waitFor(() => expect(u.queryByRole('button', { name: 'Valider le matériel : Squat' })).toBeNull(), { timeout: 2000 });
  });

  it('« ⋯ » : superset, méthode de force en rose et suppression', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nDips 3x8\nCurl 3x10\nSquat 3x5');
    fireEvent.click(u.getByRole('button', { name: 'Options de Dips' }));
    expect(u.queryByRole('button', { name: 'Squat' })).toBeNull(); // les partenaires n'apparaissent qu'après « Superset avec… »
    fireEvent.click(u.getByRole('button', { name: /Superset avec/ }));
    fireEvent.click(u.getByRole('button', { name: 'Squat' }));
    expect(u.getByRole('group', { name: 'Superset' }).textContent).toMatch(/Dips.*Squat/);
    fireEvent.click(u.getByRole('button', { name: 'Options de Curl' }));
    fireEvent.click(u.getByRole('button', { name: 'EMOM' }));
    expect(u.getByText('EMOM').className).toContain('#ff1fa9');
    fireEvent.click(u.getByRole('button', { name: 'Options de Curl' }));
    fireEvent.click(u.getByRole('button', { name: /Supprimer/ }));
    expect(u.queryByDisplayValue('Curl')).toBeNull();
  });

  it('le Training Max se saisit dans le parcours et part dans le programme', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nSquat 5/3/1');
    fireEvent.click(u.getByText('Continuer'));
    fireEvent.click(u.getByText('Le calculer'));
    fireEvent.change(u.getByLabelText('Charge de ta meilleure série : Squat'), { target: { value: '100' } });
    fireEvent.change(u.getByLabelText('Répétitions de ta meilleure série : Squat'), { target: { value: '1' } });
    expect(u.getByText('Ton Training Max')).toBeTruthy();
    expect(u.getByText('5/3/1', { selector: 'h2 span' })).toBeTruthy(); // la méthode est précisée dans le titre
    // Prochaine séance : semaine 1 du 5/3/1 avec un TM de 90 kg (65 %, 75 %, 85 %)
    const next = within(u.getByRole('group', { name: 'Prochaine séance' }));
    expect(next.getAllByRole('listitem').map(l => l.textContent)).toEqual(['5 repsà 57,5 kg', '5 repsà 67,5 kg', '5 AMRAPà 77,5 kg']);
    fireEvent.change(u.getByLabelText('Ajout par cycle (kg)'), { target: { value: '5' } }); // réglages toujours affichés
    fireEvent.click(u.getByText('Continuer'));
    remplirProfil(u);
    fireEvent.click(u.getByText('Continuer')); // exercices en Force
    fireEvent.click(u.getByText('Démarrer'));
    expect(u.onComplete.mock.calls[0][0].workoutTypes[0].exercises[0].method).toMatchObject({ type: '531', trainingMax: 90, increment: 5 });
  });

  it('cluster et EMOM ont aussi leur page, une par exercice, Training Max rempli obligatoire (0 permis)', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nDips 3x8 en cluster\nEMOM squat 10 min');
    fireEvent.click(u.getByText('Continuer'));
    expect(u.getByText('Exercice 1 sur 2')).toBeTruthy();
    expect((u.getByText('Continuer').closest('button') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(u.getByLabelText(/Training Max :/), { target: { value: '0' } });
    fireEvent.click(u.getByText('Continuer'));
    expect(u.getByText('Exercice 2 sur 2')).toBeTruthy();
    fireEvent.click(u.getByText('Le calculer'));
    fireEvent.change(u.getByLabelText(/Charge de ta meilleure série/), { target: { value: '45' } });
    fireEvent.change(u.getByLabelText(/Répétitions de ta meilleure série/), { target: { value: '1' } });
    expect(u.getByText('1RM : 45 kg')).toBeTruthy();
    expect(u.getByText('TM estimé : 40,5 kg')).toBeTruthy();
    fireEvent.click(u.getByText('Continuer'));
    expect(u.getByText('Parle-nous de toi')).toBeTruthy(); // le profil vient après les pages de Training Max
  });
});

describe('onboarding — retours des essais de décembre', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); });

  it('une fourchette « 12-15 » est arrondie à 12 et la carte le dit en gris ; la ligne disparaît dès qu’on change les répétitions', () => {
    const u = setup({ now: AFTER });
    fireEvent.click(u.getByText('Commencer'));
    pasteAndContinue(u, 'Push\nSquat 3x12-15\nDips 3x10');
    expect(u.getAllByText('Tu avais écrit 12-15 reps')).toHaveLength(1);
    const reps = u.getByLabelText(/^Répétitions : Squat/) as HTMLInputElement;
    expect(reps.value).toBe('12');
    fireEvent.change(reps, { target: { value: '10' } });
    expect(u.queryByText('Tu avais écrit 12-15 reps')).toBeNull();
  });

  it('le guide d’export dit d’ouvrir « Sauvegarde et mise à jour » puis d’exporter, en une seule étape', () => {
    const u = setup();
    fireEvent.click(u.getByText('Commencer'));
    fireEvent.click(u.getByText('Comment l’exporter ?'));
    const etapes = u.getAllByRole('listitem').map(li => li.textContent ?? '');
    expect(etapes).toContain('Clique pour ouvrir Sauvegarde et mise à jour, puis clique sur Exporter.');
    expect(etapes).toHaveLength(4);
  });

  it('le profil explique pourquoi le genre et le poids sont demandés', () => {
    const u = setup();
    toNotes(u);
    pasteAndContinue(u, 'Push\nSquat 3x8\nDips 3x8');
    fireEvent.click(u.getByText('Continuer'));
    expect(u.getByText('Genre et poids servent à estimer ton niveau et à calculer le tonnage des exercices au poids du corps.')).toBeTruthy();
  });

  it('reprendre un fichier : le premier écran compte « Étape 2 sur 3 » (l’étape des notes n’est jamais vue)', async () => {
    const u = setup();
    fireEvent.click(u.getByText('Commencer'));
    const texte = JSON.stringify(jeuAncienFormat(new Date()));
    fireEvent.change(u.container.querySelector('input[type=file]')!, { target: { files: [{ text: async () => texte }] } });
    await waitFor(() => expect(u.getByText('Sauvegarde lue')).toBeTruthy());
    expect(u.getByRole('progressbar').getAttribute('aria-label')).toBe('Étape 2 sur 3');
  });

  it('brouillon : si la page est rechargée, on retrouve les séances lues, pas l’accueil ; « Démarrer » efface le brouillon', () => {
    const premier = setup({ now: AFTER });
    fireEvent.click(premier.getByText('Commencer'));
    pasteAndContinue(premier, 'Push\nSquat 3x8\nDips 3x8');
    expect(premier.getByText('Vérifions ensemble')).toBeTruthy();
    premier.unmount();

    const second = setup({ now: AFTER });
    expect(second.queryByText('Commencer')).toBeNull();
    expect(second.getByText('Vérifions ensemble')).toBeTruthy();
    expect((second.getByLabelText('Nom de l’exercice : Squat') as HTMLTextAreaElement).value).toBe('Squat');
    fireEvent.click(second.getByText('Continuer'));
    fireEvent.click(second.getByText('Femme'));
    fireEvent.change(second.getByLabelText('Poids (kg)'), { target: { value: '60' } });
    second.unmount();

    const troisieme = setup({ now: AFTER });
    expect(troisieme.getByLabelText('Poids (kg)')).toBeTruthy();
    expect((troisieme.getByLabelText('Poids (kg)') as HTMLInputElement).value).toBe('60');
    fireEvent.click(troisieme.getByText('Continuer'));
    fireEvent.click(troisieme.getByText('Continuer'));
    fireEvent.click(troisieme.getByText('Démarrer'));
    expect(localStorage.getItem('muscu-onboarding-draft')).toBeNull();
    troisieme.unmount();
    expect(setup({ now: AFTER }).getByText('Commencer')).toBeTruthy();
  });

  it('« C’est prêt » liste toutes les séances, même au-delà de 6', () => {
    const u = setup({ now: AFTER });
    fireEvent.click(u.getByText('Commencer'));
    const notes = Array.from({ length: 8 }, (_, i) => `Séance ${i + 1} : Jour${i + 1}\nDips 3x8`).join('\n');
    pasteAndContinue(u, notes);
    fireEvent.click(u.getByText('Continuer')); // vérification
    fireEvent.click(u.getByText('Femme'));
    fireEvent.change(u.getByLabelText('Poids (kg)'), { target: { value: '60' } });
    fireEvent.click(u.getByText('Continuer')); // profil
    fireEvent.click(u.getByText('Continuer')); // mode
    for (let i = 1; i <= 8; i++) expect(u.getByText(`Jour${i}`)).toBeTruthy();
  });

  it('un brouillon abîmé est ignoré : on repart de l’accueil', () => {
    localStorage.setItem('muscu-onboarding-draft', '{pas du json');
    expect(setup({ now: AFTER }).getByText('Commencer')).toBeTruthy();
    expect(localStorage.getItem('muscu-onboarding-draft')).toBeNull();
  });
});
