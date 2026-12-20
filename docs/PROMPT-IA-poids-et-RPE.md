Tu es à la fois préparateur physique (force et musculation) et concepteur d'applications mobiles. J'ai besoin de ton avis sur les règles de pré-remplissage des poids dans mon application, et sur l'usage du RPE. Réponds en français simple, sans code.

## L'application
- Suivi de musculation et de callisthénie, sur iPhone (site installé sur l'écran d'accueil), utilisé en salle, d'une main, entre deux séries, parfois sans réseau.
- Trois profils d'utilisateurs, à vérifier tous les trois pour chaque proposition : un débutant peu passionné ; un passionné expert ; une personne qui fait de la force de façon irrégulière.
- Deux modes : Simple (pas de RPE, pas de méthodes, pas de Training Max) et Complet.
- On construit des types de séance (ex. « Push ») avec des exercices : nombre de séries, répétitions, poids, drop set, superset, AMRAP (max de reps), exercice au temps.
- Certains exercices suivent une méthode : 5/3/1, cluster ou EMOM. Leurs charges sont calculées en pourcentage d'un Training Max, pas reprises de la dernière fois.
- Il existe aussi : deload (charges ou séries allégées), test de 1RM, échauffements par paliers, exercices à la barre, aux haltères, à la machine, au poids du corps (charge négative = assistance).

## La règle actuelle (exercices sans méthode)
Au démarrage de la séance :
1. La série n° N reprend le poids de la série n° N de la dernière fois où l'exercice a été réussi, sur le même type de séance, sinon sur n'importe quelle séance.
2. Si cette série avait été ratée ou non validée, elle prend le poids de la dernière série réussie.
3. Pendant un deload, les charges sont réduites.
4. Les répétitions viennent du réglage de l'exercice, pas de la dernière fois.
5. Les échauffements sont repris de la dernière fois.

Pendant la séance, quand on modifie un poids (ou des reps) :
1. C'est l'ÉCART qui se répercute sur les séries suivantes, pas la valeur. Avec 60 / 70 / 80, passer la première à 65 donne 65 / 75 / 85.
2. Une série déjà validée ou déjà retouchée à la main ne bouge pas.
3. Rien ne se répercute en 5/3/1, sur les échauffements ni sur le test de 1RM.
4. Les drop sets sont recalculés à partir de la série au-dessus.
5. « + Série » recopie la dernière série de travail.

## Le problème
Ça ressemble à des bugs : parfois le poids proposé n'est ni celui de la série précédente ni celui de la même série à la séance passée ; parfois modifier un poids change les suivantes, parfois non.
Mon intuition : les séries suivantes devraient plutôt prendre LE MÊME poids que celle que je viens de modifier. Mais je ne veux pas casser les séances pyramidales (60 / 70 / 80).

## Les données disponibles
Pour chaque série enregistrée : exercice, numéro de série, poids, reps, validée ou non, ratée ou non (avec les reps prévues), échauffement, palier de drop set, AMRAP, matériel, un ou deux bras, et parfois un RPE.
Pour chaque séance : date, type de séance, durée, deload ou non, forme du jour (1 à 5) et sa raison (récupération, douleur, moral, contretemps, conditions), RPE par exercice, photo de ce qui était prévu au démarrage.
Aucune donnée sur le sommeil, la nutrition ou la fréquence cardiaque.

## Le RPE aujourd'hui
- Échelle de « 6 ou moins » à 10.
- Au choix dans les réglages : aucun ; une note par exercice (sur la meilleure série) ; chaque série pour les mouvements de force et une note ailleurs ; chaque série partout. Il est souvent non rempli.
- Ce qu'on en fait : un message « RPE faible la dernière fois, pense à augmenter la charge » (note de 7 ou moins, hors deload) ; « plus facile / plus dur qu'il y a N jours » à poids et reps égaux ; des points colorés sur la courbe de progression.
- Il ne change jamais un poids.
- Mon idée : s'en servir pour PROPOSER une hausse ou une baisse, avec un bouton à toucher, sans jamais modifier le poids toute seule.

## Mes questions
1. Quelle règle de pré-remplissage au démarrage recommandes-tu ?
2. Quand je modifie un poids, les séries suivantes doivent-elles prendre le même poids, garder le même écart, ou ne pas bouger ? Donne une seule règle, explicable en une phrase à l'écran, et traite les cas : séries identiques, pyramide, correction d'une faute de frappe, série du milieu modifiée.
3. Comment transformer le RPE (avec les séries ratées et les reps) en proposition de poids : quels seuils, quels pas selon l'exercice et le matériel, combien de séances regarder, que faire sans RPE ?
4. Où et comment afficher cette proposition sans encombrer l'écran pendant la séance ?
5. Quels autres usages utiles du RPE avec ces données, classés par intérêt ? Lesquels sont à éviter parce qu'ils seraient trompeurs ?
6. Que change ta réponse pour chacun des trois profils ?

Termine par la version la plus simple à construire en premier.
