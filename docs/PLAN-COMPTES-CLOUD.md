# Plan : comptes et sauvegarde dans le cloud

Statut : **PLAN VALIDÉ par Lisa le 2026-12-02** (réponses section 12). Aucun code écrit pour l'instant.
Pour Lisa : tout est expliqué en français simple. Les mots techniques sont expliqués au premier emploi.

---

## 1. Ce qu'on construit (et ce qu'on ne construit pas)

**Dans ce chantier**
1. Créer un compte (e-mail + mot de passe) depuis l'onglet **Amis**, qui existe déjà.
2. À la création du compte, envoyer **tout l'historique** déjà présent sur le téléphone vers le cloud, puis envoyer chaque nouvelle séance automatiquement.
3. Récupérer ses données si le téléphone casse.
4. Pour toi seule : une **liste des inscrits** (espace admin).
5. Guider les amis dans la migration (export → nouvelle adresse → import → compte).

**Hors de ce chantier** (plus tard) : chercher des utilisateurs, devenir amis, voir les séances des amis, fil d'amis. On prépare seulement le terrain (la base sera construite pour ça), sans rien afficher.

**Principe (remplacé le 2026-12-03, voir section 13) :** ~~le téléphone reste la source de vérité~~ → le compte fait foi. Le cloud est une **copie**. L'app marche exactement comme aujourd'hui sans compte, sans réseau, en mode démo.

---

## 2. Ce que j'ai constaté dans le code (utile pour les choix)

- **L'onglet Amis** est un écran provisoire (`FriendsTab.tsx`, commit `1b273b1`, branches `migration`/`dev`). On le remplit, on ne le refait pas.
- **Identifiants des séances** : chaque séance a un `id` de la forme `s` + l'heure en millisecondes (`WorkoutTab.tsx:1849`). C'est unique **sur un téléphone**, mais pas garanti **entre deux personnes** (deux amis pourraient, très rarement, avoir le même). Les séances de cardio, pesées, etc. suivent le même principe (`cardio-…`, `true1rm-…`).
  → Conséquence : dans le cloud, une séance sera identifiée par **le couple (compte, identifiant de séance)**. Deux amis n'entrent donc jamais en collision, et **aucun identifiant existant n'a besoin d'être modifié**. Pas de migration de tes séances.
- **L'export/import actuel** (`backupFile.ts`) conserve les `id` : une séance exportée puis importée garde le même identifiant. C'est ce qui rend l'envoi sans doublon possible, même pour un ami qui migre.
- **Il n'y a pas de date de dernière modification** sur une séance. On n'en ajoute pas (ça toucherait au schéma des données) : on détecte les changements autrement (voir 5.2).
- Il n'existe aucune dépendance cloud dans `package.json` aujourd'hui.

---

## 3. Choix de la technologie : Supabase

| | Supabase (recommandé) | Firebase | PocketBase / serveur perso |
|---|---|---|---|
| Base de données | Classique (SQL), bien adaptée aux comparaisons entre amis | Moins adaptée aux comparaisons | Au choix |
| Règles « qui voit quoi » | Intégrées, au niveau de la base | Fichier de règles à part | À coder |
| Hébergement en Europe | Oui (Paris, Francfort) | Oui | Il faut un serveur |
| Coût pour ~10 personnes | 0 € | 0 € | Un serveur à payer et à surveiller |
| Maintenance | Faible | Faible | Élevée |

**Offre gratuite Supabase** : largement suffisante (≈ 10 personnes, quelques dizaines de Mo). Deux points à connaître honnêtement :
1. **Un projet gratuit se met en pause après 7 jours sans aucune activité.** Parade : une petite tâche automatique (GitHub) qui « réveille » la base une fois par jour (gratuit, 10 lignes).
2. **L'offre gratuite n'a pas de sauvegarde automatique de la base.** Parade : voir section 9 (sauvegardes). L'offre Pro (≈ 25 $/mois) règle les deux d'un coup : **non nécessaire** maintenant, à reconsidérer si l'app grandit.

