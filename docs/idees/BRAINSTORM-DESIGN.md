# Brainstorm design — Lisa Muscu

## Cadre de cette lecture

Analyse en lecture seule du code actuel des écrans, complétée par quelques captures déjà présentes dans `docs/captures-readme/`. Je n’ai lancé ni l’application ni de vérification automatisée ; je ne peux donc pas confirmer le rendu actuel sur un iPhone. Les captures semblent provenir d’une version plus ancienne : elles affichent notamment des libellés anglais et des couleurs différentes. Je les considère comme des archives, pas comme une représentation fiable de l’interface actuelle.

Le fichier `.claude/skills/frontend-design/SKILL.md` existe mais est vide. J’ai appliqué les principes lisibles des deux autres guides : clarifier le chemin principal, garder une densité adaptée à une app d’action, révéler les options avancées au bon moment, utiliser des commandes tactiles confortables et donner un retour immédiat. La palette sombre cyan / violet / magenta reste une contrainte fixe.

**Échelle des idées :** « petite » = réorganiser ou mieux hiérarchiser l’interface existante ; « ambitieuse » = changer davantage le parcours ou la structure. Ce sont des pistes à choisir, pas des décisions prises.

## Écran par écran

### 1. Premier démarrage — Onboarding (`SetupWizard.tsx`)

**Ce qui marche déjà**

- L’écran d’accueil donne une identité claire à l’app et met « Commencer » en avant.
- Le choix Simple / Complet explique les différences et peut être modifié plus tard.
- L’import d’une sauvegarde est disponible dès l’accueil, utile aux amis qui migrent.
- La progression est découpée en étapes et le retour arrière est présent.

**Problèmes concrets**

1. Avant d’arriver à une première séance, le nouveau doit parcourir plusieurs étapes de configuration : mode, nom du programme, séances, objectif, puis éventuellement méthodes. C’est beaucoup de décisions avant d’avoir vu l’app fonctionner.
2. L’étape de création d’une séance regroupe nom, exercices, séries, répétitions, équipement, méthodes et supersets dans une longue page. Pour un nouvel utilisateur, la quantité d’options est intimidante.
3. Les choix 1–7 de l’objectif hebdomadaire ont des boutons avec seulement `py-2.5`, sans zone tactile minimale explicitement appliquée. Leur hauteur peut être inférieure à 44 px.

**Pistes**

- **Petite :** rendre plus visible le chemin « je configure une séance maintenant », raccourcir les explications et afficher plus clairement les étapes restantes.
- **Ambitieuse :** proposer un chemin de démarrage court qui mène rapidement à une première séance, puis faire découvrir le réglage des méthodes au moment où il devient utile.

**Risque si on l’adopte : élevé** pour une refonte du parcours : l’onboarding crée le programme, les séances et leurs réglages persistés. Une mise en page plus claire sans changement de parcours est à faible risque.

### 2. Séance — choix et séance en cours (`WorkoutTab.tsx`)

**Ce qui marche déjà**

- La séance à démarrer est l’action principale, dans un gros bouton visible sur chaque modèle.
- Pendant l’entraînement, le nom de l’exercice, les dernières performances, la progression des séries et le chrono sont disponibles dans le même espace.
- Des options rarement utilisées sont déjà rangées dans un menu ; l’aperçu du modèle peut être replié.
- La séance en cours reste préservée quand on consulte un autre onglet.

**Problèmes concrets**

1. L’écran de travail reste dense : séries, échauffement, RPE, historique, note, équipement, changement de méthode, superset et drop set peuvent se côtoyer. Sous fatigue ou d’une seule main, il faut repérer la prochaine action parmi beaucoup d’éléments.
2. Dans les rangées de séries, les champs de charge/répétitions sont étroits ; certains réglages visibles, comme le bouton lesté/assisté de 20 × 20 px, sont bien sous une zone de 44 px. Les petits labels à 10 px sont difficiles à relire rapidement à la salle.
3. Les nombreuses cartes et alertes contextuelles (brouillon, deload, poids du corps, rappel, séance prévue) peuvent repousser le choix de séance vers le bas de l’écran.

