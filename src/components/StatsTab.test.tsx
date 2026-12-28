import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import StatsTab from './StatsTab';
import { generateDemoData } from '@/lib/demoData';
import { DEFAULT_APP_DATA } from '@/lib/types';

beforeAll(() => {
  Element.prototype.scrollTo ??= () => {};
  window.scrollTo = () => {};
});

const demoStats = (mode?: 'simple') => {
  const demo = generateDemoData();
  const data = { ...demo, sessions: demo.sessions.slice(-12), experienceMode: mode };
  return render(<StatsTab data={data} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
};
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  // Les données de démo suivent la date du jour : on la fige.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-10T12:00:00'));
});
afterEach(() => vi.useRealTimers());

const tabs = () => screen.getAllByRole('tab').map(t => t.textContent);
const pick = (label: string, group = 'Période') => fireEvent.click(within(screen.getByRole('group', { name: group })).getByRole('button', { name: label }));
const picked = () => within(screen.getByRole('group', { name: 'Période' })).getByRole('button', { pressed: true }).textContent;
const openTab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));

describe('Stats — résumé et onglets', () => {
  it('mode Complet : quatre onglets, Force ouvert, résumé et records visibles', () => {
    demoStats();
    expect(tabs()).toEqual(['Force', 'Volume', 'Cardio', 'Régularité']);
    // Dans l'onglet Force seulement, plus dans le résumé.
    expect(screen.getAllByText('Évolution moyenne')).toHaveLength(1);
    const glance = screen.getByRole('region', { name: "En un coup d'œil" });
    expect(glance).not.toHaveTextContent('Évolution moyenne');
    expect(glance).toHaveTextContent(/Muscu.*Cardio.*Semaines d'affilée.*meilleure série/);
    expect(screen.getByText('Records Force')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Période' })).not.toBeInTheDocument();
    // Plus de boutons sur la ligne : la toucher ouvre la fiche, où l'on ajoute un vrai 1RM.
    expect(screen.queryByRole('button', { name: /Ajouter un vrai 1RM pour|^Historique$/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Squat pas encore de série/ }));
    expect(screen.getByRole('button', { name: 'Ajouter un vrai 1RM' })).toBeInTheDocument();
  });

  it('sur 7 jours, les chiffres restent, sans menu ni message à la place des graphiques ; les répétitions sont dans Régularité', () => {
    demoStats();
    openTab('Volume');
    expect(screen.queryByText('Répétitions faites / prévues')).not.toBeInTheDocument();
    expect(screen.queryByText(/Exercices réalisés|Répétitions prévues/)).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Records plus anciens' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Voir plus/ }));
    expect(screen.getByRole('list', { name: 'Records plus anciens' })).toBeInTheDocument();
    pick('1 sem');
    // Demandé par Lisa : au moins 10 séances par type, même sur 1 semaine.
    expect(screen.getByText('Évolution par séance')).toBeInTheDocument();
    expect(screen.queryByText(/Les graphiques s'affichent/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Nouveaux records/ })).toBeInTheDocument();
    openTab('Régularité');
    // Régularité n'a pas de vue sur une semaine : elle reste sur 1 mois.
    expect(screen.getByText(/^Répartition du programme/, { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Répétitions faites / prévues')).toBeInTheDocument();
  });

  it('« Nouveaux records » mène au mur dans Volume', () => {
    demoStats();
    openTab('Volume');
    fireEvent.click(screen.getByRole('button', { name: /^Nouveaux records/ }));
    expect(screen.getByRole('tab', { name: 'Volume' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Records')).toBeInTheDocument();
    expect(screen.queryByText('Records Force')).not.toBeInTheDocument();
  });

  it('« Évolution moyenne » ouvre le détail par exercice, que la croix referme', () => {
    demoStats();
    fireEvent.click(screen.getByRole('button', { name: /Évolution moyenne/ }));
    const dialog = screen.getByRole('dialog', { name: 'Évolution moyenne des 30 derniers jours' });
    const rows = [...dialog.querySelectorAll('li button > span.font-bold')];
    expect(rows.length).toBeGreaterThan(0);
    rows.forEach(el => {
      const text = el.textContent!;
      expect(el.className).toContain(text.startsWith('+') ? 'text-success' : text.startsWith('-') ? 'text-destructive' : 'text-muted-foreground');
    });
    // De combien à combien, et à quelles dates.
    expect(dialog.querySelector('li')!.textContent).toMatch(/kg \((il y a \d+ jours?|aujourd'hui)\)→ .*kg \((il y a \d+ jours?|aujourd'hui)\)/);
    // La flèche commence la 2e ligne ; la charge récente est en vert si meilleure, en rouge sinon.
    dialog.querySelectorAll('li button').forEach(row => {
      const line = row.querySelector('.block.whitespace-nowrap')!;
      expect(line.textContent!.startsWith('→ ')).toBe(true);
      const kg = row.querySelector('span.font-bold')!.textContent!;
      expect(line.querySelector('span')!.className).toContain(kg.startsWith('+') ? 'text-success' : kg.startsWith('-') ? 'text-destructive' : 'text-foreground');
    });
    // La croix ne reçoit pas la sélection à l'ouverture (pas de contour bleu).
    expect(screen.getByRole('button', { name: 'Close' })).not.toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('toucher un exercice de l\'évolution ouvre sa fiche', () => {
    demoStats();
    fireEvent.click(screen.getByRole('button', { name: /Évolution moyenne/ }));
    fireEvent.click(screen.getByRole('dialog').querySelector('li button')!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Force' })).not.toBeInTheDocument();
  }, 20000);

  it('un nouveau record : poids en blanc, gain en vert', () => {
    demoStats();
    openTab('Volume');
    const row = screen.getByRole('list', { name: 'Nouveaux records' }).querySelector('button')!;
    expect(screen.getByText('1RM estimé · battus sur 1 mois')).toBeInTheDocument();
    const [weight, delta] = [...row.querySelectorAll('.text-right > span')];
    expect(weight.className).toContain('text-foreground');
    expect(delta.textContent).toMatch(/^\+[\d,]+ kg$/);
    expect(delta.className).toContain('text-success');
  });

  it('mode Simple : trois onglets, sans Force', () => {
    demoStats('simple');
    expect(tabs()).toEqual(['Volume', 'Cardio', 'Régularité']);
    expect(screen.queryByText('Évolution moyenne')).not.toBeInTheDocument();
    // Le résumé a les mêmes trois cases qu'en mode Complet.
    expect(screen.getByRole('region', { name: "En un coup d'œil" })).toHaveTextContent(/Muscu.*Cardio.*Semaines d'affilée.*meilleure série/);
    expect(screen.queryByText('Records Force')).not.toBeInTheDocument();
  });

  it('la période vaut 1 mois par défaut et suit d\'un onglet à l\'autre ; Cardio n\'en a qu\'une', () => {
    demoStats();
    openTab('Volume');
    expect(picked()).toBe('1 mois');
    pick('Tout');
    // « Tout » : pas de période d'avant ; la case mène à la liste de tous les records.
    expect(screen.getByRole('button', { name: /^Nouveaux records/ })).toHaveTextContent('voir tout');
    expect(screen.getByRole('list', { name: 'Tous les records' })).toBeInTheDocument();
    openTab('Régularité');
    expect(picked()).toBe('Tout');
    expect(screen.queryByText('Série en cours')).not.toBeInTheDocument();
    openTab('Cardio');
    expect(screen.getAllByRole('group')).toHaveLength(1);
    expect(picked()).toBe('1 mois');
    expect(screen.queryByRole('combobox', { name: /Période/ })).not.toBeInTheDocument();
  });

  it('« Tout » tient dans l\'écran : aucun graphique ne défile', () => {
    const { container } = demoStats();
    for (const tab of ['Volume', 'Cardio']) {
      openTab(tab);
      pick('Tout');
      expect(container.querySelector('[role="tabpanel"] .overflow-x-auto')).toBeNull();
    }
  }, 20000);

  it('le point choisi grossit sur place : centré sans décalage, sans animation d\'apparition', () => {
    const { container } = demoStats();
    const dot = container.querySelector('.stats-pulse')!;
    expect(dot.className).not.toMatch(/translate/);
    expect(dot.parentElement!.className).toContain('justify-center');
    expect(container.querySelector('.stats-draw, .stats-grow')).toBeNull();
  });

  it('Force : ordonnées en chiffres ronds et lignes pointillées', () => {
    const { container } = demoStats();
    const ticks = [...screen.getByTestId('ordonnees').children].map(c => Number(c.textContent));
    expect(ticks.length).toBeGreaterThan(1);
    expect(new Set(ticks.slice(1).map((t, i) => t - ticks[i])).size).toBe(1);
    expect(container.querySelectorAll('line[stroke-dasharray]')).toHaveLength(ticks.length);
  });

  it('séries prévues / réalisées : par semaine au-delà d\'un mois ; Régularité sans « 1 sem »', () => {
    demoStats();
    openTab('Volume');
    pick('1 sem');
    openTab('Régularité');
    expect(picked()).toBe('1 mois');
    expect(screen.queryByRole('button', { name: '1 sem' })).not.toBeInTheDocument();
    expect(screen.queryByText('Séance non réalisée depuis')).not.toBeInTheDocument();
    expect(screen.getByText('Séries prévues / réalisées')).toBeInTheDocument();
    pick('3 mois');
    expect(screen.queryByRole('button', { name: /^Séance du .*séries faites/ })).not.toBeInTheDocument();
  });

  it('séries : le choix et la moyenne côte à côte, « fait » en vert ; records anciens grisés avec leur gain', () => {
    demoStats();
    openTab('Régularité');
    const average = screen.getByText('par séance').parentElement!;
    expect(average).toHaveTextContent('Moyenne');
    expect(average.querySelector('.text-success')).not.toBeNull();
    expect(screen.getByText('séries faites / prévues').parentElement!.parentElement!.querySelector('.text-success')).not.toBeNull();
    openTab('Volume');
    fireEvent.click(screen.getByRole('button', { name: /^Voir plus/ }));
    const older = screen.getByRole('list', { name: 'Records plus anciens' });
    expect(older.className).toContain('opacity-60');
    expect(older.querySelector('button')).toHaveTextContent(/avant .*\+[\d,]+ kg/);
  });

  it('Allure : ordonnées en minutes, points placés à leur vraie date', () => {
    const run = (id: string, date: string) => ({ id, date, activityType: 'Course à pied' as const, durationMinutes: 30, distanceKm: id === '2' ? 5.5 : 5 });
    const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    render(<StatsTab data={{ ...DEFAULT_APP_DATA, cardioSessions: [run('1', day(20)), run('2', day(18)), run('3', day(0))] }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    openTab('Cardio');
    expect(screen.getByTestId('ordonnees').textContent).toMatch(/\d:\d\d/);
    const lefts = screen.getAllByRole('button', { name: /\/km$/ }).map(b => parseFloat(b.style.left));
    expect(lefts[2] - lefts[1]).toBeGreaterThan((lefts[1] - lefts[0]) * 5);
  });

  it('Allure : courbe à l\'envers, l\'allure la plus rapide (chiffre le plus bas) est en haut', () => {
    const run = (id: string, date: string) => ({ id, date, activityType: 'Course à pied' as const, durationMinutes: 30, distanceKm: id === '2' ? 6 : 5 });
    const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    render(<StatsTab data={{ ...DEFAULT_APP_DATA, cardioSessions: [run('1', day(20)), run('2', day(18)), run('3', day(0))] }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    openTab('Cardio');
    const tops = [...screen.getByTestId('ordonnees').children].map(c => parseFloat((c as HTMLElement).style.top));
    expect(tops[0]).toBeLessThan(tops[tops.length - 1]);
  });

  it('Distance : « sur 3 sorties » quand toutes ont leur distance', () => {
    const run = (id: string, date: string) => ({ id, date, activityType: 'Course à pied' as const, durationMinutes: 30, distanceKm: 5 });
    const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    render(<StatsTab data={{ ...DEFAULT_APP_DATA, cardioSessions: [run('1', day(3)), run('2', day(2)), run('3', day(0))] }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    openTab('Cardio');
    expect(screen.getAllByText('sur 3 sorties')).toHaveLength(2); // Durée et Distance
    expect(screen.queryByText(/sur 3 \/ 3/)).not.toBeInTheDocument();
  });

  it('Tonnage total : le détail liste les séances de la période et de celle d\'avant, sauf sur « Tout »', () => {
    demoStats();
    openTab('Volume');
    fireEvent.click(screen.getByRole('button', { name: /^Tonnage total/ }));
    const current = screen.getByRole('region', { name: 'Sur les 30 derniers jours' });
    expect(screen.getByRole('region', { name: 'Le mois d\'avant' })).toBeInTheDocument();
    // Replié d'office, sans dates.
    expect(current.querySelector('ul')).not.toBeVisible();
    fireEvent.click(current.querySelector('button')!);
    expect(current.querySelector('ul')).toBeVisible();
    expect(current.textContent).not.toMatch(/déc\.|nov\./);
    fireEvent.click(screen.getByRole('button', { name: /close|fermer/i }));
    pick('Tout');
    expect(screen.queryByRole('button', { name: /^Tonnage total/ })).not.toBeInTheDocument();
  }, 20000);

  it('une étoile jaune à chaque record battu ; « Record » en vert seulement sur le dernier', () => {
    const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    const session = (id: string, date: string, weight: number) => ({
      id, date, workoutTypeId: 'a', workoutTypeName: 'A', startTime: 0,
      sets: [{ exerciseId: 'e', exerciseName: 'Squat', setNumber: 1, reps: 2, weight, completed: true }],
    });
    render(<StatsTab data={{ ...DEFAULT_APP_DATA, forceExercises: ['Squat'], sessions: [session('1', day(20), 60), session('2', day(10), 75), session('3', day(5), 70), session('4', day(1), 80)] }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    const stars = screen.getAllByTestId('etoile');
    expect(stars).toHaveLength(2);
    expect(stars[0].className).toContain('text-warning');
    // Le dernier point est choisi d'office : c'est le dernier record.
    expect(screen.getByText('★ Record').previousElementSibling!.className).toContain('text-success');
    fireEvent.click(screen.getAllByRole('button', { name: /, record$/ })[0]);
    expect(screen.queryByText('★ Record')).not.toBeInTheDocument();
    expect(screen.queryByText('◆ Vrai 1RM testé')).not.toBeInTheDocument();
  });

  it('record égalé : la date la plus récente dans « Records Force », et « ★ Record » sur la dernière fois', () => {
    const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    const session = (id: string, offset: number, weight: number) => ({
      id, date: day(offset), workoutTypeId: 'a', workoutTypeName: 'A', startTime: 0,
      sets: [{ exerciseId: 'e', exerciseName: 'Squat', setNumber: 1, reps: 2, weight, completed: true }],
    });
    render(<StatsTab data={{ ...DEFAULT_APP_DATA, forceExercises: ['Squat'], sessions: [session('1', 200, 60), session('2', 150, 80), session('3', 60, 70), session('4', 1, 80)] }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    expect(screen.getByText(/· il y a 1 j$/)).toBeInTheDocument();
    expect(screen.getByText('★ Record')).toBeInTheDocument();
    expect(screen.getAllByTestId('etoile')).toHaveLength(2);
  });

  it('Évolution par séance : la courbe ouverte garde la même échelle de temps pour toutes les séances', () => {
    const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    const session = (id: string, offset: number, name: string) => ({
      id, date: day(offset), workoutTypeId: name, workoutTypeName: name, programId: 'p', startTime: 0,
      sets: [{ exerciseId: 'e', exerciseName: 'Squat', setNumber: 1, reps: 10, weight: 100, completed: true }],
    });
    render(<StatsTab data={{ ...DEFAULT_APP_DATA, sessions: [
      session('1', 100, 'Push'), session('2', 50, 'Push'), session('3', 1, 'Push'), session('4', 60, 'Pull'), session('5', 50, 'Pull'), session('6', 2, 'Pull'),
    ] }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    openTab('Volume');
    pick('1 mois');
    // Deux séances faites le même jour sont au même endroit, quelle que soit la ligne ouverte.
    const first = () => parseFloat(screen.getAllByRole('button', { name: / : .* kg/ })[0].style.left);
    fireEvent.click(screen.getByRole('button', { name: /^Push/ }));
    expect(first()).toBeCloseTo(50, 5);
    fireEvent.click(screen.getByRole('button', { name: /^Pull/ }));
    expect(first()).toBeCloseTo(50, 5);
  }, 20000);

  it('Évolution par séance : une ligne par type, la grande courbe s\'ouvre au toucher, sans deload, avec le trait de nouveau programme', () => {
    const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    const session = (id: string, offset: number, name: string, programId: string, weight: number, extra = {}) => ({
      id, date: day(offset), workoutTypeId: id, workoutTypeName: name, programId, startTime: 0,
      sets: [{ exerciseId: 'e', exerciseName: 'Squat', setNumber: 1, reps: 10, weight, completed: true }], ...extra,
    });
    render(<StatsTab data={{ ...DEFAULT_APP_DATA, sessions: [
      session('1', 25, 'Séance push 1', 'p1', 100), session('2', 12, 'Push force', 'p2', 100), session('d', 8, 'Push force', 'p2', 50, { isDeload: true }),
      session('3', 2, 'Push force', 'p2', 110, { feeling: 1 }), session('4', 5, 'Abdos', 'p2', 20),
    ] }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    openTab('Volume');
    pick('1 mois');
    const push = screen.getByRole('button', { name: /^Push force/ });
    const abs = screen.getByRole('button', { name: /^Abdos/ });
    expect(push).toHaveTextContent('+10');
    // Tout est fermé au départ, la séance la plus récente en premier.
    expect(push).toHaveAttribute('aria-expanded', 'false');
    expect(push.compareDocumentPosition(abs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(push);
    expect(push).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('repere')).toBeInTheDocument();
    expect(abs).toHaveTextContent('1 séance');
    // La première n'a rien à quoi se comparer.
    expect(screen.getAllByRole('button', { name: / : .* kg/ })).toHaveLength(2);
    expect(screen.getByRole('button', { name: /\+10.*À plat$/ })).toBeInTheDocument();
    expect(screen.getAllByTestId('nouveau-programme')).toHaveLength(1);
    expect(screen.getByText(/^10.*de plus que d'habitude$/)).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^Squat/ })).toHaveTextContent(/^Squat1.000 kg1.100 kg$/);
    expect(screen.getByRole('columnheader', { name: 'Moy. 2 dernières' })).toBeInTheDocument();
    fireEvent.click(abs);
    expect(push).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(/Refais les mêmes exercices/)).toBeInTheDocument();
    fireEvent.click(abs);
    expect(screen.queryAllByRole('button', { name: / : .* kg/ })).toHaveLength(0);
  }, 20000);

  it('touche un point de tonnage puis « Voir » ouvre la séance', () => {
    demoStats();
    openTab('Volume');
    pick('Tout');
    // Tout est fermé au départ : on ouvre la première ligne.
    fireEvent.click(document.querySelector('li > button[aria-expanded="false"]')!);
    fireEvent.click(screen.getAllByRole('button', { name: / : .* kg/ })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Voir ›' })[0]);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  }, 20000);

  it('chaque barre cardio porte sa valeur au-dessus', () => {
    demoStats();
    openTab('Cardio');
    pick('1 mois');
    const bars = screen.getAllByRole('button', { pressed: false }).concat(screen.getAllByRole('button', { pressed: true }))
      .filter(b => b.querySelector('.rounded-t-md'));
    expect(bars.length).toBeGreaterThan(0);
    bars.forEach(b => expect(b.querySelector('.tabular-nums')?.textContent).toMatch(/\d/));
  }, 20000);

  it('cardio : la moyenne est affichée à côté du chiffre choisi, sous chaque graphique', () => {
    demoStats();
    openTab('Cardio');
    pick('Tout');
    const means = screen.getAllByText('Moyenne');
    expect(means).toHaveLength(2);
    // Sous l'allure, le repère est celui des sorties d'avant (choix de Lisa, 28/12/2026).
    expect(screen.getByText(/^\d sorties précédentes$/).parentElement!.textContent).toMatch(/^Allure moyenne\d/);
    expect(screen.getByText(/^\d sorties précédentes$/).parentElement!.className).toContain('text-right');
    // La moyenne est à droite et suit la période choisie.
    means.forEach(m => {
      expect(m.parentElement!.textContent).toMatch(/\d.*depuis le début/);
      expect(m.parentElement!.className).toContain('text-right');
      expect(m.parentElement!.previousElementSibling).not.toBeNull();
    });
    pick('3 mois');
    screen.getAllByText('Moyenne').forEach(m => expect(m.parentElement!.textContent).toContain('sur 3 mois'));
  }, 20000);

  it('dit qu\'il n\'y a pas de données au lieu d\'afficher zéro', () => {
    render(<StatsTab data={DEFAULT_APP_DATA} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    openTab('Régularité');
    expect(screen.getAllByText(/pas encore de données comparables/i).length).toBeGreaterThanOrEqual(2);
    openTab('Cardio');
    expect(screen.getByText('non renseignée')).toBeInTheDocument();
    expect(screen.getByText('non comparable')).toBeInTheDocument();
  });

  it('Régularité : un camembert chiffré, sans grille de jours ni temps d\'entraînement', () => {
    demoStats();
    openTab('Régularité');
    pick('Tout');
    const pie = screen.getByRole('img', { name: /: \d+/ });
    // Pointillés entre les parts seulement, pas de contour.
    expect(pie.querySelectorAll('[stroke-dasharray] path').length).toBeGreaterThan(1);
    expect(pie.querySelector('[stroke-dasharray] circle')).toBeNull();
    expect(screen.queryByRole('img', { name: /jour actif/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Temps d'entraînement/)).not.toBeInTheDocument();
  });

  it('le résumé montre les objectifs de la semaine, muscu et cardio', () => {
    render(<StatsTab data={{ ...DEFAULT_APP_DATA, weeklyGoal: 4, cardioWeeklyGoal: 2 }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    const glance = screen.getByRole('region', { name: "En un coup d'œil" });
    expect(glance).toHaveTextContent('Muscu0/4cette semaine');
    expect(glance).toHaveTextContent('Cardio0/2cette semaine');
    expect(screen.getByText("Semaines d'affilée")).toBeInTheDocument();
  });

  it('Force : la période du graphique se choisit, « Tout » montre tous les points', () => {
    demoStats();
    const points = () => screen.getAllByRole('button', { name: /1RM estimé|vrai 1RM testé/ }).length;
    const all = points();
    fireEvent.click(screen.getByRole('button', { name: '1 mois' }));
    expect(screen.getByRole('button', { name: '1 mois' })).toHaveAttribute('aria-pressed', 'true');
    expect(points()).toBeLessThan(all);
    fireEvent.click(screen.getByRole('button', { name: 'Tout' }));
    expect(points()).toBe(all);
  }, 20000);

  it('retour d\'une fiche : la page revient au même endroit, telle qu\'on l\'avait laissée', () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    demoStats();
    fireEvent.click(screen.getByRole('button', { name: /Exos en force/ }));
    Object.defineProperty(window, 'scrollY', { value: 640, configurable: true });
    fireEvent.click(screen.getByRole('button', { name: /^Squat.*›$/ }));
    expect(screen.getByRole('heading', { name: 'Statistiques', hidden: true }).closest('[hidden]')).not.toBeNull();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    fireEvent.click(screen.getByRole('button', { name: 'Retour' }));
    expect(scroll).toHaveBeenLastCalledWith(0, 640);
    // La liste qu'on avait dépliée l'est toujours.
    expect(screen.getByRole('button', { name: /Exos en force/ })).toHaveAttribute('aria-expanded', 'true');
    scroll.mockRestore();
  }, 20000);
});

describe('Stats — niveau depuis « Exos en force »', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterEach(() => vi.unstubAllGlobals());

  it('un clic sur le niveau ouvre la fiche sur l\'Historique, carte Niveau animée', () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    demoStats();
    fireEvent.click(screen.getByRole('button', { name: /Exos en force/ }));
    expect(screen.getByRole('button', { name: /^Squat.*›$/ }).closest('ul')?.className).toContain('animate-panel-in');
    fireEvent.click(screen.getByRole('button', { name: /^Squat.*›$/ }));
    expect(screen.getByRole('tab', { name: /Historique/ })).toHaveAttribute('aria-selected', 'true');
  }, 20000);
});

describe('Stats — du record à l\'historique', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterEach(() => vi.unstubAllGlobals());

  it('un record « Haltères · unilatéral » ouvre bien son historique', () => {
    const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    const session = (id: string, date: string, weight: number) => ({
      id, date, workoutTypeId: 'a', workoutTypeName: 'Upper', startTime: 0,
      sets: [{ exerciseId: 'e', exerciseName: 'Élévations latérales', equipment: 'halteres' as const, unilateral: true, setNumber: 1, reps: 8, weight, completed: true }],
    });
    render(<StatsTab data={{ ...DEFAULT_APP_DATA, sessions: [session('1', day(45), 5), session('2', day(2), 7)] }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    openTab('Volume');
    fireEvent.click(screen.getByRole('list', { name: 'Nouveaux records' }).querySelector('button')!);
    expect(screen.queryByText("Pas encore d'historique")).not.toBeInTheDocument();
    expect(screen.queryByText('Pas encore d’historique')).not.toBeInTheDocument();
  });
});

describe('Stats — le vrai 1RM se lit comme le reste de l\'app', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
  afterEach(() => vi.unstubAllGlobals());

  const vrai = (exerciseName: string, weight: number) => ({ id: exerciseName, date: '2026-09-01', exerciseName, weight });

  it('compte à partir du poids du corps pour tractions, dips et muscle up', () => {
    render(<StatsTab
      data={{
        ...DEFAULT_APP_DATA,
        // Pesée ultérieure plus lourde : c'est celle du jour du test qui compte.
        bodyWeightLogs: [{ date: '2026-08-01', weight: 61.5 }, { date: '2026-10-01', weight: 70 }],
        forceExercises: ['Squat', 'Tractions lestées', 'Muscle up'],
        trueOneRepMaxes: [vrai('Squat', 87.5), vrai('Tractions lestées', 72.7), vrai('Muscle up', 51.5)],
      }}
      onUpdateSession={vi.fn()}
      onUpdateData={vi.fn()}
    />);
    expect(screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Vrai 1RM : 87,5 kg')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Vrai 1RM : pdc +11,2 kg')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Vrai 1RM : pdc -10 kg')).toBeInTheDocument();
    // La charge est en blanc ; le libellé reste gris.
    expect(screen.getByText('87,5 kg', { selector: 'strong' }).className).toContain('text-foreground');
  });
});

describe('Stats — onglet Force sans exercice choisi', () => {
  const noForce = (onUpdateData = vi.fn()) => {
    const demo = generateDemoData();
    render(<StatsTab data={{ ...demo, sessions: demo.sessions.slice(-12), forceExercises: [] }} onUpdateSession={vi.fn()} onUpdateData={onUpdateData} />);
    return onUpdateData;
  };
  const popup = () => screen.queryByRole('region', { name: 'Choisir les exercices en Force' });

  it('une pop-up sans croix demande les exercices, comme dans Réglages ; les autres onglets restent ouverts', () => {
    noForce();
    const box = popup()!;
    expect(within(box).getByText('Les records à suivre')).toBeInTheDocument();
    expect(within(box).getAllByRole('checkbox').length).toBeGreaterThanOrEqual(6);
    expect(within(box).queryByRole('button', { name: /Close|Fermer|Annuler/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Records Force')).not.toBeInTheDocument();
    // Rien de coché : « Terminé » ne fait rien.
    expect(within(box).getByRole('button', { name: 'Terminé' })).toBeDisabled();
    openTab('Volume');
    expect(popup()).not.toBeInTheDocument();
    openTab('Force');
    expect(popup()).toBeInTheDocument();
  });

  it('« Terminé » enregistre les exercices cochés, « Autre » compris', () => {
    const onUpdateData = noForce();
    const box = popup()!;
    fireEvent.click(within(box).getByRole('checkbox', { name: /^Squat/ }));
    fireEvent.click(within(box).getByRole('button', { name: /Autre/ }));
    fireEvent.change(screen.getByPlaceholderText('ex. Presse à cuisses'), { target: { value: 'Presse à cuisses' } });
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    expect(within(box).getByRole('checkbox', { name: /Presse à cuisses/ })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(within(box).getByRole('button', { name: 'Terminé' }));
    expect(onUpdateData).toHaveBeenCalledWith({ forceExercises: ['Squat', 'Presse à cuisses'] });
  });

  it('mode Simple : jamais de pop-up, même sans exercice choisi', () => {
    const demo = generateDemoData();
    render(<StatsTab data={{ ...demo, sessions: demo.sessions.slice(-12), forceExercises: [], experienceMode: 'simple' }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
    expect(tabs()).toEqual(['Volume', 'Cardio', 'Régularité']);
    expect(popup()).not.toBeInTheDocument();
    expect(screen.queryByText('Les records à suivre')).not.toBeInTheDocument();
  });

  it('avec au moins un exercice choisi, pas de pop-up', () => {
    demoStats();
    expect(popup()).not.toBeInTheDocument();
  });
});
