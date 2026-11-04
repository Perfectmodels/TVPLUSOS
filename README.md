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

## Configuration Supabase

- Configure `.env.local` à partir de `.env.example`. `SUPABASE_SERVICE_ROLE_KEY` est une clé
  secrète réservée aux routes serveur ; ne la préfixez jamais par `NEXT_PUBLIC_`.
- Pour une nouvelle base, exécutez `supabase/setup.sql` dans l’éditeur SQL Supabase. Ce script
  crée les profils, les espaces métier, les conducteurs, le parcours invité et le journal d’activité.
- Pour une base déjà initialisée, appliquez les migrations dans l’ordre, notamment
  `0003_server_managed_profiles.sql`, `0004_role_workspaces.sql` puis
  `0005_production_workflows.sql`.
- Depuis `/admin`, attribuez un niveau d’accès et un métier à chaque compte actif non administrateur.
  Les comptes en attente peuvent rester sans métier jusqu’à leur validation.
- Renseignez `GUEST_QR_SECRET` avec une valeur aléatoire secrète de 32 caractères minimum.
  Les QR invités sont signés côté serveur, expirent après 24 h et sont invalidés à chaque régénération.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
