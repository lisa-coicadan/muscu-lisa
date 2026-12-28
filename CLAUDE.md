# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Muscu Lisa : suivi de force et de callisthénie (PWA)

Application mobile-first (PWA, thème sombre « Cyber-Performance », néon cyan/violet/magenta) utilisée à la salle, d'une main, parfois sans réseau. Lisa en est l'utilisatrice principale ; des amis l'utilisent chacun sur leur iPhone. `PRODUCT.md` = source de vérité produit.

## Règles de travail (Lisa ne lit pas le code : expliquer en français simple)
- **Périmètre** : ne modifier que les fichiers/écrans nommés dans la demande. Aucun refactor ni « amélioration » voisine sans demander. Après un audit, présenter la liste et attendre le choix de Lisa.
- **Avant de dire « fini »** : `npx tsc -p tsconfig.app.json --noEmit` et seulement les tests liés aux fichiers modifiés (`npx vitest related --run --maxWorkers=2 <fichiers>`), annoncer le nombre de tests ; jamais la suite complète ni Playwright en local sans que Lisa le demande (ça bloque son ordi), la CI GitHub les lance après le push. La suite complète compte toujours : regarder le résultat de la CI après chaque push, et ne jamais envoyer en production (`migration`) une version dont la CI complète n'est pas verte ; vérifier dans l'aperçu navigateur ; ne jamais écrire qu'un comportement « marche » sans l'avoir vu. Comparer le diff à la demande littérale et expliquer tout ce qui dépasse.
- **Chaque changement livre son test** ; ne jamais affaiblir un test sans son accord : GitHub refuse un test retiré, désactivé ou allégé. Avant d'envoyer, `node scripts/garde-tests.mjs` donne la liste : la montrer à Lisa en français simple, attendre son oui, puis `node scripts/garde-tests.mjs accord "<ses mots exacts>" <fichiers dont elle a parlé>`, jamais sans réponse d'elle. Toute modif visible : lui envoyer la capture sans qu'elle la demande.
- **Ne jamais supprimer un contrôle fonctionnel pour gagner de la place** (Valider, poubelle…). Ordre d'essai : police/paddings, label en `sr-only`, texte plus court, élément décoratif. Si ça ne tient pas à 44 px de zone de clic : s'arrêter et demander.
- **Tests d'abord** : pour une nouvelle fonctionnalité, écrire d'abord à Lisa, en français, la liste des comportements attendus ; elle valide ; les transformer en tests ; puis coder. Modifier `e2e/` demande son accord (réglage ask).
- **Relecture** : voir `REVIEW.md` et le skill `mise-en-prod`.
- Commits : `--author "lisa-coicadan <lisacoicadan@gmail.com>"`, ne jamais toucher à la config git.
- Contexte limité : ne pas relire `WorkoutTab.tsx` en entier (4 200 lignes) ; chercher la zone puis lire par plages.

- **Conversation trop longue** (coûte des tokens à Lisa) : prévenir Lisa quand le contexte dépasse environ 150 000 tokens, après une première compaction, ou quand elle passe à un autre sujet. Le dire en une phrase, à la fin d'une tâche, avec un résumé prêt à coller dans une nouvelle conversation (objectif, fait, reste à faire, branche et fichiers).

## Commandes
- `npm run dev` (Vite, port 8080) · `npm run build` · `npm run lint` · `npm test` · un seul fichier : `npx vitest run src/lib/cluster.test.ts` · `npm run test:coverage` · `npm run test:e2e` (Playwright, `e2e/parcours.spec.ts`).
- **Types : toujours `npx tsc -p tsconfig.app.json --noEmit`.** Le `tsc` à la racine ne vérifie rien (`"files": []`). Les tsconfig sont volontairement permissifs (`strictNullChecks`, `noImplicitAny`, `noUnused*` à `false`) : `tsc`/ESLint ne rattrapent pas tout.
- Trois lockfiles committés (`bun.lock`, `bun.lockb`, `package-lock.json`) : ne pas en supprimer.
- CI GitHub (push sur `dev`, `migration`) : tsc, lint, `test:coverage`. Baseline connue : quelques warnings ESLint dans `src/components/ui/` (shadcn vendored, ne pas modifier).

