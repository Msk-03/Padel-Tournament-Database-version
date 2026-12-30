# 🎾 Padel Tournament Center

A free, installable web app for running padel tournaments: Americano, Mexicano, Team formats and Beat the Box. It works offline in the browser, and when it is deployed on Vercel with a free Neon Postgres database it keeps a permanent, shared record of every tournament and every player's career stats.

> **Repository description (for the GitHub "About" box):**
> Padel tournament manager PWA — Americano, Mexicano, Team and Beat the Box formats with live scoring, leaderboards, an online tournament archive and all-time player stats. Vanilla JS + Vercel + Neon Postgres.

**Suggested topics:** `padel` `tournament-manager` `americano` `mexicano` `pwa` `vanilla-js` `sports` `offline-first` `vercel` `neon` `postgres`

## Features

- **Seven formats**
  - Super Mexicano (individual; rounds 1–2 flat, then higher courts score more, see below)
  - Standard Mexicano (individual, seeded by rank)
  - Standard Americano (individual, social mix)
  - Team Mexicano (fixed duos, seeded by rank)
  - Team Americano (fixed duos, social mix)
  - Beat the Box (king of the court, Box 1 to 8 ladder)
  - Hybrid (2 Americano rounds, then Mexicano seeding with challenge rounds, no multipliers; see below)
- **1–8 courts**, match targets of 8 / 16 / 20 / 24 / 32 points
- **Live scoring** with automatic re-ranking after each round and byes handled for you
- **Leaderboard** ordered by average actual points per match, then win %, then titles, then points difference (Beat the Box keeps box order first). In a tournament’s own standings, equal average points share a position, first place included (1, 1, 3); all-time stats follow the listed order. Actual points are match points at 1.0x; "Matchmaking pts" (with rest points and multipliers) are only used for pairing
- **Americano:** everyone partners everyone exactly once, then it ends; teams are balanced by skill rating
- **Skill rating (0–10)** from the last 30 matches within 4 months (20 needed): 40% win rate, 25% points share, 25% titles, 10% podiums. 🔥 shows the longest win streak
- **Americano and Team Americano** have no rest points: one total of points scored, and the highest average wins
- **Fair rest points** (other formats): from 1.0x scores, a resting player gets their own average points per match, or half the match points if they haven't played yet; then times the multiplier of the court their standing puts them on
- **Match history** and, for Americano formats, a full upcoming-rounds schedule
- **Archive:** every tournament auto-saves; resume, review or delete it later
- **Online database (new):** tournaments sync to Postgres, so the archive is the same on every phone and laptop and survives clearing the browser
- **Player stats:** table of every player and team, ranked by average points per match, then win %, then titles. The main view uses each player's latest 30 matches; "All time" uses every match; both need 30 matches. One month needs 2 tournaments in that month. Titles, podiums and best finish are career totals, or those of the period when dates are chosen. "All players" also lists the others, without figures. Photos, nickname and playing side, and merging of duplicate names (master key)
- **Analysis:** one player's monthly trends, any two months compared, best teammates (win %) and closest rivals (lowest average margin of all opponents), for the latest 30 matches, all time or one month, with the same minimums as Player stats. Every chart has a table, and "How it's calculated" lists the rules
- **Record past tournaments:** add an old tournament from its final table (points won/lost, W/T/L per player); it goes into the archive, the database and Player stats
- **Champion celebration** with confetti when a tournament is finished
- **Watch live:** two camera views from Cloudflare Stream (setup in `STREAMING.md`)
- **Excel backup** of everything (master key)
- **Responsive UI:** sidebar on desktop, icon rail on tablet, slide-in menu and bottom bar on phones
- **PWA:** installable, works offline after the first visit

## Super Mexicano multipliers

Rounds 1–2 are flat 1.0x. From round 3, each court's scores are multiplied by:

| Courts | Court 1 | Court 2 | Court 3 | Court 4 | Court 5 | Court 6 | Court 7 | Court 8 |
|---|---|---|---|---|---|---|---|---|
| 1 | 1.0 | | | | | | | |
| 2 | 1.1 | 1.0 | | | | | | |
| 3 | 1.2 | 1.1 | 1.0 | | | | | |
| 4 | 1.225 | 1.15 | 1.075 | 1.0 | | | | |
| 5 | 1.3 | 1.225 | 1.15 | 1.075 | 1.0 | | | |
| 6 | 1.3 | 1.24 | 1.18 | 1.12 | 1.06 | 1.0 | | |
| 7 | 1.3 | 1.25 | 1.2 | 1.15 | 1.1 | 1.05 | 1.0 | |
| 8 | 1.3 | 1.257 | 1.214 | 1.171 | 1.129 | 1.086 | 1.043 | 1.0 |

