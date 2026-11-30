This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Base de dev locale

`npm run dev` utilise une base SQLite locale (`prisma/dev.db`) dès que `.env.development.local` contient :

```
DATABASE_URL="file:./prisma/dev.db"
DATABASE_AUTH_TOKEN=""
```

Sans ce fichier, `npm run dev` pointe sur Turso via `.env`. `next build` / `next start` et Vercel n'en tiennent jamais compte.

```bash
npm run db:dev   # recrée la base : migrations + exercices + comptes de démo
```

Le script refuse toute URL qui n'est pas `file:`. Il réinitialise la base en place, donc pas besoin de redémarrer `npm run dev`. Comptes créés (mot de passe `password123`) :

- `test@local.dev` : 3 gabarits (Push / Pull / Jambes, dont des séries dégressives « dernière série » et « toutes »), 15 semaines d'historique calées sur le calendrier (lundi / mercredi / vendredi), dont deux semaines creuses (la toute première et une récente), de sorte que les périodes « 30j » et « 3 mois » commencent dans une semaine complète (objectif atteint), une séance en cours aujourd'hui, une prévue demain, des exercices au poids du corps avec et sans charge, des séries unilatérales symétriques (élévations latérales) et asymétriques + dégressives (curls), donc des séances mixtes ;
- `vide@local.dev` : compte vide, sans acceptation de la politique de confidentialité (comme les comptes anciens).

Pour une nouvelle migration : l'ajouter dans `prisma/migrations/`, lancer `npm run db:dev`, tester, puis seulement l'appliquer sur Turso. Pour un nouveau cas de test, compléter `scripts/dev-db.ts`.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