**Deux projets Supabase** (l'offre gratuite en permet 2) : un pour **« Muscu DEV »** (tes essais, on peut tout casser) et un pour la **vraie app**. Ainsi tes tests ne polluent jamais les vraies données. Vercel donne à chaque version (dev / production) ses propres clés.

**Envoi des e-mails (code de confirmation, mot de passe oublié)** : le service d'e-mail fourni par défaut est limité à quelques messages par heure, insuffisant si 10 amis s'inscrivent le même soir. Il faut un expéditeur dédié : **Resend** (gratuit jusqu'à 3 000 e-mails/mois) avec une adresse du type `no-reply@muscu-lisa.fr`. Ça demande d'ajouter 3 ou 4 lignes dans les réglages de ton domaine chez OVH (comme pour le DNS déjà fait ; je peux le faire dans ton Chrome avec ton accord, comme la dernière fois).

**Coût total prévu : 0 €/mois** (domaine déjà payé). Maintenance : surveiller la pause (automatisée), mettre à jour la bibliothèque Supabase de temps en temps (Dependabot s'en charge déjà pour les mises à jour), regarder la liste des inscrits.

---

## 4. Connexion : e-mail + mot de passe, confirmé par un code

**Problème confirmé** : sur iPhone, un lien magique reçu par e-mail s'ouvre dans **Safari**, alors que l'app installée a **son propre stockage séparé**. Tu serais connectée dans Safari, pas dans l'app. À éviter.

**Choix proposé**
- **Inscription** : e-mail + mot de passe (8 caractères minimum) + pseudo. Supabase envoie un **code à 6 chiffres** que l'on tape dans l'app : on reste dans l'app, rien ne s'ouvre dans Safari.
- **Connexion** ensuite : e-mail + mot de passe (le gestionnaire de mots de passe de l'iPhone peut remplir).
- **Mot de passe oublié** : même principe, par code à 6 chiffres.
- Le compte **reste connecté** sur le téléphone (la session est gardée dans le stockage de l'app).

Je ne saisis jamais de mot de passe à ta place ni à celle de tes amis.

---

## 5. Sécurité des données : la règle d'or

### 5.1 Règles absolues (je les écris en tests)
1. **L'envoi est à sens unique : téléphone → cloud.** Le code d'envoi **ne lit jamais** le cloud pour modifier le `localStorage`. Aucune synchronisation automatique dans l'autre sens.
2. **Il ne supprime ni n'écrase jamais rien en local.** Il ne fait qu'*ajouter ou mettre à jour* des lignes dans le cloud.
3. **Il ne touche pas à `AppData`, `types.ts` ni `storage.ts`.** L'état de l'envoi (« qu'est-ce qui est déjà parti ») est rangé dans **sa propre clé** (`fitness-tracker-cloud-sync`), séparée de `fitness-tracker-data`. Conséquence : le garde-fou `data-risk-guard` ne devrait pas se déclencher ; si je dois finalement toucher à l'un de ces fichiers, je m'arrête et je te le dis.
4. **Mode démo : jamais d'envoi** (comme il ne touche pas au `localStorage` réel).
5. **Si le cloud est injoignable, l'app ne change rien** : l'envoi réessaiera plus tard, sans message bloquant.

### 5.2 Éviter doublons et pertes, sans changer tes données (envoi « idempotent »)
« Idempotent » = on peut le refaire 10 fois, le résultat est le même qu'une seule fois (comme tes migrations de `storage.ts`).
- Chaque séance est envoyée avec la clé **(compte, id)**. Renvoyer la même séance **remplace** la ligne au lieu d'en créer une deuxième.
- Pour savoir ce qui a changé (séance corrigée après coup), l'app garde dans la clé d'envoi une **empreinte** de chaque séance déjà envoyée. Si l'empreinte change, on renvoie cette séance seulement.
- **Suppression** : si tu supprimes une séance, la ligne du cloud est **marquée supprimée** (pas effacée) : récupérable.
- **Garde-fou contre le désastre « tout est vide »** : si, d'un coup, plus de 5 séances (et plus de 30 %) manquent par rapport au dernier envoi (téléphone vidé, « effacer mes données », import raté), **rien n'est supprimé dans le cloud** : on garde la copie et on te demande. Un téléphone vide ne peut donc jamais vider le cloud.
- **Compte créé sur un téléphone vide** (cas « ami qui crée son compte avant d'importer ») : l'écran d'inscription vérifie qu'il y a de l'historique ; sinon il dit « Tu n'as pas encore importé ta sauvegarde, fais-le d'abord » et le bouton reste grisé (avec une porte de sortie « Je commence de zéro »).
- **Audit avant de commencer** : je lance un script en lecture seule sur ton export réel et sur les fichiers de test pour vérifier qu'aucun `id` n'apparaît deux fois chez une même personne. S'il y en a, une correction idempotente sera proposée (séparément, avec ton accord et le hook de protection) ; sinon, rien à faire.

### 5.3 Ce qui est envoyé
Tout l'historique : séances de muscu, cardio, pesées, records 1RM testés, plus la configuration (programmes, exercices, objectifs, réglages). **Pas** envoyé : le brouillon de séance en cours, l'état du chrono, les préférences d'affichage. La liste exacte sera fixée à l'étape de code et relue avec toi.
**Question ouverte :** les **pesées (poids de corps)** sont plus sensibles que les charges soulevées. Elles sont sauvegardées (indispensables pour recalculer le tonnage), mais veux-tu qu'elles soient **exclues** du partage futur aux amis ? (On n'affiche rien maintenant ; on prépare juste la possibilité.)

### 5.4 Moment des envois
- Création du compte : envoi complet (par paquets de 100 séances, reprise possible si coupure), puis **vérification** (« 142 séances sur ton téléphone, 142 dans le cloud ✓ »). Tant que ce n'est pas vérifié, l'écran n'annonce pas « sauvegardé ».
- Ensuite : après chaque enregistrement de séance (délai de quelques secondes), quand l'app revient au premier plan, et au lancement.
- Un petit indicateur « Dernière sauvegarde : aujourd'hui 18:42 » dans l'onglet Amis.

---

## 6. Schéma de la base (tables) et règles d'accès

Tout est écrit dans des fichiers versionnés du dépôt (`supabase/migrations/`), donc relisible et recréable.

| Table | Contenu | Clé |
|---|---|---|
| `profiles` | pseudo, date de création du compte, version de l'app, date de l'import terminé | compte |
| `sessions` | une ligne par séance : date, nom du type de séance, programme, **la séance complète** (format actuel, copie fidèle), supprimée le | (compte, id de la séance) |
| `cardio_sessions` | idem pour le cardio | (compte, id) |
| `app_settings` | tout le reste d'`AppData` (programmes, exercices, objectifs, pesées, 1RM…) en un seul bloc | compte |
| `backups` | instantanés complets, les 5 derniers par personne | (compte, date) |
| `admins` | ton compte seulement | compte |

Pourquoi « la séance complète en bloc » **et** quelques colonnes (date, nom) : le bloc garantit une copie fidèle et évolutive (comme tes champs optionnels sans migration) ; les colonnes permettront plus tard de chercher et comparer entre amis sans tout ouvrir. Les tables d'amitié viendront dans le chantier suivant.

**Règles d'accès (RLS = « Row Level Security », le videur de la base)** : activées sur **toutes** les tables.
- Chaque personne ne lit et n'écrit que **ses** lignes. Pour l'instant, **personne** ne peut lire les séances d'un autre, même si « tout est visible par défaut » est la décision : on ouvrira la lecture aux amis dans le chantier Amis, quand l'écran existera. (Ouvrir plus tôt n'apporterait rien et agrandirait le risque.)
- **Liste des inscrits** : une fonction réservée à ton compte (`admins`) qui renvoie, pour chaque inscrit : pseudo, e-mail, date d'inscription, dernière sauvegarde, nombre de séances en local (déclaré) vs dans le cloud. Aucune autre personne ne peut l'appeler. Elle ne renvoie **pas** le contenu des séances.
- La clé « publique » d'accès (anon key) présente dans l'app est normale et sans danger **tant que les règles RLS sont correctes** : je les teste explicitement (compte A ne voit rien de compte B, compte anonyme ne voit rien).
- La clé « super-pouvoir » (service role) n'entre **jamais** dans l'app ni dans le dépôt.

---

## 7. Écrans et parcours de migration des amis

### 7.1 L'ordre (ta décision)
1. L'ami **exporte** depuis l'ancienne app Lovable.
2. Il **installe** `muscu-lisa.fr` sur l'écran d'accueil et **importe** son fichier.
3. Il **vérifie** ses séances.
4. **Seulement ensuite**, il crée son **compte** : toute l'histoire part au cloud.

**Mise à jour 2026-12-03 (décision de Lisa, ordre confirmé) :** à l'accueil du premier lancement, l'historique vient **avant** le compte : (1) importer un fichier de sauvegarde JSON **ou** coller ses notes et **créer son premier programme / ses premières séances dans cet écran** ; (2) vérifier ; (3) créer le compte (e-mail, mot de passe, pseudo, une seule case de consentement avec « En savoir plus », code à 6 chiffres avec rappel « regarde tes spams / Promotions » et « Rien reçu ? ») ; (4) l'historique vérifié part au cloud ; (5) choix du mode, « Démarrer ». **On ne peut pas créer de compte sans JSON ni premières séances issues des notes** : pas de « Passer », pas de compte vide. Abandonner avant l'étape 3 ne crée rien en ligne. Pour les téléphones qui ont déjà des données, rien ne change. Aucune création de compte depuis l'onglet Amis (connexion et page du compte seulement) ; seule Lisa a accès à `migration` et l'ouvre aux amis une fois cet accueil en place. Le composant `AccountFlow` (`allowSignup`) porte le parcours de compte ; son option `deferUpload` (envoi différé) existe mais n'est plus nécessaire pour cet ordre.

### 7.2 Écrans (tous dans l'onglet Amis, sans nouvelle route)
- **A. Accueil Amis, sans compte** : explication courte (à quoi sert le compte : sauvegarde, plus tard amis) + bouton « Créer mon compte » + « J'ai déjà un compte ». Rappelle l'ordre : *« Importe d'abord ton historique »*, avec compteur « 142 séances détectées sur ce téléphone ».
- **B. Création** : e-mail, mot de passe, pseudo, une seule case de consentement (voir 8). Mention bien visible : **« Lisa pourra voir ton adresse e-mail »**.
- **C. Code de confirmation** à 6 chiffres.
- **D. Envoi de l'historique** : barre de progression, puis ✓ « 142 séances sauvegardées ».
- **E. Compte actif** : pseudo, dernière sauvegarde, bouton « Sauvegarder maintenant », « Télécharger ma sauvegarde cloud », « Supprimer mon compte », « Se déconnecter ». (Plus tard, la même page accueillera la recherche d'amis.)
- **F. Espace admin** (toi seule, visible seulement si ton compte est dans `admins`) : tableau des inscrits, statut « migré / compte créé / sauvegarde à jour ».

Les contraintes mobile du projet s'appliquent : zones de clic de 44 px, une main, thème sombre néon existant, aucune couleur nouvelle.

### 7.3 Annonce de migration
`MIGRATION_NOTICE_ENABLED` reste à **`false`** tant que les comptes ne sont pas validés sur ton iPhone **et** testés avec un ami. Raison : éviter que tes amis migrent deux fois. Quand tout marche, **un seul** commit rallume l'annonce, avec un texte mis à jour (l'étape 4 « crée ton compte » ajoutée au message de l'étape 6 du plan de migration). Je ne touche pas à cet interrupteur dans ce chantier sans ton accord explicite.

### 7.4 Ce que je propose pour les amis déjà migrés
Aucun n'a migré (annonce éteinte). Si l'un d'eux a quand même importé sur `muscu-lisa.fr`, il peut créer son compte plus tard : même parcours, rien à rattraper.

---

## 8. RGPD (amis français, données personnelles)

À titre d'organisation, pas de conseil juridique (si l'app devient publique ou payante, à faire relire).
- **Données** : e-mail, pseudo, poids de corps, performances : le poids et l'activité physique peuvent être vus comme des données « de santé » au sens large → **consentement explicite** (une seule case à cocher non pré-cochée, décision de Lisa du 2026-12-03, texte versionné `2026-12-v2` ; elle couvre l'enregistrement en ligne, la visibilité de l'e-mail pour Lisa et le futur partage des séances), avec des mots simples : qui voit quoi, où sont les données (UE), que **tu vois leur e-mail**, et que **plus tard leurs amis verront leurs séances** (pour que le consentement couvre déjà ce futur ; au lancement de la fonction Amis, on redemande un clic).
- **Le consentement garde la version du texte accepté, pas seulement la date** (colonnes `consent_at` + `consent_version` dans `profiles`, toutes deux remplies ou toutes deux vides). Quand le texte change (ex. lancement des Amis), on redemande un accord et la nouvelle version est enregistrée.
- **Parcours de suppression du compte** : le texte affiché avant de confirmer doit dire clairement ce qui arrive (a) aux séances, réglages et profil : effacés tout de suite ; (b) aux **instantanés** (`backups`) : effacés avec le compte ; (c) aux **copies de récupération de Supabase** (sauvegardes techniques de la base côté hébergeur, s'il y en a : l'offre gratuite n'en garantit pas) et à **notre sauvegarde hebdomadaire maison** : elles peuvent contenir la personne jusqu'à leur renouvellement ; on indique la durée réelle une fois vérifiée dans les réglages Supabase et GitHub, et la sauvegarde maison est purgée de ce compte ou expire dans un délai annoncé. Ne jamais écrire « tout est effacé immédiatement » tant que ce point n'est pas vérifié.
- **Hébergement dans l'UE** (région Paris ou Francfort) ; Supabase et Resend fournissent leur accord de sous-traitance (DPA), à accepter dans leurs réglages.
- **Droits** : accès/portabilité = « Télécharger ma sauvegarde » (fichier au format de l'export actuel) ; **suppression** = bouton « Supprimer mon compte » qui efface **réellement** toutes les lignes (séances, instantanés, profil) puis le compte ; correction = elle se fait déjà dans l'app.
- **Minimisation** : on n'envoie que ce que l'app utilise ; pas d'analytics, pas de pistage.
- **Page « Données personnelles »** (courte, dans Amis) : qui est responsable (toi), pourquoi, combien de temps (jusqu'à suppression du compte), à qui écrire.
- **Incident** : si la base fuite, il faut prévenir les personnes (et la CNIL en cas de risque) : je note la procédure dans `docs/`.

---

## 9. Sauvegarde et reprise

1. **Sauvegarde de l'app = le cloud lui-même** (copie des séances, récupérable).
2. **Instantanés** (`backups`) : copie complète de chaque personne à la création du compte puis une fois par semaine (5 conservés). Protège contre une erreur de ma part ou une séance corrompue.
3. **Sauvegarde de la base entière** (puisque l'offre gratuite n'en fait pas) : une tâche GitHub hebdomadaire exporte la base vers un emplacement privé (pas dans le dépôt, qui semble public). À confirmer à la mise en place.
4. **Reprise si le téléphone casse** : nouveau téléphone → app → « J'ai déjà un compte » → connexion → bouton **« Restaurer »**. Pour ne prendre **aucun risque d'écrasement**, la restauration **fabrique un fichier au format de l'export actuel** et le fait passer par l'**import existant** (`parseBackupFile`, déjà testé). Je ne crée donc **pas** de nouveau chemin d'écriture dans le `localStorage`. Avant toute restauration, l'app compare (« cloud : 142 séances / ce téléphone : 0 ») et demande confirmation.
5. **Plan de secours** : tant que ce bouton n'est pas livré, je peux te sortir à la main le JSON d'un ami depuis la base.

---

## 10. Découpage en étapes (chacune testée, rien ne part sur `main` sans ton « validé »)

| # | Étape | Qui | Test / preuve |
|---|---|---|---|
| 0 | **Décisions de ce plan** (questions section 12) | Toi | — |
| 1 | Créer les 2 projets Supabase (DEV / réel), compte Resend, DNS OVH ; clés dans Vercel (Preview vs Production) | Toi pour les inscriptions et mots de passe ; moi pour la config avec ton accord | Un e-mail de test reçu |
| 2 | Audit des `id` (lecture seule) sur export réel et jeux de test | Moi | Rapport : 0 doublon (ou liste) |
| 3 | Tables + règles RLS + tests SQL (A ne voit pas B) ; puis **les mêmes contrôles rejoués contre la vraie base Supabase de développement (muscu-dev)**, avant toute application sur muscu-prod | Moi | Tests automatiques verts (PGlite) + contrôles verts sur muscu-dev |
| 4 | Bibliothèque d'envoi **sans interface** : calcul des changements, garde-fou, reprise ; tests unitaires (idempotence, pas de doublon, téléphone vidé ≠ cloud vidé, hors ligne, démo) | Moi | `npm test` + `npx tsc -p tsconfig.app.json --noEmit` |
| 5 | Écrans A à E (inscription, code, envoi, compte actif) | Moi | Vérif navigateur + captures envoyées à Lisa |
| 6 | Admin (liste des inscrits) + suppression de compte + page données personnelles | Moi | Idem + test RLS |
| 7 | Télécharger / restaurer (via l'import existant) + instantanés + réveil quotidien + sauvegarde hebdo | Moi | Test : restauration sur un navigateur vierge, même nombre de séances |
| 8 | Envoi sur `dev` → **tu essaies sur « Muscu DEV »** avec ta vraie sauvegarde copiée, je te donne la liste exacte (hook `dev-gate`) | Toi | Ton « validé » |
| 9 | **Essai avec un seul ami** (import puis compte), contrôlé par moi dans l'admin | Toi + 1 ami | Compte vs téléphone concordent |
| 10 | Passage en production après validation ; **ensuite seulement** : allumer l'annonce (avec accord séparé) | Toi | — |

Avant chaque commit : `npx tsc -p tsconfig.app.json --noEmit` et `npm test`, nombre de tests annoncé ; auteur `lisa-coicadan <lisacoicadan@gmail.com>` ; hooks `data-risk-guard`/`dev-gate` respectés, jamais contournés. Version : le hook augmente le mineur à chaque commit.

**Délai réaliste** : 1 à 2 semaines est tenable **si** les étapes 1 (inscriptions, DNS) et 8-9 (essais iPhone et ami) ne traînent pas : ce sont elles, pas le code, qui décident de la date. Je vois ~6 sessions de travail pour les étapes 2 à 7. Si le délai se resserre, on peut livrer l'étape 7 (« Restaurer ») juste après le lancement, en gardant le plan de secours manuel du point 9.5.

---

## 11. Risques principaux et parades

| Risque | Parade |
|---|---|
| Un ami crée son compte avant d'importer → cloud vide | Écran A bloque tant qu'il n'y a pas d'historique |
| Téléphone vidé ou import raté → le cloud se vide | Envoi sans suppression de masse (5.2) |
| Deux téléphones pour un même compte | Hors périmètre ; le cloud est une copie, pas une synchro ; si ça arrive, la dernière version envoyée gagne par séance, rien n'est perdu (soft delete) |
| Bug de l'envoi qui abîme des données | Il ne peut pas : il ne modifie jamais le local |
| Fuite entre comptes | RLS testé, aucune lecture croisée tant que les amis n'existent pas |
| Projet gratuit mis en pause | Réveil quotidien automatique |
| E-mails de confirmation non reçus | Expéditeur dédié (Resend), test réel avant le lancement |
| iPhone : app installée ≠ Safari | Pas de lien magique ; tout se passe dans l'app |
| Lourdeur de l'app | Bibliothèque Supabase chargée seulement à l'ouverture de l'onglet Amis (chargement différé) |

---

## 12. Décisions de Lisa (2026-12-02)

1. Supabase + e-mail/mot de passe avec code + Resend : **oui**.
2. Pesées : sauvegardées, **exclues du futur partage aux amis**.
3. Pseudo demandé à l'inscription, **prérempli avec prénom et nom, modifiable** (l'app ne stocke aujourd'hui aucun nom : à trancher à l'étape 5, d'où vient le préremplissage).
4. Espace admin dans l'onglet Amis, visible de Lisa seule : **oui**.
5. Offre gratuite + sauvegarde hebdomadaire maison : **oui**.
6. Testeurs (étape 9) : **Lisa, puis sa colocataire Léa**.

### Questions initiales (archivées)

1. **Supabase + e-mail/mot de passe avec code de confirmation + Resend** : OK ? (recommandé)
2. **Pesées** : sauvegardées mais **exclues** du futur partage aux amis, ou tout partagé ?
3. **Pseudo** : demandé à l'inscription (affiché plus tard aux amis) : OK ?
4. **Espace admin** : dans l'onglet Amis, visible seulement pour toi : OK ?
5. **Offre Pro (25 $/mois) pour avoir les sauvegardes automatiques** : non pour l'instant, avec ma sauvegarde hebdomadaire maison à la place ?
6. Le **premier ami testeur** (étape 9) : qui ?


---

## 13. Le compte fait foi (décision de Lisa, 2026-12-03)

**Ce qui change.** Comme dans n'importe quelle appli à compte : le compte est la référence, le téléphone en garde une copie de travail. Les sections 1, 5.4 et 9 ci-dessus décrivent l'ancien principe (« le téléphone fait foi, le cloud est une copie à sens unique ») : elles sont remplacées par cette section dès que le chantier ci-dessous est fait.

### Règles décidées (réponses de Lisa)
1. **Salle sans réseau.** La séance s'enregistre d'abord sur le téléphone, puis part vers le compte dès que la connexion revient (file d'attente). En cas de désaccord entre téléphone et compte, **le compte gagne**.
2. **Deux téléphones.** Cas qui n'arrivera pas : règle simple « le plus récent gagne », sans fusion compliquée.
3. **Se déconnecter / Supprimer mon compte** : effacent les données du téléphone et ramènent à la **toute première page** (« Créer un compte » / « Se connecter »). Avant d'effacer, l'app vérifie que tout est bien parti vers le compte ; sinon elle le dit et n'efface rien. Message clair avant l'action. La suppression du compte efface aussi le cloud.
4. **Compte obligatoire pour tout le monde.** Personne n'utilise le nouveau lien sans compte : le chantier comptes doit être fini à 100 % avant la migration.
5. **Import / export.** Plus dans Réglages : ils passent dans « Mon compte » (export JSON pour analyse par une IA, import JSON surtout pour les essais de Lisa, discret). « Réinitialiser l'app » disparaît de Réglages.

### Étapes (chacune testée, essai sur « Muscu DEV » avant tout le reste)
| # | Étape | Preuve |
|---|---|---|
| A | Lecture au démarrage : si compte connecté, le compte remplit le téléphone (sauf s'il y a des séances non envoyées) | tests + essai Lisa |
| B | File d'attente hors ligne : chaque séance validée est envoyée dès que possible, avec reprise après coupure | tests (coupure réseau simulée) |
| C | Se déconnecter / supprimer : vérification « tout est envoyé », puis effacement local et retour à la première page | tests + essai Lisa |
| D | Import/export déplacés dans « Mon compte » ; « Réinitialiser l'app » retiré | tests + captures |
| E | Ancien principe retiré des textes (page données personnelles, CLAUDE.md, ce plan) | relecture |
| F | Envoi automatique activé aussi en production (aujourd'hui : canal `dev` seulement) | essai Lisa, puis un ami |

**État au 2026-12-07** : A, B, C, D faites sur `dev` et validées par Lisa (import visible seulement dans « Muscu DEV »). Les règles 5.1 « envoi à sens unique » et 9 ne valent plus. F reste à faire, avec l'accord explicite de Lisa : tables sur muscu-prod, essai d'e-mail réel, interrupteur `CLOUD_ACCOUNTS_ON_PROD`, Lisa dans `admins`.

**07/12/2026, production préparée** : les deux migrations sont appliquées sur muscu-prod, e-mails déjà réglés (SMTP Resend, modèles à code), `CLOUD_ACCOUNTS_ON_PROD=true` sur `dev`. Reste : validation de Lisa, envoi sur `migration`, premier vrai e-mail reçu, Lisa dans `admins`. La nouvelle page Statistiques et le « prévu / réalisé » restent réservés à « Muscu DEV ».

**Garde-fous** : `data-risk-guard` s'applique (export JSON de sauvegarde avant chaque étape qui touche au stockage) ; jamais d'effacement local sans vérification d'envoi ; démo et mode sans réseau inchangés.
