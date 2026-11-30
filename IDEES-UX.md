# Idées UI/UX à garder en tête

> **Pour choisir quoi faire : [IDEES-UX.html](IDEES-UX.html).** Les mêmes idées y sont
> regroupées par fonctionnalité, classées par pertinence, avec options, maquettes animées,
> plan de mise en place et cases à cocher. Ce fichier-ci reste le détail des analyses, et
> le classement de la page remplace le tableau de priorités ci-dessous.

Trois reels Instagram :

| Repère | Auteur | Sujet | Publié le | Lien |
|---|---|---|---|---|
| A | matteocourquin | 10 conseils d'interface | 28 nov. 2026 | https://www.instagram.com/reels/DgSsJ-Ph_NZ/ |
| B | charles.unemployed | 20 principes d'UX et d'animation (en anglais) | 12 nov. 2026 | https://www.instagram.com/reels/DfphRvFBx54/ |
| C | matteocourquin | 4 règles de couleur | 26 nov. 2026 | https://www.instagram.com/reels/DgNby5rBvjA/ |

A et C : relevés depuis les sous-titres incrustés. B : liste et définitions prises dans la
légende, exemples visuels vus à l'image. Les idées de B et C sont reformulées.

Analyse du 29 novembre 2026 (app v1.68) : lecture du code et observation en mode démo,
écran simulé 375 × 812, serveur de développement sur Mac. **Rien n'a été testé sur iPhone.**

Rien ici n'est décidé ni implémenté. Une case se coche seulement quand le changement est
fait et vérifié.

## Priorités

| Priorité | Sujet | Conseils | Effort estimé |
|---|---|---|---|
| 1 | Agrandir les petites zones tactiles en séance | A8, B13, B14 | moyen |
| 2 | Rendre le bouton « Valider » bien visible | C4, B3 | petit |
| 3 | Confirmer l'enregistrement d'une séance, animer la validation d'une série | A1, B8 | petit |
| 4 | Réduire les animations longues ou rejouées sans cesse | A7, B9, B20 | petit |
| 5 | Un seul bouton néon dominant par écran | A6, B3 | petit |
| 6 | Réparer le fondu des fenêtres de confirmation | trouvé en passant | très petit |
| 7 | Séparer les milliers dans les tonnages | B16 | très petit |
| 8 | Réserver le magenta à ce qui se touche | C3 | moyen, à discuter |
| 9 | Alléger l'écran Réglages | A9, B15 | moyen à gros |
| 10 | Tester la virgule dans les champs de poids du corps et de 1RM | B18 | test d'abord |
| 11 | Vérifier la vitesse de l'onglet Stats | A10, B17 | mesure d'abord |
| 12 | Faire grandir le minuteur de repos | A2 | petit à moyen |
| Plus tard | Élastique, flou, masque, célébration d'un record | A3, A4, A5, B10 | petit |

Les sections numérotées 1 à 10 ci-dessous correspondent au reel A.

---

## 1. Une pulsation pour confirmer

> « Confirme une réussite par une petite pulsation au lieu d'un simple "enregistré". »

**Avis : bon conseil.** En salle on regarde l'écran une demi-seconde : un mouvement se voit
mieux qu'un changement de couleur. La pulsation complète le signal (vert, coche), elle ne
le remplace pas.

**Constat**
- Valider une série : la coche et le point de progression passent au vert, sans mouvement.
- Après « Enregistrer la séance » : retour direct au choix de séance, **sans aucun message
  de confirmation**.

**Pistes**
- [ ] Courte pulsation (environ 300 ms) sur la coche et le point de la série validée
      (`WorkoutTab.tsx`, `SetDots.tsx`). Aucune quand on dévalide.
- [ ] Confirmation après l'enregistrement d'une séance : coche verte qui pulse ou message
      bref « Séance enregistrée » (`WorkoutTab.tsx`, `handleSummaryComplete`).
- [ ] Les boutons de validation existent en plusieurs versions (normal, 5/3/1, cluster,
      EMOM, drop set) : les traiter ensemble.

## 2. Agrandir au lieu de remplacer

