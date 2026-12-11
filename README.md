# Pinpoint Roam

A street-view geolocation guessing game built with Vue 3, Vite and Pinia on the Google Maps JavaScript API. You are dropped at a random Google Street View location, you look around, and you pin your guess on a map. Each round's score is how many kilometres your guess was from the real spot, rounds add up, and the lowest total wins. A summary map shows every guess at the end.

## Quick start

```bash
npm install
cp .env.example .env.local   # then paste your Google Maps key into .env.local
npm run dev                  # opens http://localhost:5173
```

`.env.local` is ignored by git, so your key stays on your machine. Only `.env.example` (blank) is committed.

## How it works

| Piece | File | Role |
|---|---|---|
| Game store | `src/stores/game.js` | Holds the phase (menu, playing, result, summary), settings, rounds, scores and best score per region, and prefetches the next location while you read results. |
| Location finder | `src/lib/randomPanorama.js`, `src/lib/regions.js` | Samples a random point inside weighted regions with good coverage, then asks `StreetViewService` for the nearest official Google outdoor panorama within 50 km, retrying up to 25 times. |
| Script loader | `src/lib/googleMaps.js` | Loads the Maps JavaScript API once with `loading=async`, then pulls libraries with `importLibrary`. |
| Map helpers | `src/lib/mapHelpers.js` | Creates maps, coloured advanced markers and the dashed geodesic guess line. |
| Scoring | `src/lib/geo.js` | Haversine distance in km is the score; a timed-out round adds a 20,000 km penalty. |
| Screens | `src/components/*.vue` | `StartScreen`, `PlayScreen` (Street View, HUD, timer, guess map), `RoundResult` and `GameSummary`. |

Street View is shown with road labels and the address box turned off so the answer isn't given away.

## Google Cloud setup

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and attach a billing account (Google requires one even for free-tier usage).
2. Enable **Maps JavaScript API** under APIs & Services, then create an API key under Credentials.
3. Restrict the key so it is useless to anyone who copies it:
   - Under **Application restrictions**, choose **Websites** and add `http://localhost:5173/*` plus the address you deploy to, if any.
   - Under **API restrictions**, allow only **Maps JavaScript API**.
4. Cap daily usage under APIs & Services, Maps JavaScript API, **Quotas**: set the per-day map-load and Street View quotas to something like 300, which is far above family use and well under the free monthly allowance.
5. Add a budget alert under Billing, **Budgets & alerts**: create a $1 budget with email alerts at 50%, 90% and 100%, so you hear about any charge right away.
6. For production styling you can create your own Map ID under Map Management and set `VITE_GOOGLE_MAP_ID`. The default `DEMO_MAP_ID` is fine for personal use.

## Expected cost

Prices from the [Google Maps Platform pricing page](https://developers.google.com/maps/billing/pricing) as of December 2026:

| SKU | Free per month | Price after that | Used per 5-round game |
|---|---|---|---|
| Dynamic Street View | 5,000 loads | $14 per 1,000 | about 5 |
| Dynamic Maps | 10,000 loads | $7 per 1,000 | about 11 (5 guess maps, 5 result maps, 1 summary) |
| Street View Metadata | Unlimited | Free | location lookups |

Street View is the limit, at roughly 1,000 five-round games a month, or about 33 games a day, before anything is billed. Family play should cost $0, and the daily quota cap above makes an accidental bill impossible.

## Scripts

- `npm run dev` starts the dev server with hot reload.
- `npm run build` creates a production build in `dist/`.
- `npm run preview` serves the production build locally.