**Pistes**

- **Petite :** faire ressortir davantage la série à faire maintenant, agrandir les cibles minuscules et resserrer les informations secondaires sans retirer aucun contrôle.
- **Ambitieuse :** réorganiser l’écran autour de la prochaine série et du geste « valider », avec les détails avancés accessibles à la demande et une hiérarchie distincte selon le type de méthode.

**Risque si on l’adopte : très élevé** dès qu’on touche à la validation, à l’ordre des séries, aux brouillons ou aux méthodes. Les séances et leur progression automatique sont des données de confiance.

### 3. Calendrier (`CalendarTab.tsx`)

**Ce qui marche déjà**

- Le mois, les objectifs de musculation et cardio, les séances planifiées et réalisées sont réunis.
- Une légende relie les couleurs des séances aux noms ; le cardio et le deload ont aussi leurs repères.
- Chaque jour a une étiquette accessible qui annonce les séances prévues ou réalisées.
- La sélection d’un jour ouvre une vue dédiée avec les actions pertinentes, dont planifier et ajouter une séance.

**Problèmes concrets**

1. Deux cartes d’objectifs apparaissent avant le calendrier, ce qui retarde la tâche principale : repérer une date ou une séance.
2. Les marqueurs du calendrier reposent beaucoup sur des aplats de couleur. Avec plusieurs séances, du cardio et une séance planifiée, la lecture de la case et de sa légende demande un effort de correspondance.
3. Dans la vue d’un jour, les commandes « planifier », « test 1RM », « ajouter », modifier ou supprimer cohabitent. Les boutons de choix de séance en pastille utilisent de petits paddings (`py-1.5`), donc peuvent rester sous 44 px.

**Pistes**

- **Petite :** donner la priorité visuelle au mois, simplifier les deux cartes d’objectifs et rendre les commandes de jour plus faciles à toucher.
- **Ambitieuse :** transformer la vue d’un jour en panneau clair qui distingue d’un coup d’œil prévu, réalisé et cardio, avec une action principale cohérente selon le jour.

**Risque si on l’adopte : élevé** pour les actions qui planifient, modifient ou suppriment une séance ; faible pour l’ordre visuel du calendrier.

### 4. Stats (`StatsTab.tsx`)

**Ce qui marche déjà**

- Les records, la fréquence, le tonnage, l’effort, le cardio et le temps d’entraînement donnent plusieurs angles sur les mêmes séances.
- La recherche d’exercice mène directement à son historique.
- Les graphiques sont différés après l’affichage du haut de page, ce qui privilégie les premières informations.
- Un état sans séances explique comment faire apparaître les stats.

**Problèmes concrets**

1. La page est très longue et empile records, résumés, filtres et graphiques. Il n’y a pas un résumé court qui indique d’abord ce qui a changé récemment.
2. Les filtres des graphiques et beaucoup de légendes sont en 10–11 px ; les filtres visuellement compacts peuvent être difficiles à toucher en usage rapide.
3. Les sections se ressemblent beaucoup en cartes successives. Après plusieurs défilements, le passage d’un indicateur à l’autre est moins évident, même si les couleurs des courbes diffèrent.

**Pistes**

- **Petite :** organiser les stats en groupes clairement nommés, placer les indicateurs les plus utiles en premier et augmenter la lisibilité des filtres.
- **Ambitieuse :** proposer une vue d’ensemble courte avec quelques constats, puis laisser ouvrir les séries détaillées (records, régularité, volume, cardio) au besoin.

**Risque si on l’adopte : faible à moyen** pour la présentation et les filtres ; **élevé** pour toute modification de calcul ou d’ajout de vrai 1RM.

#### Direction à discuter après le retour de Lisa — statistiques utiles selon le mode

