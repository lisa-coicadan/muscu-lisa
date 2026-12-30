// Le bouton « Partager » d'une séance envoie TOUJOURS l'image, depuis la fin de séance comme
// depuis une séance enregistrée. Le rendu réel de l'image est vérifié par e2e/partage.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import SessionSummary from './SessionSummary';
import SessionDetailView from './SessionDetailView';
import { DEFAULT_APP_DATA, SessionLog, WorkoutType } from '@/lib/types';
import { FREE_SESSION } from '@/lib/freeSession';
import * as appChannel from '@/lib/appChannel';
import * as shareCard from '@/lib/shareCard';
import * as storyDraw from '@/lib/storyDraw';

const types: WorkoutType[] = [{ id: 'wt', name: 'Jambes', color: '10 20% 30%', exercises: [{ id: 'a', name: 'Squat', sets: 1, reps: 10 }] }];
const make = (extra: Partial<SessionLog> = {}): SessionLog => ({
  id: 's2', date: '2026-12-21', workoutTypeId: 'wt', workoutTypeName: 'Jambes', startTime: Date.parse('2026-12-21T10:00:00'), duration: 45,
  notes: 'note privée',
  sets: [{ exerciseId: 'a', exerciseName: 'Squat', setNumber: 1, reps: 10, weight: 55, completed: true }],
  ...extra,
});
const before = make({ id: 's1', date: '2026-12-14', sets: [{ exerciseId: 'a', exerciseName: 'Squat', setNumber: 1, reps: 10, weight: 50, completed: true }] });

const kinds: [string, SessionLog, string][] = [
  ['du programme', make(), '10 20% 30%'],
  ['libre', make({ workoutTypeId: FREE_SESSION.id, workoutTypeName: FREE_SESSION.name }), FREE_SESSION.color],
  ['avec du cardio à la fin', make({ cardio: [{ id: 'k', machine: 'Escaliers', durationMinutes: 25, level: 6 }] }), '10 20% 30%'],
];
const screens: [string, (s: SessionLog) => void][] = [
  ['fin de séance', s => { render(<SessionSummary session={s} previousSessions={[before]} workoutTypes={types} onSave={vi.fn()} onBack={vi.fn()} />); }],
  ['séance enregistrée', s => { render(<SessionDetailView session={s} data={{ ...DEFAULT_APP_DATA, workoutTypes: types, sessions: [before, s] }} onClose={vi.fn()} onUpdate={vi.fn()} />); }],
];
const cases = screens.flatMap(([where, open]) => kinds.map(([kind, s, color]) => ({ where, kind, open, s, color })));

const share = vi.fn();
const canShare = vi.fn();
const download = vi.fn();
const loadFont = vi.fn();
let draw: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  share.mockReset().mockResolvedValue(undefined);
  canShare.mockReset().mockReturnValue(true);
  download.mockReset();
  loadFont.mockReset().mockResolvedValue([]);
  Object.assign(navigator, { share, canShare });
  Object.defineProperty(document, 'fonts', { configurable: true, value: { status: 'loaded', ready: Promise.resolve(), load: loadFont } });
  vi.stubGlobal('Image', class { onload?: () => void; set src(_: string) { queueMicrotask(() => this.onload?.()); } });
  // jsdom ne sait pas dessiner : le dessin est remplacé, tout le reste du chemin est le vrai.
  // L'image néon n'existe que sur Muscu DEV.
  vi.spyOn(appChannel, 'currentChannel').mockReturnValue('dev');
  draw = vi.spyOn(shareCard, 'drawShareCard').mockImplementation(() => {});
  vi.spyOn(storyDraw, 'drawStoryCard').mockImplementation((canvas, card, o) => {
    if (card.kind === 'neon') shareCard.drawShareCard(canvas, card.data, o.theme, o.logo);
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(type => `data:${type};base64,${btoa('image')}`);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { download(this.download); });
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'canShare');
  Reflect.deleteProperty(document, 'fonts');
});

