# herbertkokholm.github.io

Personal academic one-pager. Static, JSON-driven, no build step, no framework.
`index.html` holds structure and renderers only; content lives in `data/`, styling and
the renderer app live in `assets/`.

## Structure

```
.
├── index.html            # skeleton + renderers. No content strings, no styling.
├── .nojekyll             # tells GitHub Pages to serve files as-is
├── CNAME                 # custom domain: herbertkokholm.dk
├── discord/index.html    # meta-refresh redirect: /discord → Discord invite
├── status/index.html     # system status page (see "System status")
├── worker/               # status worker (Cloudflare): checks the services, serves status.json
├── data/
│   ├── site.json         # hand-written. Never touched by tooling.
│   ├── publications.json # generated from Zotero. Never edited by hand.
│   ├── projects.json     # hand-written.
│   ├── funding.json      # generated from ORCID. Never edited by hand.
│   ├── books.json        # hand-written.
│   └── status.json       # hand-written. Services on the status page and the URLs they're checked on.
└── assets/
    ├── css/style.css      # all styling.
    ├── js/app.js          # the renderer app.
    ├── js/status.js       # the status page.
    ├── js/status-dot.js   # the status dot before Status in the footer, on every page.
    └── images/            # portrait.png, book covers and og.png (1200×630)
```

## Features

- Bilingual content (English/Danish), switched via `data/site.json` → `meta.languages`
  or a `?lang=` query parameter.
- Light/dark theme, toggled by the reader and persisted in `localStorage`.
- Publication filtering, search and pagination, plus two Chart.js charts (by year, by
  track).
- A live GitHub public-repo counter, fetched from the GitHub API at load time.

## External dependencies

Two resources are pulled from CDNs at runtime: Google Fonts (typefaces) and
[Chart.js](https://www.chartjs.org/) (publication charts). Everything else is
self-hosted; there is still no build step — both are plain `<link>`/`<script>` tags.

## Editing content

Everything a reader sees comes from `data/site.json`, plus four sibling files it points
to via a `source` field: `projects`, `funding`, `books` and `publications`. To add a
section, add it to `sections` and add a matching renderer in `assets/js/app.js`. To
remove one, delete it from `sections`; the data can stay in the file untouched.

Strings are either `"text"` or `{ "en": "...", "da": "..." }`. Both are valid anywhere.

Publications are CSL JSON plus two fields, `tracks` and `featured`. Regenerate the file
rather than editing it. Funding is pulled from ORCID's public API (`/fundings`,
`/funding/{put-code}`) plus a hand-added `tracks` field; regenerate rather than editing
it too. Projects and books are hand-written, edited directly in their own files. Charts,
counters and funding status (active/upcoming/completed) are derived at runtime, so there
is no statistics file to keep in sync.

The site currently has no separate data contract; `index.html` is the renderer and
`data/site.json` is the content source of truth.

## System status

`/status/` shows whether Moorsign, Cite Caddy and this site are up, with 90 days of history and the
incidents of the last 14 days (KV keeps 90 days; `INCIDENTS_SHOWN_DAYS` in the worker sets what is shown). It is modelled on the status page at nordicemergency.dk/status/ and uses the same worker logic.
The services, their names and the URLs they are checked on are in `data/status.json`.

The checks run in a Cloudflare Worker, `worker/` (`hk-status`, on the same Cloudflare account as
moorsign.com and nordicemergency.dk), on a cron trigger every 5 minutes. A probe passes on a 2xx answer
within 10 s, and a failed probe is retried once. A service is ok when all its probes pass, down when
none does, and degraded otherwise or when slower than 5 s. A worse state is shown only when two checks in
a row agree; a recovery shows at once. The result is kept in the Worker's KV namespace and served at
`https://status-api.herbertkokholm.dk/status.json`. KV is written only when something changes and once an
hour as a heartbeat, not on every check: the free plan allows 1,000 writes a day for the whole account. herbertkokholm.dk's DNS is at one.com, not
Cloudflare: `status-api` is a CNAME there to `status-origin.moorsign.com` (a proxied `AAAA 100::` record),
and a custom hostname (Cloudflare for SaaS, HTTP validation) on the moorsign.com zone, with the Worker
route `status-api.herbertkokholm.dk/*` on that zone set in the dashboard. The route isn't in
`wrangler.jsonc`, since the API token has no rights on moorsign.com's routes. workers.dev is off. `assets/js/status.js` fetches the
data and refreshes every minute. If the data is more than 30 minutes old, the page says so instead
of showing green.

The Worker imports `data/status.json`, so a change to the services needs a deploy as well as a push:

```bash
cd worker
CLOUDFLARE_API_TOKEN=$(cat ~/.config/cloudflare-token) npx wrangler deploy
```

Logs: `npx wrangler tail` from `worker/`, or Workers & Pages → hk-status → Logs in the Cloudflare dashboard.

## Running locally

`fetch` is blocked on `file://`, so serve over HTTP:

```bash
python3 -m http.server 8080
# http://localhost:8080
```

## Deploying

Push to `main`. Pages is configured to serve the repository root of that branch.
Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`.

## Licence

Code in `index.html`, `assets/css/` and `assets/js/` is MIT, see [LICENSE](LICENSE).
Text, images and publication metadata in `data/` and `assets/images/` are not covered by
that licence and remain all rights reserved.