Le but n’est pas d’ajouter tous les indicateurs à tout le monde. L’écran doit d’abord répondre rapidement à trois questions : **est-ce que je m’entraîne régulièrement, est-ce que je mène mes séances comme je le souhaite, et est-ce que ma pratique évolue ?** Le mode Simple garde une lecture d’ensemble ; le mode Complet peut révéler les analyses de force, de charge et de fatigue. Un indicateur ne s’affiche que si les données nécessaires existent, avec une explication claire quand elles sont partielles.

**Mode Simple — assiduité, exécution, équilibre**

- Séances réalisées cette semaine, face aux objectifs musculation et cardio. Les séances de deload comptent comme séances réalisées. Garder les deux objectifs distincts dans le détail évite de faire croire qu’une sortie cardio remplace une séance de musculation prévue.
- Sur une période courte choisie (par exemple 30 jours) : répartition musculation/cardio en nombre de séances et en durée réellement renseignée. Afficher « durée renseignée » si certaines séances n’ont pas de durée.
- Durée totale hebdomadaire et durée moyenne par séance, en indiquant le nombre de séances utilisées pour la moyenne.
- Cardio par activité et par semaine : nombre de sorties, durée, distance lorsque disponible ; l’allure seulement pour les activités avec distance pertinente.
- Progression simple sur les mouvements choisis : charge et répétitions réalisées. Ne pas présenter la hausse de charge seule comme une progression si les répétitions ou la variante ont changé.
- Exécution du programme : séries/répétitions effectuées, exercices manqués ou remplacés, uniquement quand la comparaison à ce qui était prévu est fiable.

**Choix des mouvements à suivre :** ne pas les deviner à partir des séances. L’app a déjà une sélection « Exercices en Force » dans Réglages ; elle peut servir de point de départ pour le mode Complet. À discuter pour le mode Simple : garder seulement les mouvements déjà choisis, ou proposer un geste léger « suivre cet exercice » depuis son historique. Pas besoin d’ajouter une configuration obligatoire au démarrage.

**Mode Complet — détails facultatifs de pilotage**

- Mur des records réduit aux mouvements suivis : meilleure charge réellement soulevée et meilleur 1RM estimé, clairement séparés ; indicateur de nouveau record récent. L’e1RM doit garder une méthode cohérente et la limite de répétitions annoncée.
- Évolution du Training Max pour les mouvements configurés en 5/3/1, à côté des vrais 1RM testés lorsqu’il y en a. Ce sont trois notions différentes : charge d’entraînement, estimation et performance réellement testée.
- Tonnage comparé uniquement entre séances du même type et du même programme, avec un nouveau segment au changement de programme. Les exercices au poids du corps lestés peuvent garder leur calcul actuel, mais le chiffre doit signaler ce qu’il inclut. Ne pas faire croire que le tonnage seul mesure l’effort ou la qualité d’une séance.
- Marqueurs 5/3/1, Cluster ou EMOM sur les séances où ces méthodes sont réellement consignées, sans imposer un graphique séparé par méthode.
- Ressenti et raisons regroupés en signaux faciles à lire : physiologiques (récupération, douleur) et contextuels (moral, contretemps, conditions). Les afficher comme observations, pas comme diagnostic.
- Comparaison exploratoire des séances de musculation après du cardio récent : complétion et RPE, seulement si les notes sont suffisamment renseignées et si le nombre de séances comparées est affiché. Présenter une association, jamais une preuve que le cardio a causé une baisse.
- Une éventuelle alerte de fatigue ne devrait pas être un score opaque : montrer les signaux observés, la période, le nombre de réponses manquantes et l’historique des deloads. L’app a déjà une recommandation de deload distincte ; éviter deux alertes concurrentes avant d’avoir défini leur rôle.

**Limites de données à régler avant de promettre certaines mesures**

