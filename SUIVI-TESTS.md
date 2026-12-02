# Suivi des essais · migration vers muscu-lisa.fr

**Où :** « Muscu DEV » (icône ambre) · **Données :** dossier « Données de test Muscu (2 déc.) » du Bureau · **Comment :** coche chaque étape faite, ou dis-moi le résultat, puis écris « validé » · **Règle :** après un parcours qui enregistre, réimporte `01`.

| Parcours | Durée | Données | État |
|---|---|---|---|
| P0 · Premiers parcours (D01 à D07) | — | `01` | ✅ fait le 02/12 |
| P1 · Lire, sans rien enregistrer | 10 min | `01` | à faire |
| P2 · Explorer « Squat lourd » | 15 min | `01` | à faire |
| P3 · Échecs, Training Max, 5/3/1 | 15 min | `01` | à faire |
| P4 · Tests 1RM | 20 min | `01` | à faire |
| P5 · RPE, superset, EMOM, méthodes | 15 min | `01` | à faire |
| P6 · Fichiers spéciaux | 20 min | `02` à `07` | à faire |
| P7 · Cardio, sauvegarde, version Vercel | 15 min | `01` | à faire |

`01` jeu complet · `02` séance en cours + deload · `03` cas limites · `04` ancien format · `05` sans historique · `06` fichier abîmé · `07` mauvais fichier.
Entre parenthèses : le numéro de la fiche détaillée (`docs/fiches-de-test.md`).

---

## P1 · Lire, sans rien enregistrer (10 min, `01`)

- [ ] **Titres des écrans** nets, hors de la bande floue, pendant tout le parcours (T40).
- [ ] **Calendrier** : aujourd'hui = test 1RM prévu sur « Squat lourd » ; il y a 8 jours = 2 séances et 2 cardios ; jours de deload en orange ; à venir : « Bench lourd » (+2), « Deadlift & tractions » (+5), test 1RM « Street lifting » (+9) (D08).
- [ ] **Séance « Bench lourd » d'il y a 20 jours** : toutes les « Dernière fois » sont antérieures (T67) ; la ligne à 57,5 kg est grisée avec « Raté » (T72).
- [ ] **Stats** : Tractions « pdc +11,2 kg », Dips « pdc +22,8 kg », Muscle up « pdc −10 kg », Squat 87,5 kg (D09, T31) ; records en vert (T48) ; en bas de page, plus de courbe du ressenti (T62).
- [ ] **Historique « developpe couche »** (sans accents) : record 56,8 kg, la barre à 57,5 kg porte « Raté » (D10, T30) ; courbe « 1RM estimé & RPE » de ≤6 à 10 (T62).
- [ ] **Historique « Tractions lestées »** : pas d'étiquette EMOM hier, EMOM il y a 10 jours (T32).
- [ ] **Onglet Séance** : magenta seulement sur les boutons principaux (T47) ; aucune carte de programme (T55).

## P2 · Explorer « Squat lourd » (15 min, `01`)

- [ ] **Démarre « Squat lourd »** : aperçu tout en gris (T38) ; « Tester un 1RM » ouvre la préparation sans replier l'aperçu (T43) ; carte du Squat : semaine sur une ligne, Training Max, pas de bouton de semaine (T55).
- [ ] **Développé militaire (Cluster)** : un « Repos 2m » entre chaque série, aucun après la dernière (T51) ; case cochée = le repos se lance ; décoche « Chrono automatique » puis touche « Mini-repos » (T46) ; « ⋯ » > « Méthode Normal » puis « Cluster » (T46).
- [ ] **Squat** : valide la série 1, le repère magenta avance ; ajoute un échauffement et valide la série 2 sans le cocher : il ne retient pas le repère (T65).
- [ ] **« ⋯ » du Squat** puis touche à côté, sur une coche : rien ne change ; « ⋯ » d'une carte tout en bas : la liste s'ouvre vers le haut (T41).
- [ ] **« ⋯ » de « Fentes haltères »** : change le matériel, active « Unilatéral » (le pop-up reste ouvert) ; « Drop set » puis « + Drop set » sous la série 2 ; lie avec « Leg press » (T50).
- [ ] **Minuteur** : ouvre-le, glisse-le par son titre vers chaque coin, ferme-le dans un coin du bas (T45).
- [ ] **AMRAP du Squat** : champ vide ; coche, écris 7, touche « + Échauffement » : le 7 reste ; « Enregistrer comme brouillon », reprends, termine, enregistre : le 7 est toujours là (T58). Réimporte `01`.

