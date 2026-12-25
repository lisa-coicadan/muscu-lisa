import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APP_DATA, type AppData } from '@/lib/types';
import { createAutoPublish, EDIT_DELAY_MS, OUTDATED_DELAY_MS, PUBLISH_RETRY_MS } from './autoPublish';

const s = (id: string, more = {}) => ({ id, date: '2026-12-21', sets: [], workoutTypeId: 'w', workoutTypeName: 'Dos', ...more }) as unknown as AppData['sessions'][number];
const app = (...sessions: AppData['sessions']): AppData => ({ ...DEFAULT_APP_DATA, sessions, cardioSessions: [] });

function setup(over: { publish?: () => Promise<void>; signedIn?: boolean; account?: boolean; pending?: string[] } = {}) {
  let pending: string[] | null = over.pending ?? null;
  const publish = vi.fn(over.publish ?? (async () => {}));
  const c = createAutoPublish({
    getService: () => (over.account === false ? null : { signedIn: async () => over.signedIn ?? true, publish }),
    readPending: () => pending, writePending: (r) => { pending = r; },
  });
  return { c, publish, pending: () => pending };
}
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

describe('publication dès que la séance est validée', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const base = app(s('1'));

  it('ouvrir l’app ne publie rien ; une séance validée part tout de suite', async () => {
    const { c, publish, pending } = setup();
    c.notify(base); await tick(10_000);
    expect(publish).not.toHaveBeenCalled();
    const next = app(...base.sessions, s('2'));
    c.notify(next); await tick();
    expect(publish).toHaveBeenCalledExactlyOnceWith(next, []);
    expect(pending()).toBeNull();
  });

  it('profil envoyé par une ancienne version : renvoyé une seule fois, dès l’ouverture', async () => {
    let sent = false;
    const publish = vi.fn(async () => {});
    const open = (data: AppData, account = true) => {
      const c = createAutoPublish({ getService: () => (account ? { signedIn: async () => true, publish } : null), readPending: () => null, writePending: () => {}, outdated: () => !sent, markSent: () => { sent = true; } });
      c.notify(data); return c;
    };
    // Sans compte, ou téléphone encore vide : rien ne part, et ce n'est pas considéré comme fait.
    open(base, false); open(app()); await tick(OUTDATED_DELAY_MS);
    expect(publish).not.toHaveBeenCalled();
    expect(sent).toBe(false);
    open(base); await tick(OUTDATED_DELAY_MS);
    expect(publish).toHaveBeenCalledExactlyOnceWith(base, []);
    open(base); await tick(OUTDATED_DELAY_MS);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('un changement qui ne touche aucune séance ne publie rien', async () => {
    const { c, publish } = setup();
    c.notify(base); c.notify({ ...base, weeklyGoal: 5 }); await tick(10_000);
    expect(publish).not.toHaveBeenCalled();
  });

  it('une correction attend la fin de la saisie ; une suppression ne retire que cette séance', async () => {
    const { c, publish } = setup();
    c.notify(base);
    c.notify(app(s('1', { friendCaption: 'a' }))); await tick(500);
    c.notify(app(s('1', { friendCaption: 'ab' }))); await tick(EDIT_DELAY_MS);
    expect(publish).toHaveBeenCalledTimes(1);
    c.remove('1'); c.notify(app()); await tick(EDIT_DELAY_MS);
    expect(publish).toHaveBeenLastCalledWith(app(), ['1']);
  });

  it('app réinitialisée ou sauvegarde importée : rien n’est retiré chez mes amis', async () => {
    const { c, publish } = setup();
    c.notify(app(s('1'), s('2'))); c.notify(app()); await tick(EDIT_DELAY_MS);
    expect(publish).toHaveBeenLastCalledWith(app(), []);
  });

  it('supprimée sans réseau puis app fermée : retirée à la prochaine ouverture', async () => {
    const off = setup({ publish: async () => { throw new Error('hors ligne'); } });
    off.c.notify(base); off.c.remove('1'); off.c.notify(app()); await tick(EDIT_DELAY_MS);
    off.c.stop();
    expect(off.pending()).toEqual(['1']);
    const next = setup({ pending: off.pending()! });
    next.c.notify(app()); await tick();
    expect(next.publish).toHaveBeenCalledWith(app(), ['1']);
    expect(next.pending()).toBeNull();
  });

  it('corrigée pendant l’envoi : reste en attente tant que la correction n’est pas partie', async () => {
    let finish = () => {};
    const { c, publish, pending } = setup({ publish: () => new Promise<void>((r) => { finish = r; }) });
    c.notify(base); c.notify(app(s('1'), s('2'))); await tick();
    c.notify(app(s('1'), s('2', { friendCaption: 'x' }))); await tick(200);
    finish(); await tick();
    expect(pending()).not.toBeNull();
    await tick(EDIT_DELAY_MS); finish(); await tick();
    expect(publish).toHaveBeenCalledTimes(2);
    expect(pending()).toBeNull();
  });

  it('réseau coupé : réessaie tout seul, sans attendre dès que le réseau revient', async () => {
    let fail = true;
    const { c, publish, pending } = setup({ publish: async () => { if (fail) throw new Error('hors ligne'); } });
    c.notify(base); c.notify(app(...base.sessions, s('2'))); await tick();
    expect(pending()).toEqual([]);
    await tick(PUBLISH_RETRY_MS[0]);
    expect(publish).toHaveBeenCalledTimes(2);
    fail = false;
    c.retryNow(); await tick();
    expect(publish).toHaveBeenCalledTimes(3);
    expect(pending()).toBeNull();
    await tick(120_000);
    expect(publish).toHaveBeenCalledTimes(3);
  });

  it('app fermée avant l’envoi : la séance part à la prochaine ouverture', async () => {
    const { c, publish } = setup({ pending: [] });
    c.notify(base); await tick();
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('une séance validée pendant un envoi part juste après', async () => {
    let finish = () => {};
    const { c, publish } = setup({ publish: () => new Promise<void>((r) => { finish = r; }) });
    c.notify(base); c.notify(app(s('1'), s('2'))); await tick();
    const last = app(s('1'), s('2'), s('3'));
    c.notify(last); await tick();
    expect(publish).toHaveBeenCalledTimes(1);
    finish(); await tick();
    expect(publish).toHaveBeenLastCalledWith(last, []);
  });

  it('sans compte ou en démo : rien ne part', async () => {
    const none = setup({ account: false });
    none.c.notify(base); none.c.notify(app(s('1'), s('2'))); await tick();
    expect(none.publish).not.toHaveBeenCalled();
    expect(none.pending()).toBeNull();
    const demo = setup();
    demo.c.notify(base, true); demo.c.notify(app(s('1'), s('2')), true); await tick(10_000);
    expect(demo.publish).not.toHaveBeenCalled();
  });
});
