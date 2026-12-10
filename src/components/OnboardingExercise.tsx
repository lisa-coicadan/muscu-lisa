import ExerciseCard, { METHOD_LABELS, type CardFlag, type MethodKind } from './ExerciseCard';
import { equipmentInDoubt } from '@/lib/equipment';
import {
  draftEquipment, pairExercises, patchExercise, removeExercise, setTechnique, unpairExercise,
  type DraftExercise, type DraftSession,
} from '@/lib/onboardingProgram';

export { METHOD_LABELS };

interface Props {
  session: DraftSession;
  exercise: DraftExercise;
  onChange: (next: DraftSession) => void;
  children?: React.ReactNode;
  bare?: boolean;
  todo?: boolean;
}

/** Premier démarrage : la carte commune branchée sur le brouillon lu dans les notes. */
const ExerciseRow = ({ session, exercise: e, onChange, children, bare, todo }: Props) => {
  const patch = (p: Partial<DraftExercise>) => onChange(patchExercise(session, e.id, p));
  const flag = (f: CardFlag, on: boolean) => {
    if (f === 'unilateral') patch({ unilateral: on || undefined });
    else if (f === 'timed') patch({ timed: on || undefined, reps: 0, maxReps: undefined });
    else patch(setTechnique(e, on ? 'dropset' : 'none'));
  };
  return (
    <ExerciseCard
      context="onboarding"
      bare={bare}
      todo={todo}
      holdEquipment={!!e.alternatives && e.chosen === undefined}
      value={{ name: e.name, sets: e.sets, reps: e.reps, repsRange: e.repsRange, maxReps: e.maxReps, timed: e.timed, dropset: e.dropset, unilateral: e.unilateral, method: e.method, inSuperset: !!e.supersetGroupId, equipment: draftEquipment(e) }}
      partners={session.exercises.filter(x => x.id !== e.id && !x.supersetGroupId && !x.method).map(x => ({ id: x.id, name: x.name }))}
      askEquipment={equipmentInDoubt(e.name)}
      equipmentAnswered={e.equipment !== undefined}
      onName={name => patch({ name, alternatives: undefined, chosen: undefined })}
      onSets={sets => patch({ sets })}
      onReps={reps => patch({ reps, maxReps: undefined, repsRange: undefined })}
      onMaxReps={on => patch({ maxReps: on || undefined, reps: 0, repsRange: undefined })}
      onEquipment={v => patch({ equipment: v ?? null })}
      onFlag={flag}
      onMethod={(m: MethodKind | undefined) => patch(setTechnique(e, m ?? 'none'))}
      onPair={id => onChange(pairExercises(session, e.id, id))}
      onUnpair={() => onChange(unpairExercise(session, e.id))}
      onRemove={() => onChange(removeExercise(session, e.id))}
    >
      {children}
    </ExerciseCard>
  );
};

export default ExerciseRow;
