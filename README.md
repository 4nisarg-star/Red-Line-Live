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
| v1.2 | Board layout: skinny line map, pop-up zoom, large side-by-side countdowns, dock mode, one layout for phone, iPad and web | PR #3 |
| v1.3 | iOS look: system font and colours in light and dark, Liquid Glass toolbar, rounded cards, native-style sheets, lists, switch, segmented control and slider. Same layout engine and data code | PR #4 |
| v1.4 | Safety net for the CTA key: a station whitelist, a shared 10 second cache, a daily call budget with equal per-station shares, a per-IP rate limit, polite polling, and a usage page with alerts. See [Protecting the CTA key](#protecting-the-cta-key) | commits `211e8a2` and `0a4ac43` |

The rebuild fixed the main weaknesses of v0: the key no longer lives in the browser, the CTA's timezone-less timestamps are converted correctly, and the data layer is tested.

### What v1.4 added, in detail

The key already lived only in the Netlify function. v1.4 limits how often anyone can make that function call CTA, and adds a way to see it happen.

- **Whitelist.** Arrivals accept only the 33 real station ids and no other query parameter, and positions accept none. Anything else is a 400 before CTA is called. `Netlify-Vary: query=mapid` stops junk URL parameters from skipping the cache.
- **Shared cache.** Arrivals and positions are cached at the Netlify edge for 10 seconds, so any number of viewers of a station share one CTA call.
- **Daily budget.** Calls that reach CTA are counted in Netlify Blobs (`CTA_DAILY_BUDGET`, default 40,000). At 80% the cache lifetime stretches four times. At 100% the function answers 503 with `Retry-After` until the next day in Chicago. If the counter is down, calls go through so the app stays up.
- **Equal shares and a station cap.** The budget is split in advance: every station is guaranteed the same number of calls (363 of the default), positions are guaranteed 8,000, and the rest is a shared pool. No station may use more than 4,320 calls a day (`CTA_STATION_CAP`). No station is favoured, Berwyn included.
- **Rate limit.** Netlify allows 120 requests a minute per IP on the API paths. A normal client uses about 12.
- **Polite clients.** The live screen polls every 10 seconds. Dock mode polls arrivals every 30 seconds and skips the train feed it never draws. Polls are jittered, back off after failures up to five minutes, honour `Retry-After`, and pause while the tab is hidden.
- **Usage page and alerts.** With `USAGE_TOKEN` set, `/usage.html` and `GET /api/usage` show today's calls against the budget, calls by hour and station, refused calls, and the last 14 days. `ALERT_WEBHOOK_URL` (ntfy, Discord or Slack) gets one note each at 50, 80 and 100% of the budget, and one when the shared pool runs out.

What it does not do: tell people apart, since there is no sign-in, or stop someone who requests every station from spending the shared pool. [How the shares work](#how-the-shares-work) has the full list.

## Features

- Arrivals for any of the 33 Red Line stations, split by direction, with a live countdown and Approaching, Delayed and Scheduled flags
- Skinny map of the whole line on the left (or along the bottom on tall screens), drawn in the real shape of the track from station coordinates. A faint grey map of Chicago (lake, river, expressways and streets) sits under the track. Every running train is a small glowing red dot with a slowly breathing halo and a hairline tail that runs back along the track in its own lane, like a flight tracker. Each direction has its own lane, so the two never sit on top of each other, and dots that crowd each other are eased apart. Delayed trains are amber. The station you are tracking is a thin, dim red outline around the track with a slow radar ring spreading out from it now and then, the same ring Dock mode uses
- Station names stay hidden on the map until you start browsing. Tap or scroll the map and a zoomed list pops up. Scrolling it moves the lit stretch of the map and reveals the names nearby, tapping a station commits it, and after about 2.5 seconds idle it folds back to the map and the numbers
- Large side-by-side countdowns for north and south that grow to fill all the space left by the station name and menu, with the two following trains in small type underneath, and the time of the last update. The size animates smoothly when the number of digits changes
- Dock mode: a dim, always-on style screen. A quiet close-up of the track around your station shows the next two trains each way drifting in as the same dots over a close-up of the city, with a slow pulse ring at the station, like watching trains from a plane. Markers are placed from the arrival times, so each one reaches the station as its number reaches zero. It keeps the screen awake and drifts slowly to avoid burn-in
- Works on phone, web and iPad. Landscape uses the side-by-side layout, portrait stacks the numbers and runs the map along the bottom
- Looks native on iOS: the system font (SF Pro on Apple devices), system colours that follow light and dark mode (or stay light or dark with the Appearance setting: Auto, Light, Dark), Liquid Glass toolbar buttons, rounded cards and inset grouped settings. Dock mode stays black in both
- Tap the station name to search and pick another station. Favorites are remembered between visits
- Installable on iOS and Android, with adjustable text size, a keep-awake setting, and brightness and white warmth sliders that dim the whole screen and shift it toward amber for night use
- Demo mode with a simulated Red Line, so the app works offline and anyone can try it without an API key
- Polls only while the tab is visible, keeps the last good data on screen if the network drops

## Architecture

```
Browser (React PWA)  ->  /api/arrivals, /api/positions  ->  Netlify Function  ->  CTA Train Tracker API
```

- `netlify/functions/cta.mts` is a small proxy. The CTA API is http-only with no CORS headers, so a page cannot call it directly. The proxy fixes that, keeps the API key in an environment variable instead of the client bundle, validates input, and sets edge cache headers so many users share one upstream call. See [Protecting the CTA key](#protecting-the-cta-key) for how its usage is capped.
- `netlify/lib/budget.mts` counts the calls that really reach CTA, by day, hour and station, in Netlify Blobs, and shares part of the day's budget out in advance: the same guaranteed calls for every station, and some for the train positions. `netlify/lib/alert.mts` sends the budget alerts, and `public/usage.html` is the owner's page for reading the counts.
- `src/lib/theme.ts` and a small script in `index.html` choose light or dark from the Appearance setting and the device, and mark the page `data-theme` before it first paints, so a forced theme never flashes the other one. The colour tokens in `src/styles/ios/tokens.css` key off that mark. Dock mode stays dark either way.
- `src/lib/api.ts` normalizes the CTA payloads (including quirks like a single result arriving as an object instead of an array).
- `src/lib/time.ts` converts CTA timestamps, which are Chicago local time with no zone, into real epochs, so countdowns are right on a device in any time zone.
- `src/lib/line.ts` maps train latitudes onto the station index and works out the lit stretch of the map, label spacing and the next arrivals per direction. It is pure and tested.
- `src/lib/shape.ts` turns station coordinates into the track drawing: the whole line fitted into a box (the sideways bend is stretched up to 1.7x so it shows), or a true-scale window around one station for dock mode. It also answers where a point on the track is and which station a tap is nearest.
- `src/lib/glide.ts` turns the 12-second position polls into a continuous line through time (dead reckoning): each run keeps a smoothed speed, starts at the line's typical speed until its own is known, carries on at it between polls, never runs past the next station or backward, and is placed at once only when a train really teleports (a direction change or a gap of several stations).
- `src/hooks/useFleet.ts` is the one place trains are tracked. It keeps a source value and a [Motion](https://motion.dev) spring per run, set every frame without re-rendering React, and the skinny map and the zoomed list both draw from it, so a train is in the same place in each. (Dock mode has no position feed, so it works from arrival times instead.) A new poll only moves the source, and the spring absorbs the difference, so a train never hops. With reduced motion on, the spring is skipped.
- `src/lib/place.ts` puts a train on the track at a fractional station index, pushed into its direction's lane square to the track and turned to follow it. `src/lib/spread.ts` eases apart markers that would overlap in the same lane, for the skinny map only, so the true position stays true elsewhere.
- `src/lib/dock.ts` places the dock's markers from arrival times (about 0.7 km a minute), fading them in at the edge of the window and out just after they pass the station. They are a function of the clock, asked again every frame, with a spring on top.
- `src/lib/trail.ts` draws a train's tail as a path back along the track, measured in pixels along the track so it keeps its length where stations are close together, and bent round the track's turns. `src/components/Comet.tsx` is the marker itself; its looks are all in `.comet` in `board.css`.
- `src/lib/chicago.ts` decodes the backdrop data and turns it into SVG paths through a shape's `project`, the same projection the track uses, so the city lines up with the rails. `src/components/Backdrop.tsx` draws it.
- `src/lib/mock.ts` is a deterministic simulation where arrival predictions and train positions always agree.
- `src/hooks/usePolling.ts` handles polling, abort on change, tab visibility, stale data, and backing off when requests fail. `src/lib/backoff.ts` holds the timing.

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

## Protecting the CTA key

CTA caps calls per key per day. Its pages say 100,000 in one place and 50,000 in another, so check your key's limit with CTA. The key never reaches the browser, and these layers keep the number of calls small however many people open the app or leave Dock mode on:

| Layer | What it does |
| --- | --- |
| Whitelist | Arrivals accept only the 33 real station ids, and no other query parameter is accepted, so the set of distinct upstream requests is small and fixed |
| Shared cache | A response is cached at the Netlify edge for 10 seconds, so any number of viewers of a station share one CTA call. `Netlify-Vary: query=mapid` keeps extra URL parameters from skipping the cache |
| Daily budget | Each cache miss is counted. At 80% of `CTA_DAILY_BUDGET` the cache lifetime is stretched four times, and at 100% the function stops calling CTA and answers 503 with a `Retry-After` until the next day in Chicago |
| Equal shares | The budget is shared out in advance. Every station is guaranteed the same number of calls a day (363 of the default 40,000, about an hour of the live screen), the train positions are guaranteed 8,000, and the remaining 20,000 or so are a pool, first come first served. A few busy stations can't leave the rest with nothing, and no station is favoured. See [How the shares work](#how-the-shares-work) |
| Station cap | No single station may use more than 4,320 calls a day, which is twelve hours of the live screen. A station over its cap answers 503 until the next day while the others carry on |
| Rate limit | Netlify limits each IP to 120 requests a minute on the API paths (`config.rateLimit` in `cta.mts`). A normal client uses about 12 |
| Polite clients | The live screen polls every 10 seconds. Dock mode skips the train feed, which it never draws, and polls arrivals every 30 seconds. Every poll is jittered, doubles its wait after a failure up to five minutes, honours `Retry-After`, and pauses while the tab is hidden |

Settings, all optional, under Site configuration, Environment variables. Redeploy after changing them:

| Variable | Default | What it does |
| --- | --- | --- |
| `CTA_DAILY_BUDGET` | `40000` | Calls a day before live data pauses. The default is 80% of the lower of CTA's two published limits. Raise it once you know your key's limit, and leave room for anything else that uses the same key |
| `CTA_STATION_CAP` | `4320` | Most calls any one station may use in a day. The same for every station |
| `USAGE_TOKEN` | unset | Turns on the usage page and `GET /api/usage`. Use a long random string, for example the output of `openssl rand -hex 24` |
| `ALERT_WEBHOOK_URL` | unset | Where to send a note when the day's calls pass 50%, 80% and 100% of the budget, and when the shared pool runs out. Marking it as a secret value in Netlify is a good idea, since the address is the password |

### Watching usage

Everything here counts calls that reached CTA, not page views, because a cached copy never runs the function.

- **Usage page.** With `USAGE_TOKEN` set, open `/usage.html` on the site and paste the token. It shows today's total against the budget, calls by hour (Chicago time), the busiest stations, and the last 14 days, including how many calls were refused after a budget ran out. A line under the total shows the guaranteed shares, how much of the shared pool is left, and turns amber once the pool has run out. The token is sent in a header to this site only and kept just for the tab's session. Tap Forget token to clear it.
- **Command line.** `curl -H "Authorization: Bearer $USAGE_TOKEN" "https://red-line-live.netlify.app/api/usage?days=30"` returns the same data as JSON. `days` goes from 1 to 60.
- **Alerts.** Each level (50, 80 and 100%) sends one note per day, from the single call that crosses it. A fourth note, "shared pool spent", goes out once a day when a station is first turned away because the pool has run out. The address can be [ntfy](https://ntfy.sh) (`https://ntfy.sh/your-long-random-topic`, where anyone who knows the topic name can read it, so make it long and random), a Discord channel webhook or a Slack incoming webhook. Anything else gets a plain text body.

### How the shares work

Station ids are public, so anyone can request all 33 stations plus the positions every 10 seconds with a handful of requests, far under the rate limit. The cache holds that to about 200 CTA calls a minute, which is enough to spend a 40,000 budget in a few hours. The shares limit how much damage a few stations can do.

With the default budget every station gets the same 363 calls a day, the positions feed gets 8,000, and the other 20,021 or so are a shared pool. A guaranteed call is stopped only by the whole budget. Once a station has used its own 363, its calls come out of the pool, and the pool is whatever is left after every guaranteed call that hasn't been used yet is kept free.

- **Does:** stop a few busy stations from using up the guaranteed calls of the rest. A station's first 363 calls of the day (about an hour of the live screen, or three hours of Dock mode) and the positions' first 8,000 are served whoever else is using the app, until the whole budget is spent.
- **Does:** treat all 33 stations the same. Berwyn is only the default, not a favourite. The tests run the same day on different stations and check they get identical results.
- **Does:** keep the shares inside the budget, not on top of it. They only decide who gets stopped first.
- **Doesn't:** stop someone who requests every station. They can still spend the pool in a few hours, and after that each station is served only up to its own share until midnight in Chicago. That day you get the "shared pool spent" note.
- **Doesn't:** tell users apart. There is no sign-in, so it limits stations, and the per-IP rate limit is the only thing that limits a person.
- **Doesn't:** work if Netlify Blobs is down. The counter then lets calls through unchecked (so the app stays up) and only the cache and the whitelist limit them.

The counter sees only calls that go through this function. Anything else using the same key counts against CTA's limit but not against this budget.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server, demo data |
| `npm run dev:netlify` | Dev server plus the API function, live data |
| `npm run build` | Typecheck and production build |
| `npm test` | Unit tests (time parsing, API normalization, proxy function, call budget, backoff) |
| `npm run icons` | Regenerate PWA icons from `scripts/make-icons.mjs` |

## Roadmap

- Other L lines and the Red Line Loop segment
- Nearest station using geolocation
- Service alerts and a leave-now notification
- Bus tracking for the Red Line connections

## Map backdrop data

The faint city under the trains is drawn from two datasets, both from the City of Chicago:

- Roads come from `scripts/build-roads.py`, which reads the street centerlines (MIT, `Chicago/osd-street-center-line`) and keeps expressways (`c1`), arterials (`c2`), collector streets (`c3`) and rivers (`riv`), simplified and delta-encoded into `src/data/roads.json` (about 30 KB). The skinny map draws expressways, arterials and the river. Dock mode draws all four tiers.
- The lake comes from `scripts/build-lake.py`, which unions the 77 community areas (`data/chicago-community-areas.geojson`, a copy of the city's open data, in `RandomFractals/ChicagoCrimes`), keeps the eastern edge, simplifies it and delta-encodes it into `src/data/lake.json` (about 4 KB). The city limits stop at the lake, so the script extends the shoreline a few kilometres past the north and south ends of the city by hand-placed points. That stretch is approximate, and it lies well away from the Red Line.

Colours are the `--bd-*` tokens in `src/styles/ios/tokens.css`, tuned separately for light, dark and Dock mode. `scripts/build-network.py` (the rest of the L, from CTA station entrances published CC0 by Chicago Cityscape) and `src/data/network.ts` are not used by the screen right now. The data and scripts are kept in case those lines return.

## Design system

The interface is drawn to look native on iOS 26 and later. It is CSS standing in for SwiftUI, so it follows the platform's names and rules where it can. The styles are `src/styles/ios/tokens.css` (colours and shapes), `src/styles/index.css` (controls) and `src/styles/board.css` (the board).

- **Colour tokens are named after UIKit.** `--label`, `--label-2`, `--fill-3`, `--card` (secondarySystemGroupedBackground), `--sep` and so on, each with a light and a dark value, switched by `prefers-color-scheme`. Use the token, never a hex copied from a screenshot. `--link` (007AFF) and `--blue` (systemBlue, 0088FF) are different colours on the device and are kept apart here. The separator values are iOS 27's.
- **One app tint, systemRed**, the Red Line's own colour. It marks the selected station, the lit stretch of track, trains and the arrows. Orange is for delays only, green for a live feed, yellow for favorites.
- **System font.** `-apple-system` resolves to SF Pro on iPhone and iPad and to the platform's own UI font elsewhere. No web fonts are shipped. Text sizes are rem-based, so the S, M, L setting scales them.
- **Liquid Glass is approximated** with a translucent fill, a backdrop blur and a bright top edge (`.tb-group`, `.tb-pill`, `.glass-round`). Only things that float use it: the toolbar, the Dock and Exit buttons, the sheet close button.
- **Native shapes.** Cards are 28px, grouped lists 24px, sheets 38px. Sheets have a grabber and a centred title. Settings are inset grouped lists with a 51 by 31 switch, a capsule segmented control and a thin slider with a round white thumb.
- **Dock mode is always dark**, whatever the system is set to, so a docked screen can go properly black (`.dock` re-applies the dark tokens).
- **Motion** uses the sheet curve `cubic-bezier(.32,.72,0,1)` and a springy one for controls. Controls dim and shrink slightly while pressed. `prefers-reduced-motion` turns animation off.

What a web page cannot do: it cannot use SF Symbols (the icons here are drawn to match their weight), real UIKit materials, or the system keyboard and haptics. This is a look, not a native app.

## License

MIT, see [LICENSE](LICENSE). Not affiliated with or endorsed by the Chicago Transit Authority.
