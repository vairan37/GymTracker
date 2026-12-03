# Vue desktop : une mise en page tableau de bord par page — design

Date : 2026-12-03 · Statut : validé page par page (maquettes)
Remplace la première version de ce document (« élargir la colonne mobile »),
refusée par l'utilisateur : « le but n'est pas de garder la disposition du
téléphone qui n'est pas du tout faite pour PC ».

Maquettes validées (HTML statiques, ouvrir dans un navigateur) :
`docs/superpowers/specs/2026-12-03-desktop-mockups/` — `cadre-commun`,
`accueil`, `stats`, `seances`, `exercices` (variante **B** retenue), `profil`,
`connexion`. Les chiffres y sont inventés ; la structure, les libellés et la
hiérarchie font foi.

## Intention

GymTracker est une PWA pensée pour le téléphone (on remplit une séance entre
deux séries). Sur PC, on veut **lire ses stats** et **préparer ses séances**
dans une interface faite pour un grand écran, inspirée d'un tableau de bord
d'administration (référence : capture « Metric Flow » fournie par
l'utilisateur) : barre latérale en panneau, barre du haut, ligne de chiffres
clés avec tendance, grands graphiques, tableaux.

## Objectifs

- À partir de `lg` (1024 px), chaque page a sa propre mise en page desktop,
  conforme à sa maquette.
- Sous `lg`, **rien ne change** (rendu mobile identique au pixel près).
- Mêmes routes, mêmes données ; les composants mobiles existants sont
  réutilisés quand c'est possible, les vues desktop vivent à côté.

## Non-objectifs

- La séance en direct (`/workouts/[id]/active`) reste au format téléphone
  (colonne étroite centrée dans le cadre desktop).
- Saisie a posteriori d'une séance passée.
- Thème imposé : le desktop suit le réglage clair / sombre / système existant.

## Anti-objectifs

- Une route `/desktop` ou une détection d'appareil (user-agent).
- Toute régression mobile.
- Un élément qui duplique une navigation déjà visible (refusé deux fois :
  sommaire des réglages, bouton Réglages sur le profil).
- La grille de cartes-images pour les exercices (refusée : « pas fan »).

## Approches considérées

1. **Responsive par page (retenue)** : à `lg`, chaque page rend une vue
   desktop dédiée (composants `*Desktop` ou classes `lg:`), le mobile reste
   intact. Une seule URL par écran, bascule automatique au redimensionnement.
2. **Élargir la colonne mobile** (première version) : refusée, ne tire pas
   parti de l'écran.
3. **Route `/desktop` ou détection d'appareil** : écartée, double maintenance
   et fragile (fenêtre redimensionnée, tablette, PWA installée).

Choix de rendu laissé au builder, page par page : quand la vue desktop diffère
beaucoup du mobile, rendre les deux arbres (`lg:hidden` / `hidden lg:block`)
ou monter la vue desktop via `useIsDesktop()` si elle charge des données en
plus (pour ne rien charger sur téléphone).

## Cadre commun (toutes les pages connectées)

Maquette `cadre-commun.html`.

- **Fond de page** légèrement plus sombre que les panneaux : clair
  `#f1ebe9` / sombre `#0c090a` ; **panneaux** clair `#fdfaf9` / sombre
  `#1a1517` ; rayon des panneaux et cartes 18 px ; marges et espacements 16 px.
  Ajouter ces deux teintes comme variables de thème (avec les variantes
  sombres générées comme les autres neutres de `src/lib/theme.ts`).
- **Barre latérale** : panneau arrondi `w-56`, collé au bord avec 16 px de
  marge. Logo (carré accent + « GymTracker »), puis Accueil, Séances,
  Exercices, Stats ; **en bas** Profil et Réglages. Élément actif : fond
  `surface`, texte accent.
- **Barre du haut** (dans chaque page, pas globale) : titre (+ sous-titre
  éventuel) à gauche ; à droite, selon la page, le sélecteur de période, les
  actions de la page, puis l'avatar (initiales, lien vers Profil).
- **Cartes** : fond panneau, titre 14 px semi-gras avec annexe grisée à
  droite, sans bordure.
- **Chiffre clé** : libellé gris, valeur en mono 26–28 px, ligne de détail ;
  **badge de tendance** `↗ +12 %` / `↘ −3 %` (vert / rose) = variation par
  rapport à la période précédente (`previousRange`). Pas de badge si pas de
  période précédente (« Tout »).
- **Tableaux** : en-tête sur fond `surface` arrondi, lignes séparées par la
  bordure, colonnes numériques en mono alignées à droite ; ligne
  sélectionnée sur fond `accent-100`.
- Routes sans navigation (`/login`, `/signup`, `/settings` — cf. ci-dessous,
  `/privacy`) : pas de barre latérale.

**Réglages** : `/settings` est aujourd'hui sans navigation sur mobile ; sur
desktop, il apparaît **avec** la barre latérale (entrée « Réglages » active).
`isNavHidden` doit donc distinguer mobile et desktop pour `/settings`.

## Accueil `/`

Maquette `accueil.html`.

