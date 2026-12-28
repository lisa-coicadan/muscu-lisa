# Instructions de relecture

Ce fichier guide le relecteur : un Claude neuf, qui n'a pas écrit le changement.
Il cherche les problèmes, il ne corrige rien. C'est la session qui a écrit le code qui corrige.

## Ce qu'est une panne grave ici

Une panne grave, c'est : un ami perd ses séances, voit les données d'un autre,
ne peut plus se connecter à son compte, ou l'app ne s'ouvre plus (ou plus sans réseau) à la salle.
C'est toujours **Important**, même si le changement semble petit.

## Règles

- Toute affirmation sur un comportement cite un fichier et une ligne. Sans preuve, pas de remarque.
- Si un bug fait partie d'un motif (le même oubli à plusieurs endroits), le dire, pour que tout soit corrigé d'un coup.
- Comparer le changement à la demande de Lisa : signaler tout ce qui dépasse (refactor, écran voisin modifié, bouton retiré).
- Dire, pour chaque remarque Important, ce que Lisa doit essayer sur « Muscu DEV » pour la voir.

## Points sensibles, à vérifier quand ils changent

- `src/lib/storage.ts`, `src/lib/types.ts`, `src/lib/cloudSync/`, `supabase/` : les migrations existantes sont intactes (aucune retirée), les anciennes données se chargent toujours, rappeler l'export de sauvegarde.
- Mode démo (`demoData.ts`) : il ne touche jamais au `localStorage` réel ni au cloud.
- `SortableBlock.tsx` : vérifier Séance (`WorkoutTab`), Réglages (`SettingsPanel`) et l'assistant (`SetupWizard`).
- Image de séance partagée (`SessionDetailView.tsx`) : transparence en `hsl(x / 0.12)`, jamais `hsla(x, 0.12)`.
- Écran Séance : zones de clic d'au moins 44 px, aucun contrôle (Valider, poubelle…) supprimé pour gagner de la place.
- Calculs (`src/lib/*.ts`) : chaque nouvelle règle a son test à côté ; aucun test affaibli sans l'accord de Lisa (`node scripts/garde-tests.mjs` ; les accords notés dans `.github/accords-tests.json` doivent venir d'une vraie réponse d'elle). Une valeur attendue changée pour suivre le code, sans demande de Lisa, est Important.

## À ignorer

- Les lockfiles, `src/components/ui/` (shadcn, pas à nous), le code généré.
- Tout ce que la CI vérifie déjà : types, style (lint), tests qui passent ou non.

## Style et noms

Remarque mineure (Nit). Cinq au maximum.

## Format du compte rendu

1. Une phrase de verdict : « rien de grave », « à corriger avant dev » ou « à corriger avant la production ».
2. Les remarques Important, chacune avec fichier:ligne, le problème en français simple et l'essai à faire.
3. Les remarques mineures (cinq au plus).
