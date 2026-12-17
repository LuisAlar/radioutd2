# Management dashboard (React)

The page at `/mgmt/`. It's a React app built with Vite, styled after the tuner (`snow-tuner/tuner-new.html`). The older tool pages in `public/mgmt/` (comments, shows, plays…) are plain HTML. The dashboard links to them and leaves them unchanged.

## Develop

Run one command—no Vercel CLI or Vercel login required:

```sh
npm install
npm run dev          # dashboard + local /api routes + legacy pages on localhost:5173/mgmt/
```

This runs the local `api/*.js` handlers directly inside Vite using your `.env` file (`MONGODB_URI`). If you prefer pointing at a live Vercel deployment instead of running local API routes, set `MGMT_API_ORIGIN`:

```sh
MGMT_API_ORIGIN=https://radioutd2-pied.vercel.app npm run dev             # bash
$env:MGMT_API_ORIGIN='https://radioutd2-pied.vercel.app'; npm run dev     # PowerShell
```

## Build and deploy

`npm run build` writes `public/mgmt/index.html` and `public/mgmt/assets/`. Both are git-ignored, so edit the source here. Vercel runs the build on every deploy, so you don't need to build before deploying.

## Where things are

- `src/App.jsx`: page layout and the tool cards
- `src/OnAirCard.jsx`: current show and song, fetched once per visit (no polling)
- `src/tools.js`: the list of tool pages
- `src/api.js`: `getJson('get-shows')` and similar calls to `/api`
- `src/styles.css`: colours and components taken from the tuner
