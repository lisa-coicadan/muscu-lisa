import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Onboarding from './Onboarding';
import type { AppData } from '@/lib/types';

// L'envoi au compte part à « Démarrer », avec le profil complet (Lisa, 10/12). Le parcours de compte est remplacé
// par un faux qui note ce qu'il reçoit.
interface Seen { deferUpload?: boolean; uploadNow?: boolean; data: AppData }
const seen: Seen[] = [];
let ready: ((p?: string) => void) | undefined;
let done: (() => void) | undefined;
vi.mock('@/components/AccountFlow', () => ({
  default: (p: Seen & { onAccountReady?: (x?: string) => void; onUploadDone?: () => void }) => {
    seen.push({ deferUpload: p.deferUpload, uploadNow: p.uploadNow, data: p.data });
    ready = p.onAccountReady;
    done = p.onUploadDone;
    return <span>{p.uploadNow ? 'Envoi en cours' : 'Écran du compte'}</span>;
  },
}));

const jusquAuProfil = () => {
  const onComplete = vi.fn();
  render(<Onboarding onComplete={onComplete} onDemoRequest={vi.fn()} now={new Date('2027-01-10T12:00:00')} cloudAvailable />);
  fireEvent.click(screen.getByText('Créer un compte'));
  fireEvent.change(screen.getByLabelText('Tes notes'), { target: { value: 'PUSH\nDips 3x8' } });
  fireEvent.click(screen.getByText('Voir mes séances'));
  screen.queryAllByRole('button', { name: /^Valider le matériel/ }).forEach(b => fireEvent.click(b));
  fireEvent.click(screen.getByText('Continuer'));
  return onComplete;
};

describe('envoi au compte à « Démarrer »', () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = vi.fn(); seen.length = 0; ready = undefined; done = undefined; });

  it('à la création du compte rien n’est envoyé : le compte est seulement créé, puis le profil est demandé', () => {
    jusquAuProfil();
    expect(screen.getByText('Écran du compte')).toBeTruthy();
    expect(seen.at(-1)).toMatchObject({ deferUpload: true });
    expect(seen.at(-1)!.uploadNow).toBeUndefined();
    expect(ready).toBeTypeOf('function');
  });

  it('« Démarrer » lance l’envoi avec le profil complet, et l’app ne démarre qu’une fois l’envoi terminé, avec les mêmes données', () => {
    const onComplete = jusquAuProfil();
    act(() => ready!('Léa Durand'));
    fireEvent.click(screen.getByText('Femme'));
    fireEvent.change(screen.getByLabelText('Poids (kg)'), { target: { value: '60' } });
    fireEvent.click(screen.getByText('Continuer')); // profil
    fireEvent.click(screen.getByText('Continuer')); // mode
    expect(screen.getByText('C’est prêt, Léa.')).toBeTruthy();
    fireEvent.click(screen.getByText('Démarrer'));

    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByText('Envoi en cours')).toBeTruthy();
    const sent = seen.at(-1)!;
    expect(sent).toMatchObject({ deferUpload: true, uploadNow: true });
    expect(sent.data).toMatchObject({ gender: 'F', setupComplete: true, experienceMode: 'simple' });
    expect(sent.data.bodyWeightLogs?.[0].weight).toBe(60);

    act(() => done!());
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].workoutTypes).toEqual(sent.data.workoutTypes); // mêmes identifiants en ligne et sur le téléphone
    expect(localStorage.getItem('muscu-onboarding-draft')).toBeNull();
  });
});
