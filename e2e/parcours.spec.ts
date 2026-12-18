// Parcours essentiels, en taille iPhone, avec des données inventées uniquement.
// Ne remplace pas l'essai sur un vrai iPhone (partage, installation, hors ligne).
import { readFileSync } from 'node:fs';
import { test, expect, Page } from '@playwright/test';

const KEY = 'fitness-tracker-data';
const FIXTURE = 'e2e/fixtures/seance-fictive.json';
const stored = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), KEY);

const importOnFirstScreen = async (page: Page, file: string) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^(commencer|créer un compte)$/i }).click();
  // Avant le 03/01/2027 : écran « Crée tes séances » ; ensuite : lien sous les notes.
  await expect(page.getByRole('button', { name: /reprendre mes séances|j’ai une sauvegarde/i })).toBeVisible();
  await page.getByLabel('Fichier de sauvegarde').setInputFiles(file);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Démarrer', exact: true }).click();
  await expect(page.getByRole('button', { name: /démarrer la séance/i }).first()).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  // Pas de feuille de partage dans ce navigateur : l'export passe par le téléchargement.
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'share', { value: undefined }));
  (page as Page & { errors?: string[] }).errors = errors;
});

test.afterEach(async ({ page }) => {
  expect((page as Page & { errors?: string[] }).errors).toEqual([]);
});

// Bouton « Voir une démo » suspendu : remettre `test` à la place de `test.skip` en le réactivant.
test.skip('la démo permet de démarrer une séance sans rien enregistrer', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /voir une démo/i }).click();
  await page.getByRole('button', { name: /see the demo/i }).click();
  await expect(page.getByText(/demo mode/i)).toBeVisible();
  await page.getByRole('button', { name: /démarrer la séance/i }).first().click();
  await expect(page.getByRole('button', { name: /terminer la séance/i })).toBeVisible();
  expect((await stored(page))?.sessions ?? []).toEqual([]);
});

// Suspendu (accord de Lisa) : avec Amis/Moi en production, l'export est dans Moi > Mon compte, donc il faut un compte en ligne que ce test ne sait pas simuler. Remettre `test` à la place de `test.skip` avec un faux serveur de compte ; en attendant, export vérifié à la main sur « Muscu DEV ».
test.skip('séance validée, exportée, puis retrouvée après réimport sur un appareil vierge', async ({ page, browser }, testInfo) => {
  await importOnFirstScreen(page, FIXTURE);
  await page.getByRole('button', { name: /démarrer la séance/i }).click();
  await page.getByRole('button', { name: 'Valider Série 1' }).click();
  await expect(page.getByRole('button', { name: 'Série 1 validée' })).toBeVisible();
  await page.getByRole('button', { name: /terminer la séance/i }).click();
  const confirm = page.getByRole('button', { name: 'Enregistrer', exact: true });
  const save = page.getByRole('button', { name: /enregistrer la séance/i });
  await expect(confirm.or(save).first()).toBeVisible();
  if (await confirm.isVisible()) await confirm.click();
  await save.click();
  await expect.poll(async () => (await stored(page)).sessions.length).toBe(2);

  await page.getByRole('button', { name: 'Réglages' }).click();
  await page.getByRole('tab', { name: 'Paramètres avancés' }).click();
  await page.getByRole('button', { name: /sauvegarde et mise à jour/i }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter', exact: true }).click();
  const file = testInfo.outputPath('export.json');
  await (await download).saveAs(file);
  const exported = JSON.parse(readFileSync(file, 'utf-8'));
  expect(exported.data.sessions).toHaveLength(2);

  const other = await browser.newContext(testInfo.project.use);
  const fresh = await other.newPage();
  await importOnFirstScreen(fresh, file);
  await expect.poll(async () => (await stored(fresh))?.sessions.length).toBe(2);
  const restored = await stored(fresh);
  expect(restored.sessions).toEqual(exported.data.sessions);
  expect(restored.workoutTypes).toEqual(exported.data.workoutTypes);
  await other.close();
});