- Les séances sauvegardées contiennent leurs séries, exercices, type/programme, date, durée facultative, ressentis facultatifs, et marqueur de deload. Les séries donnent répétitions, charge et état fait/non fait ; le RPE par exercice est facultatif. Le cardio a type, durée, distance facultative et ressenti facultatif.
- Lisa valide le principe d’une photo du programme au démarrage de la séance. Pour que la comparaison reste juste après une modification du programme, il faut photographier la séance lancée telle qu’elle est prévue à cet instant (exercices, séries, répétitions et réglages utiles), puis la comparer au journal réellement enregistré.
- Une photo permet de repérer une série ou un exercice prévu mais absent. Pour dire précisément « cet exercice a été remplacé par celui-ci », il faudra aussi conserver explicitement le lien entre l’exercice prévu et son remplacement. Les anciennes séances sans photo ne doivent pas recevoir un taux de complétion inventé : les marquer « non comparables ».
- La fréquence des types parmi les séances effectuées peut être comparée à une répartition équilibrée des types présents dans le programme actif, comme Lisa le précise. Pour ne pas transformer une absence en jugement, montrer la période et le repère attendu (par exemple 4 séances par type sur 12 séances et 3 types), et appeler le résultat « en retrait par rapport à la répartition » plutôt que « séance sautée » si aucune date n’était planifiée.
- L’app ne collecte pas actuellement sommeil, fréquence cardiaque, HRV, zones cardio, vitesse d’exécution, ni RIR. Les inventer par déduction donnerait une précision trompeuse. Le ressenti et ses raisons existent déjà, mais ils ne remplacent pas ces mesures.

**Garde-fous de simplicité**

- Premier écran : quelques indicateurs stables, lisibles en un coup d’œil ; le détail se déplie à la demande. Les graphiques et points tactiles restent disponibles, avec des cibles confortables sur iPhone.
- Ne pas afficher des cartes vides ou des scores calculés sur trop peu de séances. Dire simplement « pas encore assez de données » ou « renseigné pour 3 séances sur 5 ».
- Faire choisir une période compréhensible et cohérente au sein d’une même analyse. Ne pas faire comparer implicitement des fenêtres différentes.
- Laisser les amis personnaliser les indicateurs suivis ou masquer ceux qui ne leur parlent pas ; garder un point de départ simple selon le mode choisi, sans classer les personnes en « débutant » ou « avancé » à leur place.
- Distinguer visuellement résultat observé, estimation et interprétation. Les formulations motivantes doivent décrire des faits (« 3 séances cette semaine ») plutôt que juger (« bonne semaine »).

**Ordre de conception suggéré, sans décision de maquette**

1. Régularité et équilibre général, car ils répondent directement au besoin d’ouverture de la page.
2. Progression et records, avec une distinction nette entre charge, e1RM et vrai 1RM.
3. Détail prévu/réalisé, après avoir validé comment gérer l’historique des modèles modifiés et les remplacements.
4. Analyses avancées de volume, méthodes, cardio et fatigue, chacune révélée à la demande et seulement si les données suffisent.

Les éléments qui changent uniquement l’ordre ou l’affichage sont à risque faible. Les comparaisons de programme, les règles de calcul, les nouvelles attentes par type et la sauvegarde d’instantanés ou de remplacements touchent à la logique ou aux données : risque élevé, à valider séparément.

**Direction choisie pour la maquette :** résumé global en blocs inspiré de B, puis catégories inspirées de A. L’onglet Régularité apparaît dans les deux modes.

- **Mode Complet :** Force / Volume / Cardio / Régularité.
- **Mode Simple :** Volume / Cardio / Régularité, trois onglets centrés.
- Le résumé global affiche trois priorités choisies : séances muscu réalisées / objectif hebdomadaire, séances cardio réalisées / objectif hebdomadaire, nouveaux records (e1RM estimé dépassé sur un exercice) au cours des 30 derniers jours glissants.
- Chaque onglet commence par trois blocs de métriques, puis ses graphiques. Les métriques de Force décrivent l’état actuel et ne suivent pas le filtre de période.
- **Volume, Cardio et Régularité :** période commune aux métriques et graphiques, **1 semaine par défaut**, avec **1 mois** ou **Tout**. Remplacer les gros boutons par un menu déroulant compact, en conservant une zone de toucher confortable sur iPhone.

