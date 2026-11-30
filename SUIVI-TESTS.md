# Suivi des modifications à tester

Une fiche par modification à essayer. **État au 30/11/2026, 15 h 57 :**

| Modifications | Dans git (GitHub) | Publiées dans l'app | Essayées sur iPhone |
|---|---|---|---|
| Fiches T01 à T25 (version du 30/11 à 11 h 29) | oui | oui, « Publish » fait dans Lovable | pas encore |
| T26, « ⋯ » sur la ligne du titre (fait dans une autre session) | commité sur le Mac, pas envoyé | non | non |
| T19, bouton « + / − » pour le 1RM assisté | commité sur le Mac, pas envoyé | non | non |

La version en ligne a été contrôlée en retrouvant dans ses fichiers des textes issus de ces changements. Ce contrôle ne remplace pas tes essais.

## Comment me faire tes retours

1. Teste une fiche, puis remplace `[ ]` par `[x]` devant la bonne réponse.
2. Si c'est ❌, écris pourquoi à la suite de la ligne qui commence par `>`.
3. Enregistre le fichier et écris-moi : « regarde mes retours dans le suivi ».

Tu peux aussi répondre directement dans la discussion, par exemple « T06 ❌, la bulle part trop loin ».

## Où tester

**Dans ton app installée sur iPhone**, les changements publiés sont disponibles : ferme-la complètement, rouvre-la et accepte la bannière « Nouvelle version disponible » si elle apparaît. Vérifie d'abord que tes séances passées sont là.

⚠️ **Ton app installée contient tes vraies données.** Une séance, un réglage, un poids ou un 1RM enregistré pendant un essai y reste. Pour les essais qui enregistrent quelque chose, utilise la démo.

**Avec la démo, sans risque pour tes données** :

1. Dans Safari sur l'iPhone, ouvre `https://musculisa.lovable.app`.
2. Si l'écran d'accueil s'affiche, touche « I'm a recruiter, view a demo ».
3. Avant d'essayer, vérifie que le bandeau « Demo mode — fictional data, nothing is saved » est bien affiché. S'il ne l'est pas, n'enregistre rien.

**Pour un changement pas encore publié**, depuis le Mac :

1. Garde ton Mac et ton iPhone sur le même réseau.
2. Sur le Mac, dans le dossier du projet, lance l'app :

```bash
npm run dev
```

3. Récupère l'adresse du Mac :

```bash
ipconfig getifaddr en0
```