## P3 · Échecs, Training Max, 5/3/1 (15 min, `01`, tu enregistres)

- [ ] **Avant** : note les semaines du Squat, du Développé couché et du Soulevé de terre (T61).
- [ ] **« Squat lourd »** : fenêtre d'accueil, touche « Compris » (T64). Valide la série 1.
- [ ] **Croix de la série 2** : écris le nombre prévu (refusé), un plus grand (refusé), un plus petit (accepté, 0 compris) ; coche puis recroise (T39). Marque aussi la série 3 en échec.
- [ ] **Termine** > « En dessous » > « Récupération », enregistre : aucune fenêtre de Training Max (T64) ; seul le Squat avance de semaine (T61).
- [ ] **Deuxième séance « Squat lourd »**, un échec sans raison : toujours aucune fenêtre, c'est le premier (T63).
- [ ] **Troisième séance**, un échec à charge basse (40 kg) : la fenêtre s'ouvre et propose un Training Max plus **bas** ; « Baisser » : le Training Max baisse dans les Réglages (T63). À 100 kg, jamais de Training Max plus haut (T42).
- [ ] **« Bench lourd »** : deux séries seulement sur trois, enregistre : rien n'avance (T61). Réglages : change la semaine du Squat, les autres ne bougent pas (T61).
- [ ] **Calendrier** : « Modifier » une séance avec un échec : « Échec · moins de … reps », même limite (T39). Réimporte `01`.

*T42 a été écrite avant la règle du « deuxième échec de suite » : si la fenêtre ne s'ouvre pas pendant la séance, c'est normal ; signale seulement un Training Max proposé plus **haut**.*

## P4 · Tests 1RM (20 min, `01`, tu enregistres)

- [ ] **Squat, test à 100 kg** : « Tester un 1RM », coche « Squat », cible **100 kg** ; « Ouverture » réussie, « Le PR » raté : la charge proposée n'est jamais déjà réussie ni plus basse ; ajoute-la, rate-la : aucun nouveau bouton et « Bravo… Arrête-toi là » (T53). Termine, enregistre : pas de « Nouveau niveau ! », record du Squat à 82,2 kg, la ligne 100 kg porte « Raté » (T30).
- [ ] **Squat, test qui réussit** : « Le PR » réussi, tentative plus lourde réussie, recommence, rate la suivante : chaque charge est plus haute et modifiable ; après l'échec, au plus une « Tentative allégée » au-dessus de ta dernière réussite (T57). Quitte sans enregistrer.
- [ ] **« Street lifting » > « Tester un 1RM »** : cibles Dips « + » 22,8 · Tractions lestées « + » 11,2 · Muscle up « − » 10 · Tractions assistées « − » 15 (T34).
- [ ] **Tractions assistées seules** : paliers −45, −39, −34, −29, −24, −20, −15, puis « Annuler le test » ; sur les Dips, « − »/« + » et saisis 0 : le test se lance (T66).
- [ ] **Dips seuls, « Le PR » raté** : « Raté » dans le récap (T71) ; enregistre ; redémarre « Street lifting » : Dips préremplis à **8 kg** (T37). Refais avec « Le PR » **réussi**, enregistre, redémarre : toujours 8 kg (T68).
- [ ] **« Deadlift & tractions » > test 1RM, Tractions** : « Le PR » réussi, « 1RM ? », « RPE 9-10 », confirme, Training Max « Non » : proposé 9,9 kg (T37). Puis test sur les Tractions lestées (EMOM), trois paliers : « Séries faites : 3 », aucune ligne « EMOM » (T74).
- [ ] **« Bench lourd » > test 1RM** : « Développé couché » propose 55, « haltères » est vide (T69) ; pas de « 1RM ? » sur les haltères, présent sur la barre et sur « Le PR » de la rampe (T73). Réimporte `01`.

## P5 · RPE, superset, EMOM, méthodes (15 min, `01`, tu enregistres)

