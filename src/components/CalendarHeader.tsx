type CalendarView = 'month' | 'year';

const VIEWS: { id: CalendarView; label: string }[] = [
  { id: 'month', label: 'Mois' },
  { id: 'year', label: 'Année' },
];

/** Titre du Calendrier et passage Mois / Année : au même endroit dans les deux vues. */
const CalendarHeader = ({ view, onChange }: { view: CalendarView; onChange: (view: CalendarView) => void }) => (
  <div className="mb-3 flex items-center justify-between">
    <h1 className="text-2xl font-bold text-foreground">Calendrier</h1>
    <div role="group" aria-label="Vue du calendrier" className="flex rounded-full bg-card">
      {VIEWS.map(v => (
        <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => onChange(v.id)}
          className={`h-11 rounded-full border-[3px] border-transparent bg-clip-padding px-3.5 text-sm font-semibold ${view === v.id ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}>
          {v.label}
        </button>
      ))}
    </div>
  </div>
);

export default CalendarHeader;
