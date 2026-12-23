import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, WorkoutType, DEFAULT_APP_DATA } from '@/lib/types';

// Modeled on src/lib/deload.test.ts's data(overrides) helper — DEFAULT_APP_DATA already
// satisfies every non-optional AppData field, so tests only override what they exercise.
function appData(overrides: Partial<AppData>): AppData {
  return { ...DEFAULT_APP_DATA, ...overrides };
}

function workoutType(overrides: Partial<WorkoutType> & Pick<WorkoutType, 'exercises'>): WorkoutType {
  return {
    id: 'wt1',
    name: 'Push',
    color: '189 94% 55%',
    ...overrides,
  };
}

describe('WorkoutTab — démarrage de séance et validation de séries', () => {
  it('démarre une séance et affiche un bouton Valider par série prescrite', () => {
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8 }] })],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    expect(screen.getByLabelText('Valider Série 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Valider Série 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Valider Série 3')).toBeInTheDocument();
  });

  it('valider une série la marque comme complétée et met à jour la progression rapportée au parent', () => {
    const onProgressChange = vi.fn();
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Développé couché', sets: 2, reps: 8 }] })],
    });
    render(
      <WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} onProgressChange={onProgressChange} />
    );

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    onProgressChange.mockClear();

    fireEvent.click(screen.getByLabelText('Valider Série 1'));

    const validated = screen.getByLabelText('Série 1 validée');
    expect(validated).toHaveAttribute('aria-pressed', 'true');
    expect(onProgressChange).toHaveBeenCalledWith(0.5);
  });
});

