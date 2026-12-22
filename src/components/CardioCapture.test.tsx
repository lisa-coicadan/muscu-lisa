import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { DEFAULT_APP_DATA, type AppData } from '@/lib/types';
import type { CaptureReading } from '@/lib/activityCapture';

// La lecture d'image (tesseract) ne tourne pas dans jsdom : on simule ce qu'elle renvoie.
const reading = vi.hoisted(() => ({ current: {} as CaptureReading }));
vi.mock('@/lib/captureOcr', () => ({ readCaptureImage: vi.fn(async () => reading.current) }));

const button = (name: string | RegExp) => screen.getByRole('button', { name });

function openCardio(data: AppData = DEFAULT_APP_DATA) {
  const onUpdateData = vi.fn();
  render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={onUpdateData} />);
  fireEvent.click(button(/activité cardio/i));
  return onUpdateData;
}

const pickImage = () => fireEvent.change(screen.getByTestId('cardio-capture-input'), {
  target: { files: [new File(['x'], 'strava.png', { type: 'image/png' })] },
});

beforeEach(() => { window.scrollTo = vi.fn(); });

describe('Activité cardio « Depuis une capture »', () => {
  it('remplit sport, durée, distance et date, puis enregistre à la date de la capture', async () => {
    reading.current = { activityType: 'Course à pied', distanceKm: 5.36, durationMinutes: 31 + 56 / 60, date: '2026-12-02' };
    const onUpdateData = openCardio();
    pickImage();
    expect(await screen.findByText(/Capture lue/)).toBeInTheDocument();
    expect((screen.getByPlaceholderText('5') as HTMLInputElement).value).toBe('5.36');
    expect((screen.getByLabelText('Date de la sortie') as HTMLInputElement).value).toBe('2026-12-02');
    // iPhone : sans ça, le champ date déborde de sa carte et son texte n'est pas centré.
    expect(screen.getByLabelText('Date de la sortie')).toHaveClass('appearance-none', 'min-w-0', 'max-w-full', 'block');
    fireEvent.click(button(/Voir le bilan/));
    fireEvent.click(button(/Enregistrer la séance/));
    const saved = onUpdateData.mock.calls[0][0].cardioSessions[0];
    expect(saved).toMatchObject({ date: '2026-12-02', activityType: 'Course à pied', distanceKm: 5.36 });
    expect(saved.durationMinutes).toBeCloseTo(31 + 56 / 60);
  });

  it('natation : la distance lue en km est remise en mètres dans le champ', async () => {
    reading.current = { activityType: 'Natation', distanceKm: 1.5, durationMinutes: 40 };
    openCardio();
    pickImage();
    await screen.findByText(/Capture lue/);
    expect((screen.getByPlaceholderText('400') as HTMLInputElement).value).toBe('1500');
    expect(screen.queryByLabelText('Date de la sortie')).not.toBeInTheDocument();
  });

  it('image sans activité : le dit, ne remplit rien', async () => {
    reading.current = {};
    openCardio();
    pickImage();
    expect(await screen.findByText(/ni distance ni durée/)).toBeInTheDocument();
    expect(button(/Voir le bilan/)).toBeDisabled();
  });

  it('prévient si la même sortie est déjà enregistrée', async () => {
    reading.current = { activityType: 'Course à pied', distanceKm: 5.36, durationMinutes: 31.9, date: '2026-12-02' };
    openCardio({ ...DEFAULT_APP_DATA, cardioSessions: [{ id: 'c1', date: '2026-12-02', activityType: 'Course à pied', durationMinutes: 31.93, distanceKm: 5.36 }] });
    pickImage();
    expect(await screen.findByText(/déjà enregistrée ce jour-là/)).toBeInTheDocument();
  });
});
