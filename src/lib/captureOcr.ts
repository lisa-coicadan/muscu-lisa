// Lit le texte d'une image sur le téléphone (tesseract.js) : l'image n'est envoyée nulle part.
// Chargé seulement au premier appui sur « Depuis une capture » (gros fichier, environ 7 Mo la
// première fois, gardé ensuite par le navigateur). La logique de lecture est dans activityCapture.ts.

import { readActivityCapture, type CaptureReading } from './activityCapture';

export async function readCaptureImage(file: File, today: string): Promise<CaptureReading> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  try {
    const { data } = await worker.recognize(file);
    return readActivityCapture(data.text, today);
  } finally {
    await worker.terminate();
  }
}
