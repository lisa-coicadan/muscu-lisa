# Fiches de test détaillées (référence)

Ce fichier garde, pour chaque modification, les étapes complètes et le résultat attendu. **Tu n'as pas besoin de le lire** : le programme d'essai à suivre est dans `docs/archives/SUIVI-TESTS.md`. Les protections du projet (`.claude/hooks/test-journal` et `.claude/hooks/dev-gate`) lisent ce fichier pour savoir quelles modifications ont une fiche et quoi faire essayer avant un envoi vers `main`.

Dans les fiches, « Muscu TEST » veut dire « Muscu DEV » (`dev.muscu-lisa.fr`) et `01` à `07` sont les fichiers du dossier « Données de test Muscu » (fabriqués par `npx vite-node donnees-test/generer.ts`).

## Parcours avec les données de test

### D01 · Installer et charger le jeu complet

1. Installe « Muscu TEST » et importe `01-complet.json`.
2. Ferme complètement l'app puis rouvre-la.

**Attendu :** tu arrives sur l'écran Séance ; les données sont toujours là après réouverture. Depuis les Réglages, la confirmation d'import annonce « 144 séances » et « 10 types de séance ».

- [x] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Testé le 02/12/2026 dans « Muscu DEV » : ça marche (tes mots : « j'ai testé D01 à D07 »).

### D02 · Écran Séance à l'ouverture

1. Avec `01`, lis l'écran Séance de haut en bas sans rien toucher.

**Attendu :** rappel « Poids à jour ? » (62.4 kg en exemple) ; deload recommandé avec deux raisons (environ 7 semaines depuis le dernier, « 3 des 5 dernières séances « À plat » ou « En dessous » ») ; plus de cartes 5/3/1 sur cet écran (voir T55) ; « 🎯 Tester un 1RM » au-dessus de « Squat lourd » ; cinq séances à démarrer, sans « Séance masquée ».

- [x] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Testé le 02/12/2026 dans « Muscu DEV » : ça marche (tes mots : « j'ai testé D01 à D07 »).

### D03 · Accepter, repousser ou refuser le deload

1. Touche « Plus tard » : la proposition disparaît. Réimporte `01`.
2. Touche « Accepter », garde « Les deux » et « Moyen », puis « Confirmer ».
3. Démarre « Squat lourd », puis quitte en supprimant la séance. Réimporte `01`.
4. Touche « Pas besoin ».

**Attendu :** après « Accepter », les 5/3/1 passent en semaine 4 (Squat 32 / 40 / 47,5 kg) et les cinq séances portent « Deload ». Dans « Squat lourd » : Fentes 13 kg, Leg press 92,5 kg, Mollets 42,5 kg, avec 2 séries chacun. « Pas besoin » retire la proposition sans rien alléger.

- [x] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Testé le 02/12/2026 dans « Muscu DEV » : ça marche (tes mots : « j'ai testé D01 à D07 »).

### D04 · « Squat lourd » : 5/3/1, Cluster, note, échauffement

1. Démarre « Squat lourd ».
2. Regarde le Squat, le Développé militaire (Cluster), puis les Fentes.
3. Ajoute un échauffement au Squat, valide-le, puis supprime-le.
4. Valide la première série de Squat et note son RPE avec le curseur.
5. Passe le Développé militaire en « EMOM », puis « Normal », puis « Cluster ».

**Attendu :** Cluster : 3 séries de 30 × 2, 31 × 2, 32 × 1, 32 × 1, repos 15 s et 2 min. Les Fentes affichent la note « Garder le buste droit, essayer 16 kg la prochaine fois » et sont à 14 kg. Leg press 100 kg, Mollets 45 kg. Changer de méthode ne vaut que pour cette séance.

- [x] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Testé le 02/12/2026 dans « Muscu DEV » : ça marche (tes mots : « j'ai testé D01 à D07 »).

### D05 · « Bench lourd » : superset, drop set, RPE faible

1. Démarre « Bench lourd ».
2. Valide une série du superset Rowing barre + Curl haltères.
3. Descends jusqu'à « Curl pupitre ».
4. Note son RPE par « ⋯ ».

**Attendu :** Rowing 45 kg, Curl 10 kg suivi d'un drop à 8 kg × 8, sur 4 séries. « Curl pupitre » affiche « RPE faible la dernière fois (5/10) » ; la bannière disparaît dès que tu notes un RPE.

- [x] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Testé le 02/12/2026 dans « Muscu DEV » : ça marche (tes mots : « j'ai testé D01 à D07 »).

### D06 · « Street lifting » : poids du corps, assistance, AMRAP

1. Démarre « Street lifting ».
2. Regarde les cinq exercices, puis touche le « + » ou « − » devant un poids.
3. Saisis un nombre de répétitions aux Pompes et valide.

**Attendu :** Dips à 8 kg × 6, chaque série suivie d'un drop à 7 kg × 4 ; Tractions à 5 kg ; Muscle up à 0 ; Pompes à 0 avec les répétitions vides (maximum à saisir) ; Tractions assistées à −15 kg avec le signe « − ».

- [x] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Testé le 02/12/2026 dans « Muscu DEV » : ça marche (tes mots : « j'ai testé D01 à D07 »).

### D07 · Jour de test 1RM

1. Démarre « Squat lourd » et touche « Tester un 1RM ».
2. Coche « Squat » puis « Lancer le test ».
3. Valide « Ouverture » avec un RPE de 7 et lis le conseil.
4. Marque « Le PR » comme raté, lis le message, puis « Annuler le test ».

**Attendu :** la charge cible proposée est 87,5 kg (dernier vrai 1RM). Rampe : 31 × 9, 45 × 5, 52,5 × 3, 60 × 2, 70 × 1, 80 × 1, 87,5 × 1. L'annulation rend les séries normales.

- [x] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Testé le 02/12/2026 dans « Muscu DEV » : ça marche (tes mots : « j'ai testé D01 à D07 »).

### D08 · Calendrier

1. Ouvre le Calendrier et regarde aujourd'hui.
2. Touche le jour d'il y a 8 jours.
3. Recule jusqu'aux jours orange, il y a environ six semaines.
4. Regarde dans 2, 5 et 9 jours (change de mois si besoin).
5. Sur un jour futur libre, planifie une séance, puis retire-la.

**Attendu :** aujourd'hui : test 1RM prévu sur « Squat lourd ». Il y a 8 jours : deux séances et deux activités cardio. Les jours de deload sont orange. Prévus : « Bench lourd » à +2, « Deadlift & tractions » à +5, test 1RM « Street lifting » à +9. Le jour prévu d'il y a 3 jours a disparu : seule la séance réellement faite reste.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

### D09 · Stats : records

1. Ouvre Stats et compare les « Records Force ».
2. Parcours les graphiques avec « 1 mois », « 3 mois », « Tout » et les filtres.

**Attendu :** poids 62.4 kg. 1RM théorique puis vrai 1RM : Squat 82,2 / 87,5 ; Développé couché 56,8 / 55 ; Soulevé de terre 105 / 112,5 ; Tractions 17 / pdc +11,2 ; Dips 22,1 / pdc +22,8 ; Muscle up 6,2 / pdc −10 ; Hip thrust 85,3 sans vrai 1RM ; « Soulevé sumo » sans série.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

### D10 · Historique : variantes d'un même exercice

1. Dans Stats, cherche « developpe couche » (sans accents) et ouvre le résultat.
2. Ouvre ensuite l'historique des « Tractions lestées ».

**Attendu :** au développé couché, « Barre » et « Haltères » sont séparés, et « Dev couché » est rangé avec la barre. Aux tractions, les séries assistées sont à part et le vrai 1RM s'écrit « pdc +11,2 kg ». Voir aussi T30 et T32.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

### D11 · Cardio, programmes, sauvegarde

1. Écran Séance > « Activité cardio » : Course à pied, 30 min, 5 km, puis « Voir le récap ». Reviens sans valider.
2. Dans le calendrier, ouvre les activités d'il y a 4, 6 et 15 jours.
3. Réglages : choisis « Programme vide », enregistre. Puis « Hypertrophie PPL », enregistre. Puis reviens à « Force 5/3/1 ».
4. Réglages > « Exporter ». Puis « Réinitialiser l'app » et réimporte le fichier exporté depuis le premier écran.

**Attendu :** récap : « Mieux que la dernière fois », 6min00/km, ▲ 1 %, distance ▼ 4 %. Il y a 4 jours : natation affichée « 1200 m » ; il y a 6 jours : vélo sans distance ; il y a 15 jours : « Escalade ». « Programme vide » affiche « Aucune séance configurée » ; « Hypertrophie PPL » affiche Push, Pull, Legs. Au retour sur Force, dis-moi si « Séance masquée » réapparaît (d'après le code, oui). Après réimport, tu retrouves le même nombre de séances.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

### D12 · Séance en cours et deload actif (`02`)

1. Fabrique les fichiers juste avant, puis importe `02-seance-en-cours-et-deload.json`.
2. Sur l'écran Séance, touche « Reprendre ».
3. Quitte en gardant le brouillon, ferme complètement l'app, rouvre.
4. Enfin, dans les Réglages > « Semaine de deload », désactive le deload.

**Attendu :** bannière « Séance en cours — Bench lourd » (environ 35 min, plus le temps écoulé depuis la fabrication). À la reprise : développé couché en semaine 4, 20 et 25 kg validés, 30 kg à faire ; superset de 2 séries (Rowing 40 kg, Curl 9 kg puis drop 7 kg) ; RPE 6/10 sur Curl pupitre. Tout est conservé après réouverture. Pas de rappel de pesée ni de proposition de deload.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

### D13 · Cas limites (`03`)

1. Importe `03-cas-limites.json` et parcours les trois onglets.
2. Démarre « Séance sans exercice », puis quitte-la.
3. Démarre la séance au nom très long et la séance « Superset et drop sets ».
4. Dans le calendrier, ouvre le jour d'il y a 4 jours, puis celui d'il y a 30 jours.
5. Dans Stats, ouvre l'historique du Squat, puis des Dips lestés.

**Attendu :** rien ne déborde de l'écran et rien ne plante. 5/3/1 en semaine 4, cycle 12 : Squat 87,5 / 110 / 130 kg, « sdt » 105 / 130 / 155 kg. Il y a 4 jours : quatre séances et trois activités. Il y a 30 jours : « Séance d'un type supprimé » reste consultable. Cardio « 0/0 ». Squat : record de France -120 kg (345 kg). Dips : record de France dépassé.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

### D14 · Ancienne sauvegarde (`04`)

1. App déjà remplie, importe `04-ancien-format.json` par les Réglages (l'import depuis le premier écran est testé en T33).
2. Regarde l'écran Séance, puis ouvre les séances passées.

**Attendu :** annonce « Nouveau : suivi des records Force » ; un exercice « 5/3/1 Squat », cycle 2, semaine 3 : 52,5 / 60 / 67,5 kg ; programme « Mon programme » ; 8 séances avec les RPE 2, 4, 6, 8, 10, 6, 8, 10 sur 10 ; aucun jour prévu.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

### D15 · App sans historique (`05`)

1. Importe `05-debut-sans-historique.json` et parcours les trois onglets.
2. Termine une toute première séance.

**Attendu :** Stats affiche « Termine ta première séance pour voir tes stats ici ! » et invite à choisir les exercices Force ; compteurs à zéro. Après la première séance, les stats apparaissent sans erreur.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

### D16 · Fichiers refusés (`06`, `07`)

1. Réimporte `01`, puis tente d'importer `06-fichier-abime.json`.
2. Tente `07-mauvais-fichier.json`.

**Attendu :** « Import impossible » à chaque fois, avec « JSON illisible » puis « Structure inattendue ». Tes données de test ne bougent pas.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

---

## Gestes

### T01 · Fermer une page d'un petit coup sec

1. Ouvre les Réglages (roue dentée de l'écran Séance).
2. Pose le doigt tout au bord gauche et donne un petit coup bref vers la droite.
3. Rouvre les Réglages et fais cette fois un glissement lent et très court.
4. Recommence avec un glissement lent et long (environ un tiers de l'écran).
5. Fais un long glissement, puis repars vite vers la gauche avant de lâcher.

**Avec les données de test (`01`) :** les Réglages contiennent quatre programmes et cinq séances actives, la page est donc assez longue.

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

**Avec les données de test (`01`) :** au calendrier, le jour d'il y a 8 jours (deux séances, deux cardios) ; dans Stats, l'historique du « Développé couché » ; en séance, « Squat lourd » pour le test 1RM.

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

**Avec les données de test (`01`) :** démarre « Squat lourd » ; dans les Réglages, renomme « Corps entier ».

**Attendu :** à chaque fois une confirmation s'affiche ; rien n'est quitté ni perdu sans ta réponse.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`, `src/components/SettingsPanel.tsx`, `src/hooks/useSwipeToClose.ts`

### T04 · Le geste ne gêne pas les autres commandes

1. Pendant une séance, déplace un exercice avec sa poignée (six petits points).
2. Fais glisser les curseurs (difficulté), y compris en partant de leur extrémité gauche.
3. Fais défiler une longue page vers le haut et le bas en partant du bord gauche.

**Avec les données de test (`01`) :** « Corps entier » (12 exercices) pour la poignée et le défilement ; un curseur RPE sur « Squat lourd ».

**Attendu :** la poignée, les curseurs et le défilement fonctionnent comme avant, sans que la page parte sur le côté.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/hooks/useSwipeToClose.ts`

### T05 · Résistance quand on glisse dans le mauvais sens

1. Dans les Réglages, pose le doigt au bord gauche, va un peu vers la droite, puis tire loin vers la gauche.

**Avec les données de test (`01`) :** aucune préparation particulière.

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

**Avec les données de test (`01`) :** démarre « Bench lourd » ; le repos est réglé sur 45 secondes.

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

**Avec les données de test (`01`) :** même séance que T06.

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

**Avec les données de test (`01`) :** l'activité cardio, puis « Street lifting » avec une série validée.

**Attendu :** la confirmation n'apparaît que si tu as saisi ou modifié quelque chose, par la flèche comme par le glissement.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/LeaveConfirmDialog.tsx`, `src/components/WorkoutTab.tsx`, `src/components/SessionSummary.tsx`

### T25 · La page précédente visible sous celle qui glisse

1. Glisse lentement, sans lâcher, sur : un jour du calendrier, l'historique d'un exercice (depuis Stats et depuis une séance), l'activité cardio et son récap, le test 1RM, le récap de fin de séance, une séance en cours.
2. Avant de glisser, fais défiler la page de départ vers le bas : au retour, elle doit être au même endroit.
3. Lâche trop tôt pour que la page revienne en place.

**Avec les données de test (`01`) :** le jour d'il y a 8 jours ; l'historique du « Développé couché » ; la séance « Corps entier ».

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

**Avec les données de test (`01`) :** démarre « Bench lourd ».

**Attendu :** le panneau grandit depuis la bulle et s'y replie, quel que soit le coin.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/RestTimer.tsx`, `tailwind.config.ts`

### T09 · Icône Lecture / Pause en fondu

1. Dans le minuteur de repos, touche Démarrer puis Pause.
2. Sur un exercice réglé en Cluster ou en EMOM, choisis « EMOM » et fais la même chose sur son minuteur (séance « Deadlift & tractions », exercice « Tractions lestées »).

**Attendu :** l'icône se transforme dans un fondu un peu flou.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SwapIcon.tsx`, `src/components/RestTimer.tsx`, `src/components/EmomTimer.tsx`

### T10 · Pulsation à la validation d'une série

1. Valide une série, puis annule-la.
2. Change d'onglet et reviens sur la séance.

**Avec les données de test (`01`) :** « Squat lourd ».

**Attendu :** la coche et le petit point de progression pulsent à la validation seulement, pas à l'annulation ni au retour sur l'onglet.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/CheckPulse.tsx`, `src/components/SetDots.tsx`, `src/components/WorkoutTab.tsx`, `tailwind.config.ts`

### T11 · Grande coche après l'enregistrement

1. Termine une séance puis touche « Enregistrer la séance ».

**Avec les données de test (`01`) :** « Street lifting », puis réimporte `01`.

**Attendu :** une grande coche verte apparaît environ une seconde et disparaît seule, sans bloquer l'écran.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SavedCheckOverlay.tsx`, `src/components/WorkoutTab.tsx`, `tailwind.config.ts`

### T12 · Célébration d'un nouveau niveau

1. Avec `01`, démarre « Street lifting », mets **35 kg** à la première série des Dips lestés et valide cette série.
2. Touche « Terminer la séance ».

**Avec les données de test (`01`) :** le récap doit annoncer « Dips lestés — top 15 %, niveau Avancé » et « Plus que 30 kg » pour le record de France. Réimporte `01` ensuite.

**Attendu :** le récap s'ouvre en haut de page ; si l'encart « Nouveau niveau ! » s'affiche, il rebondit une fois avec des éclats colorés.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/LevelUpSparks.tsx`, `src/components/SessionSummary.tsx`, `src/components/WorkoutTab.tsx`, `tailwind.config.ts`

### T13 · Changement d'écran en fondu rapide

1. Passe plusieurs fois entre Calendrier, Séance et Stats.
2. Ouvre une séance passée et l'historique d'un exercice.

**Avec les données de test (`01`) :** la séance d'hier et l'historique du « Squat ».

**Attendu :** les écrans apparaissent dans un fondu court, sans remonter depuis le bas. Exception voulue : quand tu reviens en arrière en glissant, la page est déjà là, sans fondu (voir T25).

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `tailwind.config.ts`, `src/components/CalendarTab.tsx`, `src/components/WorkoutTab.tsx`, `src/components/StatsTab.tsx`, `src/components/SessionDetailView.tsx`, `src/components/SessionSummary.tsx`, `src/components/ExerciseHistory.tsx`

### T14 · Fenêtres de confirmation

1. Fais apparaître une confirmation (par exemple en quittant une séance).

**Avec les données de test (`01`) :** quitte « Squat lourd ».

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

**Avec les données de test (`01`) :** la séance « Street lifting » d'hier.

**Attendu :** la fenêtre se ferme et la séance n'est pas supprimée. Un appui à l'intérieur de la fenêtre ne la ferme pas.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SessionDetailView.tsx`

### T16 · Graphiques affichés directement

1. Parcours les graphiques de Stats et de l'historique d'un exercice.

**Avec les données de test (`01`) :** Stats, puis l'historique du « Développé couché ».

**Attendu :** les courbes et les barres sont là d'emblée, sans se dessiner progressivement.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/StatsTab.tsx`, `src/components/ExerciseHistory.tsx`

### T17 · Stats : le haut d'abord

1. Ouvre l'onglet Stats.

**Avec les données de test (`01`) :** 144 séances à afficher.

**Attendu :** le haut (poids, records) s'affiche en premier ; des blocs gris peuvent apparaître un instant avant les graphiques.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/StatsTab.tsx`

### T18 · Milliers séparés dans les tonnages

1. Regarde le total en kg du récap de fin de séance et d'une séance passée.
2. Dans Stats, touche un point de la courbe « Tonnage par séance ».
3. Partage le récap d'une séance passée et regarde l'image.

**Avec les données de test (`01`) :** la séance « Corps entier » d'il y a 12 jours ; avec `03`, les totaux sont encore plus grands. Le partage de l'étape 3 se vérifie dans la démo en ligne : dans « Muscu TEST », d'après le code, l'image est téléchargée au lieu d'ouvrir la feuille de partage.

**Attendu :** les grands nombres s'écrivent « 4 762 » et non « 4762 ».

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/formatLoad.ts`, `src/components/SessionSummary.tsx`, `src/components/SessionDetailView.tsx`, `src/components/StatsTab.tsx`

### T19 · Virgule pour le poids du corps et le 1RM

**Mise à jour du 30/11 :** un bouton « + / − » a été ajouté à côté du poids du 1RM pour les tractions et les dips, car le clavier à virgule de l'iPhone n'a normalement pas de touche « − ». Publié avec la version 1.70.

1. Dans les Réglages, saisis un poids du corps avec une virgule (62,5), enregistre, rouvre.
2. Ajoute un vrai 1RM avec une virgule, depuis Stats (« +1RM ») puis depuis l'historique d'un exercice.
3. Pour des tractions ou des dips, touche « + » pour le passer en « − » (assistance), saisis un poids et enregistre.
4. Si le rappel de pesée s'affiche sur l'écran Séance, essaie aussi la virgule.
5. Au tout premier démarrage de l'app, l'étape du poids accepte aussi la virgule.

**Avec les données de test (`01`) :** le rappel de pesée est affiché dès l'import ; « +1RM » dans Stats sur « Dips lestés ». Pour l'étape 5, utilise « Réinitialiser l'app » dans « Muscu TEST » uniquement.

**Attendu :** le poids du corps enregistré est exactement celui tapé, et un poids à 0 n'est pas enregistré. Pour un 1RM, le bouton « + / − » n'apparaît que sur les exercices au poids du corps ; une assistance donne un total inférieur à ton poids.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/decimalInput.ts`, `src/components/SignedWeightInput.tsx`, `src/components/SettingsPanel.tsx`, `src/components/StatsTab.tsx`, `src/components/ExerciseHistory.tsx`, `src/components/WorkoutTab.tsx`, `src/components/SetupWizard.tsx`

### T20 · « Tester un 1RM » en lien discret

1. Démarre une séance avec un mouvement de force (par exemple un développé couché).

**Avec les données de test (`01`) :** « Bench lourd ».

**Attendu :** un lien gris souligné « Tester un 1RM » remplace la grande bannière orange, et ouvre toujours la préparation du test.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T21 · Boutons secondaires en contour cyan

**Mise à jour :** le drop set et le superset se règlent dans le pop-up « ⋯ » (voir T50). Il n'y a plus de bouton « + Drop set » sous les séries.

1. Pendant une séance, regarde « Échauffement », « Ajouter une série » et « Ajouter un exercice ».
2. Dans « ⋯ », touche un numéro de série sous « Ajouter un drop set après la série ».
3. Sur un superset, regarde le bouton « Délier ».

**Avec les données de test (`01`) :** « Street lifting » pour le drop set ; « Bench lourd » pour « Délier ».

**Attendu :** tous ces boutons ont le même contour cyan et se remplissent brièvement quand on les touche. Ils restent faciles à toucher. Ce style n'est appliqué qu'à l'écran de séance.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/index.css`, `src/components/WorkoutTab.tsx`

### T22 · Séances repliées dans les Réglages

1. Ouvre les Réglages.
2. Ouvre une séance, modifie un exercice, replie-la, enregistre, puis vérifie la modification.
3. Ajoute un type de séance.

**Avec les données de test (`01`) :** les cinq séances de « Force 5/3/1 », de 5 à 12 exercices.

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

**Avec les données de test (`01`) :** « Curl pupitre » (carte classique), « Squat lourd » (5/3/1 et Cluster), « Deadlift & tractions » (EMOM), « Bench lourd » (superset).

**Attendu :** chaque action fonctionne comme avant, avec un toucher de plus. Menu fermé, un point cyan signale une note, un RPE ou un mode activé, et la valeur du RPE reste écrite à côté de « ⋯ ». Sur les mouvements Force (squat, développé couché, tractions…), il n'y a pas de RPE à saisir dans le menu : il se note série par série.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/ExerciseMenu.tsx`, `src/components/WorkoutTab.tsx`

### T26 · « ⋯ » sur la ligne du titre

**Changement :** sur une carte d'exercice classique, « ⋯ » remonte sur la ligne du nom, à droite du crayon. Le nom a moins de place : un nom long est coupé par « … ».

1. Avec `01`, démarre « Corps entier » et va à « Élévations latérales haltères assise sur banc incliné ».
2. Regarde la première ligne de la carte.
3. Touche le crayon, puis « ⋯ », et fais glisser la carte par sa poignée.

**Attendu :** poignée, historique, nom, crayon et « ⋯ » sont sur une seule ligne ; chaque bouton répond comme avant ; le nom reste reconnaissable.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T27 · Crayon collé à « ⋯ »

**Changement (publié le 30/11/2026, version 1.73) :** le crayon se rapproche de « ⋯ » pour laisser plus de place au nom de l'exercice. Sa zone tactile garde la même taille et recouvre la toute fin du nom.

1. Avec `01`, dans « Muscu TEST », démarre « Bench lourd » : « Développé couché haltères » et « Développé militaire machine ».
2. Regarde si le nom s'affiche en entier.
3. Touche plusieurs fois le crayon, puis « ⋯ », d'une seule main.

**Attendu :** le nom est entier sur un iPhone de largeur courante ; le crayon ouvre le renommage et « ⋯ » ouvre le menu, sans confusion entre les deux.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T28 · Export de la sauvegarde par la feuille de partage

**Changement (publié le 30/11/2026, version 1.73) :** « Exporter » ouvre la feuille de partage de l'iPhone, avec un téléchargement en secours. Le message n'affirme plus que le fichier est enregistré.

**À faire après publication, dans ton app habituelle** (la feuille de partage ne fonctionne pas dans « Muscu TEST »). Avant de publier, fais un export avec la version actuelle. Exporter ne modifie rien ; **n'importe aucun fichier** pendant cet essai.

1. Réglages > « Sauvegarde et mise à jour » > « Exporter ».
2. Choisis « Enregistrer dans Fichiers », puis ouvre l'app Fichiers.
3. Recommence et referme la feuille de partage sans rien choisir.

**Attendu :** la feuille de partage s'ouvre ; le fichier `muscu-lisa-…json` est bien dans Fichiers et sa taille n'est pas nulle ; après fermeture, le message dit « Export annulé ».

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/backupFile.ts`, `src/components/SettingsPanel.tsx`

### T29 · Annonce du changement d'adresse (éteinte)

**Changement (publié le 30/11/2026, version 1.73) :** un bandeau et une grande fenêtre annoncent `muscu-lisa.fr`. Ils restent éteints jusqu'à ton « on valide la migration ». Un conseil d'installation apparaîtra sur la nouvelle adresse ouverte dans Safari.

1. Dans **Safari** (pas l'icône), tape `http://ADRESSE:8080/?apercu-migration` (voir « Où tester »).
2. Lis la fenêtre, touche « Fermer », puis « Voir les étapes ».
3. Ouvre la démo, démarre une séance, ferme la fenêtre. Touche `muscu-lisa.fr` : la page s'ouvre ailleurs (elle restera vide ou en erreur tant que le domaine n'est pas relié).
4. Tape ensuite `http://ADRESSE:8080/?apercu-installation`, puis l'adresse sans rien après `8080`.

**Attendu :** les textes sont clairs pour tes amis ; la fenêtre revient au démarrage d'une séance ; le bandeau disparaît pendant la séance ; avec `apercu-installation`, le conseil s'affiche en haut ; sans rien après `8080`, aucune annonce.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/migration.ts`, `src/components/MigrationNotice.tsx`, `src/App.tsx`, `src/components/WorkoutTab.tsx`

## Corrections des anomalies

### T30 · Une tentative ratée n'est plus un record

**Changement (pas encore publié) :** une série marquée ratée ne compte plus dans le record, le niveau, la courbe, « Nouveau niveau ! », ni « Dernière » et « Max » sur la carte d'exercice. Elle reste visible dans l'historique avec l'étiquette « Raté ». Elle compte toujours dans le tonnage.

1. Avec `01`, dans Stats, cherche « Développé couché » et ouvre son historique.
2. Descends jusqu'à la séance d'il y a 20 jours.
3. Démarre « Squat lourd », « Tester un 1RM », coche « Squat », charge cible **100 kg**, lance le test.
4. Marque seulement « Le PR » comme raté, puis « Terminer la séance » et enregistre.
5. Dans Stats, ouvre l'historique du « Squat ». Réimporte `01` ensuite.

**Attendu :** développé couché : record 56,8 kg (55 kg × 1), niveau « Avancé », la barre à 57,5 kg porte « Raté ». Après le squat raté : pas d'encart « Nouveau niveau ! », record du squat toujours à 82,2 kg, la ligne 100 kg porte « Raté ».

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/ExerciseHistory.tsx`, `src/components/SessionSummary.tsx`, `src/components/WorkoutTab.tsx`

### T31 · Vrai 1RM au poids du corps dans Stats

**Changement (pas encore publié) :** dans les « Records Force », le vrai 1RM des tractions, dips et muscle up se lit à partir du poids du corps, comme dans l'historique. Les données enregistrées ne changent pas.

1. Avec `01`, ouvre Stats et lis les « Records Force ».
2. Ouvre l'historique des « Tractions lestées » et compare.

**Attendu :** Tractions « pdc +11,2 kg », Dips « pdc +22,8 kg », Muscle up « pdc −10 kg » ; Squat toujours « 87,5 kg ». L'historique affiche la même valeur.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/StatsTab.tsx`, `src/components/ExerciseHistory.tsx`, `src/lib/tonnage.ts`

### T32 · Étiquette de méthode selon l'exercice

**Changement (pas encore publié) :** dans l'historique, l'étiquette « EMOM », « Cluster » ou « 5/3/1 » suit l'exercice qui a été fait, plus son nom.

1. Avec `01`, ouvre l'historique des « Tractions lestées ».
2. Compare la séance d'hier (« Street lifting ») et celle d'il y a 10 jours (« Deadlift & tractions »).

**Attendu :** hier : aucune étiquette « EMOM » ; il y a 10 jours : « EMOM » sur chaque série. Pour le récap de fin de séance, voir T35.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/ExerciseHistory.tsx`, `src/lib/setMethod.ts`

### T33 · Ancienne sauvegarde convertie dès le premier écran

**Changement (pas encore publié) :** une sauvegarde importée au premier écran est convertie tout de suite, sans devoir rouvrir l'app.

1. Dans « Muscu TEST » uniquement : Réglages > « Réinitialiser l'app ».
2. Au premier écran, « J'ai déjà une sauvegarde JSON » et choisis `04-ancien-format.json`.
3. Regarde l'écran Séance sans fermer l'app, puis ferme-la et rouvre-la. Réimporte `01` ensuite.

**Attendu :** dès l'import : annonce « Nouveau : suivi des records Force », exercice « 5/3/1 Squat » en semaine 3 (52,5 / 60 / 67,5 kg). Après réouverture, rien ne change et les RPE restent 2, 4, 6, 8, 10, 6, 8, 10.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SetupWizard.tsx`, `src/lib/storage.ts`

### T34 · Charge cible du jour de test

**Changement (pas encore publié) :** pour les dips, tractions et muscle up, la charge proposée est le poids **ajouté** de ton dernier vrai 1RM, plus le total avec ton poids. Une charge assistée est proposée aussi, avec le signe « − » (voir T66).

1. Avec `01`, démarre « Street lifting » et touche « Tester un 1RM ».
2. Lis les quatre charges cibles, sans lancer.
3. Saisis une charge dans un champ vide, puis reviens en arrière.

**Attendu :** Dips lestés « + » 22,8 ; Tractions lestées « + » 11,2 ; Muscle up « − » 10 ; Tractions assistées « − » 15.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T35 · Récap de fin de séance : méthode et nombre de séries

**Changement (pas encore publié) :** l'étiquette de méthode et le compte des séries suivent l'exercice qui a été fait, plus son nom.

1. Avec `01`, démarre « Street lifting » et valide les 4 séries de Tractions lestées seulement.
2. Touche « Terminer la séance », lis le récap, puis reviens sans enregistrer.

**Attendu :** « Séries faites : 4 » et aucune mention « EMOM » sur les tractions.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SessionSummary.tsx`, `src/lib/setMethod.ts`

### T36 · RPE d'une nouvelle installation

**Changement (pas encore publié) :** sur une app neuve, un RPE noté avant la première réouverture n'est plus doublé ensuite. Les données déjà présentes sur un téléphone ne sont pas modifiées.

1. Supprime l'icône « Muscu TEST » (jamais ta vraie app), puis réinstalle-la (voir « Où tester ») pour partir d'une app neuve.
2. Touche « Commencer », crée un programme avec une séance, puis enregistre une séance avec un RPE de **4**, sans fermer l'app.
3. Ferme complètement l'app, rouvre-la et ouvre la séance. Réimporte `01` ensuite.

**Attendu :** le RPE est toujours 4 sur 10 (avant la correction, il devenait 8).

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/storage.ts`

### T37 · Tentative ratée : progression, charge préremplie, Training Max

**Changement (pas encore publié) :** une tentative ratée n'entre plus dans le 1RM affiché, la comparaison de progression (récap et séance passée), « Dernière fois » ni la charge préremplie. Le Training Max proposé après un vrai 1RM au poids du corps part du poids ajouté.

1. Avec `01`, ouvre au calendrier la séance « Bench lourd » d'il y a 20 jours.
2. Démarre « Street lifting », « Tester un 1RM », garde seulement les Dips, lance, marque seulement « Le PR » comme raté, termine et enregistre. Redémarre « Street lifting » et regarde la charge des dips, puis quitte et réimporte `01`.
3. Démarre « Deadlift & tractions », « Tester un 1RM », garde seulement les Tractions, lance, marque « Le PR » réussi, touche « 1RM ? », coche « RPE 9-10 » et confirme. À la question sur le Training Max, touche « Non », puis réimporte `01`.

**Attendu :** séance passée : 1RM 56,8 kg au développé couché, pas 59,4. Après le dip raté, la nouvelle séance préremplit les dips à 8 kg, pas à la barre ratée. Aux tractions, le Training Max proposé est 9,9 kg (rampe à 11,2 kg), et non environ 66 kg.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SessionSummary.tsx`, `src/components/SessionDetailView.tsx`, `src/components/WorkoutTab.tsx`, `src/lib/tonnage.ts`

### T38 · Aperçu de la séance : tout en gris

**Changement (pas encore publié) :** dans l'aperçu en haut d'une séance, aucune ligne n'est en couleur. Le mot « Cluster » s'écrit devant le volume.

1. Avec `01`, démarre « Squat lourd » et lis « Aperçu de la séance », puis quitte la séance.
2. Fais de même avec « Deadlift & tractions », puis « Bench lourd ».

**Attendu :** « Méthode 5-3-1 », « Cluster 3 × 6 », « EMOM 8' × 2 » et les supersets sont tous en gris, avec des points gris.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T39 · Série échouée : moins de répétitions que prévu

**Changement (pas encore publié) :** sur une série marquée d'une croix, on ne peut saisir qu'un nombre de répétitions inférieur au prévu. La croix propose d'office une répétition de moins. La règle vaut en 5/3/1, au jour de test et en modifiant une séance passée. Pour un échec 5/3/1 enregistré avant ce changement, l'app ne connaît pas le prévu : pas de limite.

1. Avec `01`, démarre « Squat lourd » et touche la croix de la première série.
2. Essaie d'écrire le nombre prévu, puis un nombre plus grand, puis un plus petit.
3. Touche la coche, puis de nouveau la croix.
4. Termine la séance, enregistre, ouvre-la dans le Calendrier et modifie cette série. Réimporte `01` ensuite.

**Attendu :** le champ part à une répétition de moins ; le nombre prévu et au-delà sont refusés ; les plus petits (0 compris) sont acceptés. La vue de modification affiche « Échec · moins de … reps » et applique la même limite.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/missedReps.ts`, `src/lib/types.ts`, `src/components/WorkoutTab.tsx`, `src/components/SessionDetailView.tsx`

### T40 · Haut de l'écran sur iPhone

**Changement (pas encore publié) :** tous les écrans commencent plus bas sur les téléphones qui ont une encoche ou une Dynamic Island. Non vérifiable sur Mac.

1. Sur iPhone, depuis l'icône de l'écran d'accueil, ouvre Calendrier, Séance, Stats, Réglages, puis une séance en cours.
2. Sans faire défiler, lis le titre de chaque écran.

**Attendu :** chaque titre et la flèche retour sont nets, hors de la bande floue. En faisant défiler, le contenu passe encore sous le flou : c'est l'effet d'iOS.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/index.css`, `src/pages/Index.tsx`, `src/components/CalendarTab.tsx`, `src/components/ExerciseHistory.tsx`, `src/components/MigrationNotice.tsx`, `src/components/SessionDetailView.tsx`, `src/components/SessionSummary.tsx`, `src/components/SettingsPanel.tsx`, `src/components/SetupWizard.tsx`, `src/components/StatsTab.tsx`, `src/components/WorkoutTab.tsx`

### T41 · Ligne RPE et menu « ⋯ »

**Changement (pas encore publié) :** la ligne RPE est détachée de la série validée. Le menu « ⋯ » s'ouvre par-dessus la carte sans rien décaler ; un toucher à côté le ferme sans rien activer.

1. Avec `01`, démarre « Squat lourd » et valide la première série.
2. Ouvre « ⋯ » sur le Squat, puis touche à côté, sur une coche.
3. Ouvre « ⋯ » sur une carte tout en bas de l'écran.

**Attendu :** un espace net entre la ligne verte et le RPE ; la liste flotte au-dessus des séries ; la coche touchée à côté ne change pas ; près du bas, la liste s'ouvre vers le haut.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/ExerciseMenu.tsx`, `src/components/WorkoutTab.tsx`

### T42 · Un échec ne propose jamais un Training Max plus haut

**Changement (pas encore publié) :** la fenêtre « Mettre à jour le TM ? » après un échec n'apparaît que si le Training Max proposé est plus bas que l'actuel.

1. Avec `01`, démarre « Squat lourd », mets une charge très haute sur la première série (par exemple 100 kg), touche la croix, écris 2, puis touche ailleurs.
2. Remets une charge basse (40 kg), écris 1 dans la même série, puis touche ailleurs. Touche « Non », quitte la séance.

**Attendu :** avec 100 kg, aucune fenêtre. Avec 40 kg, la fenêtre propose un Training Max plus bas que l'actuel.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/trainingMax.ts`, `src/components/WorkoutTab.tsx`

### T43 · En-tête de séance et cartes compactes

**Changement (pas encore publié) :** « Tester un 1RM » est sur la ligne de « Aperçu de la séance ». Sur chaque carte, les étiquettes (Barre, Unilatéral…) sont à côté de « + Échauffement » et le haut de la carte est resserré. Remplace l'emplacement décrit en T20.

1. Avec `01`, démarre « Squat lourd ».
2. Replie puis déplie l'aperçu, puis touche « Tester un 1RM » et reviens.

**Attendu :** le lien ouvre la préparation du test sans replier l'aperçu ; « Barre » est sur la même ligne que « + Échauffement ».

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T44 · Carte EMOM plus calme

**Changement (pas encore publié) :** la charge est écrite une seule fois sous la durée, les cases ne portent que le numéro de la minute, en gros, et l'anneau est blanc. La méthode se choisit dans « ⋯ ». « Validation automatique » est cochée au départ.

1. Avec `01`, démarre « Deadlift & tractions » et regarde les « Tractions lestées » (EMOM).
2. Touche une case, puis « Démarrer ».

**Attendu :** « Démarrer » est le seul aplat de couleur vive de la carte. Cochée, la minute écoulée se valide seule ; décochée, tu la valides à la main. La case touchée devient verte.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`, `src/components/EmomTimer.tsx`, `src/components/OrbitRing.tsx`

### T45 · Minuteur déplaçable ouvert, au-dessus de la barre du bas

**Changement (pas encore publié) :** le minuteur ouvert se déplace en le glissant par son titre ou un espace vide. En bas, bulle et panneau se tiennent au-dessus de la barre d'onglets sur tous les iPhone ; en haut, sous la barre d'état.

1. Pendant une séance, ouvre le minuteur et glisse-le par son titre vers chaque coin.
2. Ferme-le dans un coin du bas et regarde l'espace avec la barre d'onglets.

**Attendu :** il suit le doigt puis se range dans le coin visé ; un glissement parti d'un bouton ne le déplace pas ; la bulle ne chevauche plus le trait de la barre.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/RestTimer.tsx`

### T46 · Carte Cluster allégée

**Changement (pas encore publié) :** Cluster / EMOM / Normal sont dans « ⋯ ». « Chrono automatique » reste visible et coché au départ de chaque séance. Les petits chronos entre les cases ont disparu ; décoché, un bouton « Mini-repos » apparaît sous chaque série. « Repos 2m » reste.

1. Avec `01`, démarre « Squat lourd », sur le Développé militaire touche une case.
2. Ferme le minuteur, décoche « Chrono automatique », touche une autre case puis « Mini-repos ».
3. Ouvre « ⋯ » et choisis « Méthode Normal », puis reviens à « Méthode Cluster ».

**Attendu :** coché, la case lance le repos et il n'y a pas de bouton « Mini-repos » ; décoché, rien ne se lance seul et « Mini-repos » lance le repos. La méthode en cours est écrite à côté de « + Échauffement ».

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`, `src/components/ExerciseMenu.tsx`

### T47 · Une couleur, un sens (écran de séance)

**Changement (pas encore publié) :** magenta = agir et « où je suis » ; cyan = régler ; vert = réussi ; rouge = raté ; ambre = attention ; gris et blanc = lire. Appliqué à l'écran de séance. Les boutons de confirmation de toute l'app sont en magenta uni, sans dégradé. Les autres écrans ne suivent pas encore la règle.

1. Avec `01`, ouvre l'onglet Séance et lis la liste des séances.
2. Démarre « Squat lourd » et parcours les cartes, puis ouvre le minuteur.

**Attendu :** titres, charges, records et durée en blanc ; magenta seulement sur les boutons principaux, la semaine choisie et l'onglet ; « + Échauffement », « Repos 2m » et le drop set en cyan ; aucun violet sur les cartes.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`, `src/components/OrbitRing.tsx`, `src/components/EmomTimer.tsx`, `src/index.css`

### T48 · Records en vert

**Changement (pas encore publié) :** les chiffres des records et le titre « Nouveau niveau ! » sont en vert. « Vrai 1RM » et le 1RM d'une séance restent en blanc. La couronne, la coupe et le cadre en dégradé restent.

1. Avec `01`, ouvre Stats et regarde « Records Force » et « Derniers records ».
2. Ouvre l'historique d'un exercice, puis une séance passée dans le Calendrier.

**Attendu :** records en vert dans Stats et l'historique, aucun en magenta. Les courbes gardent leurs couleurs. Vu sur Mac pour « Records Force » seulement.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/StatsTab.tsx`, `src/components/ExerciseHistory.tsx`, `src/components/SessionSummary.tsx`, `src/components/SessionDetailView.tsx`

### T49 · Chaque page s'ouvre en haut

**Changement (pas encore publié) :** « Démarrer la séance » ouvre la séance sur son titre et son aperçu. De même pour le jour de test, un jour du Calendrier, une séance passée et sa modification, les étapes d'accueil et les changements d'onglet. Revenir en arrière en glissant reprend l'endroit où tu étais.

1. Avec `01`, dans Séance, fais défiler jusqu'à une séance du bas et touche « Démarrer la séance ».
2. En séance, descends, va sur Stats puis reviens sur Séance.
3. Dans le Calendrier, descends puis touche un jour ; reviens en glissant depuis le bord gauche.

**Attendu :** chaque page ouverte commence en haut, y compris la séance quand tu y reviens par la barre du bas. Le retour par glissement te remet où tu étais.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/hooks/useRememberedScreen.ts`, `src/pages/Index.tsx`, `src/components/SessionDetailView.tsx`, `src/components/SetupWizard.tsx`

### T50 · Menu « ⋯ » : on règle directement dans le pop-up

**Changement (pas encore publié, remplace T23 et la façon de faire de T41) :** « Note » est tout en haut du pop-up, puis la méthode, le matériel (menu déroulant : « Non précisé », Barre, Haltères, Machine, Smith, Poulie), « Unilatéral » et le superset (deux noms par ligne). « Drop set » fait apparaître « + Drop set » sous les séries. Le RPE se note sur la carte (voir T56).

1. Avec `01`, démarre « Squat lourd » et ouvre « ⋯ » sur « Fentes haltères ».
2. Change le matériel, active « Unilatéral », puis touche à côté.
3. Rouvre « ⋯ », touche « Drop set », puis « + Drop set » sous la série 2.
4. Rouvre « ⋯ » et lie avec « Leg press », puis ouvre « ⋯ » du superset.

**Attendu :** le pop-up occupe environ la moitié de l'écran au plus et reste ouvert quand tu changes le matériel ; « + Drop set » apparaît sous chaque série ; le superset se crée et propose le matériel de chaque exercice.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`, `src/components/ExerciseMenu.tsx`

### T51 · Repos entre les séries Cluster

**Changement (pas encore publié) :** le bouton « Repos 2m » est placé entre la série 1 et la série 2, puis entre la 2 et la 3, au lieu d'être en haut des séries 1 et 2.

1. Avec `01`, démarre « Squat lourd » et regarde le « Développé militaire ».
2. Touche « Repos 2m » entre deux séries.

**Attendu :** un bouton « Repos » entre chaque série, aucun après la dernière ; il lance le minuteur.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T52 · Drop set en bleu partout

**Changement (pas encore publié) :** plus aucun jaune pour le drop set : en séance, dans Réglages, à l'accueil, dans l'historique d'un exercice et dans la modification d'une séance passée.

1. Avec `01`, ouvre Réglages, une séance, puis « Options avancées » d'un exercice.
2. Démarre « Street lifting », touche « Drop set » dans « ⋯ » puis « + Drop set ».
3. Ouvre l'historique d'un exercice qui en contient et une séance passée en modification.

**Attendu :** case, icône, champs et étiquettes « Drop » en bleu partout.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SettingsPanel.tsx`, `src/components/SetupWizard.tsx`, `src/components/ExerciseHistory.tsx`, `src/components/SessionDetailView.tsx`

### T53 · Test 1RM : tentative allégée et « Annuler le test » en haut

**Changement (pas encore publié) :** après une série ratée, un bouton « Tentative allégée : … kg × 1 » (environ 4 % de moins) l'ajoute sous la série ratée. La charge est toujours au-dessus de ta meilleure réussite du test (90 réussi, 95 raté : 92,5 kg). S'il n'existe aucune charge entre les deux, ou si la tentative allégée est ratée, rien n'est proposé et un message vert te félicite pour ta meilleure charge et te dit de t'arrêter là. Le curseur RPE d'un palier apparaît une fois ce palier réussi ou raté. Une seule tentative allégée par test. Message d'arrêt : « Bravo, … réussis aujourd'hui ! Arrête-toi là et range les barres. 💪 ». « Annuler le test » est en haut de la rampe.

1. Avec `01`, démarre « Squat lourd », « Tester un 1RM », lance le test.
2. Réussis « Ouverture », marque « Le PR » raté, lis la charge proposée.
3. Ajoute-la et marque-la ratée.

**Attendu :** jamais une charge déjà réussie ni plus basse ; elle reste modifiable ; après le second échec, aucun nouveau bouton, et le message vert « Bravo … Arrête-toi là » avec ta meilleure charge.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/oneRepMaxTest.ts`, `src/components/WorkoutTab.tsx`

### T54 · Chrono : ne jamais toucher à la musique

**Changement (validé par Lisa sur iPhone dans « Muscu DEV ») :** le chrono ne touche plus jamais à ta musique. La case « Sonner en mode silencieux (essai) » est retirée. À la fin du repos, l'app coupait le bip au moment où il commençait (d'où un « mini bip » presque inaudible, ou rien) : elle le laisse maintenant sonner jusqu'au bout. Les ajouts temporaires (bouton « 10s », ligne « Son : … ») sont retirés.

1. Lance ta musique, ouvre le minuteur : il n'y a plus de case.
2. Lance un repos, avec puis sans musique, en silencieux ou non.

**Observé par Lisa :** le bip sonne en entier, sans musique comme avec musique, même en silencieux, et la musique n'est pas coupée.

- [x] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/beep.ts`, `src/components/RestTimer.tsx`

### T55 · Programmes : l'information est dans la carte de l'exercice

**Changement (pas encore publié) :** les grandes cartes 5/3/1 ont quitté l'onglet Séance. Dans la carte de l'exercice, au bout de la ligne des points de séries, à droite, on lit « Cycle 5 - semaine 3 » (ou « deload »). Les boutons de semaine ont disparu : la semaine avance toute seule (voir T61). Le Training Max est à côté de « + Échauffement ». Les lignes de séries restent « S1, S2, S3 ».

1. Avec `01`, ouvre l'onglet Séance.
2. Démarre « Squat lourd » et regarde la carte du Squat.

**Attendu :** sur l'onglet Séance, aucune carte de programme ; sur la carte, la semaine sur une seule ligne, le TM, et aucun bouton pour changer de semaine.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T56 · RPE : le même curseur partout, rattrapage et « Ressenti »

**Changement (pas encore publié) :** un seul curseur RPE, de « ≤6 » à 10 avec ses crans (plus de notes de 1 à 5 ; les anciennes se lisent « ≤6 »), pour une série comme pour un exercice, en séance, dans le test 1RM, au récap et dans la modification d'une séance passée. Il reste grisé avec « — » tant que tu ne l'as pas touché. Hors mouvements Force, il apparaît sous « Tout l'exercice · sur … » quand toutes les séries sont cochées ; la comparaison avec la dernière fois (même charge ET mêmes répétitions) s'affiche après ta note. Cette question de fin d'exercice est sur fond gris clair, avec un contour cyan tant que tu n'as pas répondu. La note de séance a depuis été remplacée par la forme (voir T64).

1. Avec `01`, démarre « Bench lourd » et valide la série 1 du Développé couché : regarde son curseur.
2. Valide toutes les séries du « Curl pupitre » et déplace son curseur.
3. Sur un autre exercice, touche le curseur sans le déplacer.
4. Termine la séance en laissant un exercice sans note, puis ouvre une séance passée et « Modifier ».

**Attendu :** la question de fin d'exercice se remarque, puis son contour s'efface après ta note ; curseurs identiques ; rien de noté d'avance ; un simple toucher sur la position grisée enregistre 8 ; aucune note sous « ≤6 » ; faire défiler la page ne note rien par accident ; le récap ne liste que les exercices sans note.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/RpeSlider.tsx`, `src/components/EffortPicker.tsx`, `src/lib/effort.ts`, `src/components/WorkoutTab.tsx`, `src/components/SessionSummary.tsx`, `src/components/SessionDetailView.tsx`, `src/components/CalendarTab.tsx`, `src/components/StatsTab.tsx`, `src/components/SettingsPanel.tsx`, `src/lib/deload.ts`, `src/lib/types.ts`

### T57 · Test 1RM : tentative plus lourde après une réussite

**Changement (pas encore publié, complète T53) :** sous « Le PR » réussi, un bouton « Tentative plus lourde : … kg × 1 » (environ 2 % de plus) l'ajoute. Il revient après chaque réussite. Après un échec, seule la tentative allégée peut être proposée (voir T53), puis plus rien.

1. Avec `01`, démarre « Squat lourd », « Tester un 1RM », lance le test.
2. Marque « Le PR » réussi, ajoute la tentative plus lourde, réussis-la, recommence, puis rate la suivante.

**Attendu :** chaque charge proposée est plus haute et reste modifiable ; après l'échec, au plus une « Tentative allégée », au-dessus de ta dernière réussite.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/oneRepMaxTest.ts`, `src/components/WorkoutTab.tsx`

### T58 · AMRAP : jamais prérempli, et chacun sur sa série

**Changement (pas encore publié) :** les séries AMRAP du 5/3/1 démarrent vides (« Max »). La coche d'une série vide ouvre le champ au lieu d'enregistrer 0. La croix d'échec fonctionne aussi sur la série AMRAP (0 par défaut, modifiable) ; la décocher la remet vide. Les répétitions tapées restent sur leur série quand on en ajoute une autre ou qu'on reprend un brouillon (anomalie A14).

1. Avec `01`, démarre « Squat lourd » : le champ AMRAP du Squat est vide. Touche sa coche.
2. Écris 7, touche « + Échauffement » sur le Squat.
3. Quitte en « Enregistrer comme brouillon », reprends, termine, enregistre et relis la séance. Réimporte `01` ensuite.

**Attendu :** aucun chiffre proposé ; le 7 reste sur la série AMRAP à chaque étape et dans la séance enregistrée .

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T59 · Détail du programme dans l'historique d'un exercice

**Changement (pas encore publié) :** en haut de l'historique d'un exercice qui a un programme, une carte « Programme » repliée : nom de la séance, programme, semaine, et Training Max en grand et en magenta. Un toucher la déplie. En 5/3/1, elle montre seulement la semaine en cours, ses trois séries en gris sur une rangée, les autres au menu déroulant (pop-up au style de l'app) ; en Cluster et EMOM, charges, répétitions, repos ou durée. Une carte par séance qui utilise ce programme.

1. Avec `01`, démarre « Bench lourd », touche le nom « Développé couché » : la carte est repliée.
2. Déplie-la, choisis une autre semaine dans le menu, puis replie-la.
3. Ouvre l'historique d'un exercice Cluster, d'un EMOM, puis d'un exercice sans programme.

**Attendu :** Training Max lisible d'un coup d'œil ; charges identiques à celles de la séance ; le Training Max et les répétitions de la semaine en cours sont en magenta (blanc pour les autres semaines) ; la carte dépliée reste basse ; dans « Niveau & record de France », coupe verte, niveau et charge restante en vert, record en blanc ; aucune carte sans programme.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

> Remplacé par T81 (2 décembre) : la carte Programme est devenue une ligne dépliable dans l'onglet Progression ; le Training Max n'est plus en magenta, les séries sont en lignes et non en cases. Cases à refaire avec T81.

Fichiers : `src/components/ProgramCard.tsx`, `src/lib/programSummary.ts`, `src/components/ExerciseHistory.tsx`, `src/components/WorkoutTab.tsx`

### T60 · RPE en superset, Cluster et EMOM, et depuis « ⋯ »

**Changement (pas encore publié) :** un mouvement Force a un curseur sous chaque série dès qu'elle est validée ou en échec, sans attendre les autres (séries simples, 5/3/1, Cluster, superset et paliers du test 1RM) ; en EMOM, une seule note à la fin. Seules les séries faites comptent dans sa moyenne. Hors Force, en superset, les curseurs apparaissent à la fin, quand toutes les séries sont validées : un par exercice, sur sa propre série la plus lourde, même si ce n'est pas au même tour. Tant qu'il reste des séries à valider, la note de fin d'exercice peut aussi se donner dans « ⋯ », dès qu'une série est faite.

1. Avec `01`, démarre « Street lifting », « ⋯ » sur « Dips lestés », lie-le avec « Tractions lestées », valide la première série.
2. Dips et tractions sont des mouvements Force : aucun curseur avant validation ; valide la série 1 puis la 2, note-les, décoche la 2, termine et regarde la note de l'exercice. Refais l'essai de superset avec deux exercices non Force.
3. Démarre « Deadlift & tractions », fais toutes les minutes de l'EMOM des tractions.
4. Passe les tractions en Cluster par « ⋯ » et valide les mini-séries de la série 1.
5. Sur un exercice non Force, valide une seule série, note-le dans « ⋯ », termine et enregistre.

**Attendu :** en Force, un curseur sous chaque série seulement une fois faite, et la série décochée ne compte pas ; hors Force, deux curseurs indépendants à la fin seulement ; un seul après l'EMOM ; un dans chaque série Cluster ; la note donnée dans « ⋯ » est enregistrée, et « ⋯ » ne la propose plus une fois tout validé.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T61 · 5/3/1 : chaque mouvement avance à son rythme

**Changement (pas encore publié) :** la semaine d'un mouvement n'avance que lorsque tu enregistres une séance où ses trois séries sont faites, réussies ou en échec (ni échauffement, ni test 1RM). La série AMRAP a maintenant sa croix d'échec. Chaque séance faite avance d'un cran, même deux dans la même semaine. Les autres mouvements ne bougent pas. Son Training Max augmente à la fin de son propre cycle. Dans les Réglages, changer la semaine ou le cycle ne touche que ce mouvement (le même mouvement dans deux séances reste ensemble). Pendant un deload, seuls les mouvements faits le consomment. Le conseil de deload « préventif » attend qu'au moins un mouvement arrive en semaine 4, 5 semaines au plus.

1. Avec `01`, note les semaines de Squat, Développé couché et Soulevé de terre.
2. Démarre « Squat lourd », valide la série 1 du Squat, marque les séries 2 et 3 en échec, termine et enregistre.
3. Regarde les trois semaines. Démarre « Bench lourd », valide seulement deux séries du Développé couché et enregistre.
4. Dans les Réglages, change la semaine du Squat, enregistre, regarde les autres. Réimporte `01`.

**Attendu :** seul le Squat avance ; rien n'avance avec deux séries sur trois ; la correction ne touche que le Squat.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/531.ts`, `src/lib/deload.ts`, `src/lib/types.ts`, `src/components/WorkoutTab.tsx`, `src/components/SettingsPanel.tsx`

### T62 · Courbe RPE de 6 à 10, et Stats sans courbe du ressenti

**Changement (pas encore publié) :** dans l'historique d'un exercice, la courbe RPE est graduée de « ≤6 » à 10 ; une ancienne note plus basse y est tracée à « ≤6 » (la moyenne d'un mouvement Force garde la valeur d'origine). Dans Stats, la courbe « Ressenti des séances » est retirée : l'effort se lit à côté de la charge, dans l'historique.

1. Avec `01`, ouvre Stats et fais défiler jusqu'en bas.
2. Ouvre l'historique du « Développé couché » et regarde la courbe « 1RM estimé & RPE ».

**Attendu :** plus de courbe du ressenti dans Stats, les autres graphiques sont là ; l'axe de droite va de « ≤6 » à 10 et aucun point ne passe dessous.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

> Remplacé par T81 (2 décembre) : il n'y a plus de courbe RPE ni d'axe de droite ; le RPE colore les points de la courbe du 1RM. Cases à refaire avec T81.

Fichiers : `src/components/ExerciseHistory.tsx`, `src/components/StatsTab.tsx`, `src/lib/effort.ts`

### T63 · Training Max : la baisse n'est proposée qu'au deuxième échec de suite

**Changement (pas encore publié) :** un échec en 5/3/1 n'ouvre plus de fenêtre pendant la séance, ni après un échec isolé. Une fois la séance enregistrée, « Mettre à jour le TM ? » ne s'ouvre que si la séance d'avant, pour le même mouvement, avait aussi une série échouée. Un échec expliqué par une raison notée (voir T64) ne compte pas. Quelle que soit ta réponse (« Garder » ou « Baisser »), le décompte repart de zéro. La baisse s'applique au même mouvement dans ses autres séances. La proposition après un vrai 1RM, elle, reste immédiate.

1. Avec `01`, démarre « Squat lourd », marque la série 2 du Squat en échec, corrige les répétitions, termine et enregistre : aucune fenêtre.
2. Refais exactement la même chose juste après : la fenêtre s'ouvre.
3. Choisis « Baisser à … », puis ouvre les Réglages et regarde le Training Max. Réimporte `01`.

**Attendu :** rien pendant la séance ni après un échec isolé ; une seule fenêtre au deuxième échec de suite ; « Garder » ne change rien et remet le décompte à zéro ; « Baisser » met à jour le Training Max affiché ; avec « En dessous » et une raison cochée, aucune fenêtre.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/trainingMax.ts`, `src/lib/types.ts`, `src/components/WorkoutTab.tsx`

### T64 · La forme de la séance remplace la note de ressenti

**Changement (pas encore publié) :** en fin de séance et en cardio, « Comment tu t'es senti·e ? » propose cinq visages (À plat, En dessous, Normal, En forme, Au top). Rien n'est choisi d'avance et un second toucher efface. Des raisons facultatives apparaissent (cumulables) : Récupération, Douleur, Moral, Contretemps pour les petits jours ; Récupération, Moral, Conditions pour les bons ; sur « Normal », elles sont derrière « + Ajouter une raison ». La forme s'affiche dans le Calendrier, la séance passée et l'historique d'un exercice (en ambre si faible). Les anciennes notes restent lisibles : « Difficulté 7/10 ». Le partage donne la forme sans ses raisons. Le deload est conseillé quand 3 des 5 dernières séances de musculation sont « À plat » ou « En dessous » (un simple contretemps ne compte pas), sauf si le dernier deload date de moins de 3 semaines. Un échec 5/3/1 avec une raison notée ne dit rien du tout. Après 3 séances avec « Douleur » en 2 semaines, un rappel s'ouvre au démarrage d'une séance. La démo contient des formes.

⚠️ **Avant de publier :** exporte une sauvegarde depuis ta vraie app.

1. Avec `01`, touche « Démarrer la séance » sur « Squat lourd » : lis la fenêtre, touche « Compris ».
2. Marque la série 2 du Squat en échec, termine, choisis « En dessous » puis « Récupération », enregistre : aucune fenêtre de Training Max (voir T63 pour la règle des deux échecs).
3. Refais-le sans cocher de raison : rien non plus au premier échec.
4. Dans le Calendrier, ouvre aujourd'hui, puis le jour d'il y a 8 jours. Ouvre une séance, partage-la, touche « Modifier ».
5. Enregistre une activité cardio avec « Au top », puis une autre sans rien choisir.
6. Réimporte `01`.

**Attendu :** la saisie tient en un toucher ; les cinq visages se distinguent ; l'échec expliqué ne déclenche aucune fenêtre ; les raisons se lisent à côté des séances ; les activités anciennes affichent « Difficulté x/10 » ; rien n'est noté quand tu ne touches à rien.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/feeling.ts`, `src/lib/types.ts`, `src/lib/deload.ts`, `src/lib/demoData.ts`, `src/components/FeelingPicker.tsx`, `src/components/FeelingLine.tsx`, `src/components/SessionSummary.tsx`, `src/components/SessionDetailView.tsx`, `src/components/CalendarTab.tsx`, `src/components/ExerciseHistory.tsx`, `src/components/WorkoutTab.tsx`, `src/components/SettingsPanel.tsx`

### T65 · La prochaine série en magenta, reps du programme et 1RM estimé

**Changement (pas encore publié) :** dans chaque carte d'exercice, la prochaine série à faire passe en magenta, sans cadre : la coche (échauffement, série simple, 5/3/1, tour de superset, palier du test 1RM), le texte de la mini-série en Cluster et de la minute en EMOM, et son point de progression. C'est celle qui suit la dernière série faite. Dans l'historique d'un exercice, les répétitions de la carte Programme sont en magenta pour toutes les semaines ; sous « Niveau & record de France », le 1RM estimé passe en vert et « Plus que … kg » n'est plus souligné.

1. Avec `01`, démarre « Squat lourd » et valide la série 1 du Squat.
2. Ajoute un échauffement, puis valide la série 2 sans le cocher.
3. Dans « Bench lourd », valide le premier tour du superset.
4. Ouvre l'historique du Squat, déplie le programme, change de semaine.

**Attendu :** un seul repère magenta par carte (la coche seule, jamais un cadre), qui avance à chaque validation ; un échauffement sauté ne le retient pas ; il disparaît quand tout est fait ; les répétitions restent magenta sur chaque semaine ; seuls « top … % », le niveau et le 1RM estimé sont en vert.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/nextSet.ts`, `src/components/WorkoutTab.tsx`, `src/components/SetDots.tsx`, `src/index.css`, `src/components/ProgramCard.tsx`, `src/components/ExerciseHistory.tsx`

### T66 · Test 1RM en assisté ou au poids du corps

**Changement (pas encore publié) :** sur « Jour de test », les exercices au poids du corps ont un bouton « + / − » devant la charge cible. Un test peut viser une assistance, ou 0 (poids du corps strict). La charge proposée reprend ton dernier 1RM ; pour un exercice assisté, ton 1RM assisté, sinon la plus faible assistance déjà réussie. En assisté, les pourcentages de la rampe s'appliquent à ce que tu soulèves vraiment (poids du corps moins assistance) ; sans pesée, l'assistance baisse de 2,5 kg par palier.

1. Avec `01`, démarre « Street lifting » et touche « Tester un 1RM ».
2. Garde seulement « Tractions assistées » et lance le test.
3. Lis les charges des sept paliers, puis « Annuler le test ».
4. Retourne sur « Tester un 1RM » : touche « − » ou « + » sur les Dips, saisis 0 et lance.

**Attendu :** champ prérempli « − » 15, puis paliers −45, −39, −34, −29, −24, −20, −15. Avec 0 sur les Dips, le test se lance et « Le PR » est à 0. Au squat, il n'y a pas de bouton « + / − » et 0 ne permet pas de lancer. **À juger : ces charges de montée te paraissent-elles raisonnables ?**

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`, `src/lib/oneRepMaxTest.ts`

### T67 · Une séance ancienne se compare à ce qui la précède

**Changement (pas encore publié) :** « Dernière fois », la progression, le verdict et la comparaison de volume ne regardent plus que les séances antérieures à celle affichée, y compris dans le récap d'une séance saisie pour une date passée.

1. Avec `01`, ouvre au calendrier la séance « Bench lourd » d'il y a 20 jours.
2. Lis chaque ligne « Dernière fois ».

**Attendu :** toutes les dates « Dernière fois » sont antérieures à la séance ouverte. La toute première séance d'un type ne se compare à rien.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SessionDetailView.tsx`, `src/components/SessionSummary.tsx`, `src/lib/sessionOrder.ts`

### T68 · Un test 1RM ne préremplit pas la séance suivante

**Changement (pas encore publié) :** la charge préremplie ignore les séries d'un test 1RM, même réussies.

1. Avec `01`, démarre « Street lifting », « Tester un 1RM », garde seulement les Dips et lance.
2. Marque « Le PR » réussi, termine et enregistre.
3. Redémarre « Street lifting », lis la charge des Dips, puis quitte et réimporte `01`.

**Attendu :** les Dips sont préremplis à 8 kg, pas à la charge du test.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T69 · Pas de 1RM à la barre pour les haltères ou la Smith

**Changement (pas encore publié) :** le vrai 1RM n'est proposé que pour la barre ou le poids du corps. Pour une autre variante, le champ reste vide (ou part du Training Max de l'exercice s'il en a un).

1. Avec `01`, démarre « Bench lourd » et touche « Tester un 1RM ».

**Attendu :** « Développé couché » propose 55 ; « Développé couché haltères » est vide.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T70 · Le récap suit la méthode choisie pour la séance

**Changement (pas encore publié) :** un exercice passé en « Normal », Cluster ou EMOM pour une séance est présenté et compté ainsi dans le récap.

1. Avec `01`, démarre « Deadlift & tractions ».
2. Sur les Tractions lestées, ouvre « ⋯ » et choisis la méthode « Normal ».
3. Valide trois séries de tractions seulement, termine, lis le récap puis reviens sans enregistrer.

**Attendu :** « Séries faites : 3 » et aucune mention « EMOM ». Voir aussi T75 pour l'historique.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T71 · « Raté » dans le récap et les séances passées

**Changement (pas encore publié) :** une série échouée porte l'étiquette « Raté » dans le récap de fin de séance et dans la vue d'une séance passée.

1. Avec `01`, ouvre au calendrier la séance « Bench lourd » d'il y a 20 jours.
2. Démarre « Street lifting », « Tester un 1RM », garde les Dips, marque « Le PR » échoué, termine, lis le récap puis reviens sans enregistrer.

**Attendu :** « Raté » apparaît à côté de la tentative échouée (57,5 kg dans la séance passée), et d'aucune série réussie.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SessionDetailView.tsx`, `src/components/SessionSummary.tsx`

### T72 · Série ratée en gris

**Changement (pas encore publié) :** dans le récap et dans une séance passée, la charge et les répétitions d'une série ratée sont en gris, comme son étiquette « Raté » ; les séries réussies restent en blanc.

1. Avec `01`, ouvre au calendrier la séance « Bench lourd » d'il y a 20 jours.

**Attendu :** la ligne à 57,5 kg est en gris avec « Raté » ; les autres lignes sont en blanc.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SessionDetailView.tsx`, `src/components/SessionSummary.tsx`

### T73 · « 1RM ? » seulement pour la barre et le poids du corps

**Changement (pas encore publié) :** le bouton « 1RM ? » n'apparaît plus pour des haltères, une Smith ou un travail unilatéral (en séance comme dans la rampe du jour de test), car ce résultat était enregistré comme ton 1RM à la barre. Il reste pour la barre, sans matériel précisé, et pour les tractions, dips et muscle up, même assistés.

1. Avec `01`, démarre « Bench lourd ». Passe « Développé couché haltères » à 1 répétition sur une série.
2. Compare avec « Développé couché » à la barre, puis avec la rampe du « Jour de test ».

**Attendu :** pas de « 1RM ? » sur les haltères, présent sur la barre, y compris sur « Le PR » de la rampe.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/WorkoutTab.tsx`

### T74 · Test 1RM sur un exercice EMOM

**Changement (pas encore publié) :** dans le récap, les paliers d'un test 1RM sont comptés un à un et ne portent plus l'étiquette de la méthode de l'exercice.

1. Avec `01`, démarre « Deadlift & tractions », « Tester un 1RM », garde les Tractions lestées et lance.
2. Valide trois paliers, termine, lis le récap puis reviens sans enregistrer.

**Attendu :** « Séries faites : 3 » et aucune ligne « EMOM — … ».

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/SessionSummary.tsx`, `src/lib/setMethod.ts`

### T75 · L'historique retient la méthode réellement utilisée

**Changement (pas encore publié) :** chaque série enregistrée garde la méthode suivie (Normal, Cluster, EMOM, 5/3/1). Une séance faite en « Normal » n'affiche plus « EMOM » dans l'historique de l'exercice. Les séances déjà enregistrées ne changent pas.

1. Avec `01`, démarre « Deadlift & tractions », passe les Tractions lestées en « Normal », valide trois séries, termine et enregistre.
2. Ouvre l'historique des tractions lestées.
3. Quitte et réimporte `01`.

**Attendu :** les trois séries du jour n'ont pas de pastille « EMOM » ; les anciennes séances EMOM gardent la leur.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/types.ts`, `src/lib/setMethod.ts`, `src/components/WorkoutTab.tsx`

### T76 · Corriger à la main l'ancienne note de difficulté

**Changement (pas encore publié) :** en modifiant une séance (muscu ou cardio) qui a une ancienne note, tu peux la baisser ou la monter d'un cran, ou la retirer. Utile pour une note doublée par erreur, que l'app ne peut pas deviner.

1. Importe `04-ancien-format.json` (voir D14), ouvre une séance qui affiche « Difficulté … /10 » et touche « Modifier la séance ».
2. Baisse la note d'un cran, retire-la sur une autre séance, enregistre.
3. Rouvre « Modifier » puis « Annuler » après avoir retiré une note.

**Attendu :** la note enregistrée change ou disparaît ; « Annuler » la laisse intacte ; une séance sans ancienne note n'a pas ces boutons.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/LegacyDifficulty.tsx`, `src/components/SessionDetailView.tsx`, `src/components/CalendarTab.tsx`

### T77 · Nom, logo et icônes « Muscu Lisa »

**Changement (pas encore publié) :** l'app s'appelle « Muscu Lisa » (et plus « Lisa Muscu »), avec le nouveau logo : un haltère penché en dégradé cyan, violet et magenta. Il remplace l'ancien sur l'écran d'accueil, l'icône, l'onglet du navigateur, l'aperçu d'un lien et l'image de séance partagée.

1. Ouvre `muscu-lisa.fr` dans Safari, regarde l'écran d'accueil, puis ajoute l'app à l'écran d'accueil.
2. Regarde le nom et l'icône sous l'icône installée.
3. Ouvre une séance passée et touche « Partager ».
4. Envoie-toi le lien `muscu-lisa.fr` dans une conversation et regarde l'aperçu.

**Attendu :** le logo est net et reconnaissable en petit ; le nom sous l'icône est « Muscu Lisa » ; l'image partagée porte « MUSCU LISA » avec le même haltère ; l'aperçu du lien montre le logo et « muscu lisa ».

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Note : cette fiche vient de la branche `dev`, reprise par fusion le 2026-12-02 (dernière fusion : `893308e`). Son contenu n'a pas changé, je ne l'ai pas essayée, et ses cases restent à cocher par toi après un essai sur « Muscu DEV ».

Fichiers : `src/components/BrandMark.tsx`, `src/lib/brandMark.ts`, `src/components/SessionDetailView.tsx`, `index.html`, `vite.config.ts`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/apple-touch-icon.png`, `public/favicon.ico`, `public/og-image.png`, `public/logo.svg`

### T78 · Version « Muscu DEV »

**Changement (pas encore publié) :** toute mise en ligne qui n'est pas la production s'installe sous le nom « Muscu DEV », avec une icône ambre portant « DEV » et un repère « DEV » en haut de l'écran. Ses sauvegardes s'appellent `muscu-lisa-DEV-….json`.

1. Ouvre l'adresse de la version d'essai dans Safari et ajoute-la à l'écran d'accueil.
2. Compare son icône et son nom avec ceux de « Muscu Lisa ».
3. Ouvre-la, regarde le haut de l'écran, puis fais un export.
4. Essaie de toucher les boutons tout en haut de l'écran.

**Attendu :** deux icônes bien distinctes (noire et colorée pour Muscu Lisa, ambre « DEV » pour l'autre) ; le repère « DEV » ne gêne aucun bouton ; le fichier exporté contient « DEV » dans son nom.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Note : cette fiche vient de la branche `dev`, reprise par fusion le 2026-12-02 (dernière fusion : `893308e`). Son contenu n'a pas changé, je ne l'ai pas essayée, et ses cases restent à cocher par toi après un essai sur « Muscu DEV ».

Fichiers : `src/lib/appChannel.ts`, `src/components/DevBadge.tsx`, `src/App.tsx`, `src/lib/backupFile.ts`, `public/dev/pwa-192x192.png`, `public/dev/pwa-512x512.png`, `public/dev/apple-touch-icon.png`

### T79 · Pop-up d'installation sur l'écran d'accueil (et « Comment installer l'app »)

**Changement (pas encore publié) :** ouverte dans Safari sur iPhone, la nouvelle adresse affiche à l'ouverture un **pop-up** (plus un bandeau fixe). **Mis à jour le 10/12 :** il commence maintenant par le **logo** (l'haltère et « MUSCU / lisa », comme sur l'écran d'accueil), puis le titre « Bienvenue ! Commence par installer l'app sur ton écran d'accueil ». Trois étapes en gros caractères : toucher l'icône à trois traits à gauche de l'adresse puis Partager, Sur l'écran d'accueil puis Ajouter, ouvrir la nouvelle icône. Texte raccourci : la ligne « sur un iPhone plus ancien… », la phrase « c'est elle qu'il faut utiliser ensuite » et la phrase d'introduction sont retirées, et la phrase sauvegarde devient « Une sauvegarde ? Importe-la depuis l'app installée. » Une **croix** de 44 px en haut à droite le ferme ; il ne revient pas pendant la même visite. Si tu l'as fermé sans faire exprès, **Réglages > « Comment installer l'app »** le rouvre (cette ligne n'existe que sur iPhone, hors de l'app installée), avec le même texte. Je l'ai vu dans l'aperçu sur ordinateur en taille d'iPhone (`?apercu-installation`), y compris l'icône à trois traits dans l'étape 1 ; je ne l'ai pas vu sur un iPhone, et l'emplacement de Partager vient de ta capture de Safari, pas d'un essai de ma part. Cette fiche avait été testée avant ce changement : les cases sont à refaire.

1. Ouvre `muscu-lisa.fr` (ou « Muscu DEV ») dans Safari sur iPhone, pas dans l'icône installée : le pop-up s'ouvre.
2. Lis-le d'une seule main, sans zoomer, puis ferme-le avec la croix.
3. Va dans Réglages : touche « Comment installer l'app » : le même pop-up revient.
4. Installe l'app, ouvre la nouvelle icône : plus de pop-up, et plus de ligne « Comment installer l'app » dans Réglages.

**Attendu :** pop-up lisible, trois étapes numérotées, croix facile à toucher, pas de réapparition après fermeture, rien qui cache « Commencer » une fois fermé, et rien dans l'app installée.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/InstallGuide.tsx`, `src/components/MigrationNotice.tsx`, `src/components/SettingsPanel.tsx`, `src/lib/migration.ts`

### T80 · Mise à jour de l'app installée depuis muscu-lisa.fr

**Changement (pas encore publié) :** l'app est servie par Vercel avec les réglages qui forcent le téléphone à vérifier une nouvelle version à chaque ouverture, et sans l'outillage Lovable.

1. Installe l'app depuis `muscu-lisa.fr`, ferme-la complètement et rouvre-la : tes séances doivent être là.
2. Après une mise en ligne, rouvre l'app et attends une minute.
3. Coupe le réseau et rouvre l'app.

**Attendu :** la bannière « Nouvelle version disponible » apparaît après une mise en ligne ; « Recharger » affiche la nouvelle version ; l'app s'ouvre hors ligne avec tes séances.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Note : cette fiche vient de la branche `dev`, reprise par fusion le 2026-12-02 (dernière fusion : `893308e`). Son contenu n'a pas changé, je ne l'ai pas essayée, et ses cases restent à cocher par toi après un essai sur « Muscu DEV ».

Fichiers : `vercel.json`, `tailwind.config.ts`, `package.json`, `src/components/SettingsPanel.tsx`

### T81 · Nouvelle fiche exercice : record en grand, deux onglets

**Changement (pas encore publié) :** la fiche d'un exercice (Stats → recherche → un exercice) est refaite. En haut : le record (1RM estimé) en grand et en blanc, la progression sur 3 mois en vert, la meilleure série réalisée en vert et son ancienneté. Dessous, deux onglets : « Progression » (ouvert d'abord) et « Historique ». Progression : une courbe de 1RM estimé (une variante d'équipement à la fois, choisie par des pastilles quand il y en a au moins deux), périodes 1m · 3m · 1a · Tout, points colorés selon le RPE (vert facile, jaune moyen, rouge clair difficile) avec un interrupteur RPE (seulement si un RPE a été noté), un toucher sur un point ouvre une bulle avec « Voir la séance ». Sous la courbe, trois lignes : Programme (se déplie dans un encadré gris clair), Vrai 1RM (avec « + Ajouter »), Niveau et record de France (se déplie). Historique (remanié après ton premier essai sur « Muscu DEV », la ligne était trop chargée) : en haut, le Niveau en grand dans un encadré (plus dans Progression) ; puis une ligne grise « Volume des 7 derniers jours » comparé aux 7 jours d'avant (sans compter les séances faites en 5/3/1) ; puis une ligne par séance : une petite icône de calendrier devant la date (une icône magenta « lecture » pour la séance en cours), l'équipement, l'équipement (avec un petit chevron : on le touche, ainsi que l'étiquette « Unilatéral » quand elle est là, pour corriger équipement / unilatéral dans un petit menu qui s'ouvre juste à côté de l'étiquette : la liste des équipements, avec une case Unilatéral, sans bouton en plus), et dessous un résumé (« 6 séries · meilleure 45×3 · 1 raté », la meilleure série en vert ; dans la séance ouverte, la ou les meilleures séries sont aussi en vert, la tentative ratée jamais) avec le tonnage en petit et gris à droite (pas sur les séances faites en 5/3/1, où le volume varie exprès : un exercice que tu ne fais plus en 5/3/1 garde le tonnage de ses séances récentes). Toucher la ligne l'ouvre : échauffements, chaque série avec son 1RM, RPE, forme du jour. Dans Programme (5/3/1) : un second menu « Cycle » (le cycle et la semaine en cours sont en magenta dans les menus et sur le bouton du menu ; bleu quand on regarde un autre cycle ou une autre semaine) avec les cycles passés, le cycle en cours et les 3 suivants ; les charges des autres cycles sont recalculées avec l'incrément par cycle (l'app ne garde pas le Training Max ni la date de chaque cycle passé : ce sont des estimations, et les cycles à venir sont grisés). Aucune donnée, calcul existant ni format de sauvegarde ne change.

1. Avec `01`, ouvre la fiche du « Squat » : lis le haut de page, change de période, touche une pastille d'équipement, coupe puis rallume l'interrupteur RPE.
2. Touche un point de la courbe, puis « Voir la séance » : tu arrives dans Historique sur cette séance, ouverte.
3. Reviens dans Progression, déplie « Programme » (change de semaine), « Niveau », et touche « + Ajouter » à côté du vrai 1RM.
4. Dans Historique, regarde le Niveau en haut, ouvre une séance, puis une autre (une seule reste ouverte), et touche l'étiquette d'équipement (ex. « Barre ⌄ ») pour corriger équipement / unilatéral. Avec un exercice sans 5/3/1 (ex. « Curl pupitre »), regarde le tonnage gris ; avec le Squat, vérifie que les anciennes séances en 5/3/1 n'ont pas de tonnage et que les séances récentes hors 5/3/1 en ont un. Commence une séance, valide une série et rouvre la fiche : la séance du jour porte l'icône « en cours » et son étiquette d'équipement n'est pas cliquable.
   Dans Progression, déplie « Programme » d'un exercice en 5/3/1 et ouvre le menu « Cycle » : vérifie les cycles passés, le cycle en cours (« en cours ») et les 3 à venir (grisés, « prévision »).
5. Ouvre la fiche d'un exercice sans séance enregistrée, et celle d'un exercice avec une seule variante.

**Attendu :** record en blanc, meilleure série et évolution en vert ; pastilles d'équipement seulement à partir de deux variantes ; interrupteur RPE absent quand aucun RPE n'est noté ; programme déplié en lignes (poids en gras, reps écrites, « au max » en jaune sur « 3+ ») dans un encadré gris clair ; période vide : message et bouton « Voir tout » ; exercice sans séance : seulement « Pas encore d'historique ».

Déjà observé dans l'aperçu sur ordinateur (données de test) : haut de page, onglets, pastilles, points colorés, bulle et « Voir la séance », programme déplié, séance ouverte, et pour la nouvelle version de l'Historique : niveau en haut, lignes à deux lignes avec icône, étiquette d'équipement cliquable (le menu s'ouvre à côté de l'étiquette, observé sur Curl pupitre) et tonnage (Curl pupitre), meilleure série en vert (ligne fermée et séance ouverte), pas de tonnage sur Développé couché (5/3/1), menu des cycles avec cycle 7 grisé. Pas encore observé : la séance en cours à l'écran, la ligne « Volume des 7 derniers jours » (les séances de test sont trop anciennes), ni sur iPhone ni les périodes sans séance.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/ExerciseHistory.tsx`, `src/components/ProgramCard.tsx`, `src/components/RangeButtons.tsx`, `src/components/exercise/ExerciseProgressChart.tsx`, `src/components/exercise/ExerciseSessionList.tsx`, `src/components/exercise/types.ts`, `src/lib/exerciseProgress.ts`, `src/lib/programSummary.ts`, `src/components/ExerciseHistory.new.tsx`, `src/components/ProgramCard.new.tsx`

Note : les deux fichiers `.new.tsx` étaient des brouillons de travail, renommés en `ExerciseHistory.tsx` et `ProgramCard.tsx` ; ils n'existent plus et ne changent rien dans l'app.

### T82 · Mode Simple / Complet

**Changement (pas encore publié) :** à l'accueil (nouvelle étape « mode », « Simple » proposé d'abord), puis modifiable dans Réglages, l'app a deux modes. « Complet » est l'app entière, comme avant. « Simple » masque les options d'optimisation : RPE et ressenti par exercice, méthodes 5/3/1 · Cluster · EMOM, Training Max, test 1RM, deload, records de force, et dans la fiche d'un exercice la carte Programme, le vrai 1RM et le RPE (le Niveau et le record restent). Passer en Simple met les méthodes de côté, avec leur Training Max et leur semaine de cycle ; repasser en Complet les remet. Un compte existant sans choix vaut « Complet ». Un nouveau champ `experienceMode` est ajouté aux données (absent = Complet, rien à migrer). Cette fiche a été écrite après coup d'après le code et les messages de commit : je n'ai pas essayé le mode moi-même.

1. Fais un export de sauvegarde, puis ouvre l'app avec `01` : tu es en « Complet » (RPE, Programme, deload visibles).
2. Dans Réglages, passe en « Simple » : l'effet doit être immédiat, sans « Enregistrer ». Regarde les écrans Séance, Calendrier, Stats, une fiche d'exercice et un récap de séance.
3. Repasse en « Complet » : les méthodes, le Training Max et la semaine de cycle des exercices doivent être revenus tels qu'avant.
4. Avec `05` (app sans historique) ou après une réinitialisation, refais l'accueil : choisis « Simple », crée un programme, et vérifie qu'aucune étape « méthodes » n'est proposée.

**Attendu :** en Simple, plus de RPE, de ressenti par exercice, de méthodes, de deload ni de test 1RM ; le Niveau et le record restent dans la fiche d'exercice ; repasser en Complet ne perd ni Training Max ni semaine de cycle ; un compte existant s'ouvre en Complet ; ton export reste lisible.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/experienceMode.ts`, `src/lib/types.ts`, `src/components/SetupWizard.tsx`, `src/components/SettingsPanel.tsx`, `src/components/WorkoutTab.tsx`, `src/components/StatsTab.tsx`, `src/components/CalendarTab.tsx`, `src/components/SessionSummary.tsx`, `src/components/SessionDetailView.tsx`, `src/components/ExerciseHistory.tsx`

### T83 · Couleurs du RPE, menu du matériel en séance, vrai 1RM en vert

**Changement (pas encore publié) :** trois retouches venues de tes essais sur « Muscu DEV ». (1) Le RPE a trois couleurs, les mêmes partout : 6 et moins en vert (facile), 7 et 8 en jaune (moyen), 9 et 10 en rouge (difficile). Sur le curseur d'une série, seul le point prend la couleur de la note (la ligne reste grise), ainsi que le chiffre à droite et le « RPE 9/10 » à côté du « ⋯ » de la carte. Les points de la courbe dans la fiche d'un exercice suivent la même règle : un RPE 7 y passe donc du vert au jaune (vérifié par un test, pas à l'écran). (2) En séance, toucher la pastille « Barre » (ou « Unilatéral ») ouvre un menu juste dessous, pour changer le matériel et cocher ou non Unilatéral, pour cette séance seulement. (3) Le vrai 1RM est en vert et le 1RM estimé en blanc partout : dans Stats (« 1RM théorique » devient blanc, « Vrai 1RM » vert) et dans la liste des séances d'une fiche exercice. Je les ai essayés dans l'aperçu : le curseur rouge à 9, le menu de la pastille « Smith ». Pas essayé : les couleurs jaune et verte à l'écran, ni Stats sur iPhone.

1. Démarre « Pull », valide la série 1 des Tractions lestées et touche le curseur RPE sur 6, puis 7, 8, 9 : le point et le chiffre passent vert, jaune, jaune, rouge ; la ligne reste grise.
2. Regarde « RPE 9/10 » à côté du « ⋯ » de la carte : même couleur que la note moyenne.
3. Touche la pastille de matériel (ex. « Barre ») : un menu s'ouvre sur elle ; choisis « Haltères » : la pastille change et « (pour cette séance) » apparaît ; coche « Unilatéral » : une pastille « Unilatéral » apparaît.
4. Va dans Stats : « Vrai 1RM » en vert, « 1RM théorique » en blanc. Dans la fiche d'un exercice, ouvre une séance : « 1RM 80 » de chaque série en blanc.

**Attendu :** les couleurs ci-dessus ; le menu s'ouvre sur la pastille et se ferme en touchant à côté ; rien d'autre ne bouge.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/exerciseProgress.ts`, `src/components/RpeSlider.tsx`, `src/components/ExerciseMenu.tsx`, `src/components/WorkoutTab.tsx`, `src/components/StatsTab.tsx`, `src/components/exercise/ExerciseSessionList.tsx`, `src/index.css`

### T84 · Nouvelle page Statistiques et « prévu / réalisé »
**Changement (pas encore publié) :** la page Statistiques est refaite : un résumé en haut, puis les onglets Force, Volume, Cardio et Régularité (trois onglets sans Force en mode Simple). Chaque séance démarrée à partir de maintenant garde ce qui était prévu, pour comparer séries, exercices et répétitions. Les séances d'avant n'ont pas ces données. Vérifié dans un aperçu à la largeur d'un iPhone, pas sur un vrai iPhone ; le toucher des jours de la grille n'a pas été essayé à l'écran. **Fais un export JSON avant.**

1. Ouvre Stats : résumé, puis les onglets. En haut, trois chiffres : nouveaux records (mène au mur dans Volume), gain moyen e1RM et semaines à l'objectif (deux en mode Simple). Plus de barres d'objectif.
2. Force : change d'exercice, touche des points, « Voir » ouvre la séance. Vérifie les deux cases (« Exos en force », « Meilleur e1RM ») et « Records Force » ; le poids de corps n'y est plus.
3. Volume : le menu de séance comparée, les valeurs au-dessus des barres de tonnage, le graphique « Séries prévues / réalisées » (toutes les séances). En bas, le mur des records montre les 30 derniers jours ; « Voir plus » ajoute les records plus anciens.
4. Cardio : les trois chiffres sont sur 7 jours au départ (30 jours ou Tout au choix) ; le menu « Graphiques » règle seulement les graphiques.
5. Régularité : semaines à l'objectif, série en cours, plus longue pause (suit le menu de période), séance délaissée ; camembert avec les parts égales en pointillés.
6. Démarre une vraie séance, ne valide pas un exercice, renomme-en un autre, enregistre. Dans Volume : séries faites / prévues, un « sauté », un « remplacé ».
7. Passe en mode Simple : trois onglets ; squat, bench, etc. sont dans le mur des records de Volume, et le poids de corps est dans Volume.
8. Couleurs : vert = progrès ou réussite, rouge = baisse, orange = incomplet, sauté ou deload, bleu = le reste.

9. Après l'audit : change ton objectif hebdomadaire dans Réglages, les semaines passées de Régularité ne bougent pas. Force et « Records Force » ne comptent que la barre ou le lesté (ni haltères, machine, Smith, assisté). Les poids au poids du corps se lisent « pdc + ». Le tonnage ne compte plus l'échauffement. La natation est en min/100 m. Le pourcentage de tonnage compare la période entière à la précédente. Renommer une séance garde sa courbe. Un changement de matériel est signalé sous le graphique quand tu touches la barre. Un exercice incomplet est dit « partiel ». Les barres de tonnage sont bleues (grises pour deload et test) ; sous le graphique, une flèche et un pourcentage, vert en hausse, rouge en baisse. Séries : prévu en gris, réalisé en vert.

**Attendu :** les chiffres correspondent à ta séance ; les anciennes séances disent « pas encore de données » ; rien d'autre ne change.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/StatsTab.tsx`, `src/components/stats/ForceSection.tsx`, `src/components/stats/VolumeSection.tsx`, `src/components/stats/CardioSection.tsx`, `src/components/stats/RegularitySection.tsx`, `src/components/stats/StatsUi.tsx`, `src/lib/statsPage.ts`, `src/lib/sessionPlan.ts`, `src/lib/types.ts`, `src/components/WorkoutTab.tsx`

**Ajouts du 07/12**
- Records : le poids en blanc, « +X kg » en vert.
- Toucher « Évolution moyenne » : le détail par exercice s'ouvre, la croix le referme.
- La pastille « Sauvegarde en ligne à vérifier » (ou « en attente ») disparaît après environ 3 secondes et dit « ouvre Mon compte ».
- Dans « Évolution moyenne » : chaque exercice montre l'ancien et le nouveau 1RM estimé avec leurs dates. La fenêtre dit « il y a X jours », la flèche en début de 2e ligne, la charge récente en vert ou rouge ; toucher un exercice ouvre sa fiche ; la croix n'a pas de contour bleu. Toucher un record ouvre son historique, même en haltères ou unilatéral. Il compare les 30 derniers jours aux 30 jours d'avant ; un exercice pas fait sur les deux périodes n'apparaît pas.
- Au-dessus des records : « 1RM estimé ». Dans Amis : « Mon compte » écrit à côté de l'icône.
- Cardio : sous chaque graphique, la sortie ou semaine choisie à gauche, la moyenne à droite, sur 1 mois, 3 mois ou tout (menu « Graphiques »).

### T85 · Noms d'exercices reconnus (synonymes, pluriels, variantes)

Les différentes écritures d'un même exercice sont regroupées dans l'historique et les statistiques (« dev coucher », « DC », « bench »). Les variantes restent à part : incliné, soulevé de terre roumain ou jambes tendues, haltères, un seul bras, rameur. Envoyé sur « Muscu DEV » (3d95b0a), pas encore vu à l'écran.

À faire sur le téléphone, après un export de sauvegarde :
1. Vérifier que le nombre de séances n'a pas changé.
2. Ajouter « dev coucher » : il doit rejoindre « Développé couché ».
3. Ajouter « squats » : il doit rejoindre « Squat ».
4. Vérifier que « développé couché incliné » est bien séparé du développé couché.
5. Regarder les records des exercices habituels.

- [ ] ✅ Ça marche
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/exerciseNormalize.ts`

### T86 · Notes, onglets Stats et Amis, prénom au premier démarrage

**Changement (pas encore publié) :** les notes collées sont mieux lues. L'onglet Stats de tout le monde invite à revenir avant 2 séances, puis montre l'ancienne page (« Muscu DEV » garde la nouvelle). Amis affiche « À venir : mise à jour en cours… ». « C'est prêt » salue par le prénom du compte. Les charges écrites dans les notes ne sont plus reprises dans le programme. Vu dans un aperçu d'ordinateur, pas sur un iPhone ; le prénom n'a pas été essayé avec un vrai compte.

1. Dans Réglages, crée des séances à partir de : « Push », « Développé 3x8 60kg, Dips 3x10 et Pompes 3x15 », « Gainage 1min30 », « Tractions 3 x max », puis une ligne vide, « Pull » et « Rowing 3x10 ».
2. Ouvre Amis.

3. Crée aussi une séance avec « 3 tours : 10 dips, 15 pompes », puis une autre avec seulement « Course 30min ».

Les charges et le cardio ne sont expliqués que si tes notes en contiennent. Dernière correction (parenthèses, « / », « J1 - Push », tours) : vérifiée par les tests, pas vue à l'écran.

**Attendu :** deux séances (Push et Pull), les exercices séparés, aucune charge dans le programme, le gainage au temps.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/notesParser.ts`, `src/lib/onboardingProgram.ts`, `src/components/Onboarding.tsx`, `src/components/SettingsPanel.tsx`, `src/components/SetupWizard.tsx`, `src/components/AccountFlow.tsx`, `src/components/FriendsTab.tsx`, `src/components/StatsSoon.tsx`, `src/components/StatsTabClassic.tsx`, `src/pages/Index.tsx`

### T87 · Préciser le matériel (démarrage, séance, historique) et tonnage aux haltères

Élastique s'ajoute au matériel. Le matériel est prérempli au démarrage. Rien ne s'ouvre tout seul pour qui a déjà un programme (écran retiré à ta demande). « Garder pour les prochaines fois » en séance. « Préciser le matériel » dans la fiche d'un exercice. Le tonnage des haltères compte double, y compris sur les anciennes séances (sauf un haltère tenu à deux mains).

À faire sur le téléphone, après un export de sauvegarde :
1. Ouvrir l'app : aucun écran « Précise ton matériel » ne doit s'afficher.
2. Ouvrir la fiche d'un exercice « Sans précision » : Préciser, décocher une séance, Attribuer, puis Annuler.
3. En séance, changer le matériel, toucher « Garder », relancer la séance.
4. Vérifier le tonnage d'une séance aux haltères.
5. Au démarrage (sur un autre navigateur), le matériel apparaît sur « Une dernière vérification ».

- [ ] ✅ Ça marche
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/equipment.ts`, `src/lib/tonnage.ts`, `src/lib/types.ts`, `src/lib/exerciseNormalize.ts`, `src/lib/onboardingProgram.ts`, `src/components/EquipmentSelect.tsx`, `src/components/PreciseEquipment.tsx`, `src/components/Onboarding.tsx`, `src/components/WorkoutTab.tsx`, `src/components/ExerciseHistory.tsx`, `src/pages/Index.tsx`

### T88 · Nouveaux exercices reconnus

Front squat, hack squat, fentes bulgares, step-up, soulevé de terre sumo, pull-through, abduction, adduction, chest press, écarté à la poulie, pec deck, pompes lestées, rowing T-bar, shrugs, élévations frontales, oiseau machine, curls, barre au front, reverse crunch, mountain climber. « Relevé de bassin » compte maintenant comme reverse crunch. Ajoutés ensuite : squat sauté, nordic curl, good morning, mollets assis, kickback, banc lombaire, Arnold, pompes diamant, pike, handstand, curl pupitre, arraché, épaulé-jeté, burpees, farmer walk, russian twist, roue abdominale, hollow hold.

À faire sur le téléphone : ajouter « BSS », « skull crusher » et « butterfly », puis vérifier le nom dans l'historique et le matériel proposé.

- [ ] ✅ Ça marche
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/exerciseNormalize.ts`, `src/lib/equipment.ts`

### T87 · Séances manquantes : récupérer ou confirmer la suppression

À faire sur « Muscu DEV », après « Exporter mes données ». Dans Amis, « Mon compte » : un encadré dit combien de séances du compte ne sont plus sur le téléphone.

1. « Je les ai bien supprimées », puis « Annuler » : rien ne change.
2. De nouveau, puis « Oui, effacer en ligne » : « Sauvegarde à jour. » et l'encadré disparaît. Une photo de la copie en ligne est prise juste avant.
3. (« Récupérer mes séances » ajoute au téléphone les séances du compte : à ne pas toucher si ce sont des essais.)

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/AccountFlow.tsx`, `src/lib/cloudSync/`

### T88 · Statistiques : résumé de la semaine, Volume et retour de fiche

À faire sur « Muscu DEV ».

1. « En un coup d'œil » : muscu et cardio de la semaine sur leur objectif, et les semaines d'affilée avec la meilleure série. Calendrier ne les affiche plus.
2. Force : « Évolution moyenne » est entre « Exos en force » et « Meilleur e1RM ».
3. Volume : « Nouveaux records », tonnage et pourcentage de répétitions. Toucher les records descend au mur.
4. Descendre dans la page, ouvrir une fiche d'exercice ou une séance, revenir : on retrouve le même endroit.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/StatsTab.tsx`, `src/components/stats/`, `src/components/CalendarTab.tsx`

### T89 · Statistiques : période du graphique Force, nouvelle présentation et animations

À faire sur « Muscu DEV ».

1. Force : « 1 mois », « 3 mois », « Tout ». « Tout » tient dans l'écran, du premier au dernier point.
2. Glisser le doigt sur la courbe : le point choisi suit, et la page défile toujours de haut en bas.
3. Changer de rubrique : la pastille glisse, les barres montent, sans gêner.
4. Volume n'a plus que trois cases en haut.

- [ ] ✅ Ça marche et ça me convient
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/components/stats/`, `src/index.css`

### T91 · Nouvelle image de séance à partager (format story)

L'image créée par le bouton Partager d'une séance passée est refaite, au format story 1080 × 1920. En haut : ton logo, le nom de la séance en très gros (il rétrécit s'il est long) et la date. Au centre : le tonnage total en énorme, en dégradé cyan, violet et magenta. Une pastille verte « +x % vs séance précédente » apparaît seulement si le tonnage a progressé d'au moins 1 %. Dessous : trois cases (minutes, séries, répétitions ; échauffements et séries échouées exclus). En bas : « Les temps forts », les 3 exercices au meilleur 1RM estimé, avec leur meilleure série. Un 🏆 s'affiche à côté d'un exercice seulement s'il bat tout l'historique, jamais en mode Simple. Le badge du programme n'est plus sur l'image.
Vu à l'écran dans le navigateur d'ordinateur, sur une séance de la démo sans progression ni record : le 🏆 et la pastille verte n'ont donc pas été observés, seuls les tests automatiques les couvrent. Pas encore essayé sur iPhone ni dans la feuille de partage.

À faire sur le téléphone, une fois envoyé sur « Muscu DEV » :
1. Ouvre une séance passée de musculation et touche Partager : la feuille de partage s'ouvre, l'image a le nom de la séance en gros et le tonnage en dégradé.
2. Compare avec la séance précédente du même type : la pastille verte doit n'apparaître que si le tonnage a augmenté.
3. Partage une séance où tu as battu un record : le 🏆 doit être à côté du bon exercice. Dans une séance sans record, aucun 🏆.
4. Passe en mode Simple : plus aucun 🏆 sur l'image.
5. Essaie une séance avec un nom long ou un exercice au nom long : rien ne doit être coupé ni déborder.

- [ ] ✅ Ça marche
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/shareCard.ts`, `src/lib/shareCard.test.ts`, `src/components/SessionDetailView.tsx`

### T89 · Numéro de version : 2.6 sur dev, 2.1.6 en production, déplacé dans les réglages

Nouvelle numérotation, qui repart à 2.0. Sur « Muscu DEV » : `v2.1`, `v2.2`… (+1 à chaque commit), toujours affiché en haut de l'onglet Séance. En production : `v2.<n° de mise en prod>.<n° de version d'essai>` (ex. 1re mise en prod envoyée à la 6e version d'essai : `v2.1.6`). En production il n'est plus en haut de Séance : il se lit dans Réglages > Avancé > Sauvegarde et mise à jour > Mise à jour, au-dessus de « Forcer la mise à jour ». Le compteur de mises en prod (`release.json`) avance tout seul après chaque envoi réussi en production. Vérifié seulement par les tests automatiques, pas vu à l'écran.

À faire sur le téléphone, une fois envoyé sur « Muscu DEV » :
1. Onglet Séance : le numéro (ex. v2.1) est à côté du titre.
2. Réglages > Avancé > Sauvegarde et mise à jour : « Numéro de version : v2.1 » au-dessus de « Forcer la mise à jour ».
3. Le bouton « Forcer la mise à jour » marche toujours.
4. (Après l'envoi en production) le numéro a trois parties, ex. v2.1.6, et n'est plus en haut de Séance.

- [ ] ✅ Ça marche
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/lib/appVersion.ts`, `src/components/SettingsPanel.tsx`, `src/components/WorkoutTab.tsx`, `vite.config.ts`, `release.json`, `.claude/hooks/dev-gate/guard-push-post.mjs`

### T92 · Animations : réduire, Réglages par la droite, plus de pulsation, Cluster et EMOM en rose, pop-ups sans apparition brutale

Ce qui change :
- Si ton iPhone a « Réduire les animations » activé, toute l'app s'affiche sans mouvement. La grande coche « Séance enregistrée » reste visible, sans effet.
- L'écran Réglages arrive maintenant par la droite (comme il se referme en glissant vers la droite) au lieu de monter par le bas.
- Le Cluster et l'EMOM sont en rose, comme le 5/3/1, dans le récap de séance (nom de la méthode) et dans le choix de méthode du démarrage.
- Le halo qui battait en boucle (minuteur de repos, logo de l'accueil, couronne des records) ne bat plus : il reste fixe.
- Apparitions adoucies : la confirmation de la liste de séances, la feuille du compte, la page de l'onglet Amis, sa sous-page (qui arrive de la droite) et le petit badge de sauvegarde en ligne.

Vérifié par des tests automatiques qui lisent le code. Pas vu à l'écran : ni le glissement de Réglages, ni le rose du Cluster, ni le réglage « Réduire les animations » (impossible à simuler sur l'ordinateur).

À faire sur le téléphone, une fois envoyé sur « Muscu DEV » :
1. Ouvre Réglages depuis l'onglet Séance : l'écran doit entrer par la droite. Ferme-le en glissant : il repart vers la droite.
2. Termine une séance faite en Cluster, puis une en EMOM : le nom de la méthode dans le récap est rose, comme pour un exercice en 5/3/1.
2bis. Lance un minuteur de repos : le halo derrière la bulle ne bat plus. Même chose sur le logo de l'accueil.
2ter. Ouvre l'onglet Amis, « Mon compte » et une de ses sous-pages : rien n'apparaît d'un coup (fondu, ou glissement par la droite pour la sous-page).
3. Sur l'iPhone, Réglages > Accessibilité > Mouvement > Réduire les animations : activé. Rouvre l'app : changer d'onglet, ouvrir Réglages et une fenêtre de confirmation se fait sans mouvement. Enregistre une séance : la coche verte reste visible environ une seconde. Remets le réglage ensuite.

- [ ] ✅ Ça marche
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

Fichiers : `src/index.css`, `src/components/SettingsPanel.tsx`, `src/components/SessionSummary.tsx`, `src/components/SetupWizard.tsx`, `src/components/RestTimer.tsx`, `src/components/Onboarding.tsx`, `src/components/StatsTab.tsx`, `src/components/FriendsTab.tsx`, `src/components/AccountFlow.tsx`, `src/components/SessionList.tsx`, `src/components/AutoSyncBadge.tsx`, `src/test/reducedMotion.test.ts`

### T93 · Calculateur de disques (exercices à la barre)

Sur une carte d'exercice à la barre, un petit bouton à côté de « ⋯ » ouvre une fenêtre : la charge, la barre dessinée avec ses disques, et les disques à mettre de chaque côté. La barre fait toujours 20 kg. Disques utilisés : 20, 15, 10, 5, 2,5 et 1,25 kg.

1. Saisis 70 kg, touche le bouton : « 20 kg + 5 kg » et la barre dessinée avec ses disques.
2. Saisis 20 kg : « Barre seule » et la barre vide.
3. Glisse la fenêtre vers le bas : elle se referme. Toucher à côté la referme aussi.
4. Aucun bouton sur un exercice aux haltères ou à la machine.

- [ ] ✅ Ça marche
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

### T94 · Volume par muscle

Stats, onglet Volume.

1. Mode Complet : sous les cases, les muscles suivent le filtre du haut (1 sem, 1 mois, 3 mois, Tout). Le corps suit le sexe du profil (homme si non renseigné). Plus un muscle est travaillé, plus il est rose foncé.
2. Chaque muscle a trois chiffres : Fait, Prévu (par ton programme en cours, si toutes les séances de la semaine sont faites) et Conseillé. Touche un muscle sur le corps ou dans « Tous les muscles » (replié au départ) : une fenêtre montre ses exercices et ses séries. La case « Muscle le plus travaillé » descend jusqu'au corps. Sur 1 et 3 mois, la moyenne ne compte que les semaines où tu t'es entraînée.
3. Jauges : rose plein dans l'objectif, rose transparent en dessous et au-dessus.
4. Si « 1 exercice à classer » apparaît (exporte une sauvegarde avant) : choisis un exercice ressemblant ou les muscles, Enregistrer. La ligne disparaît : l'exercice compte ensuite comme un exercice connu. Sans séance depuis 7 jours, la case montre ta dernière semaine d'entraînement, avec sa date.
5. Mode Simple : case « Muscle le plus travaillé » ; elle ouvre les deux corps (rien à toucher) et le nom des muscles.
6. Régularité : « Répétitions faites / prévues » et « Séries prévues / réalisées » sont là ; « Séance non réalisée depuis » a disparu.
7. Toucher un muscle : son contour blanc s'illumine, puis la fenêtre s'ouvre. « Tous les muscles » a une flèche bleue vers le bas. La fenêtre ne liste aucun exercice à 0 série.
8. Sur « 1 sem » : ni menu « Séance comparée » ni message sur les graphiques.

- [ ] ✅ Ça marche
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

### T95 · Onglet Moi, notifications et classement

À faire sur « Muscu DEV ».

1. La barre du bas a cinq icônes : Calendrier, Stats, Séance (au milieu), Amis, Moi. Amis n'a plus de bouton « Mon compte ».
2. Moi s'ouvre sur ton profil : pastille, nombre d'amis (touche-le), tes trois chiffres, tes épingles (« Modifier »), tes dernières séances. Aucune page qui glisse depuis le côté.
3. La roue en haut à droite ouvre « Réglages » : Mes épingles, Notifications, puis des groupes (Mon profil, Entraînement, Application). Chaque ligne ouvre directement sa page.
4. Notifications : un interrupteur par type, tout activé au départ, sans phrase au-dessus. ⚠ Pour qu'ils coupent vraiment les notifications, le serveur doit avoir reçu la mise à jour du 20/12 (table « notif_prefs » et fonction « notify ») : sinon le choix reste sur ce téléphone seulement. Essai : couper « J'aime », se faire aimer une séance par un ami → aucune notification ; réactiver → elle arrive.
5. Séance : en haut à droite, « Programme » ouvre seulement ton programme.
6. Forcer la mise à jour de l'app puis rouvrir : la fenêtre « Activer les notifications » ne revient pas si tu les avais déjà autorisées.
7. Amis, classement : « Semaine » ou « Mois » ; les flèches reculent jusqu'à ta première séance (toutes les semaines, tous les mois). Le bouton « Voir qui mène » est rose.
8. Les pastilles de profil sont dans des teintes douces (jaune, vert, orange…), ni roses ni bleues.
10. Classement épuré : plus de cadres ni de pastilles dans la liste (rang, nom, score, jauge), « 2 j restants » sous les dates de la période, « Motiver » en petit texte rose.
11. Réglages : aucune icône en couleur, toutes les lignes sont pareilles.
12. Notifications (le serveur d'essai est à jour) : couper « J'aime sur mes séances », se faire aimer une séance par un ami : aucune notification. Réactiver : elle arrive.
13. Réglages : plus de grosse carte « Tout est sauvegardé » en haut. Groupes : Mon compte (e-mail, mot de passe « Changer » qui envoie un code, exporter, données personnelles), Application (Sauvegarde avec son état et la carte, Mise à jour). Aucune icône sur ces lignes.
14. Les titres Réglages, Mes épingles, Notifications sont centrés, comme les autres pages de réglages.
15. Profil : les épingles ont le titre en petit au-dessus de la valeur. En mode Complet avec des exercices en Force, « Meilleur 1RM estimé » et « Charge la plus lourde » ne parlent que de la Force.
16. Classement : médailles 1er, 2e, 3e ; « Motiver » aussi sur le mois en cours.
9. Moi > Réglages > données personnelles : trois blocs courts et plus de bouton « Retour » en bas (la flèche du haut revient).

- [ ] ✅ Ça marche
- [ ] ❌ Ça ne marche pas ou ça ne me convient pas

> Pourquoi :

## Anomalies encore ouvertes

A1 à A16 sont corrigées : voir T30 à T37 et T66 à T76. Aucune autre n'est connue.

<!-- journal-auto:debut (rempli par le hook, ne pas modifier) -->
## ⏳ Modifications pas encore décrites

_Rien en attente : chaque modification a sa fiche._
<!-- journal-auto:fin -->

### T90 · Statistiques : périodes en petit, « Tout » à l'écran, prévu des anciennes séances

À faire sur « Muscu DEV ».

1. Force : toucher un point. Il grossit sur place, sans partir à droite.
2. Volume, Cardio, Régularité : « 1 sem », « 1 mois », « 3 mois », « Tout » en petit, plus de menu de période.
3. Volume et Cardio sur « Tout » : aucun graphique ne se fait défiler sur le côté.
4. Volume : « Séries prévues / réalisées » contient aussi les anciennes séances (comparées au programme des Réglages).
5. Les charges sont en blanc et écrites avec une virgule.
6. Force : toucher plusieurs points sur iPhone, aucun ne bouge de côté. Ordonnées en chiffres ronds.
7. Volume, « 3 mois » ou « Tout » : les séries sont regroupées par semaine.
8. Régularité : pas de « 1 sem » ; la case « Séance non réalisée depuis ».
9. Volume : sous les séries, le choix à gauche et la moyenne à droite, « fait » en vert. Toucher une barre puis « Voir » ouvre la séance.
10. Volume, records : « 1 sem », « 1 mois », « 3 mois » comparent à la même durée juste avant. « Voir plus » : anciens grisés avec « +X kg ». « Tout » : liste de tous les records, sans case « Nouveaux records ».
11. Volume : « Voir › » en petit ; la séance arrive par la droite et se referme en glissant de gauche à droite.
12. Volume : « Nouveaux records ↓ » défile en douceur et le mur s'éclaire. « Tonnage total » compare à la période d'avant.
13. Volume : « Séance comparée » réunit la même séance de deux programmes (ex. Pull d'avant et Pull d'aujourd'hui).
14. Force : « Records Force » sans boutons ; toucher une ligne ouvre la fiche (ajout du vrai 1RM dedans). Dans « Historique », la séance du record est sur fond vert.
15. Force et Allure : points espacés selon les vraies dates. Cardio sur « 3 mois » : une valeur sur chaque barre.
16. Régularité : « Semaines objectif atteint », nom de séance en rouge, nom du programme.
17. Volume : toucher « Tonnage total » ouvre le détail des séances (pas sur « Tout »). Sur « Tout », « voir tout ↓ » mène aux records.
18. Force et Allure : points bleus, une étoile jaune à chaque record battu, vrai 1RM en losange bleu ; seule la dernière affiche « ★ Record » en vert. Pop-up tonnage : détail replié sur 1 mois et 3 mois.
