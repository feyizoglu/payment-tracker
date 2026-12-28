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

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Mobile API environment variables

The mobile app (Android, Expo) talks to the same Next.js API. These server-side env
vars support it:

- `GOOGLE_MOBILE_CLIENT_IDS` — comma-separated Google OAuth client IDs accepted by
  `POST /api/auth/mobile` in addition to `AUTH_GOOGLE_ID`. Add the Android OAuth client
  ID here once the mobile app's OAuth client is created. Optional until the mobile app
  ships; the endpoint falls back to just `AUTH_GOOGLE_ID`.

The app JWT issued to mobile clients is signed with the existing `AUTH_SECRET` (must be
at least 32 characters). Expo push notifications require no server credentials — they go
through Expo's public push service.

### One-time Supabase setup for mobile

Run the `devices` table DDL at the end of `supabase-schema.sql` in the Supabase SQL editor
before the mobile app registers push tokens.

## Encrypted data

Names, amounts and banks are encrypted before they reach the database (`src/lib/sealed.ts`).

- `DATA_ENCRYPTION_KEY`: 32 bytes in base64, from `openssl rand -base64 32`. Every environment that uses the same
  database needs the same key. **Without it the data is lost**, so keep a copy outside Vercel.
- A new secret field goes in `SEALED` and gets an `_enc` column in `supabase-schema.sql`. Write it through `seal`,
  read it through `open`.
- `scripts/encrypt-data.ts` encrypts rows from before encryption; its header has the steps.