describe('WorkoutTab — changement de méthode en cours de séance (override, jamais persisté)', () => {
  it('repasser un exercice Cluster en Normal régénère ses séries sans toucher la config par défaut de l\'exercice', () => {
    const data = appData({
      workoutTypes: [
        workoutType({
          exercises: [
            {
              id: 'ex1',
              name: 'Tractions',
              sets: 3,
              reps: 5,
              method: { type: 'cluster', trainingMax: 60 },
            },
          ],
        }),
      ],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    // En Cluster : les mini-séries sont des boutons poids×reps, pas de "Valider Série N".
    expect(screen.queryByLabelText(/valider série/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Options de Tractions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Méthode Normal' }));

    // Repassé en Normal : buildSetsForExercise régénère ex.sets (3) séries classiques.
    expect(screen.getByLabelText('Valider Série 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Valider Série 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Valider Série 3')).toBeInTheDocument();

    // L'override est un state React local à la séance (methodOverrides) — la méthode
    // par défaut de l'exercice dans AppData ne doit jamais être modifiée par ce switch.
    expect(data.workoutTypes[0].exercises[0].method?.type).toBe('cluster');
  });
});

describe('WorkoutTab — 5/3/1 ne peut jamais être basculé en Cluster/EMOM/Normal en séance', () => {
  it("n'affiche aucun sélecteur de méthode (Cluster/EMOM/Normal) sur un exercice 5/3/1", () => {
    const data = appData({
      workoutTypes: [
        workoutType({
          exercises: [{ id: 'ex1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1 } }],
        }),
      ],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    // Aucun des boutons du sélecteur de méthode ne doit exister sur cet écran — la
    // garantie vit maintenant dans getEffectiveMethod lui-même (pas seulement dans le
    // fait que le bouton n'est pas affiché), voir le commentaire dans WorkoutTab.tsx.
    fireEvent.click(screen.getByRole('button', { name: 'Options de Squat' }));
    expect(screen.queryByRole('button', { name: 'Méthode Cluster' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Méthode EMOM' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Méthode Normal' })).not.toBeInTheDocument();
  });
});

describe('WorkoutTab — anti-régression : ligne de série chargée (piège fb335fc)', () => {
  it('affiche simultanément le toggle lesté/assisté, poids, reps, poubelle ET Valider sur une série bodyweight-optional', () => {
    // Tractions est reconnu bodyweight-optional (isBodyweightOptionalExercise) : sa ligne
    // de série cumule TOUS les contrôles listés dans le piège documenté au CLAUDE.md —
    // c'est la ligne la plus chargée de l'app, celle où le fix fb335fc avait fait
    // disparaître le bouton Valider par accident pour gagner de la place.
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Tractions', sets: 1, reps: 5 }] })],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    // Les 5 contrôles doivent TOUS être présents en même temps dans le DOM.
    expect(screen.getByLabelText('Poids du corps, lesté — passer en assisté (élastique/machine)')).toBeInTheDocument();
    expect(screen.getByLabelText('Poids Série 1, Tractions (kg)')).toBeInTheDocument();
    expect(screen.getByLabelText('Répétitions Série 1, Tractions')).toBeInTheDocument();
    expect(screen.getByLabelText('Supprimer Série 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Valider Série 1')).toBeInTheDocument();
  });
});

describe('WorkoutTab — écran de fin de séance (summary)', () => {
  it('Terminer la séance puis Enregistrer la séance appelle onSaveSession avec les bonnes données', () => {
    const onSaveSession = vi.fn();
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Développé couché', sets: 1, reps: 8 }] })],
    });
    render(<WorkoutTab data={data} onSaveSession={onSaveSession} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    fireEvent.click(screen.getByLabelText('Valider Série 1'));
    fireEvent.click(screen.getByRole('button', { name: /terminer la séance/i }));

    // On atterrit sur SessionSummary (mode 'summary') — Enregistrer déclenche onSave,
    // remonté jusqu'à onSaveSession via handleSummaryComplete.
    expect(screen.getByRole('button', { name: /enregistrer la séance/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /enregistrer la séance/i }));

    expect(onSaveSession).toHaveBeenCalledTimes(1);
    const saved = onSaveSession.mock.calls[0][0];
    expect(saved.workoutTypeId).toBe('wt1');
    expect(saved.workoutTypeName).toBe('Push');
    expect(saved.sets).toHaveLength(1);
    expect(saved.sets[0]).toMatchObject({ exerciseId: 'ex1', exerciseName: 'Développé couché', completed: true });
  });
});

describe('WorkoutTab — ce que handleSummaryComplete écrit réellement dans AppData', () => {
  it('fait avancer la semaine 5/3/1 du mouvement fait et efface le brouillon, dans le même appel à onUpdateData', () => {
    const onUpdateData = vi.fn();
    const data = appData({
      workoutTypes: [
        workoutType({
          exercises: [{ id: 'ex1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1 } }],
        }),
      ],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    // La semaine n'avance que si les trois séries sont faites, réussies ou en échec.
    fireEvent.click(screen.getByRole('button', { name: 'Valider la série 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Valider la série 2' }));
    fireEvent.click(screen.getByRole('button', { name: /^Série 3 échouée/ }));
    fireEvent.click(screen.getByRole('button', { name: /terminer la séance/i }));
    fireEvent.click(screen.getByRole('button', { name: /enregistrer la séance/i }));

    const patchCall = onUpdateData.mock.calls.find(([patch]) => 'draftSession' in patch && patch.draftSession === undefined);
    expect(patchCall).toBeDefined();
    const patch = patchCall![0];
    // Le brouillon est effacé exactement dans le patch qui fait avancer la semaine — pas
    // dans un appel séparé qui pourrait manquer si l'un des deux régresse indépendamment.
    expect(patch.draftSession).toBeUndefined();
    const advancedMethod = patch.workoutTypes[0].exercises[0].method;
    expect(advancedMethod.currentWeek).toBe(2);
    expect(advancedMethod.currentCycle).toBe(1);
    expect(advancedMethod.trainingMax).toBe(100); // pas de cycle complet -> TM inchangée
  });

  it('consomme le deload actif (retire le type de séance de la liste en attente) à l\'enregistrement', () => {
    const onUpdateData = vi.fn();
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Développé couché', sets: 1, reps: 8 }] })],
      deload: {
        active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['wt1'], acceptedAt: new Date().toISOString().slice(0, 10) },
      },
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    fireEvent.click(screen.getByLabelText('Valider Série 1'));
    fireEvent.click(screen.getByRole('button', { name: /terminer la séance/i }));
    fireEvent.click(screen.getByRole('button', { name: /enregistrer la séance/i }));

    const patchCall = onUpdateData.mock.calls.find(([patch]) => 'draftSession' in patch && patch.draftSession === undefined);
    const patch = patchCall![0];
    // Seul type en attente -> la liste se vide et le deload actif se termine.
    expect(patch.deload.active).toBeUndefined();
    expect(patch.deload.lastDeloadCompletedAt).toBeDefined();
  });

  it('retire la séance planifiée correspondante de plannedSessions à l\'enregistrement', () => {
    const onUpdateData = vi.fn();
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Développé couché', sets: 1, reps: 8 }] })],
      plannedSessions: [{ id: 'p1', date: '2026-08-01', workoutTypeId: 'wt1' }],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} selectedDate="2026-08-01" />);

    screen.getAllByRole('button', { expanded: false }).slice(0, 1).forEach(row => fireEvent.click(row)); // date passée : tout est replié
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    fireEvent.click(screen.getByLabelText('Valider Série 1'));
    fireEvent.click(screen.getByRole('button', { name: /terminer la séance/i }));
    fireEvent.click(screen.getByRole('button', { name: /enregistrer la séance/i }));

    const patchCall = onUpdateData.mock.calls.find(([patch]) => 'draftSession' in patch && patch.draftSession === undefined);
    const patch = patchCall![0];
    expect(patch.plannedSessions).toEqual([]);
  });
});

describe('WorkoutTab — série AMRAP (Exercise.amrap)', () => {
  it('démarre à 0 rep (placeholder "Max"), et le nombre tapé est bien celui enregistré', () => {
    const onSaveSession = vi.fn();
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Tractions', sets: 1, reps: 6, amrap: true }] })],
    });
    render(<WorkoutTab data={data} onSaveSession={onSaveSession} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    const repsInput = screen.getByLabelText('Répétitions Série 1, Tractions') as HTMLInputElement;
    expect(repsInput).toHaveValue(null); // 0 reps affiché vide (placeholder "Max"), pas "0"
    expect(repsInput).toHaveAttribute('placeholder', 'Max');

    fireEvent.change(repsInput, { target: { value: '14' } });
    fireEvent.click(screen.getByLabelText('Valider Série 1'));
    fireEvent.click(screen.getByRole('button', { name: /terminer la séance/i }));
    fireEvent.click(screen.getByRole('button', { name: /enregistrer la séance/i }));

    const saved = onSaveSession.mock.calls[0][0];
    expect(saved.sets[0]).toMatchObject({ exerciseId: 'ex1', reps: 14, amrap: true });
  });
});

describe('WorkoutTab — pré-remplissage du poids de la dernière séance (sans deload)', () => {
  it('propose le poids de la dernière séance loggée sur cet exercice', () => {
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Développé couché', sets: 1, reps: 8 }] })],
      sessions: [
        {
          id: 's0',
          date: '2026-08-01',
          workoutTypeId: 'wt1',
          workoutTypeName: 'Push',
          sets: [{ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight: 62.5, completed: true }],
          startTime: 0,
          endTime: 0,
          duration: 60,
        },
      ],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    expect(screen.getByLabelText('Poids Série 1, Développé couché (kg)')).toHaveValue('62.5');
  });
});

describe('WorkoutTab — toggle lesté/assisté', () => {
  it('basculer le toggle passe le poids en négatif (assistance) et inverse le label', () => {
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Tractions', sets: 1, reps: 5 }] })],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    const weightInput = screen.getByLabelText('Poids Série 1, Tractions (kg)') as HTMLInputElement;
    expect(weightInput).toHaveValue('0');

    fireEvent.click(screen.getByLabelText('Poids du corps, lesté — passer en assisté (élastique/machine)'));

    // toggleWeightSign saute de 0 à -1 (négatif = assistance) plutôt que -0, pour que le
    // bouton ait un effet visible même depuis un poids jamais renseigné.
    expect(weightInput).toHaveValue('-1');
    expect(screen.getByLabelText('Poids du corps, assisté (élastique/machine) — repasser en lesté')).toBeInTheDocument();
  });
});

describe('WorkoutTab — drop set', () => {
  it('activer un drop set sur une série affiche la cascade (Drop 1) avec ses propres champs', () => {
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Développé couché', sets: 1, reps: 8 }] })],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    expect(screen.queryByText('Drop 1')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Options de Développé couché' }));
    fireEvent.click(screen.getByLabelText('Activer le mode drop set pour cet exercice'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /\+ Drop set/i }));

    expect(screen.getByText('Drop 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Poids Drop 1, Développé couché (kg)')).toBeInTheDocument();
    expect(screen.getByLabelText('Répétitions Drop 1, Développé couché')).toBeInTheDocument();
    expect(screen.getByLabelText('Supprimer Drop 1')).toBeInTheDocument();
  });
});

describe('WorkoutTab — superset', () => {
  it('lier deux exercices synchronise le nombre de séries, délier revient à l\'état solo', () => {
    const data = appData({
      workoutTypes: [
        workoutType({
          exercises: [
            { id: 'ex1', name: 'Développé couché', sets: 2, reps: 8 },
            { id: 'ex2', name: 'Squat', sets: 3, reps: 5 },
          ],
        }),
      ],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    // Avant liaison : Développé couché n'a que 2 séries (rendu "solo", label "Poids Série N").
    expect(screen.getByLabelText('Poids Série 2, Développé couché (kg)')).toBeInTheDocument();
    expect(screen.queryByLabelText('Poids série 3, Développé couché (kg)')).not.toBeInTheDocument();

    // "Lier" sur la carte de Développé couché (le premier bouton — Squat est la 2e cible).
    fireEvent.click(screen.getByRole('button', { name: 'Options de Développé couché' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lier avec Squat' }));

    // Le superset est affiché, et Développé couché (plus court) est complété à 3 séries
    // pour matcher le nombre de rounds de Squat.
    expect(screen.getByText('Superset')).toBeInTheDocument();
    expect(screen.getByLabelText('Poids série 3, Développé couché (kg)')).toBeInTheDocument();

    // Délier : retour à deux cartes solo, chacune gardant ses séries déjà loggées.
    fireEvent.click(screen.getByLabelText('Délier le superset Développé couché + Squat'));
    expect(screen.queryByText('Superset')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Poids Série 1, Développé couché (kg)')).toBeInTheDocument();
    expect(screen.getByLabelText('Poids Série 1, Squat (kg)')).toBeInTheDocument();
  });
});

describe('WorkoutTab — EMOM', () => {
  it('progression minute par minute : cliquer une minute la valide (même chemin que handleMinuteComplete)', () => {
    // handleMinuteComplete est déclenché par EmomTimer.onMinuteComplete, lui-même piloté
    // par un décompte en temps réel (Date.now() + Web Audio) — trop lourd à simuler
    // fidèlement ici (voir rapport final). Les boutons "Min N" appellent le même
    // toggleSet(globalIdx) que handleMinuteComplete(minuteNumber) : cliquer dessus exerce
    // exactement le même chemin de code de validation, minute par minute.
    const onProgressChange = vi.fn();
    const data = appData({
      workoutTypes: [
        workoutType({
          exercises: [{ id: 'ex1', name: 'Développé militaire', sets: 3, reps: 2, method: { type: 'emom', trainingMax: 40, durationMinutes: 3, repsPerMinute: 2 } }],
        }),
      ],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} onProgressChange={onProgressChange} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    onProgressChange.mockClear();

    fireEvent.click(screen.getByRole('button', { name: /^Min 1/ }));
    expect(onProgressChange).toHaveBeenLastCalledWith(1 / 3);

    fireEvent.click(screen.getByRole('button', { name: /^Min 2/ }));
    expect(onProgressChange).toHaveBeenLastCalledWith(2 / 3);

    fireEvent.click(screen.getByRole('button', { name: /^Min 3/ }));
    expect(onProgressChange).toHaveBeenLastCalledWith(1);
  });
});

describe('WorkoutTab — abandon de séance', () => {
  it('Annuler ferme la popup sans quitter ; "Oui, supprimer" revient à l\'écran de sélection', () => {
    const onUpdateData = vi.fn();
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Développé couché', sets: 1, reps: 8 }] })],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    fireEvent.click(screen.getByLabelText('Quitter la séance'));

    const dialog = screen.getByRole('dialog', { name: /voulez-vous vraiment quitter/i });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }));

    // Annuler : la popup se ferme, la séance reste active (toujours en mode recap).
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Quitter la séance')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Quitter la séance'));
    const dialog2 = screen.getByRole('dialog', { name: /voulez-vous vraiment quitter/i });
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Oui, supprimer la séance' }));

    // Abandon confirmé : retour à l'écran de sélection, brouillon effacé.
    expect(screen.getByRole('button', { name: /démarrer la séance/i })).toBeInTheDocument();
    expect(onUpdateData).toHaveBeenCalledWith({ draftSession: undefined });
  });
});

describe('WorkoutTab — deload actif : effet sur les charges/séries proposées', () => {
  // La popup "Semaine de récupération" (deloadPopupOpen) sert à ACCEPTER un nouveau
  // deload proposé sur l'écran de sélection ; son bouton Confirmer appelle onUpdateData
  // pour persister data.deload, mais WorkoutTab ne détient pas AppData (Index.tsx est la
  // seule source de vérité, cf. CLAUDE.md) — sans un wrapper qui rejoue onUpdateData dans
  // un nouveau render (comme le fait vraiment Index.tsx), on ne peut pas observer l'effet
  // de cette popup dans ce fichier de test isolé. Testé ici à la place : le comportement
  // qui compte réellement, à savoir qu'un deload DÉJÀ actif (data.deload.active, comme
  // après acceptation) réduit bien le poids et le nombre de séries proposés au démarrage
  // d'une séance — c'est exactement l'effet que la popup finit par produire.
  it('réduit le poids proposé (charge) en repartant du dernier poids loggé', () => {
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8 }] })],
      sessions: [
        {
          id: 's0',
          date: '2026-08-01',
          workoutTypeId: 'wt1',
          workoutTypeName: 'Push',
          sets: [{ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight: 100, completed: true }],
          startTime: 0,
          endTime: 0,
          duration: 60,
        },
      ],
      deload: {
        active: { type: 'charges', intensity: 'medium', pendingWorkoutTypeIds: ['wt1'], acceptedAt: new Date().toISOString().slice(0, 10) },
      },
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    // 100kg - 12% (charges/medium) = 88, arrondi à 87.5 (palier 2.5kg au-delà de 40kg —
    // voir roundWeightSmart) au lieu des 100kg du dernier poids loggé sans deload.
    expect(screen.getByLabelText('Poids Série 1, Développé couché (kg)')).toHaveValue('87.5');
  });

  it('réduit le nombre de séries proposées (deload de type volume/both)', () => {
    const data = appData({
      workoutTypes: [workoutType({ exercises: [{ id: 'ex1', name: 'Développé couché', sets: 4, reps: 8 }] })],
      deload: {
        active: { type: 'both', intensity: 'medium', pendingWorkoutTypeIds: ['wt1'], acceptedAt: new Date().toISOString().slice(0, 10) },
      },
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    // 4 séries configurées → 2 en deload medium (table de réduction, cf. deload.ts) :
    // seules Série 1 et Série 2 doivent apparaître.
    expect(screen.getByLabelText('Valider Série 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Valider Série 2')).toBeInTheDocument();
    expect(screen.queryByLabelText('Valider Série 3')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Valider Série 4')).not.toBeInTheDocument();
  });
});

describe('WorkoutTab — série marquée "échouée" (5/3/1)', () => {
  it('marquer une série échouée la complète, rend les reps éditables et laisse Valider non-pressé', () => {
    const data = appData({
      workoutTypes: [
        workoutType({
          exercises: [{ id: 'ex1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1 } }],
        }),
      ],
    });
    render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));

    const failButton = screen.getByLabelText('Série 1 échouée — pas fait le nombre de reps prescrit');
    expect(failButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(failButton);

    // Échec : la série est marquée complétée ET échouée. Le bouton Échec passe pressé ;
    // le bouton Check, lui, reste "non-pressé" (son style success n'active pas — voir
    // aria-pressed={completed && !failed}) alors que son aria-label bascule quand même
    // sur "... validée" puisque le libellé ne teste que `completed`, pas `failed` — une
    // petite incohérence a11y entre label et aria-pressed, signalée dans le rapport.
    expect(failButton).toHaveAttribute('aria-pressed', 'true');
    const checkButton = screen.getByLabelText('Série 1 validée');
    expect(checkButton).toHaveAttribute('aria-pressed', 'false');
    // Le champ reps prescrit devient éditable pour noter ce qu'elle a réellement fait.
    expect(screen.getByLabelText('Répétitions réellement faites, série 1, Squat')).toBeInTheDocument();
  });
});
