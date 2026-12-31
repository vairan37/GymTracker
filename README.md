# GymTracker

Application web (PWA) de suivi de musculation, en français : modèles de séance, séance en direct avec minuteur de repos, historique, statistiques, exercices personnalisés et marketplace d'exercices partagés. Elle fonctionne hors ligne et se synchronise au retour du réseau.

Tout le projet est en **TypeScript** (`strict: true`) : le front (pages React) et le back (routes API) vivent dans la même application Next.js.

| Couche | Technologie |
|---|---|
| Front | Next.js 16 (App Router), React 19, Tailwind CSS 4, composants shadcn/Radix, Recharts |
| Back | Routes API Next.js (`src/app/api`), Auth.js (NextAuth v5), validation des entrées avec zod |
| Données | Prisma 6 + libSQL : Turso en production, SQLite local en développement |
| Hors ligne | IndexedDB via Dexie + moteur de synchronisation, service worker Serwist |
| Tests | Vitest |
| Hébergement | Vercel (Blob pour les images, QStash + Web Push pour la notification de fin de repos) |

## Prérequis

- **Node.js 22** (testé avec 22.23) et npm
- Aucune base à installer : le développement utilise un fichier SQLite local

## Installation

```bash
npm install          # installe les dépendances
npx prisma generate  # génère le client Prisma dans src/generated/
```

Créer ensuite les fichiers d'environnement (non versionnés).

`.env.development.local` : base locale pour `npm run dev`

```
DATABASE_URL="file:./prisma/dev.db"
DATABASE_AUTH_TOKEN=""
```

`.env` : variables communes

| Variable | Rôle | Obligatoire en local |
|---|---|---|
| `AUTH_SECRET` | Clé de chiffrement des sessions Auth.js (`npx auth secret`) | oui |
| `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | Base Turso (utilisée seulement sans `.env.development.local`) | non |
| `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL` | E-mails de confirmation à l'inscription et de mot de passe oublié. Sur Vercel seulement : en local, les mails sont écrits dans `.dev-mails/` | non |
| `BLOB_READ_WRITE_TOKEN` | Envoi d'images d'exercices (Vercel Blob) | non |
| `CRON_SECRET` | Relance quotidienne qui efface les images des comptes supprimés (Vercel Cron, prod seulement) | non |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Notifications push | non |
| `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Planification de la notification de fin de repos | non |

> [!warning]
> Sans `.env.development.local`, `npm run dev` se connecte à la base **de production** définie dans `.env`.

Enfin, créer la base locale :

```bash
npm run db:dev   # migrations + catalogue d'exercices + comptes de démo
```

Le script refuse toute URL qui n'est pas `file:`. Il réinitialise la base en place, donc il n'est pas nécessaire de redémarrer `npm run dev`. Ne pas le lancer pendant que `npm run dev` tourne sur une requête en cours : SQLite serait verrouillée.

Comptes de démo (mot de passe `password123`) :

- `test@local.dev` : 3 modèles (Push / Pull / Jambes, avec séries dégressives et unilatérales), 15 semaines d'historique (lundi / mercredi / vendredi, dont deux semaines creuses), une séance en cours aujourd'hui et une prévue demain ;
- `vide@local.dev` : compte vide, qui n'a pas encore accepté la politique de confidentialité ;
- `attente@local.dev` : inscription dont l'e-mail n'est pas encore confirmé.

## Lancement

Front et back démarrent ensemble, sur le même port :

```bash
npm run dev      # développement : http://localhost:3000
```

```bash
npm run build    # prisma generate + next build + service worker (public/sw.js)
npm run start    # sert le build : http://localhost:3000
```

Le service worker et les notifications push ne sont actifs qu'avec `build` + `start`, pas avec `npm run dev`.

## Tests et vérifications

```bash
npm test                 # tests unitaires Vitest (src/**/*.test.ts), en fuseau UTC
npx tsc --noEmit         # vérification des types
npm run lint             # ESLint
```

Les tests tournent volontairement en UTC (voir `vitest.config.ts`) : les statistiques comptent les jours en Europe/Paris de façon explicite, un test qui dépendrait du fuseau de la machine échoue donc ici au lieu de passer par chance.

## Routes de l'API

Toutes les routes sont sous `src/app/api`, attendent un utilisateur connecté (sauf inscription et authentification) et répondent en JSON. Un corps invalide renvoie **400**, une ressource absente ou appartenant à un autre utilisateur **404**, un appel non connecté **401**, un conflit (doublon) **409**.

