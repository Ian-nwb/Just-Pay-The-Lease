# JPTL feed ranker

A small Python (FastAPI) service that orders the Market **For you** feed differently for each person. Only the JPTL API calls it. If it's down or asleep, the API serves a trending order instead, so the feed always loads.

## How a feed is ranked

The API sends the viewer's **interest profile** and up to ~500 candidate posts to `POST /rank`.

The profile is built from the viewer's last 120 days. Recent activity counts more: a signal's weight halves every 30 days.

| Signal | Weight | Teaches |
| --- | --- | --- |
| Booking request | 5 | place, host |
| Message to a host | 4 | place, listing type, host |
| Bookmark | 3 | place, listing type, host |
| Upvote / downvote | +2 / −3 | place, listing type, host (a downvote counts against the host) |
| Search for a place | 1.5 | place |
| Opened a post | 1 | place, listing type, host |

Each post's score:

```
0.55 × relevance   (place 60%, listing type 20%, host 20%)
+ 0.20 × votes     (log-scaled net votes)
+ 0.25 × freshness (halves every 72 hours)
```

Then:
- posts the viewer already voted on or saved score ×0.35, and opened ones ×0.8
- a small per-viewer, per-day shuffle keeps equal posts from always appearing in the same order
- each further post by the same host counts ×0.7, so one host can't fill the top

Viewers with no activity (guests, new accounts) get **trending**: freshness and votes only. Each post comes back with a reason, which the app shows as e.g. "Because you looked at Legaspi Village", "More from Rafael Dizon" or "Popular on the Market".

**New** and **Top** don't use this service.

## Run locally

```bash
cd apps/feed
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
echo "FEED_SERVICE_TOKEN=<same value as in apps/server/.env>" > .env
.venv/bin/uvicorn feed.main:app --port 8100 --env-file .env --reload
```

Then set these in `apps/server/.env` and restart the API:

```
FEED_SERVICE_URL=http://localhost:8100
FEED_SERVICE_TOKEN=<the same value>
```

Tests: `.venv/bin/pytest`.

## Deploy

`render.yaml` defines `jptl-feed`. After the first deploy, set the API's `FEED_SERVICE_URL` to the feed service's URL. Render shares the token between the two services.

On the free plan the service sleeps. The first feed load after a quiet spell uses the trending fallback while it wakes up.

## Files

- `feed/ranking.py`: the scoring, with no web or database code.
- `feed/main.py`: `GET /health` and `POST /rank`, with the token check.
- API side: `apps/server/src/modules/market/forYou.service.js` builds the profile, caches each viewer's order for 15 minutes so pages don't repeat, and falls back to trending.