- [ ] **« Bench lourd »** : valide la série 1 du Développé couché (curseur) ; toutes les séries du « Curl pupitre » et déplace son curseur ; sur un autre exercice, touche le curseur sans le déplacer (T56). Touche « Développé couché » : carte repliée, déplie, autre semaine, replie (T59).
- [ ] **Termine** en laissant un exercice sans note ; ouvre une séance passée > « Modifier » : curseurs identiques, rien de noté d'avance (T56).
- [ ] **« Street lifting »** : « ⋯ » > lie « Dips lestés » avec « Tractions lestées » : un curseur par série faite seulement, une série décochée ne compte pas (T60) ; « Drop set » et « + Drop set » tout en bleu (T52). Puis valide les 4 séries de Tractions lestées seulement, « Terminer » : « Séries faites : 4 », pas d'EMOM (T35).
- [ ] **« Deadlift & tractions »** : carte EMOM calme, « Démarrer » seul aplat vif (T44) ; toutes les minutes : un seul curseur à la fin (T60) ; tractions en Cluster par « ⋯ » : un curseur dans chaque série (T60) ; exercice non Force : valide une série, note-le dans « ⋯ », enregistre : la note est gardée (T60).
- [ ] **Rejoue « Deadlift & tractions »** : Tractions lestées > « ⋯ » > « Normal », trois séries : « Séries faites : 3 », pas d'EMOM (T70) ; enregistre ; historique : les trois séries du jour sans pastille « EMOM », les anciennes gardent la leur (T75).
- [ ] **Historiques** d'un exercice Cluster, d'un EMOM, d'un sans programme (T59) ; drop set en bleu dans une séance passée en modification (T52). Réimporte `01`.

## P6 · Fichiers spéciaux (20 min)

- [ ] **`02`** : bandeau « Séance en cours — Bench lourd » ; « Reprendre », quitte en gardant le brouillon, ferme complètement l'app, rouvre ; désactive le deload dans les Réglages (D12).
- [ ] **`03`** : les trois onglets, la séance au nom très long, les jours d'il y a 4 et 30 jours : rien ne déborde, rien ne plante (D13).
- [ ] **« Réinitialiser l'app » puis `04` depuis le premier écran** : annonce « Nouveau : suivi des records Force », « 5/3/1 Squat » en semaine 3 (52,5 / 60 / 67,5 kg) ; ferme, rouvre : rien ne change (T33, D14). Séance avec « Difficulté … /10 » > « Modifier » : baisse ou retire la note, « Annuler » la laisse intacte (T76).
- [ ] **« Réinitialiser l'app » puis `05`** : Stats « Termine ta première séance… » ; termine une première séance, les stats apparaissent (D15).
- [ ] **Importe `01`, puis tente `06` et `07`** : « JSON illisible » puis « Structure inattendue », tes données ne bougent pas (D16).
- [ ] **Nouvelle installation** : supprime l'icône « Muscu DEV », rouvre `dev.muscu-lisa.fr`, réinstalle, « Commencer », crée un programme et une séance, enregistre avec un RPE de **4**, ferme, rouvre : toujours 4 (T36).

## P7 · Cardio, sauvegarde, version Vercel (15 min, `01`)

- [ ] **Cardio** : « Activité cardio » > Course à pied, 30 min, 5 km > « Voir le récap » ; enregistre une activité avec « Au top » puis une sans rien choisir ; calendrier : activités d'il y a 4, 6 et 15 jours (D11, T64).
- [ ] **Programmes** : « Programme vide », « Hypertrophie PPL », puis « Force 5/3/1 » (D11).
- [ ] **Sauvegarde** : « Exporter » (feuille de partage, fichier `fittrack-backup-DEV-….json`, T78) ; « Réinitialiser l'app », réimporte ce fichier depuis le premier écran (D11).
- [ ] **Partage** : séance passée > « Partager » : image « MUSCU LISA » avec le nouvel haltère ; envoie-toi `muscu-lisa.fr` : aperçu avec le logo (T77).
- [ ] **Icône et repère** : icône ambre « DEV », repère « DEV » en haut qui ne gêne aucun bouton (T78).
- [ ] **Safari, hors de l'app** : `muscu-lisa.fr` affiche le grand conseil d'installation en trois étapes (T79).
- [ ] **Hors ligne** : coupe le réseau, rouvre « Muscu DEV » : l'app s'ouvre avec tes séances (T80).

---

**À part :** T54 (sonner en silencieux, avec de la musique) · T28 dans ta vraie app · T29 visible sur l'ancienne app après l'annonce.

**Quand tout est coché :** écris « validé » (avec ce que tu veux signaler).