| Méthode | Route | Rôle |
|---|---|---|
| `GET`, `POST` | `/api/auth/[...nextauth]` | Connexion / déconnexion (Auth.js) |
| `POST` | `/api/signup` | Création de compte |
| `PATCH` | `/api/account` | Préférences et profil du compte |
| `GET`, `POST` | `/api/exercises` | Recherche dans le catalogue / création d'un exercice personnalisé |
| `GET` | `/api/exercises/targets` | Muscles ciblés des exercices visibles, pour le filtre du sélecteur |
| `GET`, `PATCH`, `DELETE` | `/api/exercises/[id]` | Détail, modification, suppression d'un exercice personnalisé |
| `POST`, `DELETE` | `/api/exercises/[id]/publish` | Publier / retirer un exercice de la marketplace |
| `GET` | `/api/marketplace` | Liste des exercices partagés |
| `GET` | `/api/marketplace/[id]` | Détail d'un exercice partagé |
| `POST` | `/api/marketplace/[id]/add` | Copier un exercice partagé dans sa bibliothèque |
| `POST` | `/api/marketplace/[id]/report` | Signaler un exercice partagé |
| `POST` | `/api/workouts` | Créer un modèle de séance |
| `GET`, `PATCH`, `DELETE` | `/api/workouts/[id]` | Détail, modification, suppression d'un modèle |
| `POST` | `/api/workouts/[id]/duplicate` | Dupliquer un modèle |
| `POST` | `/api/workouts/[id]/suggest-exercises` | Ajouter plusieurs exercices d'un coup à un modèle |
| `PUT` | `/api/workouts/order` | Réordonner les modèles |
| `POST` | `/api/workout-exercises` | Ajouter un exercice à un modèle |
| `PATCH`, `DELETE` | `/api/workout-exercises/[id]` | Modifier le plan (séries, dégressives…) / retirer l'exercice |
| `POST` | `/api/workout-exercises/[id]/replace` | Remplacer un exercice par un autre |
| `POST` | `/api/set-logs/sync` | Envoyer les séries enregistrées hors ligne |
| `DELETE` | `/api/set-logs/[clientId]` | Supprimer une série enregistrée |
| `POST` | `/api/sync` | Synchronisation hors ligne (envoi des modifications locales, réception des changements) |
| `POST`, `DELETE` | `/api/push/subscription` | Activer / désactiver les notifications push |
| `POST`, `DELETE` | `/api/push/rest` | Planifier / annuler la notification de fin de repos |
| `POST` | `/api/push/fire` | Appelé par QStash pour envoyer la notification (signature vérifiée) |

## Structure du projet

```
prisma/
  schema.prisma        modèle de données (User, Exercise, CustomExercise, Workout,
                       WorkoutExercise, SetLog, Tombstone, PushSubscription…)
  migrations/          migrations SQL versionnées
data/exercises.json    catalogue d'exercices importé par db:dev / db:import
scripts/               base de dev, import du catalogue, migrations Turso, release
src/
  app/                 pages (App Router) : workouts, exercises, stats, marketplace,
                       account, settings, login, signup, offline…
    api/               back : une route.ts par ressource (voir le tableau ci-dessus)
  components/          composants React par domaine (session, workouts, exercises,
                       stats, marketplace…) ; ui/ = composants shadcn
  lib/                 logique partagée front, sans accès à la base (types, séries,
                       dates, minuteur de repos…) et ses tests *.test.ts
    server/            logique serveur : accès Prisma, règles métier des routes,
                       synchronisation, marketplace, push
    offline/           base IndexedDB (Dexie), écritures locales, moteur de synchro
    sync/protocol.ts   format des échanges de synchronisation, commun au front et au back
    stats/             calculs des statistiques
    types.ts           types de données partagés (exercices…)
  generated/           client Prisma généré (ne pas modifier)
  auth.ts, auth.config.ts   configuration Auth.js
  proxy.ts             contrôle d'accès : pages et API réservées aux utilisateurs connectés
  sw.ts                service worker (compilé en public/sw.js)
```

## Mise en production

Le déploiement se fait sur Vercel à partir de la branche `main` (la branche `dev` produit une préview). Les migrations Prisma sont appliquées à la main sur Turso **avant** de pousser le code qui en dépend :

```bash
npx tsx --env-file=<fichier .env de la base cible> scripts/migrate-remote.ts <nom_de_migration>
npm run release -- minor --ci   # version, changelog et tag
```

## Licences

- **Code de l'application** : licence MIT, voir [`LICENSE`](LICENSE).
- **Catalogue d'exercices** (`data/exercises.json`) : issu de [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset), sous licence MIT (texte complet dans [`data/LICENSE`](data/LICENSE)).
- **Images et animations des exercices** : © Gym visual — https://gymvisual.com/, hors licence MIT. Conditions dans [`data/MEDIA_ATTRIBUTION.md`](data/MEDIA_ATTRIBUTION.md).
