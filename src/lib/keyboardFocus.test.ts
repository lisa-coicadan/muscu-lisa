import { describe, it, expect } from 'vitest';
import { opensKeyboard } from './keyboardFocus';

describe('opensKeyboard', () => {
  it('champ de texte et zone de texte : oui ; case, bouton, rien : non', () => {
    const input = document.createElement('input');
    const area = document.createElement('textarea');
    const box = document.createElement('input'); box.type = 'checkbox';
    expect(opensKeyboard(input)).toBe(true);
    expect(opensKeyboard(area)).toBe(true);
    expect(opensKeyboard(box)).toBe(false);
    expect(opensKeyboard(document.createElement('button'))).toBe(false);
    expect(opensKeyboard(null)).toBe(false);
  });
});