The bottom court is always 1.0x; from 5 courts the top court is capped at 1.3x. Change the values in `SUPER_MEXICANO_COURT_MULTIPLIERS` in `app.js`.

Points are kept exact (e.g. 9 × 1.225 = 11.025) in the app and the database, and every calculation and ranking uses the exact values. Screens show point totals as whole numbers rounded to the nearest (14.8 → 15, 15.3 → 15), and average points with up to two decimals; hover over a points value to see the exact figure.

## Hybrid mode

No multipliers, and nobody ever partners the same player twice in a row.

1. **Rounds 1–2, pure Americano:** the standings play no part. Random courts, then new partners and (as far as possible) new opponents; round-2 courts never line up with blocks of the standings, and rest ties are broken at random. This builds the first leaderboard.
2. **Round 3 onwards, normal rounds:** players are ranked by the leaderboard. Extra players (up to 3: 8–11 players on 2 courts, 12–15 on 3) rest in turn: nobody rests again until everyone else has rested, and never twice in a row. The others go onto courts by rank, 4 per court, with the most balanced pairing that avoids repeating a partner (1&4 v 2&3, then 1&3 v 2&4, then 1&2 v 3&4). Rest points use the usual formula.
3. **Challenge trigger:** the leaderboard is split into one group per court, extras in the lower groups (10 players on 2 courts: places 1–5 and 6–10; 11 players: 1–5 and 6–11). If any group keeps the same core players for **2 rounds in a row**: 4 of 4, 4 of 5, or 5 of 6, shuffles inside the group don't matter, the next round is a challenge round. Resting players count in their group, so with extra players the courts can look different even though the group stayed the same. Needs 2+ courts; at least 2 normal rounds between challenges.
4. **Challenge rounds:** players are ranked by **Actual pts** frozen at the start of the challenge. Strongest partners weakest (1&8 v 2&7, 3&6 v 4&5), and every player gets a different partner and different opponents from the previous challenge round (e.g. 1&7 v 3&5, 2&8 v 4&6). Challenge match points count in the standings straight away.
   - **Pairing:** two strong players never partner; strongest with weakest is preferred (1&8, then 1&7, 1&6…), avoiding every teammate and opponent from earlier rounds of the same challenge.
   - **Length:** at least 1 round, or 2 with extra players (so everyone plays one). After that the challenge continues until **every court's leaderboard group has changed**: at least one promotion or demotion in each group since it started (with 2 courts, one swap between the groups is enough). Safety limit: 4 challenge rounds.
   - **Rest points:** sitters in the first challenge round are paid later with the score they make in the next challenge round; later sitters get the average of their own challenge scores so far. If the tournament is finished before a waiting player has played, they get the last challenge round's average.
5. **Actual pts column (Hybrid tables):** points from matches actually played, never rest points. It stays frozen for the whole challenge and updates when normal rounds resume. It is used to pair challenge rounds. Standings and the winner follow the same order as every other format.

Settings in `app.js`: `HYBRID_AMERICANO_ROUNDS`, `HYBRID_STABLE_ROUNDS_TO_TRIGGER`, `HYBRID_MAX_EXTRA_PLAYERS`, `HYBRID_MAX_CHALLENGE_ROUNDS`.

## Deploy to Vercel with a free database

Everything here is on free plans: Vercel Hobby for the site and API, and Neon Free (0.5 GB Postgres) for the database. No credit card is needed.