- Barre du haut : « Salut, {nom} » + les 7 ronds de la semaine (jours avec
  séance, aujourd'hui plein) + « x / objectif cette semaine » ; à droite
  période, « + Nouvelle séance » (→ `/workouts/new`), avatar.
- 4 chiffres clés : **Séances** (période, tendance), **Volume** (période,
  tendance), **Série** (semaines d'affilée, `computeStreakWeeks`),
  **Dernier PR tous temps** (`latestPrInRange` sur « tout »).
- Ligne 5/7 : **heatmap séries par muscle × 8 dernières semaines** (lignes =
  zones Pecs, Dos, Épaules, Bras, Abdos, Jambes ; couleurs : 0 / < 10 /
  10–20 / > 20, seuils `WEEKLY_SETS_MIN/MAX` de la simulation, muscles
  secondaires non comptés comme dans les stats) ; **courbe volume par
  semaine** sur la période avec la période précédente en pointillés et
  infobulle (semaine, volume, variation).
- Ligne 5/7 : **Séances types** en tuiles 2 colonnes (nom, muscles, nb
  d'exos, dernière fois faite ; la prochaine — premier template, comme
  aujourd'hui — entourée avec « Démarrer », les autres « Modifier ») avec
  lien « Gérer → » ; **Dernières séances** en tableau (date, séance, muscles
  en pastilles, séries, volume), 5 lignes, lien « Voir tout → »
  (`/stats/seances`).
- Les données viennent du snapshot stats (`StatsDataProvider`) monté
  seulement sur desktop, plus les données serveur déjà chargées par la page.

## Stats `/stats/*`

Maquette `stats.html`.

- Barre du haut : « Stats », onglets **Exercices | Muscles | Séances** en
  pilule, période, avatar. **« Aperçu » n'existe pas sur desktop** : `/stats`
  affiche la vue Exercices à `lg` (pas de redirection, pour garder l'URL et
  l'Aperçu mobile).
- **Exercices** : à gauche, tableau triable (exercice, muscle, séances,
  charge, progression %) avec recherche + filtres muscle/équipement ; à
  droite, la fiche de l'exercice sélectionné (record, 1RM estimé, séances,
  progression charge/1RM, records par tranche de reps, volume par séance).
  Sélection = navigation vers `/stats/exercices/[id]` qui rend la même
  disposition avec la ligne sélectionnée (lien partageable, retour arrière
  fonctionne). Sans sélection, la fiche du premier exercice du tri.
- **Muscles** : heatmap pleine largeur **muscles (10 groupes hors cardio et
  avant-bras si vides) × 12 semaines** ; dessous, radar de répartition par
  zone vs période précédente et classement en barres. Clic sur une ligne de
  la heatmap ou du classement → `/stats/muscles/[muscle]`, rendu en dessous
  de la heatmap (même principe que les exercices).
- **Séances** : 4 chiffres clés (séances, objectif atteint x/y semaines
  terminées, volume moyen par séance, séries — avec tendances) ; séances
  par semaine vs objectif (7/12) et équipement en donut (5/12) ; historique
  complet en tableau (date, séance, muscles, exercices, séries, volume,
  **PR battus**).

## Séances `/workouts`

Maquette `seances.html`.

- **Liste** : barre du haut « Séances » + « Simuler ma semaine » +
  « + Nouvelle séance ». Templates en cartes 3 colonnes : nom, poignée ⠿
  (réordonner en glissant, remplace le mode « Modifier » du menu),
  pastilles muscles, mini-chiffres **Exos / Durée (~min,
  `sessionMinutes`) / Dernière** (date de la dernière séance dont
  `sourceId` = ce template, « jamais » sinon) ; boutons Démarrer, Modifier,
  Dupliquer. Le prochain template est entouré. Dernière carte « + Nouvelle
  séance » en pointillés. Dessous, **séances passées** en tableau (date,
  séance, nb d'exercices, « Reprendre »), clic sur la ligne → la séance.
  La suppression reste accessible (menu de la carte / de la ligne).
- **Éditeur** `/workouts/[id]` (template) : 3 colonnes 260 / reste / 240.
  Gauche « Ajouter » : onglets **Catalogue | Suggérer par muscles**,
  recherche, filtre muscle, liste (image, nom, muscle · équipement, bouton
  +) ; un exercice déjà présent est grisé. Ajout par + **ou glisser-déposer**
  vers la colonne centrale. Centre « Exercices » : une carte par exercice en
  2 lignes (poignée, image, nom, muscle · équipement, ✕ / séries, Normale |
  Dégressive, paliers) ; zone de dépôt en bas. Droite : « Résumé » (durée
  estimée, séries, exercices, barres séries par muscle) et actions
  Démarrer / Dupliquer / Supprimer. Le titre est éditable dans la barre du
  haut.
- **Simulation** `/workouts/simulation` : 3 colonnes. Gauche « Ma semaine
  type » (cases + stepper ×/semaine), centre barres séries par muscle avec
  la zone 10–20 marquée (couleurs : sous la zone, dans la zone, au-dessus),
  droite cartes Objectif, Équilibre, Temps par semaine. Le « i »
  d'explication passe dans la barre du haut.
- `/workouts/new` et `/workouts/[id]/suggest` : mêmes codes visuels (carte
  centrée `max-w-2xl` dans le cadre) ; la suggestion est aussi disponible
  dans l'onglet de l'éditeur.

## Exercices `/exercises`

Maquette `exercices.html`, **variante B**.

- Barre du haut : « Exercices », recherche (« Rechercher parmi N
  exercices… »), « + Créer », avatar.
- 3 colonnes 190 / reste / 300 : **filtres** toujours visibles (Zone avec
  compte, Équipement en pastilles, Source Tous / Mes exercices) ; **liste
  compacte** : section « Déjà pratiqués · n » (image, nom, muscle ·
  équipement, ton record + « il y a x j », +) puis « Autres · n » ; ligne
  sélectionnée en `accent-100` ; **fiche** : grande image animée, nom,
  pastilles (cible, équipement, zone), secondaires, mes chiffres (record,
  séances, dernière), instructions numérotées, « + Ajouter à une séance ▾ »
  (liste des templates) et « Voir mes stats → ».
- Le + d'une ligne = « Ajouter à une séance ▾ » pour cet exercice.
- Sélection = `/exercises/[id]` rendu dans la même disposition (même
  principe que les stats). Les filtres restent dans l'URL comme aujourd'hui.
- **Créer** `/exercises/new` (et édition) : formulaire à gauche (nom, muscle
  principal, équipement, instructions, image Aucune | Fichier | URL avec
  zone de dépôt), aperçu de la ligne / carte à droite mis à jour en direct ;
  Annuler / Enregistrer dans la barre du haut.

## Profil, Réglages, Changelog

Maquette `profil.html`.

- **Profil** `/account` : en-tête avatar + nom + « Membre depuis » (pas de
  bouton Réglages). 4 chiffres clés : Séances (total), Objectif (/sem),
  **Meilleure série** (plus longue série de semaines à l'objectif, détail
  « série actuelle : n »), **Semaines actives** (semaines avec ≥ 1 séance /
  semaines depuis l'inscription). Graphique d'activité **sur l'année entière
  sans défilement**, cellules qui remplissent la largeur. Les 3 habitudes en
  ligne.
- **Réglages** `/settings` : avec barre latérale ; sections en cartes sur
  toute la largeur, **sans sommaire** : Unités + Notifications (côte à
  côte), Séance, Apparence, Objectif et corps + Compte (côte à côte). Mêmes
  réglages qu'aujourd'hui.
- **Changelog** `/settings/changelog` : versions à gauche (version + date),
  notes de la version choisie à droite ; contenu inchangé (`changelog.ts`).

## Connexion `/login`, `/signup`

Maquette `connexion.html`.

- Écran partagé sans barre latérale : à gauche panneau accent (logo,
  « Suis tes séances, vois tes progrès. », phrase « Prépare tes séances sur
  PC, remplis-les sur ton téléphone, même hors ligne. », aperçu décoratif de
  chiffres et heatmap — **pas de données réelles**) ; à droite le
  formulaire avec onglets **Connexion | Inscription**. Les deux URLs
  restent ; l'onglet navigue de l'une à l'autre. Champs et validations
  inchangés (8 caractères, acceptation de la politique).

## Données nouvelles à calculer (fonctions pures, testées)

- Tendance d'un chiffre vs période précédente (séances, volume, séries,
  volume moyen).
- Séries par muscle (ou zone) par semaine sur N semaines (heatmaps).
- Volume par semaine de la période précédente, aligné sur la période
  courante (courbe).
- Dernière date de séance par template (`sourceId`).
- Nombre de PR battus par séance (même définition que `latestPrInRange` :
  la première séance d'un exercice n'est pas un PR).
- Meilleure série de semaines et semaines actives.
- Exercices déjà pratiqués avec record et dernière date (liste B).

## Vérification

- Captures Playwright à 390 px avant/après sur chaque page touchée :
  identiques (`cmp`). Recette dans la mémoire projet (dev DB locale).
- Captures 1024 et 1440 px, clair et sombre, comparées aux maquettes.
- `npm test`, `npm run lint`, `npm run build` ; agent `next16-checker`.

## Découpage et livraison

Une branche et un merge `--no-ff` dans `dev` (sans push) par étape, dans
l'ordre : 1 cadre, 2 accueil, 3 stats, 4 séances, 5 exercices, 6 profil /
réglages / changelog, 7 connexion. La branche actuelle `feat/desktop-layout`
sert de base à l'étape 1 (sidebar, `MainShell`, `useIsDesktop`, `nav.ts`) ;
ses grilles accueil/stats sont remplacées aux étapes 2 et 3.

## Laissé au builder

- Composants séparés `*Desktop` vs classes `lg:` page par page.
- Implémentation du glisser-déposer catalogue → séance (dnd-kit est déjà là).
- Bibliothèque de la heatmap (SVG/grille CSS maison conseillée).
- Libellés d'aide fins non montrés dans les maquettes (dans l'esprit
  « explications derrière un i »).
