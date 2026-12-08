import { describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import SettingsPanel from './SettingsPanel';
import { DEFAULT_APP_DATA } from '@/lib/types';

const available = vi.hoisted(() => ({ value: true }));
vi.mock('@/lib/cloudSync/client', async (orig) => ({ ...(await orig<object>()), cloudAccountsAvailable: () => available.value }));

const open = () => {
  render(<SettingsPanel data={DEFAULT_APP_DATA} onUpdateData={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Paramètres avancés' }));
  fireEvent.click(screen.getByRole('button', { name: /sauvegarde et mise à jour/i }));
};
const has = (name: string) => !!screen.queryByRole('button', { name });

describe('Réglages quand le compte fait foi', () => {
  it('compte connecté : plus d’export/import ni de réinitialisation, la mise à jour reste', () => {
    localStorage.setItem('fitness-tracker-cloud-auth', '{}');
    open();
    expect([has('Exporter'), has('Importer'), has("Réinitialiser l'app"), has('Forcer la mise à jour')]).toEqual([false, false, false, true]);
  });
  it('copie de secours : masquée avec un compte, gardée sans', () => {
    localStorage.setItem('fitness-tracker-cloud-auth', '{}');
    open();
    expect(has('Restaurer la copie de secours')).toBe(false);
    cleanup();
    localStorage.clear();
    open();
    expect(has('Restaurer la copie de secours')).toBe(true);
  });
  it('déconnectée : l’export reste possible', () => {
    localStorage.clear();
    open();
    expect([has('Exporter'), has('Importer'), has("Réinitialiser l'app")]).toEqual([true, true, true]);
  });
  it('version sans comptes (celle de tout le monde) : rien ne change', () => {
    localStorage.setItem('fitness-tracker-cloud-auth', '{}');
    available.value = false;
    open();
    expect([has('Exporter'), has('Importer'), has("Réinitialiser l'app")]).toEqual([true, true, true]);
  });
});
