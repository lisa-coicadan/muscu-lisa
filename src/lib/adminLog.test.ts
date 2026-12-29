import { describe, it, expect } from 'vitest';
import { actionLabel, demoLog, parsePersonLog, toVisits, type LogEvent } from './adminLog';

const T0 = Date.parse('2026-12-28T17:00:00Z');
const ev = (min: number, name: string, detail: string | null = null, version: string | null = '2.43'): LogEvent => ({ at: new Date(T0 + min * 60_000).toISOString(), name, detail, version });

describe('journal d’une personne : visites', () => {
  it('la visite la plus récente d’abord, et dans chacune l’ordre réel des actions', () => {
    const v = toVisits([ev(0, 'app_open'), ev(1, 'tab_view', 'stats'), ev(1, 'tab_view', 'amis'), ev(300, 'app_open', null, '2.44')]);
    expect(v).toHaveLength(2);
    expect(v[0]).toMatchObject({ start: ev(300, '').at, version: '2.44' });
    expect(v[1].events.map((e) => e.detail)).toEqual([null, 'stats', 'amis']);
    expect(v[1]).toMatchObject({ start: ev(0, '').at, end: ev(1, '').at });
  });

  it('30 minutes sans rien : nouvelle visite ; un retour rapide reste dans la même', () => {
    expect(toVisits([ev(0, 'app_open'), ev(29, 'app_resume')])).toHaveLength(1);
    expect(toVisits([ev(0, 'app_open'), ev(30, 'app_resume')])).toHaveLength(2);
  });

  it('une séance longue reste une seule visite, sauf après 3 heures sans rien', () => {
    expect(toVisits([ev(0, 'app_open'), ev(1, 'session_start'), ev(50, 'app_resume'), ev(95, 'session_saved')])).toHaveLength(1);
    expect(toVisits([ev(0, 'session_start'), ev(180, 'app_open')])).toHaveLength(2);
    // une fois la séance enregistrée, la règle des 30 minutes revient
    expect(toVisits([ev(0, 'session_start'), ev(60, 'session_saved'), ev(100, 'app_open')])).toHaveLength(2);
  });

  it('aucune action : aucune visite', () => expect(toVisits([])).toEqual([]));
});

describe('journal d’une personne : textes et lecture', () => {
  it('écrit chaque action en français', () => {
    const label = (name: string, detail: string | null = null) => actionLabel({ name, detail });
    expect(label('app_open')).toBe('Ouvre l’app');
    expect(label('app_resume')).toBe('Revient dans l’app');
    expect(label('tab_view', 'stats')).toBe('Onglet Stats');
    expect(label('screen_view', 'summary')).toBe('Récap de fin de séance');
    expect(label('session_abandon', 'delete')).toBe('Supprime la séance en cours');
    expect(label('session_abandon', 'draft_discard')).toBe('Abandonne le brouillon');
    expect(label('feature_use', 'weigh_in')).toBe('Poids de corps noté');
    expect(label('feature_use', 'rpe')).toBe('RPE noté');
    expect(label('share_image', 'seance')).toBe('Partage d’image (Séance)');
    expect(label('mode_change', 'simple')).toBe('Changement de mode (Simple)');
  });

  it('lit la réponse du serveur ; une réponse inattendue donne null, pas un journal vide', () => {
    expect(parsePersonLog({ events: [{ at: '2026-12-28T17:00:00Z', name: 'app_open', detail: null, version: '2.43' }, { at: 'x', name: 'app_open' }] }))
      .toEqual([{ at: '2026-12-28T17:00:00Z', name: 'app_open', detail: null, version: '2.43' }]);
    expect(parsePersonLog({ events: [] })).toEqual([]);
    expect(parsePersonLog(null)).toBeNull();
    expect(parsePersonLog([])).toBeNull();
  });

  it('l’exemple fictif donne deux visites', () => expect(toVisits(demoLog(T0))).toHaveLength(2));
});
