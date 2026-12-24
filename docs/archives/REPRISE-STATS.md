# Reprise : page Statistiques (état au 7 décembre 2026)

## Où travailler
- Dossier : `.claude/worktrees/stats`, branche `codex/stats-page`.
- « Muscu DEV » = branche `dev`, v1.164 (2e18bea, CI verte).
- Le dernier commit local (période du graphique Force, animations, textes retirés) **n'est pas encore sur dev**.
- D'autres sessions poussent aussi sur `dev` : `git fetch` puis rebase avant tout envoi, vérifier que le rebase a bien eu lieu, version = celle de dev + 1.
- Jamais `main` ni `migration` sans son « validé ». Elle ne lit pas le code : français simple, capture pour toute modif visible.

## Ses choix (à respecter)
**Organisation**
- Garder le modèle actuel : résumé en haut, puis onglets Force, Volume, Cardio, Régularité. Les trois autres organisations proposées sont refusées.

**Résumé**
- Trois **cartes séparées** (pas trois colonnes dans une seule carte).
- Muscu x/objectif et Cardio x/objectif de la semaine, comme dans l'ancien Calendrier ; semaines d'affilée avec « meilleure série » en petit.
- Ces objectifs sont retirés du Calendrier (sur DEV seulement : la production n'a pas la nouvelle page).
- Identique en mode Simple et Complet.

**Force**
- « Évolution moyenne » uniquement ici : meilleur des 30 derniers jours contre meilleur des 30 jours d'avant ; détail par exercice (« il y a X jours », vert/rouge, flèche à la ligne, toucher ouvre la fiche).
- Graphique avec choix 1 mois, 3 mois, Tout, en **petit** ; « Tout » tient dans l'écran.

**Volume**
- Trois cases : Nouveaux records, Tonnage, % de répétitions faites / prévues (avec évolution).
- Pas de cases « Séries faites / prévues » ni « Exercices faits / prévus ».
- Prévu en gris, réalisé en vert.

**Cardio**
- Moyenne à droite sous chaque graphique, sur la période choisie (1 mois, 3 mois, Tout).

**Partout**
- Pas d’ordonnées sur les graphiques, sauf la courbe de Force (chiffres ronds, pointillés clairs : demandé le 08/12).
- Pas de titres qui répètent l'onglet ni de textes inutiles.
- Charges en blanc, hausse en vert, baisse en rouge, flèches plutôt que « hausse de / baisse de ».
- Revenir d'une fiche ramène au même endroit.
- Animations courtes (moins de 300 ms), selon `docs/idees/IDEES-UX.md`.
- Garder le look néon actuel.

## À essayer sur son iPhone
Fiches T84, T86, T87, T88, T89 de `docs/fiches-de-test.md`. Aucune validation enregistrée. Fluidité des animations et glissement du doigt sur la courbe jamais testés sur iPhone.

## Rappels
- À la sortie de la nouvelle page : visible même avec moins de 2 séances (le lui rappeler).
- Sur son compte DEV, avertissement de sauvegarde : « Je les ai bien supprimées », pas « Récupérer mes séances ».
