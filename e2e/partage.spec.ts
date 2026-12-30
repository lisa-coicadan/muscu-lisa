// Le bouton « Partager » d'une séance, dans un vrai navigateur : la vraie image est dessinée,
// puis donnée à la fenêtre de partage (remplacée ici : celle de l'iPhone n'existe pas en CI).
// Ne remplace pas un essai sur l'iPhone. Données inventées uniquement.
import { readFileSync } from 'node:fs';
import { test, expect, Page } from '@playwright/test';

const DATA = JSON.stringify(JSON.parse(readFileSync('e2e/fixtures/seance-fictive.json', 'utf-8')).data);

interface Sent { keys: string[]; name: string; type: string; width: number; height: number; colors: number; corner: number; cyan: number; pink: number; gesture: boolean }

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(data => {
    if (!localStorage.getItem('fitness-tracker-data')) localStorage.setItem('fitness-tracker-data', data);
    const sent: unknown[] = [];
    Object.assign(window, { __sent: sent });
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(Navigator.prototype, 'share', {
      configurable: true,
      value: async (payload: ShareData) => { sent.push({ payload, gesture: navigator.userActivation.isActive }); },
    });
  }, DATA);
  await page.goto('/');
});
test.afterEach(() => expect(errors).toEqual([]));

/** Appuie sur Partager et lit ce que la fenêtre de partage a reçu, image décodée comprise. */
const shareAndRead = async (page: Page): Promise<Sent> => {
  const already = await page.evaluate(() => (window as unknown as { __sent: unknown[] }).__sent.length);
  await page.getByRole('button', { name: /^Partager/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Partager la séance' });
  // Un autocollant : le coin de l'image est vraiment transparent.
  await expect.poll(() => dialog.getByLabel('Image Semaine').evaluate(c => (c as HTMLCanvasElement).width)).toBe(1080);
  expect(await dialog.getByLabel('Image Semaine').evaluate(c => (c as HTMLCanvasElement).getContext('2d')!.getImageData(2, 2, 1, 1).data[3])).toBe(0);
  // Le site construit ici est celui de la production : l'ancienne image à fond noir n'y est plus.
  await expect(dialog.getByRole('button', { name: 'Néon' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Semaine' }).click();
  await dialog.getByRole('button', { name: 'Partager ou enregistrer' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __sent: unknown[] }).__sent.length)).toBe(already + 1);
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  return page.evaluate(async () => {
    const all = (window as unknown as { __sent: { payload: ShareData; gesture: boolean }[] }).__sent;
    const { payload, gesture } = all[all.length - 1];
    const keys = Object.keys(payload);
    const file = payload.files?.[0];
    if (!file) return { keys, name: '', type: '', width: 0, height: 0, colors: 0, corner: 255, cyan: 0, pink: 0, gesture };
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 4 * 97) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    // Le logo, en bas à gauche : 84 px de côté, à 72 px des bords (storyDraw.ts).
    const logo = ctx.getImageData(72, canvas.height - 156, 84, 84).data;
    let cyan = 0, pink = 0;
    for (let i = 0; i < logo.length; i += 4) {
      if (logo[i + 3] < 200) continue;
      if (logo[i + 2] > logo[i] + 60) cyan++;
      if (logo[i] > logo[i + 1] + 60) pink++;
    }
    return { keys, name: file.name, type: file.type, width: bitmap.width, height: bitmap.height, colors: seen.size, corner: data[3], cyan, pink, gesture };
  });
};

const expectRealImage = (sent: Sent, title: string) => {
  expect(sent.keys).toEqual(['files']); // jamais un texte
  expect(sent.name).toMatch(new RegExp(`^${title}-\\d{4}-\\d{2}-\\d{2}\\.png$`));
  // 1220 de haut : la page Semaine, celle qu'on a choisie, avec les deux silhouettes. Coin transparent.
  expect(sent).toMatchObject({ type: 'image/png', width: 1080, height: 1220, corner: 0, gesture: true });
  expect(sent.colors).toBeGreaterThan(200); // une image vide ou unie n'en a que quelques-unes
  // Logo du bas : du cyan et du rose. Dessiné en dernier, donc tout le reste l'est.
  expect(sent.cyan).toBeGreaterThan(50);
  expect(sent.pink).toBeGreaterThan(50);
};

const finishSaveAndReopen = async (page: Page, title: string) => {
  await page.getByRole('button', { name: 'Valider Série 1', exact: true }).click();
  await page.getByRole('button', { name: /^Terminer la séance/ }).click();
  await expect(page.getByText('Bravo, c’est fait')).toBeVisible();
  expectRealImage(await shareAndRead(page), title);

  await page.getByRole('button', { name: /^Enregistrer la séance/ }).click();
  await page.getByRole('button', { name: 'Calendrier', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(`aujourd'hui.*${title}`) }).click();
  await expect(page.getByRole('button', { name: 'Partager le récap' })).toBeVisible();
  expectRealImage(await shareAndRead(page), title);
};

test('séance du programme : Partager envoie l’image, à la fin puis depuis le calendrier', async ({ page }) => {
  await page.getByRole('button', { name: /démarrer la séance/i }).click();
  await finishSaveAndReopen(page, 'Séance fictive');
});

test('séance libre : Partager envoie l’image, à la fin puis depuis le calendrier', async ({ page }) => {
  await page.getByRole('button', { name: /^Séance libre/ }).click();
  await page.getByPlaceholder('Nom de l’exercice').fill('Squat');
  await page.getByPlaceholder('Nom de l’exercice').press('Enter');
  await page.getByLabel('Poids Série 1, Squat (kg)').fill('55');
  await page.getByLabel('Répétitions Série 1, Squat').fill('10');
  await finishSaveAndReopen(page, 'Séance libre');
});