> « Fais grandir l'élément au lieu de le remplacer par un autre, comme ça l'œil ne le perd
> jamais de vue. »

**Avis : bon conseil**, quand il s'agit du même objet qui change de taille. Inutile entre
deux écrans sans rapport.

**Constat** : la bulle du minuteur de repos disparaît et le panneau apparaît d'un coup
(`RestTimer.tsx`).

**Pistes**
- [ ] Le panneau grandit depuis le coin où se trouve la bulle, et s'y replie.

## 3. Changer d'icône avec un flou

> « Enchaîne tes icônes avec un léger flou. Remplacer une icône d'un coup ça fait bug, avec
> un flou on dirait qu'elle se transforme. »

**Avis : finition agréable, effet faible.** « Ça fait bug » est exagéré. Un fondu rapide
suffit souvent, et ça ne vaut pas un chantier.

**Constat** : surtout Lecture / Pause dans les minuteurs (`RestTimer.tsx`, `EmomTimer.tsx`).

**Pistes**
- [ ] Petit fondu flouté (150 ms environ) sur Lecture / Pause, à faire avec le point 2.

## 4. Un effet élastique au bout

> « Mets un effet élastique quand on arrive au bout. Un blocage sec, ça donne l'impression
> d'un bug, une résistance ça fait beaucoup plus naturel. »

**Avis : vrai, mais l'iPhone le fait déjà pour le défilement.** Ne pas le recoder à la main.

**Constat**
- `src/index.css` contient `overscroll-behavior: none`, qui vise à bloquer le rebond. Son
  effet réel sur iPhone n'a pas été vérifié, et le retirer peut réactiver le
  « tirer pour rafraîchir ».
- Le glissement pour fermer un panneau bloque net vers la gauche (`useSwipeToClose.ts`).

**Pistes**
- [ ] Tester sur iPhone le bas des longues pages avant de toucher à quoi que ce soit.
- [ ] Éventuellement une légère résistance sur le glissement de fermeture.

## 5. Révéler avec un masque

> « Fais apparaître tes éléments avec un masque. Un simple fondu ça passe, mais un balayage
> ça donne une vraie entrée. »

**Avis : le plus décoratif des dix.** À réserver aux moments rares. Sur un écran vu tous
les jours, il contredit le conseil 7.

**Pistes**
- [ ] Uniquement pour l'encart « Nouveau niveau ! » en fin de séance (`SessionSummary.tsx`).

## 6. Un seul point focal

> « Mets en avant un seul point à la fois : si tout attire l'œil, plus rien ne ressort.
> Estompe le reste. »

**Avis : très bon conseil**, c'est une base du design d'interface.

**Constat**
- Choix de séance : **un bouton néon identique par séance** (3 dans la démo).
- Séance en cours et Réglages : 1 seul bouton néon, c'est bien.

**Pistes**
- [ ] Choix de séance : néon pour la séance suggérée (la suivante dans la rotation), style
      plus discret pour les autres. Même taille, tous restent cliquables.

## 7. Fréquent = moins d'animation

> « Plus une action est fréquente, moins elle doit être animée. Une animation qu'on voit
> 100 fois par jour finit par agacer. »

**Avis : excellent, probablement la règle d'animation la plus utile.** Elle sert de
garde-fou aux conseils 1 à 5.

**Constat (d'après le code)**
- Le glissement vers le haut (`animate-slide-up`, 0,3 s) se rejoue à chaque changement
  d'onglet.
- Les graphiques de Stats gardent l'animation par défaut (environ 1,5 s) et sont recréés à
  chaque visite de l'onglet.
- Le réglage « réduire les animations » du téléphone n'est pris en compte que pour le logo
  (et un fichier de style hérité du modèle de départ).

**Pistes**
- [ ] Supprimer ou raccourcir le glissement entre les trois onglets principaux.
- [ ] Désactiver ou raccourcir l'animation des graphiques (`StatsTab.tsx`,
      `ExerciseHistory.tsx`).
- [ ] Respecter « réduire les animations » pour toute l'app.

## 8. La loi de Fitts

> « Gros et proche, ça bat toujours petit et loin. »

