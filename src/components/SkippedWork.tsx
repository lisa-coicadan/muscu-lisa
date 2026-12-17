import { count, repsDetail, skippedWork } from '@/lib/skipped';
import type { SessionLog } from '@/lib/types';

// Vue personnelle seulement : noms et répétitions prévues. Les amis ne reçoivent que des nombres.
const SkippedWork = ({ session }: { session: Pick<SessionLog, 'plan' | 'sets'> }) => {
  const { exercises, sets } = skippedWork(session);
  if (!exercises.length && !sets.length) return null;
  const Line = ({ name, detail }: { name: string; detail: string }) => (
    <div className="flex justify-between gap-3 px-4 py-2.5 text-sm"><span className="text-foreground">{name}</span><span className="text-right text-muted-foreground">{detail}</span></div>
  );
  return (
    <section aria-label="Non réalisé" className="mb-6">
      <h2 className="mb-2 px-1 text-base font-bold text-foreground">
        {exercises.length ? count(exercises.length, 'exercice non fait', 'exercices non faits') : 'Séries sautées'}
      </h2>
      <div className="glass-card divide-y divide-border/70">
        {exercises.map((e) => <Line key={e.name} name={e.name} detail={repsDetail(e.reps)} />)}
        {sets.map((s) => <Line key={s.exerciseId} name={s.name} detail={`${count(s.reps.length, 'série sautée', 'séries sautées')} : ${repsDetail(s.reps)}`} />)}
      </div>
    </section>
  );
};

export default SkippedWork;