**Métriques retenues et à préciser**

- **Force (données actuelles, indépendantes de la période) :** nombre d’exercices avec une méthode Force (toucher pour voir lesquels) ; meilleur e1RM ; niveau moyen parmi les exercices Force (toucher pour voir le détail : débutant, intermédiaire, avancé, élite…). Lisa précise que l’application calcule déjà un niveau pour chaque exercice Force ; réutiliser ce calcul existant.
- **Volume :** tonnage comparé entre les X dernières séances d’un même type dans le programme et les X séances comparables précédentes ; séries réalisées / prévues ; exercices réalisés / prévus, avec remplacements et omissions distingués. Cela évite de comparer une semaine incomplète à une semaine entière. Les deux dernières nécessitent un instantané du programme au démarrage de chaque séance et un lien explicite pour les remplacements.
- **Cardio :** durée totale ; distance totale quand elle est renseignée ; allure moyenne pour le type d’activité avec distance le plus représenté, calculée uniquement entre sorties du même type. Quand plusieurs types d’activité ont déjà été pratiqués, un filtre permet de choisir parmi eux ; aucun type non pratiqué n’est proposé. L’allure est pertinente pour course, vélo ou natation selon les données disponibles ; pour Hyrox ou une activité sans distance comparable, ne pas forcer ce graphique.
- **Régularité :** jours actifs ; répartition des séances entre les types du programme ; taux de répétitions réalisées / prévues. Ce dernier dépend de l’instantané du programme.

**Graphiques proposés par onglet**

- **Force :** courbe d’e1RM dans le temps pour un exercice choisi, avec vrais records testés distingués des estimations ; toucher un point montre date, série source et valeur. Un sélecteur d’exercice permet de passer entre mouvements suivis. Le graphique peut montrer tout l’historique ; les métriques du haut restent les valeurs actuelles.
- **Volume :** oui, trois graphiques à la suite au fil du défilement : (1) barres du tonnage par séance comparable, avec programme et type de séance identiques ; (2) barres jumelées pour séries prévues et réalisées ; (3) suivi des exercices réalisés, sautés ou remplacés par séance. Les points ouvrent la séance. Une transition de programme coupe la comparaison en segments distincts. Marquer les deloads et formats particuliers sans les faire passer pour des données ordinaires comparables.
- **Cardio :** (1) barres de durée, par jour quand une semaine est sélectionnée puis par semaine pour les fenêtres plus longues ; (2) barres de distance avec la couverture indiquée ; (3) courbe d’allure par sortie, uniquement pour les activités pratiquées où allure/distance sont comparables. Le filtre ne propose que les types déjà réalisés. Une allure plus basse correspond à une vitesse plus rapide. Pour un type comme Hyrox sans allure comparable, ne pas afficher ce graphique. Le détail d’un point donne date et séance.
- **Régularité :** (1) calendrier ou bande de jours actifs ; (2) barres côte à côte entre répartition observée et répartition attendue équilibrée pour les types de séance du programme ; (3) barres de complétion des répétitions par séance (réalisé / prévu). La répartition indique un écart, sans présenter automatiquement un type comme « sauté » si aucune séance n’était planifiée.

**Périodes et données manquantes**

- Les graphiques temporels de Volume, Cardio et Régularité suivent le choix 1 semaine / 1 mois / Tout. Les cartes de Force sont des repères actuels, et son graphique d’évolution utilise l’historique disponible.
- Ne jamais transformer une donnée absente en zéro ni remplacer silencieusement une métrique. Garder son emplacement et écrire « pas encore de données » ou « premier repère enregistré » ; préciser la couverture, par exemple « distance renseignée pour 2 sorties sur 3 ».
- Une évolution nécessite au moins deux valeurs comparables. Tant que l’instantané du programme n’existe pas pour une séance, exclure celle-ci des calculs prévus/réalisés et indiquer « non comparable ».
- Les valeurs visibles dans la maquette sont illustratives. Les points des graphiques restent consultables au toucher ; leur zone interactive doit être plus large que le petit point dessiné.

