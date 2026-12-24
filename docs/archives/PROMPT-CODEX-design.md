# Prompts pour Codex : revue design des écrans

À copier-coller dans Codex, **un à la fois**, dans cet ordre. Ouvre Codex dans le dossier du projet (là où se trouve `AGENTS.md`).

---

## Prompt 1 : brainstorm (aucun code modifié)

```
Lis AGENTS.md, CLAUDE.md et PRODUCT.md en entier. Puis lis .claude/skills/impeccable/SKILL.md (et les fichiers utiles de son dossier reference/), .claude/skills/frontend-design/SKILL.md et .claude/skills/apple-design/SKILL.md : ce sont mes guides de design, applique-les.

Contexte : c'est une PWA de suivi de musculation utilisée à la salle, d'une main, sur iPhone. Je veux que mes amis basculent bientôt sur la nouvelle version et qu'ils ressentent un vrai renouveau visuel. J'aime le thème sombre néon actuel (cyan / violet / magenta) : on garde l'identité, on ne change pas la palette, on réorganise et on soigne.

MODE BRAINSTORM : tu ne modifies AUCUN fichier et tu ne lances aucune commande qui écrit. Tu lis seulement.

1. Parcours chaque écran : premier démarrage (Onboarding), onglet Séance (src/components/WorkoutTab.tsx, lis-le par plages, il fait 4 200 lignes), Calendrier, Stats, Amis, Réglages, détail d'une séance, historique d'exercice, récap de fin de séance.
2. Pour chaque écran, donne : ce qui marche déjà, 2 ou 3 problèmes concrets (hiérarchie, densité, zones de clic < 44 px, cohérence entre écrans), et 2 propositions d'amélioration de niveaux différents (petite / ambitieuse).
3. Propose un classement par impact visuel pour un nouvel utilisateur, et par risque (ce qui touche la logique ou les données = risque élevé).
4. Pose-moi des questions, une à la fois, pour que je tranche. Ne décide pas à ma place.

Écris le résultat dans docs/idees/BRAINSTORM-DESIGN.md (c'est le seul fichier que tu as le droit de créer). Parle-moi en français simple, je ne lis pas le code.
```

---

## Prompt 2 : réaliser UN écran validé (à répéter écran par écran)

```
Lis AGENTS.md et docs/idees/BRAINSTORM-DESIGN.md. Je valide ces choix pour l'écran « <NOM DE L'ÉCRAN> » : <COLLE ICI TES CHOIX>.

Règles : modifie uniquement <FICHIERS DE CET ÉCRAN>, rien d'autre. Crée une branche locale codex/<nom-ecran>. Ne touche à aucun fichier interdit de AGENTS.md. Ne supprime aucun bouton fonctionnel. Zones de clic 44 px minimum.

Quand tu as fini : lance `npx tsc -p tsconfig.app.json --noEmit` et `npm test`, donne-moi le nombre de tests qui passent, démarre `npm run dev` et vérifie visuellement, puis explique-moi en français simple ce que tu as changé et ce que tu n'as PAS changé. Ne fais pas de git push.
```

---

## Comment l'utiliser (résumé)
1. Brainstorm d'abord : Codex lit, te questionne, tu réponds. Tu obtiens `docs/idees/BRAINSTORM-DESIGN.md`.
2. Tu choisis les 4 ou 5 écrans prioritaires. Un écran = une session Codex = une branche `codex/...`.
3. Tu regardes le résultat dans « Muscu DEV » (`git push` à faire plus tard avec Claude, ou toi : `git push origin codex/<nom>:dev`).
4. Tu dis « validé » à Claude quand il reviendra, pour enregistrer la validation (hook dev-gate).