4. Dans Safari sur l'iPhone, ouvre `http://ADRESSE:8080` en remplaçant `ADRESSE` par le résultat.
5. Choisis la démo (« I'm a recruiter, view a demo ») : données fictives, rien n'est enregistré, et tes vraies séances ne sont pas concernées.

**Sur l'ordinateur**, tu peux tester tout sauf les glissements de fermeture, qui demandent un écran tactile.

Je n'ai essayé aucune de ces méthodes depuis un iPhone. Les résultats « Attendu » ci-dessous décrivent ce qui doit se passer, pas ce qui a été confirmé sur ton téléphone.

---

## Gestes

### T01 · Fermer une page d'un petit coup sec

1. Ouvre les Réglages (roue dentée de l'écran Séance).
2. Pose le doigt tout au bord gauche et donne un petit coup bref vers la droite.
3. Rouvre les Réglages et fais cette fois un glissement lent et très court.
4. Recommence avec un glissement lent et long (environ un tiers de l'écran).
5. Fais un long glissement, puis repars vite vers la gauche avant de lâcher.

**Attendu :** le coup sec et le long glissement ferment ; le petit glissement lent et le retour vers la gauche laissent la page ouverte.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/swipe.ts`, `src/lib/momentum.ts`, `src/hooks/useSwipeToClose.ts`

### T02 · Glisser pour revenir en arrière sur les pages à flèche

Sur chaque page, glisse depuis le bord gauche vers la droite :

1. Calendrier, puis un jour (fais-le deux fois de suite : la deuxième ouverture doit s'afficher normalement).
2. Historique d'un exercice (icône horloge pendant une séance, ou depuis Stats).
3. Récap affiché après « Terminer la séance ».
4. Activité cardio, puis son récap (« Voir le récap »).
5. Préparation du test 1RM (« Tester un 1RM » pendant une séance).

**Attendu :** même effet que la flèche en haut à gauche. La vue d'un jour ne se fermait pas en glissant avant cette modification.

**Changement :** le formulaire cardio et le récap de fin de séance demandent maintenant confirmation si tu y as saisi quelque chose (voir T24). Fais ce test sans rien saisir.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SwipeBackScreen.tsx`, `src/components/CalendarTab.tsx`, `src/components/ExerciseHistory.tsx`, `src/components/SessionSummary.tsx`, `src/components/WorkoutTab.tsx`, `src/components/SettingsPanel.tsx`

### T03 · Glisser pendant une séance ou avec des réglages modifiés

1. Démarre une séance et glisse depuis le bord gauche.
2. Touche « Annuler ».
3. Dans les Réglages, modifie un nom de séance sans enregistrer, puis glisse.

**Attendu :** à chaque fois une confirmation s'affiche ; rien n'est quitté ni perdu sans ta réponse.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`, `src/components/SettingsPanel.tsx`, `src/hooks/useSwipeToClose.ts`

### T04 · Le geste ne gêne pas les autres commandes

1. Pendant une séance, déplace un exercice avec sa poignée (six petits points).
2. Fais glisser les curseurs (difficulté), y compris en partant de leur extrémité gauche.
3. Fais défiler une longue page vers le haut et le bas en partant du bord gauche.

**Attendu :** la poignée, les curseurs et le défilement fonctionnent comme avant, sans que la page parte sur le côté.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/hooks/useSwipeToClose.ts`

### T05 · Résistance quand on glisse dans le mauvais sens

1. Dans les Réglages, pose le doigt au bord gauche, va un peu vers la droite, puis tire loin vers la gauche.

**Attendu :** vers la gauche, la page cède un peu, de moins en moins, au lieu de bloquer net.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/swipe.ts`, `src/hooks/useSwipeToClose.ts`

### T06 · Lancer la bulle du minuteur

1. Démarre une séance.
2. Lance la bulle du minuteur d'un geste vif vers la gauche, en la lâchant avant le milieu de l'écran.
3. Lance-la en diagonale vers un coin du haut.
4. Déplace-la lentement, marque un arrêt, puis lâche.

**Attendu :** lancée, elle file vers le coin visé ; posée sans élan, elle va au coin le plus proche.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/RestTimer.tsx`, `src/lib/momentum.ts`

### T07 · La bulle glisse jusqu'à son coin avec un léger rebond

**Changement :** ajout d'un petit rebond à l'arrivée.

1. Lance la bulle et regarde son trajet puis son arrivée.
2. Relance-la et rattrape-la en plein vol.
3. Touche-la simplement pour l'ouvrir.
4. Facultatif : active « Réduire les animations » dans les réglages d'accessibilité de l'iPhone et relance-la.

**Attendu :** elle glisse sans saut, dépasse à peine son coin puis revient s'y poser. Elle s'arrête sous ton doigt si tu la rattrapes, et un simple appui ouvre toujours le minuteur. Avec « Réduire les animations », elle se range sans glisser. Sur un iPhone avant iOS 17.2, elle glisse sans rebond.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/RestTimer.tsx`, `src/lib/spring.ts`

### T24 · « Veux-tu vraiment quitter sans enregistrer ? »

1. Ouvre « Activité cardio » sans rien saisir, puis touche la flèche : tu reviens directement.
2. Rouvre, saisis une durée, touche la flèche, puis « Annuler » : la saisie est toujours là.
3. Recommence en glissant depuis le bord gauche, puis choisis « Oui, quitter sans enregistrer ».
4. Termine une séance ; sur le récap, écris une note, puis touche la flèche (et réessaie en glissant).
5. Confirme : tu reviens à la séance avec tes séries toujours validées.

**Attendu :** la confirmation n'apparaît que si tu as saisi ou modifié quelque chose, par la flèche comme par le glissement.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/LeaveConfirmDialog.tsx`, `src/components/WorkoutTab.tsx`, `src/components/SessionSummary.tsx`

### T25 · La page précédente visible sous celle qui glisse

1. Glisse lentement, sans lâcher, sur : un jour du calendrier, l'historique d'un exercice (depuis Stats et depuis une séance), l'activité cardio et son récap, le test 1RM, le récap de fin de séance, une séance en cours.
2. Avant de glisser, fais défiler la page de départ vers le bas : au retour, elle doit être au même endroit.
3. Lâche trop tôt pour que la page revienne en place.

**Attendu :** la page précédente apparaît dessous, assombrie, et s'éclaircit à mesure que tu avances. Au bout du geste, elle prend le relais sans clignotement. Les Réglages montraient déjà l'écran de dessous et ne changent pas.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SwipeBackScreen.tsx`, `src/components/ScreenUnderlay.tsx`, `src/components/RememberedScreen.tsx`, `src/hooks/useRememberedScreen.ts`, `src/hooks/useSwipeToClose.ts`, `src/lib/screenMemory.ts`, `src/components/CalendarTab.tsx`, `src/components/StatsTab.tsx`, `src/components/ExerciseHistory.tsx`

---

## Animations

### T08 · Le minuteur grandit depuis la bulle

1. Pendant une séance, ouvre puis ferme le minuteur.
2. Déplace la bulle dans un autre coin et recommence.

**Attendu :** le panneau grandit depuis la bulle et s'y replie, quel que soit le coin.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/RestTimer.tsx`, `tailwind.config.ts`

### T09 · Icône Lecture / Pause en fondu

1. Dans le minuteur de repos, touche Démarrer puis Pause.
2. Sur un exercice réglé en Cluster ou en EMOM, choisis « EMOM » et fais la même chose sur son minuteur (dans la démo : Réglages, programme « Force & Powerlifting », puis enregistre).

**Attendu :** l'icône se transforme dans un fondu un peu flou.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SwapIcon.tsx`, `src/components/RestTimer.tsx`, `src/components/EmomTimer.tsx`

### T10 · Pulsation à la validation d'une série

1. Valide une série, puis annule-la.
2. Change d'onglet et reviens sur la séance.

**Attendu :** la coche et le petit point de progression pulsent à la validation seulement, pas à l'annulation ni au retour sur l'onglet.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/CheckPulse.tsx`, `src/components/SetDots.tsx`, `src/components/WorkoutTab.tsx`, `tailwind.config.ts`

### T11 · Grande coche après l'enregistrement

1. Termine une séance puis touche « Enregistrer la séance ».

**Attendu :** une grande coche verte apparaît environ une seconde et disparaît seule, sans bloquer l'écran.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SavedCheckOverlay.tsx`, `src/components/WorkoutTab.tsx`, `tailwind.config.ts`

### T12 · Célébration d'un nouveau niveau

1. Dans la démo, démarre la séance « Push », mets 80 kg à la première série des dips lestés et valide les séries des dips.
2. Touche « Terminer la séance ».

**Attendu :** le récap s'ouvre en haut de page ; si l'encart « Nouveau niveau ! » s'affiche, il rebondit une fois avec des éclats colorés.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/LevelUpSparks.tsx`, `src/components/SessionSummary.tsx`, `src/components/WorkoutTab.tsx`, `tailwind.config.ts`

### T13 · Changement d'écran en fondu rapide

1. Passe plusieurs fois entre Calendrier, Séance et Stats.
2. Ouvre une séance passée et l'historique d'un exercice.

**Attendu :** les écrans apparaissent dans un fondu court, sans remonter depuis le bas. Exception voulue : quand tu reviens en arrière en glissant, la page est déjà là, sans fondu (voir T25).

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `tailwind.config.ts`, `src/components/CalendarTab.tsx`, `src/components/WorkoutTab.tsx`, `src/components/StatsTab.tsx`, `src/components/SessionDetailView.tsx`, `src/components/SessionSummary.tsx`, `src/components/ExerciseHistory.tsx`

### T14 · Fenêtres de confirmation

1. Fais apparaître une confirmation (par exemple en quittant une séance).

**Attendu :** le fond s'assombrit en fondu et la fenêtre avance légèrement.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/index.css`, `tailwind.config.ts`

---

## Écrans et saisie

### T15 · Fermer « Supprimer la séance ? » en touchant à côté

1. Ouvre une séance passée et touche la corbeille.
2. Touche en dehors de la fenêtre.

**Attendu :** la fenêtre se ferme et la séance n'est pas supprimée. Un appui à l'intérieur de la fenêtre ne la ferme pas.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SessionDetailView.tsx`

### T16 · Graphiques affichés directement

1. Parcours les graphiques de Stats et de l'historique d'un exercice.

**Attendu :** les courbes et les barres sont là d'emblée, sans se dessiner progressivement.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/StatsTab.tsx`, `src/components/ExerciseHistory.tsx`

### T17 · Stats : le haut d'abord

1. Ouvre l'onglet Stats.

**Attendu :** le haut (poids, records) s'affiche en premier ; des blocs gris peuvent apparaître un instant avant les graphiques.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/StatsTab.tsx`

### T18 · Milliers séparés dans les tonnages

1. Regarde le total en kg du récap de fin de séance et d'une séance passée.
2. Dans Stats, touche un point de la courbe « Tonnage par séance ».
3. Partage le récap d'une séance passée et regarde l'image.

**Attendu :** les grands nombres s'écrivent « 4 762 » et non « 4762 ».

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/formatLoad.ts`, `src/components/SessionSummary.tsx`, `src/components/SessionDetailView.tsx`, `src/components/StatsTab.tsx`

### T19 · Virgule pour le poids du corps et le 1RM

**Mise à jour du 30/11 :** un bouton « + / − » a été ajouté à côté du poids du 1RM pour les tractions et les dips, car le clavier à virgule de l'iPhone n'a normalement pas de touche « − ». Pas encore publié.

1. Dans les Réglages, saisis un poids du corps avec une virgule (62,5), enregistre, rouvre.
2. Ajoute un vrai 1RM avec une virgule, depuis Stats (« +1RM ») puis depuis l'historique d'un exercice.
3. Pour des tractions ou des dips, touche « + » pour le passer en « − » (assistance), saisis un poids et enregistre.
4. Si le rappel de pesée s'affiche sur l'écran Séance, essaie aussi la virgule.
5. Au tout premier démarrage de l'app, l'étape du poids accepte aussi la virgule.

**Attendu :** le poids du corps enregistré est exactement celui tapé, et un poids à 0 n'est pas enregistré. Pour un 1RM, le bouton « + / − » n'apparaît que sur les exercices au poids du corps ; une assistance donne un total inférieur à ton poids.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/decimalInput.ts`, `src/components/SignedWeightInput.tsx`, `src/components/SettingsPanel.tsx`, `src/components/StatsTab.tsx`, `src/components/ExerciseHistory.tsx`, `src/components/WorkoutTab.tsx`, `src/components/SetupWizard.tsx`

### T20 · « Tester un 1RM » en lien discret

1. Démarre une séance avec un mouvement de force (par exemple un développé couché).

**Attendu :** un lien gris souligné « Tester un 1RM » remplace la grande bannière orange, et ouvre toujours la préparation du test.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T21 · Boutons secondaires en contour cyan

**Mise à jour :** « Drop set » et « Lier » sont maintenant dans le menu « ⋯ » (voir T23).

1. Pendant une séance, regarde « Échauffement », « Ajouter une série » et « Ajouter un exercice ».
2. Active « Drop set » depuis « ⋯ » et regarde les boutons « + Drop set » qui apparaissent sous les séries.
3. Sur un superset, regarde le bouton « Délier ».

**Attendu :** tous ces boutons ont le même contour cyan et se remplissent brièvement quand on les touche. Ils restent faciles à toucher. Ce style n'est appliqué qu'à l'écran de séance.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/index.css`, `src/components/WorkoutTab.tsx`

### T22 · Séances repliées dans les Réglages

1. Ouvre les Réglages.
2. Ouvre une séance, modifie un exercice, replie-la, enregistre, puis vérifie la modification.
3. Ajoute un type de séance.

**Attendu :** les séances sont repliées avec leur nombre d'exercices ; la nouvelle s'ouvre d'office ; replier ne perd rien.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SettingsPanel.tsx`

---

## Carte d'exercice

### T23 · Menu « ⋯ » sur les cartes d'exercice

**Changement :** Drop set, Lier, Unilatéral / équipement, Note et RPE sont rangés dans un menu « ⋯ ». La poignée, l'historique et le renommage restent visibles, tout comme « Délier » sur un superset.

1. Démarre une séance et touche « ⋯ » sur une carte d'exercice.
2. Essaie chaque ligne : Drop set, Lier, Unilatéral / équipement, Note, Noter le RPE.
3. Ferme le menu et regarde ce qui reste signalé sur la carte.
4. Refais-le sur une carte 5/3/1, Cluster ou EMOM, puis sur un superset.

**Attendu :** chaque action fonctionne comme avant, avec un toucher de plus. Menu fermé, un point cyan signale une note, un RPE ou un mode activé, et la valeur du RPE reste écrite à côté de « ⋯ ». Sur les mouvements Force (squat, développé couché, tractions…), il n'y a pas de RPE à saisir dans le menu : il se note série par série.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/ExerciseMenu.tsx`, `src/components/WorkoutTab.tsx`

### T26 · « ⋯ » sur la ligne du titre

**Changement :** sur une carte d'exercice classique, « ⋯ » remonte sur la ligne du nom, à droite du crayon. Le nom a moins de place : un nom long est coupé par « … ».

1. Démarre une séance avec un exercice au nom long, par exemple « Développé militaire machine ».
2. Regarde la première ligne de la carte.
3. Touche le crayon, puis « ⋯ », et fais glisser la carte par sa poignée.

**Attendu :** poignée, historique, nom, crayon et « ⋯ » sont sur une seule ligne ; chaque bouton répond comme avant ; le nom reste reconnaissable.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

<!-- journal-auto:debut (rempli par le hook, ne pas modifier) -->
## ⏳ Modifications pas encore décrites

_Rien en attente : chaque modification a sa fiche._
<!-- journal-auto:fin -->