**Décision validée :** le tonnage compare les X dernières séances équivalentes du programme aux X séances comparables précédentes. Cela évite de fausser le résultat avec une semaine calendaire en cours et incomplète.

### 5. Amis (`FriendsTab.tsx`)

**Ce qui marche déjà**

- L’onglet est repérable dans la navigation et son état provisoire est honnêtement annoncé.
- Le message explique l’intention générale de partage entre amis.

**Problèmes concrets**

1. C’est actuellement une page presque vide, avec seulement une icône, un titre et une promesse future : elle donne l’impression d’une fonctionnalité inachevée.
2. Il n’y a ni action faisable, ni exemple, ni explication sur ce qui sera partagé ou qui pourra le voir.
3. Le ton « tu pourras partager tes séances » n’est pas raccord avec l’autre description du produit, qui présente l’app comme sans comptes ni serveur. Le plan du projet évoque au contraire des comptes cloud. Cette différence de cap empêche de dessiner honnêtement la version ambitieuse de cet écran.

**Pistes**

- **Petite :** faire de cette page un état d’attente utile, cohérent avec la décision de produit, sans promettre de capacité qui n’est pas encore disponible.
- **Ambitieuse :** concevoir un véritable parcours entre amis uniquement après avoir tranché la question des comptes, du partage et de la confidentialité.

**Risque si on l’adopte : faible** pour un état d’attente informatif ; **très élevé** pour une fonctionnalité sociale, puisqu’elle touche aux comptes, à la confidentialité et aux données.

### 6. Réglages (`SettingsPanel.tsx`)

**Ce qui marche déjà**

- Les groupes ont des titres compréhensibles : mode, profil, objectifs, séances, puis options avancées et sauvegarde.
- Les séances existantes sont repliées par défaut pour limiter la longueur initiale.
- Les réglages sensibles sont expliqués, et quitter avec des changements non enregistrés est protégé.
- La sauvegarde et l’import sont présents dans l’interface.

**Problèmes concrets**

1. Malgré les groupes, la page reste un long formulaire qui mêle préférence globale, objectifs, programmes, éditeur complet de séances, méthodes et sauvegarde.
2. Les champs et petits contrôles d’exercice sont très serrés ; plusieurs boutons de couleur font 24 × 24 px, et les options d’équipement/méthode sont données en petites lignes de texte.
3. Le changement de mode Simple/Complet s’applique immédiatement à toute l’app, tandis que beaucoup d’autres changements se sauvegardent plus tard. Cette différence de comportement n’est pas mise en avant dans la hiérarchie visuelle.

**Pistes**

- **Petite :** séparer visuellement les réglages généraux de l’éditeur de séances, améliorer les zones tactiles et mettre en évidence les changements appliqués immédiatement.
- **Ambitieuse :** faire des réglages un index de rubriques courtes (profil, objectifs, programmes, séances, sauvegarde) avec un éditeur de séance ouvert seulement quand on le choisit.

**Risque si on l’adopte : élevé** pour les programmes, méthodes, exercices, objectifs et mode d’utilisation, car ces choix modifient des données persistées. Un simple regroupement visuel est plus sûr.

### 7. Détail d’une séance (`SessionDetailView.tsx`)

**Ce qui marche déjà**

- Le titre, la date et les trois chiffres clés identifient la séance.
- Les exercices, séries, supersets, progression et forme sont consultables ; partager, modifier et supprimer sont accessibles.
- La suppression demande une confirmation explicite.

**Problèmes concrets**

