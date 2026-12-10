import { describe, it, expect } from 'vitest';
import { assignEquipment, equipmentKind, equipmentOptions, suggestEquipment, equipmentInDoubt, tonnageFactor, unspecifiedSessions } from './equipment';
import { computeSetTonnage } from './tonnage';
import type { SessionLog } from './types';

describe('matériel', () => {
  it('suggère selon le nom, jamais pour le poids du corps ni un exercice inconnu', () => {
    expect(suggestEquipment('dev couché')).toBe('barre');
    expect(suggestEquipment('curl')).toBe('halteres');
    expect(suggestEquipment('fentes bulgares')).toBe('halteres'); // haltères d'office, barre et smith restent proposés
    expect(equipmentInDoubt('fentes bulgares')).toBe(true);
    expect(suggestEquipment('curl élastique')).toBe('elastique');
    expect(suggestEquipment('planche')).toBeUndefined();
    expect(suggestEquipment('tirage maison')).toBeUndefined();
  });

  it('rowing bûcheron propose les haltères ; le fractionné ne demande rien', () => {
    expect(suggestEquipment('rowing bûcheron')).toBe('halteres');
    expect(equipmentKind('Fractionné')).toBe('none');
    expect(equipmentKind('Développé couché')).toBe('equipment'); // « développé » contient « vélo »
  });

  it('tractions : seulement l’aide', () => {
    expect(equipmentKind('tractions')).toBe('assist');
    expect(equipmentOptions('tractions')).toEqual(['elastique', 'machine']);
  });

  it('tonnage : haltères ×2, jamais ×4, un seul haltère à deux mains ×1', () => {
    expect(tonnageFactor({ exerciseName: 'Développé couché', equipment: 'halteres' })).toBe(2);
    expect(tonnageFactor({ exerciseName: 'Curl', equipment: 'halteres', unilateral: true })).toBe(2);
    expect(tonnageFactor({ exerciseName: 'Goblet squat', equipment: 'halteres' })).toBe(1);
    expect(tonnageFactor({ exerciseName: 'Développé couché', equipment: 'barre' })).toBe(1);
    expect(computeSetTonnage({ exerciseName: 'Développé haltères', equipment: 'halteres', weight: 12, reps: 30 }, undefined)).toBe(720);
  });

  it('attribue un matériel aux seules séances cochées', () => {
    const session = (id: string, date: string): SessionLog => ({
      id, date, sets: [{ exerciseName: 'Développé couché', weight: 20, reps: 8, completed: true }],
    } as unknown as SessionLog);
    const all = [session('a', '2026-11-01'), session('b', '2026-11-08')];
    const found = unspecifiedSessions(all, 'Développé couché');
    expect(found.map(f => f.sessionId)).toEqual(['b', 'a']);
    const next = assignEquipment(all, [found[0]], 'halteres');
    expect(next[1].sets[0].equipment).toBe('halteres');
    expect(next[0].sets[0].equipment).toBeUndefined();
  });
});
