# Management dashboard (React)

The page at `/mgmt/`. It's a React app built with Vite, styled after the tuner (`snow-tuner/tuner-new.html`). The older tool pages in `public/mgmt/` (comments, shows, plays…) are plain HTML. The dashboard links to them and leaves them unchanged.

## Develop

```sh
npm install
vercel dev           # API functions + tool pages on localhost:3000
npm run dev:mgmt     # dashboard with hot reload at localhost:5173/mgmt/
```

If `vercel dev` won't start, point the dashboard at a deployment instead. It then uses that deployment's live API and database, so the tool pages save real data there.

```sh
MGMT_API_ORIGIN=https://radioutd2-pied.vercel.app npm run dev:mgmt             # bash
$env:MGMT_API_ORIGIN='https://radioutd2-pied.vercel.app'; npm run dev:mgmt     # PowerShell
```

## Build and deploy

`npm run build` writes `public/mgmt/index.html` and `public/mgmt/assets/`. Both are git-ignored, so edit the source here. Vercel runs the build on every deploy, so you don't need to build before deploying.

## Where things are

- `src/App.jsx`: page layout and the tool cards
- `src/OnAirCard.jsx`: current show and song, fetched once per visit (no polling)
- `src/tools.js`: the list of tool pages
- `src/api.js`: `getJson('get-shows')` and similar calls to `/api`
- `src/styles.css`: colours and components taken from the tuner
