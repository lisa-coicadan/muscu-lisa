// Parcours essentiels, en taille iPhone, avec des données inventées uniquement.
// Ne remplace pas l'essai sur un vrai iPhone (partage, installation, hors ligne).
import { readFileSync } from 'node:fs';
import { test, expect, Page } from '@playwright/test';
import { CODE, installFauxCompte } from './fauxCompte';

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

  await expect(page.getByText('Crée ton compte')).toBeVisible();
  await page.getByLabel('Adresse e-mail').fill('camille@exemple.test');
  await page.getByLabel('Mot de passe').fill('mot-de-passe-fictif');
  await page.getByLabel('Pseudo').fill('Camille');
  await page.getByRole('checkbox', { name: 'J’accepte' }).click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Code à 6 chiffres reçu par e-mail').fill(CODE);
  await page.getByRole('button', { name: 'Confirmer' }).click();

  await page.getByRole('button', { name: 'Démarrer', exact: true }).click();
  await expect(page.getByText('C’est sauvegardé.')).toBeVisible();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Je n’en veux pas' }).click(); // notifications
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

// L'export est dans Moi > Réglages : chaque téléphone a son compte, sur un faux serveur (voir fauxCompte.ts).
test('séance validée, exportée, puis retrouvée après réimport sur un appareil vierge', async ({ page, context, browser }, testInfo) => {
  const account = await installFauxCompte(context);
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

  await page.getByRole('button', { name: 'Moi', exact: true }).click();
  await page.getByRole('button', { name: 'Réglages' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter mes données' }).click();
  const file = testInfo.outputPath('export.json');
  await (await download).saveAs(file);
  const exported = JSON.parse(readFileSync(file, 'utf-8'));
  expect(exported.data.sessions).toHaveLength(2);

  const other = await browser.newContext(testInfo.project.use);
  // Un autre compte, vide : les séances retrouvées ne peuvent venir que du fichier.
  const otherAccount = await installFauxCompte(other);
  const fresh = await other.newPage();
  await importOnFirstScreen(fresh, file);
  await expect.poll(async () => (await stored(fresh))?.sessions.length).toBe(2);
  const restored = await stored(fresh);
  expect(restored.sessions).toEqual(exported.data.sessions);
  expect(restored.workoutTypes).toEqual(exported.data.workoutTypes);
  expect(otherAccount.sessions()).toEqual(exported.data.sessions);
  expect([...account.problems, ...otherAccount.problems]).toEqual([]);
  await other.close();
});