1. **Put the project on GitHub.** Create a new repository and push this folder to it.
2. **Import it into Vercel.** On [vercel.com](https://vercel.com), choose **Add New → Project**, pick the repository, leave the framework preset as **Other** with no build command, and click **Deploy**.
3. **Add the database.** In the Vercel project, open the **Storage** tab, choose **Create Database → Neon** (Serverless Postgres), select the **Free** plan and connect it to the project for all environments. Vercel adds a `DATABASE_URL` environment variable for you.
4. **Set the organiser key.** In **Settings → Environment Variables**, add `ADMIN_KEY` with a long random value (a password manager can generate one). This key is what allows a device to save to the database.
5. **Redeploy** (Deployments → ⋯ → Redeploy) so the new variables take effect.
6. **Create your own account.** Set `MASTER_KEY` too (step 4, a different value). Open the site, click **Database** (the cloud), enter the master key and click **Save key**. Under **Player stats**, open your own card, choose **Master**, type your phone number and click **Create account**. Then log in with the account button and choose your own password. (You need to appear in at least one saved tournament.)

The tables are created automatically on the first request, so there is no SQL to run. To see them, open the Neon console from the Vercel **Storage** tab.

> Vercel's screens change from time to time. If a button has moved, the steps are the same in spirit: add a Neon Postgres database to the project, add an `ADMIN_KEY` variable, redeploy.

### Who can do what

| | Not logged in | Organiser | Master (one person) |
|---|---|---|---|
| See the archive, standings, player stats | ✅ | ✅ | ✅ |
| Run a tournament on their own device | ✅ (kept on that device) | ✅ (saved to the database) | ✅ |
| Create and record tournaments, stream settings | ❌ | ✅ | ✅ |
| Delete tournaments, remove players, change photos, backup, accounts | ❌ | ❌ | ✅ |

The master creates, resets and removes accounts from each player's card under Player stats. Passwords are stored only as salted hashes, and logins last 90 days.

### Running it locally

```bash
npm install
npx vercel dev        # serves the site and /api on http://localhost:3000
```

`vercel dev` reads environment variables from Vercel after `npx vercel link` and `npx vercel env pull`.

## Keys and automatic clean-up

| Variable | Needed | What it does |
|---|---|---|
| `ADMIN_KEY` | yes | **Organiser key.** Only for before the first account exists. After that it is ignored (as long as `MASTER_KEY` is set). |
| `MASTER_KEY` | recommended | **Master key.** Full access, for creating the first account and for recovery. Keep it to yourself. Without it, `ADMIN_KEY` acts as the master key and keeps working. |
| `PURGE_AT_MB` | optional (300) | Database size in MB at which old match history starts being removed. |
| `HISTORY_DAYS` | optional (60) | How old (days since it was played) a finished tournament must be before its match history can be removed. |
| `CRON_SECRET` | optional | Protects `/api/maintenance` so only Vercel's daily job (or the master key) can run it. |

A Vercel cron (see `vercel.json`) calls `/api/maintenance` once a day. While the database is under `PURGE_AT_MB` it does nothing. Above that, finished tournaments played more than `HISTORY_DAYS` days ago lose their match-by-match history; final scores, standings and player stats are kept forever. To check the size by hand, open `/api/maintenance?dry=1` with the master key in the `x-admin-key` header.

### Removing photo backgrounds

The photo editor's **Remove background** button runs Google's MediaPipe person segmentation in the browser (Apache-2.0). The first use downloads about 10 MB from `cdn.jsdelivr.net` and `storage.googleapis.com`, which the browser then caches; the photo itself is processed on the device and never uploaded for this. Without a connection, a simpler mode removes plain, even backgrounds.

### Late players (Americano formats)

Tick anyone arriving late on the setup screen, or tap their name under the courts during play. Their matches are held back and the other courts carry on; with exactly four players per court, one court stays empty while they are away. Tap **arrived** and the round on court is rearranged at once: an empty court is filled if its players are free. Held matches are played after the others. Partners never change.

### Sharing standings

"Share standings" on a live tournament (or "Share" on a saved one) gives a link to `view.html?t=<id>`: a read-only page with the standings, the courts in play and the match history, filtered by player if wanted. Add `&tv=1` for a large screen. It reads the online database and refreshes every 20 seconds, so whoever runs the tournament needs to be logged in.

## Deploy to GitHub Pages (no database)

GitHub Pages only hosts static files, so the app runs there exactly as before: everything stays on each device and the status shows **This device only**. A Pages workflow (`.github/workflows/pages.yml`), if your repository has one, publishes on every push to `main` once **Settings → Pages → Source** is set to **GitHub Actions**. If you only use Vercel you can delete that workflow file.

## How it works

- **Offline first:** every change is saved on the device straight away (`localStorage` key `padel_saved_tournaments_v5`). `cloud.js` then uploads changes to `/api/tournaments` and downloads tournaments saved from other devices. Without a connection the app keeps working and catches up when it's back online.
- **Conflicts:** each save says which database version it was built on. If another device saved first, the server refuses it and the app replays its own results on the newer copy. If both scored the same match, the first one saved is kept.
- **Engine and UI are separate:** `app.js` holds all tournament logic and does not know about the layout or the network. `ui.js` handles the shell, `cloud.js` handles storage and sync, and `players.js` builds the stats page.
- **Storage limits:** if a device runs short of browser storage, finished tournaments that are already in the database are trimmed on that device and downloaded again in full when reopened.

## The database

| Table | One row per | Main columns |
|---|---|---|
| `tournaments` | tournament | name, date, format, courts, rounds played, finished, winner, `state` (full app record as JSON) |
| `players` | player or fixed team | display name; names are matched ignoring case and extra spaces, so "Ali" and "ali " are the same person |
| `tournament_entries` | player per tournament | final rank, exact points won/lost, played, wins, ties, losses, byes |
| `matches` | match | round, court, both sides, raw and weighted scores, multiplier |
| `player_photos` | player or team | small photo |
| `player_profiles` | player or team | nickname, playing side |
| `deleted_tournaments` | deleted tournament | id, so devices remove only what was deleted on purpose |
| `app_settings` | setting | live stream video links |

The view `player_career_stats` adds up each player's career. Example queries for the Neon SQL editor:

```sql
-- All-time table
SELECT name, tournaments, titles, podiums, matches, wins, win_pct
  FROM player_career_stats WHERE kind = 'player'
 ORDER BY titles DESC, win_pct DESC;

-- One player's results, newest first
SELECT t.date, t.name, e.final_rank, e.points, e.wins, e.losses
  FROM tournament_entries e
  JOIN tournaments t ON t.id = e.tournament_id
  JOIN players p ON p.id = e.player_id
 WHERE p.kind = 'player' AND p.name_key = 'ali'
 ORDER BY t.date DESC;
```

The full schema is in `db/schema.sql`.

### API

| Method | Path | Access | Does |
|---|---|---|---|
| GET, PUT | `/api/stream` | public to read, key to change | live stream video links (see `STREAMING.md`) |
| GET | `/api/health` | public | database reachable, saving enabled, key valid |
| GET | `/api/tournaments` | public | summaries of all tournaments |
| GET | `/api/tournaments?ids=a,b` | public | full records (up to 25) |
| PUT | `/api/tournaments` | `x-admin-key` header | create or update a tournament |
| DELETE | `/api/tournaments?id=a` | master key | delete a tournament and its results |
| GET, PUT | `/api/photos`, `/api/profiles` | public to read, key to change | player photos and details |
| GET | `/api/maintenance` | daily cron or master key | correct stored ranks, trim old match history |

## Project structure

```
index.html              App shell (sidebar, screens, forms, sync dialog)
style.css               Layout, theme and responsive rules
app.js                  Tournament engine: scheduling, scoring, ranking, archive
cloud.js                Storage on the device + sync with the online database
safe.js                 Cleans names and saved text (used by the app, shared page and server)
players.js              Player stats screen
analysis.js             Analysis: calculations (limits at the top: minimum matches and tournaments, latest 30)
analysis-ui.js          Analysis: page, charts and tables
record.js               Record a past tournament (final table entry)
names.js                Saved-name drop-down on the name boxes
rating.js               Skill rating and win streaks
backup.js, xlsx.js      Excel backup
bgremove.js             Photo background removal
view.html, view.js      Shared read-only standings page
watch.js, watch.html    Watch live screen (watch.html only redirects)
assets/                 Header pictures
ui.js                   Shell: navigation, mobile drawer, summary tiles, sync status, PWA install
sw.js                   Service worker (offline support)
manifest.json           PWA manifest
api/tournaments.js      Vercel function: read/save/delete tournaments
api/health.js           Vercel function: status check
api/photos.js           Vercel function: player photos
api/profiles.js         Vercel function: nickname and playing side
api/stream.js           Vercel function: live stream links
api/maintenance.js      Vercel function: daily clean-up
api/_lib/db.js          Database connection, organiser key check, validation
api/_lib/schema.js      Table definitions (created automatically)
db/schema.sql           Same schema as plain SQL
package.json            Declares the Neon driver for the API
vercel.json             Vercel settings (no-cache for the service worker)
```

## Customising

- **Icons:** replace `padel_app_icon.png` (192×192) and `padel_app_icon_512.png` (512×512) with your own artwork.
- **Colours:** edit the CSS variables at the top of `style.css`.
- **Cache updates:** after changing files, bump `CACHE` in `sw.js` (e.g. `padel-center-v4`) so installed copies refresh.
- **Analytics:** `index.html` includes a Google Analytics tag. Remove the `gtag` block in `<head>` or replace the ID with your own.

## Browser support

Any current version of Chrome, Edge, Safari or Firefox. Installing as an app is available in Chromium browsers and on iOS via **Share → Add to Home Screen**.

## Contributing

Issues and pull requests are welcome. Keep the front end dependency-free, and when you touch the engine, test each format with a full tournament from start to finish.

## License

Released under the [MIT License](LICENSE).