**Avis : le plus important pour cette app** (une main, entre deux séries). La loi est
solide : plus une cible est petite et éloignée, plus il faut de temps pour la toucher.
Repère retenu dans le projet : 44 px minimum.

**Constat mesuré (largeur × hauteur en px)**

| Élément | Taille |
|---|---|
| Champ poids | 48 × 28 |
| Champ répétitions | 36 × 28 |
| Bascule poids du corps (lesté / assisté) | 20 × 20 |
| Poignée de réorganisation | 28 × 28 |
| Historique de l'exercice | 22 × 44 |
| Drop set / Lier / Échauffement | 36 de haut |
| Minuteur : durées (30s, 1m…) | 33 × 27 |
| Minuteur : fermer | 24 × 24 |
| Bouton Valider | 44 × 44 (conforme) |

Réglages contient aussi de nombreuses cibles sous 44 px (dont « Supprimer » à 20 × 20).

**Pistes**
- [ ] Champs poids et répétitions à 44 px de haut (ou zone tactile élargie).
- [ ] Bascule lesté / assisté : zone tactile de 44 px.
- [ ] Minuteur de repos : durées sur deux rangées, bouton fermer agrandi.
- [ ] Vérifier la poignée de réorganisation sur les trois écrans qui la partagent
      (`SortableBlock.tsx`).

**Contrainte** : ne supprimer aucun bouton pour gagner de la place. Ordre à suivre : marges
et police, libellés masqués visuellement, textes raccourcis, décor retiré. Sinon, demander.

## 9. La loi de Hick

> « Chaque choix en plus fait hésiter, alors allège ton menu. »

**Avis : juste mais simplifié.** La loi concerne le temps de décision face à des choix, et
il croît moins vite que leur nombre. Des choix bien rangés ou connus par cœur gênent peu.
« Alléger » veut dire hiérarchiser ou replier, pas supprimer des fonctions.

**Constat**
- Une carte d'exercice affiche environ 9 commandes avant la première série.
- Réglages : environ 240 champs et boutons dans une seule page (démo).

**Pistes**
- [ ] Réglages : séances repliées par défaut, on ouvre celle qu'on modifie.
- [ ] En séance : à discuter avant tout. Ranger « Drop set » et « Lier » dans un menu
      allège la carte mais ajoute un toucher.

## 10. Le seuil de Doherty

> « Réponds en moins de 400 millisecondes, sinon on a l'impression que ça rame. »

**Avis : bon repère.** Il vient de travaux d'IBM (début des années 1980). Pour la réaction
à un toucher, viser plutôt moins de 100 ms.

**Constat**
- Les données sont locales, pas de serveur à attendre.
- Calendrier affiché en environ 30 ms.
- **Stats affiché en environ 550 à 770 ms** avec un an de données fictives, en version de
  développement sur Mac. La version publiée et l'iPhone n'ont pas été mesurés.

**Pistes**
- [ ] Mesurer Stats sur la version publiée et sur iPhone avant toute optimisation.
- [ ] Si c'est confirmé : afficher d'abord le haut de la page, puis les graphiques.

---

# Reel B : 20 principes d'UX et d'animation

Les 12 premiers viennent des principes d'animation de Disney, pensés pour des personnages.
Dans une app qu'on utilise en pleine séance, la plupart sont décoratifs. Les 8 derniers
sont des règles d'ergonomie, plus utiles ici.

Pertinence : **forte**, **moyenne**, **faible** (pour cette app).

## Vue d'ensemble