1. Partager, supprimer et fermer sont alignés dans la même barre, avec des icônes seules : la priorité entre les trois actions n’est pas évidente.
2. Le contenu d’une séance longue est une suite de cartes et de lignes ; le résumé et les notes peuvent être éloignés de l’action « Modifier la séance » en bas.
3. En édition, plusieurs champs et boutons de suppression de 14 px sont dans des rangées denses et sans zone tactile minimale explicite. Modifier une ancienne série au téléphone peut être délicat.

**Pistes**

- **Petite :** clarifier l’ordre des actions d’en-tête et aérer l’édition des séries, surtout autour de supprimer et modifier.
- **Ambitieuse :** faire du détail une fiche plus scannable : résumé en tête, exercices regroupés, puis notes et comparaison ; garder l’édition comme mode distinct.

**Risque si on l’adopte : moyen à élevé** : la lecture seule est peu risquée, mais l’édition et la suppression modifient ou retirent des séances enregistrées.

### 8. Historique d’un exercice (`ExerciseHistory.tsx`)

**Ce qui marche déjà**

- Le record estimé et son évolution ressortent nettement en haut.
- Les onglets « Progression » et « Historique » distinguent le graphe de la liste des séries.
- Les variantes d’équipement peuvent être comparées et l’ajout d’un vrai 1RM est proposé pour les mouvements concernés.

**Problèmes concrets**

1. L’écran rassemble record, équipement, courbe, périodes, programmes, niveau et liste des séances ; la personne doit comprendre plusieurs notions avant d’atteindre ses anciennes séries.
2. Les petits textes de date, de comparaison et de record descendent à 10 px ; les filtres d’équipement peuvent se multiplier et se répartir sur plusieurs lignes.
3. La distinction entre 1RM estimé et vrai 1RM existe dans les libellés, mais ces deux informations concurrentes peuvent être prises pour la même mesure.

**Pistes**

- **Petite :** renforcer la différence entre « estimé » et « testé », donner plus de place aux dates/valeurs et garder les filtres d’équipement faciles à parcourir.
- **Ambitieuse :** organiser la page en deux niveaux nets : progression (record et courbe) puis journal de séances, sans perdre les détails de niveau et de programme.

**Risque si on l’adopte : faible** pour la lecture et les onglets ; **élevé** si on change les calculs, les variantes regroupées ou l’enregistrement d’un vrai 1RM.

### 9. Récapitulatif de fin de séance (`SessionSummary.tsx`)

**Ce qui marche déjà**

- « Séance terminée ! » marque clairement la fin et le partage est à portée de main.
- Séries, volume, durée, progression par exercice et éventuels records donnent un bilan personnalisé.
- Durée, ressenti et notes peuvent être complétés avant l’enregistrement.

**Problèmes concrets**

1. Les cartes de progression et toutes les séries détaillées arrivent avant le bouton « Enregistrer la séance », qui peut être loin en bas après une séance longue.
2. Plusieurs comparaisons de volume et de moyenne peuvent apparaître l’une après l’autre ; elles concurrencent la célébration et l’information la plus importante pour la personne.
3. Les libellés secondaires descendent à 9–10 px. Sur une vue à consulter vite après l’effort, ils sont moins lisibles que les grands chiffres.

**Pistes**

- **Petite :** hiérarchiser les records et le bilan principal avant les comparaisons secondaires, et rendre l’action d’enregistrement plus facile à retrouver.
- **Ambitieuse :** composer le récap autour d’un moment de réussite bref, puis du bilan détaillé et des notes facultatives, tout en gardant visibles l’enregistrement et le partage.

**Risque si on l’adopte : élevé** pour toute modification de l’étape d’enregistrement ou des données de ressenti/durée/notes ; faible pour le seul ordre visuel des blocs.

## Classements

### Impact visuel pour une nouvelle utilisatrice

