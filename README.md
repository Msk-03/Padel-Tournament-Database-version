# PadelCenter

A free, installable web app for running padel tournaments: Americano, Mexicano, Team formats and Beat the Box. It works offline in the browser, and when it is deployed on Vercel with a free Neon Postgres database it keeps a permanent, shared record of every tournament and every player's career stats.

> **Repository description (for the GitHub "About" box):**
> Padel tournament manager PWA: Americano, Mexicano, Hybrid, Team and Beat the Box formats with live scoring, standings, every past tournament online and a career page for each player. Vanilla JS + Vercel + Neon Postgres.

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
- **1–8 courts**, 4–32 players or 2–16 pairs, matches to 8 / 16 / 20 / 24 / 32 points
- **Three-step setup:** how you want to play, who is here (tap the names), courts and points
- **Live round:** scores are entered on a drawing of each court. The first press starts level, the other side fills in by itself, and holding a key runs. Finish round opens when every court has a score
- **Scores as they are typed** go to every other device, to Watch and to the shared page
- **Standings** ordered by average actual points per match, then win %, then titles, then points difference (Beat the Box keeps box order first). In a tournament’s own standings, equal average points share a position, first place included (1, 1, 3), and everyone in first place gets the title. Actual points are match points at 1.0x; the points "for pairing" (with rest points and multipliers) are only used to decide who meets whom
- **Americano:** the whole bracket is ready at the start and rounds can be played in any order. Everyone partners everyone once and meets nobody more than twice as an opponent; teams are balanced by skill rating
- **End tournament** is a button on the live round, for every format, from the first finished round on
- **Skill rating (0–10)** from the latest matches within 4 months, up to 30 (20 needed), counted like the ranking: 40% win rate, 25% points share, 25% titles, 10% podiums. The best run of wins is under "Show every column"
- **Americano and Team Americano** have no rest points: one total of points scored, and the highest average wins
- **Fair rest points** (other formats): from 1.0x scores, a resting player gets their own average points per match, or half the match points if they haven't played yet; then times the multiplier of the court their standing puts them on
- **Results:** podium, table and every round, with the pairings still to come for Americano formats. Scores of earlier rounds can be corrected until 15 minutes after Save and exit. The master can correct every round later too, and the table of past results
- **One link for every week:** sign-up, matches and results on one address that follows the week by itself, and "Play one more?" after each game (see "One link for every week")
- **Tournaments:** everything is saved as you go; continue, review, share or delete it later
- **Online database:** tournaments sync to Postgres, so every phone and laptop shows the same and nothing is lost when a browser is cleared
- **Players:** two tabs. **Leaderboard** ranks by average points per match, then win %, then points difference; players equal in all three share the rank. It starts at 30 matches (latest 30, all time, last 3 or 6 months, this year) or at 2 tournaments (one month, or dates you choose). **Everyone** lists all players of the period from A to Z, without ranks. The main view uses each player's latest 30 matches, or a few less when an older tournament was saved as a final table, which can't be split; the number is shown. Titles, podiums and best finish are career totals, or those of the period. Dates go back 5 years at most and never into the future
- **One scale:** matches are played to 8, 16, 20, 24 or 32 points. In every career figure a match counts as one to 16: 10 points out of 20 count as 8. A tournament's own table keeps the real scores
- **Edit a player:** Photos, nickname and playing side are under Edit on a player's page; two names for one person are merged from the account menu (master)
- **A page for each player:** titles on a shelf, form by month, any two months compared, teammates (matches won together) and opponents (closest first: the lowest average margin), each ranked from 2 matches, for the latest 30 matches, all time or one month. "How it's worked out" lists the rules
- **Add a past result:** enter the final table of a tournament played without the app; it counts for every player. The table is checked first: wins equal losses, points won equal points lost, and every difference has to be possible
- **Watch:** two camera views from Cloudflare Stream (setup in `STREAMING.md`) beside the scores of the round being played
- **Excel backup** of everything (master key)
- **Day and night:** "Desert clay" and "Night match", following the device until you choose. The courts, podium, trophy shelf and players' table are drawn from the real numbers
- **Phones, tablets and computers**, from 320 px wide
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