## Où on en est
- `main` : ancienne app Lovable, gelée. On n'y touche plus jamais (ni commit, ni push, ni fusion). « Passer en prod » = toujours `migration`.
- `migration` : production de `muscu-lisa.fr` (Vercel). `dev` : « Muscu DEV » (icône ambre) sur l'iPhone de Lisa.
- Version actuelle : voir `package.json` (2.69 sur `dev` le 21/12/2026).
- L'état détaillé des chantiers se demande à Lisa.

## Dev avant production
- Rien ne part sur `migration` sans le « validé » de Lisa, après essai sur son iPhone (le hook `dev-gate` refuse l'envoi sinon ; ne jamais le contourner).
- La procédure complète (envoi sur dev, liste à essayer, validation, numéro de version) est dans le skill `mise-en-prod`.
- Revue des hooks du 20/12/2026 : il ne reste que `dev-gate` et `version-bump`. Retirés à la demande de Lisa : `ci-guard` (la CI GitHub suffit), `test-journal`, `impeccable`, `demo-data-guard`, `session-continuity` et `data-risk-guard` (aucune donnée n'a jamais été abîmée).

## Comment fonctionne l'app
**État** : `src/pages/Index.tsx` détient tout `AppData` dans un `useState`, le passe en props aux onglets (Calendrier, Séance, Stats, Amis) et le sauvegarde en entier dans `localStorage` (clé `fitness-tracker-data`, `src/lib/storage.ts`) à chaque changement. Pas de Context/Redux ; `react-router` et `react-query` sont du boilerplate Lovable, ne pas les suivre pour de nouveaux écrans. `WorkoutTab` reste monté en `display: none` entre les onglets pour garder chrono et séries en cours. Les écrans secondaires (détail de séance, historique d'exercice, récap) sont des vues conditionnelles à state local, pas des routes. Au premier lancement : `Onboarding` (sauvegarde ou compte, notes, vérification, mode).

**Mode démo** (`demoData.ts`, `isDemoMode`) : ne touche jamais au `localStorage` réel ni au cloud. Ne jamais le brancher sur le vrai flux de sauvegarde. **Mode Simple/Complet** (`experienceMode.ts`) : Simple masque RPE, ressenti, méthodes, Training Max, tests 1RM, deload, records ; une donnée absente vaut Complet (aucune migration).

**Schéma (`src/lib/types.ts`)** : `AppData.workoutTypes[].exercises[]`, chaque `Exercise` peut avoir `method?: '531' | 'cluster' | 'emom'` ; champs presque tous optionnels avec getters de fallback (`getClusterConfig`, `getEmomConfig`) : on fait évoluer le schéma sans écrire de migration. `storage.ts` contient des migrations idempotentes (`migrateToPrograms`, `migrateLegacyFiveThreeOne`, `migrateRpeScale`, `fixRpeOverflow`, `pruneExpiredPlannedSessions`…) : ne jamais en retirer.

**Logique métier = modules purs `src/lib/*.ts` + `*.test.ts` à côté**, sans React. Toute nouvelle règle de calcul suit ce modèle. Pièges à connaître :
- `dropset.ts` : chaque palier est relatif à la série ancrée réellement faite, pas au palier précédent.
- `exerciseNormalize.ts` : regroupe les variantes de nom pour les stats ; aucune conversion de charge entre variantes d'équipement.
- `trainingMax.ts` (Brzycki, TM à 90 %) ≠ 1RM d'Epley dans `types.ts` (suivi de progression) : ne pas les confondre.
- `tonnage.ts` : le poids de corps d'une séance est figé à sa valeur connue à cette date, jamais la plus récente ; un set unilatéral compte double.
- `deload.ts` : toutes les dates diffées en UTC pur (un calcul en heure locale décalait « 14 derniers jours »).
- `warmup.ts` : premier palier forcé à 20 kg pour une barre. `beep.ts` : bips planifiés sur l'horloge audio (survit au throttle iOS).
- `strengthStandards.ts` : comparaison uniquement sur la variante barre/poids de corps.
- `backupFile.ts` : import de sauvegarde partagé entre Réglages et l'onboarding. `appChannel.ts` : canal `prod`/`dev` selon l'environnement Vercel.

**`WorkoutTab.tsx`** : machine à états `mode: 'select' | 'recap' | 'summary' | 'settings' | 'history' | 'cardio' | 'testMaxSetup'`. Cluster/EMOM/Normal se change pour la séance seulement (`methodOverrides`, jamais persisté) ; le 5/3/1 est un programme permanent, jamais overridable. L'écran le plus dense : zones de clic 44 px min.

**`SortableBlock.tsx`** (`DragHandle`, `SortableList`) est partagé par `WorkoutTab`, `SettingsPanel` et `SetupWizard` : vérifier les trois avant de le modifier.

**Image de séance partagée** (`useSessionShare.ts` + `sessionShareCard.ts` + `shareCard.ts`, `<canvas>`) : seul chemin de partage d'une séance, pour le bouton de fin de séance ET celui d'une séance enregistrée, jamais `navigator.share({ text })` (tests `sessionShare.test.tsx` et `e2e/partage.spec.ts`) ; couleurs lues via `getComputedStyle(...).getPropertyValue('--xxx')` ; pour l'alpha utiliser `` `hsl(${color} / 0.12)` `` (slash), jamais `hsla(${color}, 0.12)` (exception silencieuse). Tester en cliquant Partager après toute modif.

**UI** : `src/components/ui/` = shadcn vendored. Couleurs en HSL dans `src/index.css` (`--success`/`--destructive` réservés à progression/régression). `:focus-visible` est volontairement hors de tout `@layer` en tête de `src/index.css` (sinon `outline-none` de Tailwind l'emporte). PWA via `vite-plugin-pwa` (manifest dans `vite.config.ts`). Design via le skill `impeccable` (hook de détection dans `.impeccable/config.json`, ses ignores sont des faux positifs tranchés). Lisa aime le look néon actuel : réorganiser les fonctions et réutiliser les micro-interactions existantes, pas de nouvelle palette.

**Petites phrases d'encouragement** (demande de Lisa du 26/12/2026) : chercher et lui proposer des clins d'œil drôles et mignons, du monde de la salle, pour encourager ses amis. Plus c'est personnalisé, mieux c'est : prénom, exercice, record, palier, heure, retour après une pause. Garder ce qui les rend agréables : rares, courts, jamais de reproche, accordés au genre, et une seule phrase à la fois. Celles de fin de séance sont dans `src/lib/wink.ts` ; ne jamais afficher une donnée privée (poids de corps) à un ami.

## Données utilisateur : ne jamais les risquer
- Stockage local (`localStorage`) ; les données de Lisa et de ses amis vivent sur leurs iPhone (PWA). Avec un compte (en cours de validation), la copie en ligne Supabase fait référence : ne jamais risquer ni l'une ni l'autre.
- **Le compte fait foi** (décision du 03/12/2026, `docs/PLAN-COMPTES-CLOUD.md` §13) : le téléphone est mis à jour depuis le compte à l'ouverture, avec ses garde-fous : jamais si des séances attendent d'être envoyées, si la lecture échoue ou si le téléphone y perdrait. Ne jamais retirer ces garde-fous.
- Tout changement touchant `AppData`, `SessionLog`, `storage.ts`, `types.ts` ou une migration : rappeler l'export JSON de sauvegarde (plus aucun hook ne le fait : rester vigilant).
- Les séances sont liées à l'adresse du site : les amis migrent par export → import sur `muscu-lisa.fr` → création du compte.
