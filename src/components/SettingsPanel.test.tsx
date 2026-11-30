import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SettingsPanel from './SettingsPanel';
import { Toaster } from '@/components/ui/toaster';
import { DEFAULT_APP_DATA } from '@/lib/types';

const data = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [
    { id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8 }] },
    { id: 'wt2', name: 'Pull', color: '262 83% 66%', exercises: [{ id: 'ex2', name: 'Tractions', sets: 3, reps: 8 }, { id: 'ex3', name: 'Rowing', sets: 3, reps: 10 }] },
  ],
};

const renderPanel = () => {
  const onUpdateData = vi.fn();
  render(<SettingsPanel data={data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
  return onUpdateData;
};

describe('Réglages — séances repliées', () => {
  it('masque les exercices à l\'ouverture mais garde le nom et la suppression', () => {
    renderPanel();
    expect(screen.queryByDisplayValue('Développé couché')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Push')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Supprimer Push' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir Pull' })).toHaveTextContent('2 exercices');
  });

  it('ouvre une seule séance à la fois demandée', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Push' }));
    expect(screen.getByDisplayValue('Développé couché')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Tractions')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replier Push' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('replier ne perd pas une modification, qui est bien enregistrée', () => {
    const onUpdateData = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Push' }));
    fireEvent.change(screen.getByDisplayValue('Développé couché'), { target: { value: 'Développé incliné' } });
    fireEvent.click(screen.getByRole('button', { name: 'Replier Push' }));
    fireEvent.click(screen.getByRole('button', { name: /enregistrer les réglages/i }));
    expect(onUpdateData.mock.calls[0][0].workoutTypes[0].exercises[0].name).toBe('Développé incliné');
  });

  it('ouvre d\'office une séance qu\'on vient d\'ajouter', () => {
    Element.prototype.scrollIntoView = vi.fn(); // absent de jsdom
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /ajouter un type de séance/i }));
    expect(screen.getByRole('button', { name: 'Replier cette séance' })).toBeInTheDocument();
  });

  it('enregistre un poids du corps tapé avec une virgule', () => {
    const onUpdateData = renderPanel();
    fireEvent.change(screen.getByLabelText('Bodyweight (kg)'), { target: { value: '62,5' } });
    fireEvent.click(screen.getByRole('button', { name: /enregistrer les réglages/i }));
    expect(onUpdateData.mock.calls[0][0].bodyWeightLogs.at(-1).weight).toBe(62.5);
  });
});

describe('Réglages — export de la sauvegarde', () => {
  it('annonce un export annulé, sans message de réussite', async () => {
    Object.assign(navigator, {
      canShare: () => true,
      share: vi.fn(async () => { throw new DOMException('fermé', 'AbortError'); }),
    });
    render(<><SettingsPanel data={data} onUpdateData={vi.fn()} onClose={vi.fn()} /><Toaster /></>);
    fireEvent.click(screen.getByRole('button', { name: /sauvegarde et mise à jour/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Exporter' }));
    expect(await screen.findByText('Export annulé')).toBeInTheDocument();
    expect(screen.queryByText(/sauvegarde exportée|sauvegarde envoyée/i)).not.toBeInTheDocument();
    expect(navigator.share).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'canShare');
  });
});
