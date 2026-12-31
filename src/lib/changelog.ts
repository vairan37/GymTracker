/**
 * Notes de mise à jour, la plus récente en premier.
 *
 * L'historique est complet : on n'enlève ni ne remplace jamais une entrée.
 * Pour une nouvelle version : ajouter une entrée en tête de liste (au-dessus
 * des précédentes, qui restent), puis
 * `npm run release -- minor` (ou patch / major) depuis main, qui passe
 * package.json à cette version (voir scripts/release.ts).
 * Une version mineure ou majeure (1.0.x → 1.1.0) ouvre la popup « Nouveautés »
 * au prochain lancement ; un simple correctif (1.0.0 → 1.0.1) n'apparaît que
 * dans la liste des Paramètres.
 */
export type ChangelogEntry = {
  version: string;
  /** AAAA-MM-JJ */
  date: string;
  changes: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "1.10.0",
    date: "2026-12-31",
    changes: [
      "Cardio et gainage : règle un exercice sur Durée ou Distance, avec un chronomètre et un anneau d'objectif pendant la séance",
      "Demi-reps : note 8,5 quand la dernière rép n'est pas finie",
      "Les cases de nombres n'acceptent plus de lettres",
      "Synchro : une donnée refusée ne bloque plus les autres, et le message dit ce qui coince",
      "Inscription : un e-mail de confirmation est demandé pour les nouveaux comptes. Rien ne change pour les comptes existants",
      "Réglages : tu peux changer ton mot de passe. Tes autres appareils devront alors se reconnecter",
      "Mot de passe oublié : reçois un lien par e-mail pour en choisir un nouveau, depuis la connexion ou les réglages",
      "Réglages : tu peux télécharger tes données et supprimer ton compte",
      "Connexion : les majuscules dans l'adresse e-mail ne comptent plus",
      "Connexion : après plusieurs mauvais mots de passe, il faut attendre avant de réessayer",
      "Changer de compte sur un même appareil ne perd plus les modifications pas encore synchronisées",
    ],
  },
  {
    version: "1.9.0",
    date: "2026-12-22",
    changes: [
      "Nouveau record : une pastille « Record » s'affiche sur la série quand tu dépasses ta charge max sur un exercice",
      "Suggérer une amélioration : propose une idée ou signale un bug depuis l'app, en choisissant la page concernée",
      "Le lien de suggestion est en bas des pages, dans Profil, et dans le menu ⋯ d'un exercice pendant la séance",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-12-22",
    changes: [
      "Pendant une séance, le menu ⋯ d'un exercice permet d'en ajouter un, de le modifier ou de le retirer, même sans connexion",
      "Revenir à la séance type : remet la séance comme ta séance type quand tu l'as changée, en gardant les séries des exercices d'origine",
      "Une confirmation s'affiche avant d'effacer des séries déjà faites",
      "Hors ligne, la recherche d'exercices fonctionne aussi : le catalogue est gardé sur ton téléphone",
      "« Reprendre » te ramène au dernier exercice où tu étais, plus au premier",
      "Simulation : l'équilibre indique le côté à renforcer (« Tirage à renforcer ») au lieu de « Plus de tirage »",
      "Sécurité : la connexion ne peut plus te rediriger vers un autre site",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-12-21",
    changes: [
      "Notes d'exercice : écris tes réglages machine (siège, banc…) et retrouve-les sous le nom de l'exercice pendant la séance",
      "Reprise de séance : si ton téléphone ferme l'app en arrière-plan, tu reviens directement à ta séance, et l'îlot « Reprendre › » te la rappelle partout",
      "Bouton retour du téléphone : il ferme d'abord le clavier, puis la fenêtre ouverte, au lieu de quitter la page",
      "Réseau trop faible : l'app passe en mode hors ligne au lieu de rester bloquée",
      "Corrections : plus de séance à reprendre une fois déconnecté, icône de note plus claire",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-12-09",
    changes: [
      "Mode hors ligne : démarre une séance, note tes séries et consulte tes stats sans réseau, tout se synchronise au retour de la connexion",
      "Accueil, séances et stats s'ouvrent même sans connexion, avec les GIF de tes exercices",
      "Indicateur de synchro : hors ligne, modifications en attente, synchronisé",
      "Pendant une séance hors ligne, l'îlot affiche un nuage ; touche-le pour voir les modifications en attente",
      "Bouton « Resynchroniser » dans les réglages",
      "Hors ligne, les actions qui ont besoin du réseau sont grisées",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-12-08",
    changes: [
      "Marketplace : publie tes exercices perso et ajoute ceux des autres à ta bibliothèque",
      "En créant une séance, la recherche mélange catalogue, exercices perso et exercices du marketplace (tag Market)",
      "Créer un exercice directement depuis la recherche, quand il manque : il est ajouté à la séance",
      "Nouvelle séance sur téléphone : une feuille rapide (nom, jour, template) au lieu d'une page",
      "Un seul bouton pour ajouter des exercices : recherche + filtres zone et équipement (fini « par muscles / par exercices »), et on peut en ajouter plusieurs d'affilée",
      "Option « Public » à la création d'un exercice perso, pour le publier tout de suite",
      "Section Profil dans les réglages : pseudo, poids et taille",
      "La bibliothèque d'exercices s'ouvre depuis le menu de la page Séances",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-12-08",
    changes: [
      "Version ordinateur : accueil, stats, séances, exercices et profil en tableau de bord qui occupe tout l'écran",
      "Séance en direct sur ordinateur : exercices, saisie et minuteur de repos côte à côte, Entrée pour valider la série",
      "Nouvelle séance sur ordinateur : choisis tes exercices par muscle ou dans le catalogue, sans changer de page",
      "Profil : meilleure série de semaines et nombre de semaines actives",
      "Connexion et inscription réunies sur un même écran",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-12-03",
    changes: [
      "Simuler ma semaine : les muscles travaillés par tes modèles, l'équilibre, la durée et l'objectif",
      "Menu ⋯ de la page Séances : réordonner les modèles et supprimer des séances",
      "Stats d'un exercice fait tantôt à deux bras, tantôt un côté à la fois : plus aucune séance ignorée",
      "Ouverture et fermeture plus fluides de la barre du haut pendant la séance",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-12-02",
    changes: [
      "Progression de la séance en billes dans la barre du haut : un tap pour changer d'exercice",
      "Remplacer un exercice pendant la séance (machine prise, cassée…), sans toucher au modèle",
      "Menu ⋯ de l'exercice : record, 1RM estimé et charge moyenne",
      "Numéro de série en pastille dans la liste des séries",
    ],
  },
  {
    version: "1.1.1",
    date: "2026-11-30",
    changes: [
      "Graphique de l'objectif de la semaine : une semaine n'apparaît plus manquée selon la période choisie",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-11-05",
    changes: [
      "Chrono de repos après chaque série, réglable dans les Paramètres",
      "Notification de fin de repos, même écran éteint",
      "Bouton ⓘ pour voir la fiche de l'exercice pendant la séance",
      "Notes de mise à jour dans les Paramètres",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-11-05",
    changes: [
      "Exercices personnalisés : création, modification et suppression",
      "Records par plage de répétitions sans trou (1, 2-5, 6-8, 9-14, 15+)",
      "Statistiques par exercice, groupe musculaire et séance",
      "Séances utilisables hors-ligne, synchronisées au retour du réseau",
    ],
  },
];

export const CURRENT_VERSION = CHANGELOG[0].version;

type Semver = [major: number, minor: number, patch: number];

export function parseVersion(v: string): Semver | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

/**
 * Popup à l'ouverture seulement si la version a gagné au moins une mineure
 * depuis la dernière vue. Pas de version vue (premier lancement, nouvel
 * appareil) : rien à annoncer, l'utilisateur découvre l'app telle quelle.
 */
export function shouldAnnounce(lastSeen: string | null, current: string = CURRENT_VERSION): boolean {
  if (!lastSeen) return false;
  const seen = parseVersion(lastSeen);
  const cur = parseVersion(current);
  if (!seen || !cur) return false;
  return cur[0] > seen[0] || (cur[0] === seen[0] && cur[1] > seen[1]);
}

/** Entrées plus récentes que `lastSeen`, à afficher dans la popup. */
export function entriesSince(lastSeen: string, changelog: ChangelogEntry[] = CHANGELOG): ChangelogEntry[] {
  return changelog.filter((e) => compareVersions(e.version, lastSeen) > 0);
}