| # | Principe | L'idée | Pertinence | Dans l'app |
|---|---|---|---|---|
| B1 | Écrasement et étirement | L'élément se déforme à l'impact | faible | Les grands boutons rétrécissent un peu au toucher |
| B2 | Anticipation | Petit recul avant un grand mouvement | faible | Absent, et retarderait les actions |
| B3 | Mise en scène | Guider l'œil vers une chose à la fois | **forte** | Voir A6 et C4 |
| B4 | Pose à pose | Fixer les états clés, le navigateur calcule le reste | nulle | C'est déjà le fonctionnement des transitions |
| B5 | Continuation du mouvement | Le contenu se pose après son conteneur | faible | Absent |
| B6 | Accélération et freinage | Jamais de vitesse constante | moyenne | Déjà respecté (seul le logo tourne à vitesse constante, volontairement) |
| B7 | Trajectoires courbes | Déplacer en arc | faible | Pas d'élément qui vole d'un point à un autre |
| B8 | Action secondaire | Un petit effet qui appuie l'action principale | moyenne | Voir A1 |
| B9 | Durée courte | Animations d'interface sous 300 ms | **forte** | Quelques dépassements, détail ci-dessous |
| B10 | Retour amplifié | Exagérer pour les moments qui comptent | moyenne | « Nouveau niveau ! » est statique |
| B11 | Relief en 3D | Donner du volume aux éléments plats | faible | Hors de l'identité actuelle |
| B12 | Charme d'ensemble | La somme des détails soignés | nulle | Principe général, rien à faire en soi |
| B13 | Loi de Fitts | Grand et proche se touche plus vite | **forte** | Voir A8 |
| B14 | Zones tactiles élargies | La zone cliquable peut dépasser le dessin | **forte** | Solution directe pour A8 |
| B15 | Loi de Hick | Plus de choix, décision plus lente | moyenne | Voir A9 |
| B16 | Loi de Miller | Découper l'information en groupes | moyenne | Tonnages écrits d'un seul bloc |
| B17 | Seuil de Doherty | Réagir en moins de 400 ms | moyenne | Voir A10 |
| B18 | Loi de Postel | Accepter une saisie approximative, restituer proprement | **forte** | Bien appliquée en séance, à tester ailleurs |
| B19 | Loi de Jakob | Se comporter comme les apps déjà connues | moyenne | Globalement bien |
| B20 | Fréquence d'usage | Plus c'est fréquent, moins ça s'anime | **forte** | Voir A7 |

## B9. Durée courte

**Avis : bon repère chiffré** pour tout ce qui répond à un toucher. Il ne vise pas les
effets d'ambiance.