1. **Onboarding** — première impression de l’identité et du niveau d’effort demandé.
2. **Séance** — écran central, revu à chaque passage à la salle.
3. **Récap de fin** — moment de réussite qui fixe le souvenir de la séance.
4. **Calendrier** — rend immédiatement visible la régularité et les types de séance.
5. **Stats** — montre la profondeur de l’app, mais demande plusieurs séances pour prendre sa valeur.
6. **Amis** — l’écran vide peut décevoir dès que l’onglet est touché.
7. **Réglages** — important pour personnaliser, mais moins souvent vu.
8. **Détail d’une séance** — utile surtout après une séance passée.
9. **Historique d’exercice** — précis et précieux, mais découvert après plusieurs étapes.

Ce classement estime la portée visuelle, pas la valeur fonctionnelle. Une amie qui vient consulter les séances partagées peut placer « Amis » beaucoup plus haut, selon la décision produit.

### Risque de changement

| Niveau | Écrans / zones | Pourquoi |
|---|---|---|
| **Très élevé** | Séance en cours ; parcours ambitieux de l’onboarding ; future fonctionnalité Amis | Séries, brouillons, méthodes de progression, données initiales ou données personnelles partagées. |
| **Élevé** | Réglages ; sauvegarde, vrai 1RM, planification et actions du calendrier ; enregistrement du récap | Modifie des préférences ou des séances déjà conservées. |
| **Moyen** | Édition du détail de séance ; navigation vers l’historique | La présentation seule est peu risquée, mais les actions voisines changent des données existantes. |
| **Faible** | Stats en lecture seule ; hiérarchie visuelle du détail, de l’historique ou du calendrier ; état provisoire Amis | Réorganisation sans changer les calculs, les commandes ni les données. |

Un déplacement visuel reste à faible risque tant que les commandes gardent leur fonction et que les données ne changent pas. Toute idée qui change ce qui est demandé, enregistré, partagé, supprimé ou calculé passe au niveau de risque correspondant à ces données.

## Ordre suggéré pour discuter

Pour obtenir un renouveau visible tout en limitant les zones à risque au début, les bons premiers sujets à trancher sont :

1. Le chemin de première arrivée et le niveau de configuration à demander avant la première séance.
2. La priorité de l’écran Séance : série en cours, aperçu du programme ou options de méthode.
3. Le bilan de fin : succès et records en tête, ou bilan complet affiché immédiatement.
4. La place à donner à Amis tant que le choix « local seulement » ou « comptes et partage » reste contradictoire entre les documents produit.

## Choix exprimé par Lisa

- **Premier démarrage :** tout préparer dès le départ. La création détaillée du programme reste dans l’accueil ; l’objectif sera de rendre les étapes et les choix plus lisibles.
- **Déjà revus avec Claude :** les étapes complètes de l’onboarding, la fiche exercice ouverte depuis la recherche Stats, et l’écran de séance après démarrage. Ils ne sont pas prioritaires pour la prochaine passe ; l’écran Séance pendant l’entraînement reste satisfaisant pour l’instant.
- **Priorités de la prochaine passe :** d’abord la page principale Stats et Réglages, tous deux jugés trop chargés ; ensuite le choix de séance avant démarrage. À revisiter aussi : l’optimisation du Calendrier, le détail d’une séance passée en mode modification, puis le récap de fin de séance.
- **Précision sur Stats :** la fiche exercice issue de la loupe est une vue distincte de la page principale Statistiques. Les maquettes existantes de Stats pourront servir de point de départ ; le problème prioritaire reste la densité de la page principale.

## Prochaine question — premier écran à travailler

Tu as donné deux priorités initiales : Statistiques et Réglages. Le dossier contient déjà des maquettes de la page principale Statistiques. Par lequel veux-tu commencer ?

1. **Statistiques** : relire les maquettes existantes, puis comparer leurs idées avec l’écran actuel.
2. **Réglages** : cartographier les sections trop chargées et proposer plusieurs organisations.

Je travaillerai ensuite écran par écran : d’abord l’analyse et des propositions visuelles, sans toucher au code ; après ton choix, on pourra décider séparément si tu veux passer à la réalisation.