Points are kept exact (e.g. 9 × 1.225 = 11.025) in the app and the database, and every calculation and ranking uses the exact values. Screens show point totals as whole numbers rounded to the nearest (14.8 → 15, 15.3 → 15), and average points with two decimals.

## Hybrid mode

No multipliers, and nobody ever partners the same player twice in a row.

1. **Rounds 1–2, pure Americano:** the standings play no part. Random courts, then new partners and (as far as possible) new opponents; round-2 courts never line up with blocks of the standings, and rest ties are broken at random. This builds the first leaderboard.
2. **Round 3 onwards, normal rounds:** players are ranked by the leaderboard. Extra players (up to 3: 8–11 players on 2 courts, 12–15 on 3) rest in turn: nobody rests again until everyone else has rested, and never twice in a row. The others go onto courts by rank, 4 per court, with the most balanced pairing that avoids repeating a partner (1&4 v 2&3, then 1&3 v 2&4, then 1&2 v 3&4). Rest points use the usual formula.
3. **Challenge trigger:** the leaderboard is split into one group per court, extras in the lower groups (10 players on 2 courts: places 1–5 and 6–10; 11 players: 1–5 and 6–11). If any group keeps the same core players for **2 rounds in a row**: 4 of 4, 4 of 5, or 5 of 6, shuffles inside the group don't matter, the next round is a challenge round. Resting players count in their group, so with extra players the courts can look different even though the group stayed the same. Needs 2+ courts; at least 2 normal rounds between challenges.
4. **Challenge rounds:** players are ranked by **Actual pts** frozen at the start of the challenge. Strongest partners weakest (1&8 v 2&7, 3&6 v 4&5), and every player gets a different partner and different opponents from the previous challenge round (e.g. 1&7 v 3&5, 2&8 v 4&6). Challenge match points count in the standings straight away.
   - **Pairing:** two strong players never partner; strongest with weakest is preferred (1&8, then 1&7, 1&6…), avoiding every teammate and opponent from earlier rounds of the same challenge.
   - **Length:** at least 1 round, or 2 with extra players (so everyone plays one). After that the challenge continues until **every court's leaderboard group has changed**: at least one promotion or demotion in each group since it started (with 2 courts, one swap between the groups is enough). Safety limit: 4 challenge rounds.
   - **Rest points:** sitters in the first challenge round are paid later with the score they make in the next challenge round; later sitters get the average of their own challenge scores so far. If the tournament is finished before a waiting player has played, they get the last challenge round's average.
5. **"For challenges" (Hybrid, under Show every column):** points from matches actually played, never rest points. It stays frozen for the whole challenge and updates when normal rounds resume. It is used to pair challenge rounds. Standings and the winner follow the same order as every other format.

Settings in `app.js`: `HYBRID_AMERICANO_ROUNDS`, `HYBRID_STABLE_ROUNDS_TO_TRIGGER`, `HYBRID_MAX_EXTRA_PLAYERS`, `HYBRID_MAX_CHALLENGE_ROUNDS`.

## Deploy to Vercel with a free database

Everything here is on free plans: Vercel Hobby for the site and API, and Neon Free (0.5 GB Postgres) for the database. No credit card is needed.