const openAndSettle = async (open: (s: SessionLog) => void, s: SessionLog) => { await act(async () => open(s)); };
/** Ouvre l'écran Partager, puis va sur l'image néon (celle d'avant les autocollants). */
const openShare = async (model = 'Néon') => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Partager/ })); });
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Partager la séance' })).getByRole('button', { name: model }));
};
const press = () => fireEvent.click(screen.getByRole('button', { name: 'Partager ou enregistrer' }));

describe.each(cases)('Partager — $where, séance $kind', ({ open, s, color }) => {
  it('envoie l’image, et rien d’autre, dans la foulée du toucher', async () => {
    await openAndSettle(open, s);
    await openShare();
    press();
    // Sans attente : iOS refuse un partage lancé trop tard après le toucher.
    expect(share).toHaveBeenCalledTimes(1);
    const sent = share.mock.calls[0][0];
    expect(Object.keys(sent)).toEqual(['files']);
    expect(sent.files).toHaveLength(1);
    expect(sent.files[0]).toBeInstanceOf(File);
    expect(sent.files[0].type).toBe('image/png');
    expect(sent.files[0].size).toBeGreaterThan(0);
    expect(sent.files[0].name).toBe(`${s.workoutTypeName}-2026-12-21.png`);
    await act(async () => {});
    expect(download).not.toHaveBeenCalled();
  });

  it('dessine la bonne séance, sans la note', async () => {
    await openAndSettle(open, s);
    await openShare();
    press();
    const [, card, theme] = draw.mock.calls[0] as unknown as Parameters<typeof shareCard.drawShareCard>;
    expect(card).toMatchObject({ title: s.workoutTypeName, tonnage: 550, minutes: 45, sets: 1, reps: 10 });
    expect(card.highlights[0]).toMatchObject({ name: 'Squat', label: '55 kg × 10' });
    expect(card.highlights.slice(1).map(h => h.label)).toEqual(s.cardio ? ['25 min'] : []);
    expect(card.tonnageGainPct).toBe(s.workoutTypeId === 'wt' ? 10 : null);
    expect(JSON.stringify(card)).not.toContain('note privée');
    expect(theme.accent).toBe(color);
    await act(async () => {});
  });
});

describe.each(screens)('Partager — %s, quand l’iPhone refuse ou qu’on annule', (_where, open) => {
  it('télécharge l’image si le partage de fichiers n’existe pas', async () => {
    canShare.mockReturnValue(false);
    await openAndSettle(open, make());
    await openShare();
    await act(async () => press());
    expect(share).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledWith('Jambes-2026-12-21.png');
  });

  it('télécharge l’image si le partage est refusé', async () => {
    share.mockRejectedValue(new DOMException('refusé', 'NotAllowedError'));
    await openAndSettle(open, make());
    await openShare();
    await act(async () => press());
    expect(download).toHaveBeenCalledWith('Jambes-2026-12-21.png');
  });

  it.each([
    ['on referme la fenêtre de partage', 'AbortError'],
    ['on touche deux fois : la fenêtre est déjà ouverte', 'InvalidStateError'],
  ])('ne télécharge rien si %s', async (_cas, name) => {
    share.mockRejectedValue(new DOMException('', name));
    await openAndSettle(open, make());
    await openShare();
    await act(async () => press());
    expect(download).not.toHaveBeenCalled();
  });
});

describe.each(screens)('Partager — %s, les polices', (_where, open) => {
  it('charge celles de l’image dès l’ouverture de l’écran, avant qu’on touche Partager', async () => {
    await openAndSettle(open, make());
    const fonts = loadFont.mock.calls.map(c => c[0]).join(' | ');
    expect(fonts).toMatch(/JetBrains Mono/);
    expect(fonts).toMatch(/Space Grotesk/);
  });
});

