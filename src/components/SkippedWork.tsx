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
      {[
        { title: count(exercises.length, 'exercice non fait', 'exercices non faits'), lines: exercises.map((e) => ({ key: e.name, name: e.name, detail: repsDetail(e.reps) })) },
        { title: 'Séries sautées', lines: sets.map((s) => ({ key: s.exerciseId, name: s.name, detail: `${count(s.reps.length, 'série', 'séries')} : ${repsDetail(s.reps)}` })) },
      ].filter((g) => g.lines.length).map((g) => (
        <div key={g.title} className="mb-3 last:mb-0">
          <h2 className="mb-2 px-1 text-base font-bold text-foreground">{g.title}</h2>
          <div className="glass-card divide-y divide-border/70">
            {g.lines.map((l) => <Line key={l.key} name={l.name} detail={l.detail} />)}
          </div>
        </div>
      ))}
    </section>
  );
};

export default SkippedWork;