1. **Put the project on GitHub.** Create a new repository and push this folder to it.
2. **Import it into Vercel.** On [vercel.com](https://vercel.com), choose **Add New → Project**, pick the repository, leave the framework preset as **Other** with no build command, and click **Deploy**.
3. **Add the database.** In the Vercel project, open the **Storage** tab, choose **Create Database → Neon** (Serverless Postgres), select the **Free** plan and connect it to the project for all environments. Vercel adds a `DATABASE_URL` environment variable for you.
4. **Set the organiser key.** In **Settings → Environment Variables**, add `ADMIN_KEY` with a long random value (a password manager can generate one). This key is what allows a device to save to the database.
5. **Redeploy** (Deployments → ⋯ → Redeploy) so the new variables take effect.
6. **Create your own account.** Set `MASTER_KEY` too (step 4, a different value). Open the site, press the account button, open **Use a key**, enter the master key and press **Use key**. Under **Players**, open your own page, press **Edit**, choose master and press **Create account**. You get a one-time code: log in from the account button with your name and that code, then choose your own password. Others get their account and code from you in the same way. (You need to appear in at least one saved tournament.)

The tables are created automatically on the first request, so there is no SQL to run. To see them, open the Neon console from the Vercel **Storage** tab.

> Vercel's screens change from time to time. If a button has moved, the steps are the same in spirit: add a Neon Postgres database to the project, add an `ADMIN_KEY` variable, redeploy.

### Who can do what

| | Not logged in | Organiser | Master (one person) |
|---|---|---|---|
| See tournaments, standings and players | ✅ | ✅ | ✅ |
| Run a tournament on their own device | ✅ (kept on that device) | ✅ (saved to the database) | ✅ |
| Put a name on a sign-up list, and take it off again | ✅ (with the link) | ✅ | ✅ |
| Create tournaments and sign-up lists, add past results, stream settings | ❌ | ✅ | ✅ |
| Delete tournaments, merge names, change saved photos, backup, accounts | ❌ | ❌ | ✅ |

The master creates, resets and removes accounts with **Edit** on that player's page. When two names are merged, the login moves to the name that is kept. Passwords are stored only as salted hashes, and logins last 90 days.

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

A Vercel cron (see `vercel.json`) calls `/api/maintenance` once a day. While the database is under `PURGE_AT_MB` it does nothing. Above that, finished tournaments played more than `HISTORY_DAYS` days ago lose their match-by-match history; final tables and career figures are kept forever. To check the size by hand, open `/api/maintenance?dry=1` with the master key in the `x-admin-key` header.

### Removing photo backgrounds

The photo editor's **Remove background** button runs Google's MediaPipe person segmentation in the browser (Apache-2.0). The first use downloads about 10 MB from `cdn.jsdelivr.net` and `storage.googleapis.com`, which the browser then caches; the photo itself is processed on the device and never uploaded for this. Without a connection, a simpler mode removes plain, even backgrounds.

### The Americano bracket

Every round of an Americano is drawn when the tournament is created. The numbers above the courts are the rounds: tap any of them to play it next. Scores typed for a round stay there when you turn to another one (a dot marks it). Two people can score different rounds on two phones at the same time. The tournament finishes by itself after the last round, or earlier with **End tournament**.

- Everyone partners everyone else **once** and meets nobody **more than twice** as an opponent. With 4, 5, 8, 9, 12, 13 … players everyone is met exactly twice.
- With 6, 7, 10, 11, 14, 15 … players the number of pairs is odd, so one pair never plays together and those two play one match fewer. The average decides, so nobody gains from it.
- With 6 players one pair has to meet three times. Every possible schedule was tried; it can't be avoided.
- Teams are made closer in skill where that changes neither rule.
- The schedules are kept in `pairings.js` for 4 to 32 players. On all courts they take the fewest rounds possible up to 17 players (8 players on 2 courts: 7 rounds).
- Team Americano works the same way: all rounds are ready, partners are fixed. With more pairs than the courts can take, a pair may meet another one twice.

### One link for every week

`week.html` is one address for the weekly game. Paste it into the description of your WhatsApp group once: on the page **This week**, **Copy text for the group** gives the link with a line about the times. The page follows the week by itself (times at the club, `Asia/Riyadh` unless changed):

| From | The link shows |
|---|---|
| Sunday 12:00 PM | **Sign up:** players tap their name, without an account. The phone remembers it |
| Tuesday 5:00 PM | **Matches:** every round and court, with the standings |
| When the night is over, at the latest Tuesday 11:30 PM | **Results** of each game and of the night together, and when the next sign-up opens |

- **Courts and players are not asked.** Courts follow the list: 1 up to 6 players, 2 from 7, 3 from 10, 4 from 13, 5 from 17. A court needs four players, so with 7 the page says one more fills the second court; if nobody comes, the matches are on as many courts as the players fill. There is no limit on places. Organisers can fix the courts and limit the places for one week (**Change this week**) or always (**Weekly settings**); with a limit there is a waiting list.
- **Play one more?** After the last score the app asks the organiser. Yes: tick who stays, add others, change format, courts or points, and game 2 starts on the same link. No: the results are final. "Both together" is all points divided by all matches; each game stays a tournament of its own for titles and rankings.
- **Fewer than 4 players** (2 pairs) at closing time: the list stays open until there are enough. If someone makes that evening's tournament by hand, the link shows that one.
- **Someone drops out after closing:** the first one waiting gets the place and the matches are made again, until the first score is in.
- **Scores missing at 11:30 PM:** the page says "Scores still to come" and goes final when they are in.
- **Skip this week**, **Skip next week**: the link says so and shows the last results.
- Days, times, format and points are in **Weekly settings**, for organisers. "We play every week" switches it off.

The list closes and the matches are made by the first visit after the closing time, to the link or the app, so nobody notices a wait. WhatsApp doesn't tell the group when the page changes.

### A link for a single game

**Invite players** (Tournaments page, or **Let players sign up** in step 2 of a new tournament) makes a separate link for one game, `join.html?g=…`, that works in the same way: sign-up, matches, results. **Send to WhatsApp** opens WhatsApp with the message written. The app itself is not connected to WhatsApp and can't read replies or reactions there.

A name can be taken off by the phone that put it there, or by an organiser; one phone can sign up 6 names. A cookie with a random number recognises the phone. Lists are deleted 90 days after the game.

### Sharing standings

**Share** (Results, the live round and the Players page) makes a picture of the whole table in the day or night colours you are using: every column, with the podium up to 16 rows; the longer leaderboard is in two columns. On a phone, "Send the picture" opens the phone's own share menu, where WhatsApp is one of the choices; on a computer the picture is copied, ready to paste into a chat. It can also be saved. On Android the link goes along as text; iPhones send the picture alone, because WhatsApp there drops a picture that comes with text. The picture works without a login and offline.

The link is the other choice in the same window. It opens `view.html?t=<id>`: a read-only page with the scores on court, the standings and every round. Press a name to see only that player's matches. **Show on a TV** (`&tv=1`) puts courts and table side by side, as large as the screen allows. The page reads the online database and refreshes by itself every 15 seconds (10 on a TV), so whoever runs the tournament needs to be logged in.

## Deploy to GitHub Pages (no database)

GitHub Pages only hosts static files, so the app runs there exactly as before: everything stays on each device and the status shows **This device only**. A Pages workflow (`.github/workflows/pages.yml`), if your repository has one, publishes on every push to `main` once **Settings → Pages → Source** is set to **GitHub Actions**. If you only use Vercel you can delete that workflow file.

## How it works

- **Offline first:** every change is saved on the device straight away (`localStorage` key `padel_saved_tournaments_v5`). `cloud.js` then uploads changes to `/api/tournaments` and downloads tournaments saved from other devices. Without a connection the app keeps working and catches up when it's back online.
- **Conflicts:** each save says which database version it was built on. If another device saved first, the server refuses it and the app replays its own results on the newer copy. If both finished the same round, the first one saved is kept. A score typed for a round that is not finished is replaced by the latest one typed. In an Americano each device stays on the round it has open.
- **Engine and UI are separate:** `app.js` holds all tournament logic and draws nothing; after every change it sends a `padel:engine` event and the page that is open redraws itself. `ui.js` decides which page is open from the address (`#/home`, `#/new`, `#/live/<id>`, `#/tournaments`, `#/results/<id>`, `#/players`, `#/players/<name>`, `#/pairs/<name>`, `#/watch`, `#/record`), and `cloud.js` handles storage and sync.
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
| `app_settings` | setting | live stream video links, the weekly settings |
| `games`, `game_players` | sign-up list, name on it | when, where, format, courts and places (0: automatic, no limit), closing time, the week, the tournaments it became; names in order of signing up |
| `devices` | phone that signed someone up | the name to offer next time |
| `accounts`, `sessions` | account, login | name, access, hashed password; logins that are still valid |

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
| PUT | `/api/tournaments` | `x-admin-key` or `x-session` header | create or update a tournament |
| DELETE | `/api/tournaments?id=a` | master key | delete a tournament and its results |
| GET | `/api/games`, `?week=1`, `?id=a` | public | games coming up; this week; one game |
| POST | `/api/games` | public to join and leave, organisers for the rest | sign up, leave, create, edit, make the matches, one more, night over, skip a week, weekly settings, cancel |
| GET, PUT | `/api/photos`, `/api/profiles` | public to read, key to change | player photos and details |
| POST | `/api/auth` | public | log in, log out, change password |
| GET, POST, PATCH, DELETE | `/api/accounts` | master | accounts of organisers |
| GET | `/api/maintenance` | daily cron or master key | correct stored ranks, trim old match history |

## Project structure

```
index.html              The frame: header, an empty section for each page, dialogs
style.css               Colours (day and night), type, layout, phone rules
assets/                 Fonts (Rubik, Barlow Condensed), format pictures, cup and ball; LICENSES.txt

app.js                  Tournament engine: scheduling, scoring, ranking, saving
pairings.js             Americano schedules for 4 to 32 players
rating.js               Standings order, names, skill rating, runs of wins
analysis.js             Career calculations (limits at the top: minimum matches and tournaments, latest 30, 2 matches for teammates and opponents)
cloud.js                Storage on the device + sync with the online database
safe.js                 Cleans names and saved text (used by the app, shared page and server)

art.js                  The 3D drawings: courts, podium, trophy shelf, players' table
kit.js                  Icons, names, dates, format names, player circles, questions and messages
ui.js                   Addresses, header, day and night, share, delete, install
home.js                 Home
setup.js                New tournament, three steps
games.js                Invite players, weekly settings, games coming up, "Play one more?"
roster.js               The page behind the link: sign-up, matches, results (also in the app)
night.js                Its matches and results, the night together, who stays
week.html, join.html    The weekly link and the link of a single game (both use join.js)
live.js                 Live round
tournaments.js          Tournaments list and the Results page
board.js                Podium, table and rounds (Results and the shared page)
picture.js              The table as a picture, and the share window
players.js              Players ranking, edit player, photo editor, merge names
profile.js              A player's or pair's page
record.js, names.js     Add a past result, and its list of saved names
watch.js                Watch page and stream settings (watch.html only redirects)
account.js              Account menu, accounts, keys
view.html, view.js      Shared page and TV view
backup.js, xlsx.js      Excel backup
bgremove.js             Photo background removal
sw.js, manifest.json    Offline use and installing
api/tournaments.js      Vercel function: read/save/delete tournaments
api/games.js            Vercel function: sign-up lists
api/health.js           Vercel function: status check
api/auth.js             Vercel function: log in and out
api/accounts.js         Vercel function: accounts (master)
api/photos.js           Vercel function: player photos
api/profiles.js         Vercel function: nickname and playing side
api/stream.js           Vercel function: live stream links
api/maintenance.js      Vercel function: daily clean-up
api/_lib/db.js          Database connection, organiser key check, validation
api/_lib/schema.js      Table definitions (created automatically)
api/_lib/records.js     Saving a tournament (used by tournaments.js and games.js)
api/_lib/games.js       Closing a list and making the tournament from it
api/_lib/week.js        When the weekly sign-up opens and closes, and its settings
api/_lib/engine.js      Runs the app's engine (app.js) on the server
db/schema.sql           Same schema as plain SQL
package.json            Declares the Neon driver for the API
vercel.json             Vercel settings (no-cache for the service worker)
```

## Customising

- **Icons:** replace `padel_app_icon.png` (192×192) and `padel_app_icon_512.png` (512×512) with your own artwork.
- **Colours:** edit the two sets of CSS variables at the top of `style.css`, and the same colours in `art.js` for the drawings.
- **Cache updates:** after changing files, bump `CACHE` in `sw.js` (e.g. `padel-center-v79`), and add new files to its list, so installed copies refresh.
- **Analytics:** `index.html` includes a Google Analytics tag. Remove the `gtag` block in `<head>` or replace the ID with your own.

## Browser support

Any current version of Chrome, Edge, Safari or Firefox. Installing as an app is available in Chromium browsers and on iOS via **Share → Add to Home Screen**.

## Contributing

Issues and pull requests are welcome. Keep the front end dependency-free, and when you touch the engine, test each format with a full tournament from start to finish.

## License

Released under the [MIT License](LICENSE).