it('partage dans la foulée du toucher même si les polices se chargent encore (réseau lent)', async () => {
  Object.defineProperty(document, 'fonts', { configurable: true, value: { status: 'loading', ready: new Promise(() => {}), load: loadFont } });
  await openAndSettle(screens[0][1], make());
  await openShare();
  press();
  expect(share).toHaveBeenCalledTimes(1);
  await act(async () => {});
});

describe('un seul chemin de partage', () => {
  it('aucun autre fichier n’appelle navigator.share', () => {
    const sources = import.meta.glob('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const callers = Object.entries(sources)
      .filter(([path, code]) => !path.includes('.test.') && /navigator\.share\(/.test(code))
      .map(([path]) => path).sort();
    expect(callers).toEqual(['/src/hooks/useSessionShare.ts', '/src/lib/backupFile.ts', '/src/lib/invite.ts']);
  });
});

describe.each(screens)('Écran Partager — %s', (_where, open) => {
  const dialog = () => screen.getByRole('dialog', { name: 'Partager la séance' });

  it('rien ne part tant qu’on n’a pas choisi : on voit d’abord les images', async () => {
    await openAndSettle(open, make());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Partager/ })); });
    expect(share).not.toHaveBeenCalled();
    expect(within(dialog()).getByRole('heading', { name: 'Muscles' })).toBeInTheDocument();
    expect(within(dialog()).getByRole('img', { name: 'Image Muscles' })).toBeInTheDocument();
  });

  it('en production, pas d’image néon, et le partage marche', async () => {
    vi.spyOn(appChannel, 'currentChannel').mockReturnValue('prod');
    await openAndSettle(open, make());
    await openShare('Année');
    expect(within(dialog()).queryByRole('button', { name: 'Néon' })).toBeNull();
    expect(screen.queryByLabelText('Image Néon')).toBeNull();
    await act(async () => press());
    expect(share.mock.calls[0][0].files[0].type).toBe('image/png');
  });

  it('envoie le modèle affiché, en PNG', async () => {
    const sent = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL');
    await openAndSettle(open, make());
    await openShare('Semaine');
    await act(async () => press());
    expect(sent.mock.contexts).toEqual([screen.getByLabelText('Image Semaine')]);
    expect(share.mock.calls[0][0].files[0].type).toBe('image/png');
  });

  it('toucher un point puis Partager pendant que ça glisse encore : la bonne image part', async () => {
    const sent = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL');
    await openAndSettle(open, make());
    await openShare('Semaine');
    const strip = screen.getByTestId('modeles');
    Object.defineProperty(strip, 'clientWidth', { configurable: true, value: 375 });
    strip.scrollLeft = 40; // le glissement vient de commencer
    fireEvent.scroll(strip);
    await act(async () => press());
    expect(sent.mock.contexts).toEqual([screen.getByLabelText('Image Semaine')]);
    // Le doigt reprend la main : c'est de nouveau l'image sous les yeux.
    fireEvent.touchStart(strip);
    strip.scrollLeft = 0;
    fireEvent.scroll(strip);
    expect(within(dialog()).getByRole('heading', { name: 'Muscles' })).toBeInTheDocument();
  });

  it('copie le PNG affiché, et le dit', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('ClipboardItem', class { constructor(public items: Record<string, Blob>) {} });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write } });
    await openAndSettle(open, make());
    await openShare('Chiffres');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copier' })); });
    expect(write.mock.calls[0][0][0].items['image/png'].type).toBe('image/png');
    expect(screen.getByRole('button', { name: /^Copié/ })).toBeInTheDocument();
    write.mockRejectedValue(new Error('refusé'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Copié/ })); });
    expect(screen.getByRole('button', { name: /^Copie refusée/ })).toBeInTheDocument();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('se ferme et rend la séance', async () => {
    await openAndSettle(open, make());
    await openShare();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog', { name: 'Partager la séance' })).toBeNull();
  });
});
