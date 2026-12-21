---
name: mise-en-prod
description: Envoyer une version sur Muscu DEV puis en production (branche migration). Utiliser dès qu'il faut pousser sur dev, donner à Lisa la liste à essayer, enregistrer son « validé » ou passer en production.
---

# Mise en production : dev d'abord, production seulement après « validé »

Pourquoi : les données de Lisa et de ses amis vivent dans l'app de production. Rien ne part sur `migration` sans essai sur l'iPhone de Lisa. Le hook `dev-gate` refuse l'envoi sinon.

## Étapes

1. Si le changement touche les données, les comptes ou les calculs (`src/lib/`, `storage.ts`, `types.ts`, `cloudSync/`, `supabase/`) : faire relire par un Claude neuf (`/code-review`), guidé par `REVIEW.md`, et corriger les remarques Important avant d'envoyer. Pour les textes, couleurs et mises en page, l'essai de Lisa suffit.
2. Envoyer sur dev : `git push origin <version>:dev`. Vercel met à jour « Muscu DEV ».
3. Regarder le résultat de la CI GitHub. Elle doit être verte.
4. Donner à Lisa la liste exacte à essayer (le hook l'affiche ; `node .claude/hooks/dev-gate/a-tester.mjs` la recalcule), en français simple, dans la session.
5. Elle répond « validé » : `node .claude/hooks/dev-gate/validate.mjs <version> "<ses mots exacts>"`.
6. Envoyer cette version exacte sur `migration` seulement si la CI complète est verte.

## Ce qu'il ne faut jamais faire

- Valider sans son accord, ou avec d'autres mots que les siens. Un commit de plus rend la validation caduque.
- Contourner le hook.
- Toucher à `main` (gelée depuis le 10/12 ; « passer en prod » = `migration`).

## Ce qui passe sans essai

Documentation, tests, numéro de version, `.claude/`, CI. `dev-gate` ne demande un essai que pour `src/` (hors tests), `public/` et les fichiers de configuration de l'app.

## Numéro de version

`version-bump` ajoute +1 au mineur de `package.json` à chaque commit : « 2.N » sur dev, « 2.P.N » en production (P = numéro de mise en production, `release.json`, compté par `dev-gate` après un envoi sur `migration`). Pour `git commit -- a b`, le hook ne fait rien : ajouter `package.json` et `package-lock.json` à la liste.