**Constat (d'après le code)**
- Graphiques : durée par défaut, environ 1,5 s.
- Barres de progression du Calendrier : 0,5 s quand leur valeur change.
- Glissement d'écran : 0,3 s, à la limite.

**Pistes**
- [ ] Ramener ces durées à 0,3 s ou moins, avec A7.

## B10. Retour amplifié

**Avis : à réserver aux événements rares** (record, nouveau niveau). Partout ailleurs, il
contredit B20.

**Pistes**
- [ ] Une entrée plus marquée pour « Nouveau niveau ! » (`SessionSummary.tsx`), à faire
      avec A5.

## B14. Zones tactiles élargies

**Avis : le conseil le plus utile de ce reel pour nous.** Il permet d'atteindre 44 px sans
rien changer au dessin ni supprimer de bouton.

**Constat** : voir le tableau des tailles en A8.

**Pistes**
- [ ] Étendre la zone tactile invisible des petits boutons (lesté / assisté, poignée,
      historique, fermeture du minuteur).
- [ ] Vérifier que deux zones voisines ne se chevauchent pas, surtout près de la poubelle.

## B16. Loi de Miller

**Avis : le découpage aide, le chiffre « 7 » est souvent mal utilisé.** L'étude portait sur
la mémoire immédiate, pas sur le nombre d'éléments à mettre dans un menu.

**Constat** : le récap de séance affiche « 4762 kg » et « 4464 kg » sans séparateur.

**Pistes**
- [ ] Écrire « 4 762 kg » (format français), dans le récap, le détail d'une séance et
      l'image partagée.

## B18. Loi de Postel

**Avis : très bon principe** pour une app où l'on tape vite entre deux séries.

**Constat**
- Poids en séance : la virgule est acceptée, comme le point.
- Import de notes et noms d'exercices : les variantes et abréviations sont reconnues.
- Poids du corps (Réglages) et ajout d'un vrai 1RM : champs d'un autre type, sans
  traitement de la virgule dans le code. **Comportement sur iPhone non testé.**

**Pistes**
- [ ] Taper « 62,5 » dans ces champs sur iPhone. Si la valeur est perdue ou tronquée,
      reprendre la méthode des champs de séance.

## B19. Loi de Jakob

**Avis : bon principe**, il évite de réinventer ce que tout le monde sait déjà utiliser.

**Constat**
- Déjà familier : barre d'onglets en bas, glissement depuis le bord gauche pour revenir,
  semaine qui commence le lundi.
- 18 fenêtres sur 19 se ferment en touchant à côté. Exception : « Supprimer la séance ? »
  dans le détail d'une séance (`SessionDetailView.tsx`).
- En séance, plusieurs commandes sont des icônes seules (historique, changement de
  méthode, ampoule) : leur sens se devine moins bien. Jugement non testé auprès des amis.

**Pistes**
- [ ] Harmoniser la fermeture de cette fenêtre.
- [ ] Demander à un ou deux amis ce que font ces icônes.

---

# Reel C : 4 règles de couleur

Le reel prend en exemple Spotify, Pinterest et PayPal, où la couleur de marque ne sert
presque qu'à l'action principale. Il présente la répartition 60-30-10, de la règle 4 à la
règle 1.

**Cadre** : la palette néon actuelle (cyan, violet, magenta) est conservée. Les pistes
portent sur l'**usage** des couleurs, pas sur leur choix.

**Test « plisser les yeux »** : fait en floutant les écrans Séance (choix et séance en
cours), Calendrier et Stats en mode démo. Le bandeau cyan du mode démo est ignoré.

## C1. 60 % : le fond

**L'idée** : le fond domine, presque noir pour un rendu technique, ou blanc.

**Avis : bonne base.**

**Constat** : conforme, fond presque noir.

Rien à faire.

## C2. 30 % : une nuance du fond

**L'idée** : les cartes sont une version un peu plus claire ou plus foncée du fond, ce qui
donne de la profondeur.

**Avis : bonne règle**, surtout en thème sombre.

**Constat** : conforme. Cartes et champs sont des nuances plus claires du même fond.

Rien à faire. En flou, les cartes se distinguent peu du fond, ce qui reste acceptable.

## C3. 10 % : la couleur de marque sur ce qui se touche

**L'idée** : la couleur de marque va sur les éléments que l'on touche.

**Avis : très bon principe** de lisibilité. La version stricte (une seule couleur) ne colle
pas à une identité à trois néons, et les proportions 60-30-10 sont un repère, pas une loi.

**Constat**
- Du magenta sur du non touchable : records dans Stats, nombre de séances du mois, ligne
  « Max » en séance.
- Des boutons dans d'autres couleurs : « +1RM » et « Drop set » en ambre, plusieurs icônes
  en gris.
- D'autres couleurs portent une information et sont à garder : type de séance, cardio,
  validation, progression, alerte.

**Pistes**
- [ ] Fixer une règle écrite : quelle couleur signifie « touchable », laquelle signifie
      « information ».
- [ ] L'appliquer d'abord à l'écran de séance.

## C4. Le test des yeux plissés

**L'idée** : en plissant les yeux, une seule chose doit ressortir. Sinon la couleur de
marque est probablement trop présente.

**Avis : excellent, gratuit et immédiat.** Il est à nuancer pour les graphiques et le
calendrier, où plusieurs couleurs sont voulues.

**Constat**

| Écran | Ce qui ressort en flou |
|---|---|
| Choix de séance | Les boutons « Démarrer », tous au même niveau |
| Séance en cours | La bannière ambre « Jour de test » en haut ; **la coche « Valider » (grise tant que la série n'est pas faite) disparaît presque** |
| Calendrier | Les jours colorés, les barres et le jour actuel : normal, ce sont des données |
| Stats | Les records en magenta et les boutons « +1RM » en ambre |

**Pistes**
- [ ] Donner plus de présence à la coche « Valider » non faite (contour ou fond), sans la
      confondre avec l'état validé en vert.
- [ ] Rendre « Jour de test » plus discret : action rare, très visible.

---

## Trouvé en passant

- [ ] **Le fondu des fenêtres ne fonctionne pas.** La classe `animate-fade-in` est utilisée
      19 fois mais n'est définie nulle part (absente du style généré) : les fenêtres
      apparaissent d'un coup. Correction : la déclarer dans `tailwind.config.ts`.
