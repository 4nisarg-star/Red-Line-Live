# Red Line Live

[![Netlify Status](https://api.netlify.com/api/v1/badges/8e2e2a2b-fde2-4583-808a-8bfad8a3ac5d/deploy-status)](https://app.netlify.com/projects/red-line-live/deploys)

**Live demo:** https://red-line-live.netlify.app (runs on real CTA data; Settings has a demo mode with a simulated line)

Live Chicago Red Line arrivals and a real-time train map, built as an installable PWA. It started as a single-file Berwyn station tracker and grew into a full app: any station, favorites, a live line map, and a server-side API proxy.

Unofficial. Train data comes from the CTA Train Tracker API. Not affiliated with or endorsed by the Chicago Transit Authority.

## How it grew

| Version | What it was | Where |
| --- | --- | --- |
| v0 | Single-file kiosk display for one station (Berwyn), user pastes an API key | [`archive/original-berwyn-tracker`](archive/original-berwyn-tracker) |
| v1.0 | Full app: any station, favorites, live map, server-side key, tests, liquid glass interface | commit `254a3b8` |
| v1.1 | Hairline redesign: new interface on the Hairline UI kit, map labels restyled, liquid-glass dependency removed | PR #1 |
| v1.2 | Board layout: skinny line map, pop-up zoom, large side-by-side countdowns, dock mode, one layout for phone, iPad and web | this branch |

The rebuild fixed the main weaknesses of v0: the key no longer lives in the browser, the CTA's timezone-less timestamps are converted correctly, and the data layer is tested.

## Features

- Arrivals for any of the 33 Red Line stations, split by direction, with a live countdown and Approaching, Delayed and Scheduled flags
- Skinny map of the whole line on the left (or along the bottom on tall screens), with every running train placed from live positions. Delayed trains are amber
- Tap or scroll the map and a zoomed list pops up. Scrolling it moves the lit stretch of the map, tapping a station commits it, and after about 2.5 seconds idle it folds back to the map and the numbers
- Large side-by-side countdowns for north and south, with the two following trains in small type underneath, and the time of the last update
- Dock mode: a dim, always-on style screen with only the moving train lights, the numbers, direction and station. It keeps the screen awake and drifts slowly to avoid burn-in
- Works on phone, web and iPad. Landscape uses the side-by-side layout, portrait stacks the numbers and runs the map along the bottom
- Hairline interface: 1px lines, mono caps labels, one red accent and sharp corners
- Station search and favorites, remembered between visits
- Installable on iOS and Android, with adjustable text size and a keep-awake setting
- Demo mode with a simulated Red Line, so the app works offline and anyone can try it without an API key
- Polls only while the tab is visible, keeps the last good data on screen if the network drops

## Architecture

```
Browser (React PWA)  ->  /api/arrivals, /api/positions  ->  Netlify Function  ->  CTA Train Tracker API
```

- `netlify/functions/cta.mts` is a small proxy. The CTA API is http-only with no CORS headers, so a page cannot call it directly. The proxy fixes that, keeps the API key in an environment variable instead of the client bundle, validates input, and sets edge cache headers so many users share one upstream call.
- `src/lib/api.ts` normalizes the CTA payloads (including quirks like a single result arriving as an object instead of an array).
- `src/lib/time.ts` converts CTA timestamps, which are Chicago local time with no zone, into real epochs, so countdowns are right on a device in any time zone.
- `src/lib/line.ts` maps train latitudes onto the station index, works out the lit range of the map, the next arrivals per direction and the dock lane positions. It is pure and tested.
- `src/lib/mock.ts` is a deterministic simulation where arrival predictions and train positions always agree.
- `src/hooks/usePolling.ts` handles polling, abort on change, tab visibility and stale data.

## Run locally

```bash
npm install
npm run dev            # demo mode, no key needed
```

For live data locally, install the Netlify CLI, copy `.env.example` to `.env`, add your key, then:

```bash
npm run dev:netlify
```

Turn off Demo data in Settings to see live trains.

## Deploy

1. Push to GitHub and import the repo in Netlify (build settings are read from `netlify.toml`).
2. Add `CTA_API_KEY` under Site configuration, Environment variables.
3. Deploy.

Get a free key at https://www.transitchicago.com/developers/traintrackerapply/

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server, demo data |
| `npm run dev:netlify` | Dev server plus the API function, live data |
| `npm run build` | Typecheck and production build |
| `npm test` | Unit tests (time parsing, API normalization, proxy function) |
| `npm run icons` | Regenerate PWA icons from `scripts/make-icons.mjs` |

## Roadmap

- Other L lines and the Red Line Loop segment
- Nearest station using geolocation
- Service alerts and a leave-now notification
- Bus tracking for the Red Line connections

## Map backdrop data

The dim lines behind the Red Line are the rest of the L, generated by `scripts/build-network.py` from CTA station entrances published CC0 by Chicago Cityscape (`ChicagoCityscape/tod-data`). Stations on each line are joined by a minimum spanning tree, so the backdrop is an approximation of the track, not surveyed geometry. Swap in the City of Chicago "CTA - 'L' (Rail) Lines" dataset later for true shapes.

Roads come from `scripts/build-roads.py`, which reads the City of Chicago street centerlines (MIT, `Chicago/osd-street-center-line`) and keeps expressways, arterials, collector streets and rivers, simplified and delta-encoded into `src/data/roads.json` (about 30 KB). Picking a station flies the camera to its neighborhood; the corner button switches between that and the whole city. Glows, dots, labels and trains are sized in screen pixels so they stay small at every zoom.

## Design system

The interface follows the Hairline UI kit, vendored as `src/styles/hairline/` (tokens, themes and the kit's README with its rules). The kit is CSS rather than a component library, so the React pieces in `src/components/ui/` (sheet, switch, segmented control, roll text) are small implementations of its rules.

- Everything is a 1px line. Cards, rules, underlines and the segmented control are borders, not fills or shadows.
- One accent, CTA red, used for the live dot, the selected station, focus rings, active underlines and switches. The map's red line and LEDs are the same red.
- Amber is the one exception, kept only for delays, because a delay has to read differently from "live".
- Space Grotesk for display, Inter for reading, JetBrains Mono for caps labels. All three are self-hosted latin subsets so the PWA works offline.
- One easing family and three durations from the kit tokens. Motion plays once: the intro rise and the station-name roll never replay on hover. `prefers-reduced-motion` turns both off.
- Hover effects only run under `@media (hover: hover)`, so a tap on a phone never leaves a button stuck in its hover state.

The kit's scroll features (Lenis smooth scroll, scroll reveal, timeline spine) are not used, since the app is a single fixed screen.

## License

MIT, see [LICENSE](LICENSE). Not affiliated with or endorsed by the Chicago Transit Authority.
