# Changelog

## 2.6.0 – 2026-12-31

**The master can correct scores, also afterwards**
- Results: "Correct the scores" on every round, for finished tournaments and for rounds that are locked. The table, the winner, titles and every player's averages follow. If the winner changes, the app asks first.
- Past results that were added as a final table, and tournaments whose matches are no longer kept: "Correct the table" opens the form filled in, with date, name, points and players.
- Organisers can still correct a running tournament until 15 minutes after Save and exit, as before. The server refuses anything else.
- Two devices correcting different rounds at the same time: both corrections are kept.

**Shared results have every column**
- The picture shows the whole table: points a match, points won and lost, difference, won, matches, W, T, L, best run, rests, and box, pairing points and skill where they exist. Two games together show their totals too.
- The shared page and the results on the week link open with every column. "Show fewer columns" gives the short table. The TV view keeps the large one.
- Where the table is wider than the screen it lies on a card and the names stay in view. On phones the rounds come after the table.

## 2.5.0 – 2026-12-31

After the plan "One link for every week".

**One link for every week**
- `week.html`: sign-up from Sunday 12:00 PM, matches from Tuesday 5:00 PM, results until the next Sunday. It starts again by itself. "Copy text for the group" gives the line for the group's description.
- Courts and number of players are no longer asked. Courts follow the list (1 up to 6 players, 2 from 7, 3 from 10, 4 from 13 …) and there is no limit, until an organiser changes them for one week or in the weekly settings. The same for links to a single game.
- Matches with standings on the link, for every round; results with podium, "Share the picture" and the next sign-up.
- "Play one more?" after the last score, with who is staying, new players, format, courts and points. Results for each game and for the night together.
- Players can drop out after closing, until the first score; the matches are made again. With fewer than 4 left the list opens again.
- "Scores still to come" after 11:30 PM, skip this week or next week, weekly settings.

**Other fixes from the plan**
- Accounts: "Make a code" beside everyone who needs one, in the account menu.
- Without a login, this week's game is the main button.
- On phones, Invite players is at the top of Tournaments.
- Badges have as many letters as it takes to be different (HAN, HAR, HASA, HASS), and every player has one fixed colour on every page, TV view included.
- "Points a match" on phones too.
- The Log in window no longer shows "Sync now" and "Use a key"; "Can't log in?" leads to the key.

## 2.4.1 – 2026-12-31

- Player page, "Compare two months": the change in matches won is a percentage again (+7%), and always the difference of the two percentages shown.

## 2.4.0 – 2026-12-31

**Players sign up with a link**
- Invite players: choose when, where, format, courts and places, and send the link to your group. "Send to WhatsApp" opens WhatsApp with the message ready.
- Players tap their name on the link's page, without an account. Places, waiting list and closing time are kept by the app. The phone remembers the name.
- When the list closes the tournament makes itself, for every format, and the link leads to the matches.
- Organisers can add and remove people, change the details, make new matches, close the list early or cancel, until the first score.
- Home and Tournaments show the games coming up.

**Changes elsewhere**
- A tournament made for a later day no longer counts as "on court now" on Home, Watch and the shared page.
- New tables `games`, `game_players` and `devices`; they are created by themselves.

## 2.3.0 – 2026-12-31

**Share the table as a picture**
- Share on Results, on the live round and (new) on the Players page makes a picture of the table, with the podium up to 16 rows. Phones open their share menu, where WhatsApp is one of the choices; computers copy the picture. Saving it and sending the link are in the same window.
- It works for running tournaments (standings so far), past results, players and pairs, and without a login or connection.

**Look**
- On the narrowest phones the line under a name in the Players list is no longer cut off.

## 2.2.0 – 2026-12-31

After the review of 31 December 2026.

**Players**
- Two tabs: Leaderboard and Everyone. The leaderboard starts at 30 matches (latest 30, all time, last 3 or 6 months, this year) or at 2 tournaments (a month, or chosen dates). Everyone lists all players from A to Z, without ranks.
- Career figures put every match on a 16-point scale: 10 out of 20 counts as 8. A tournament's own table keeps the real scores.
- A shared first place is a title for everyone who shares it.
- The ranking goes by average, then matches won, then point difference. Equal in all three: the rank is shared.
- The top three are in the list too. On phones the list can be sorted by points, matches won, titles or matches.
- "Latest 30 matches" shows how many really count, and the skill number uses the same matches.
- Chosen dates: 5 years back at most, not in the future, and "To" not before "From". A date can be typed without losing the box, and a wrong one says what is wrong.
- Search says why someone is not in the list, with a link to their page, and shows the results above the podium.
- Teammates and Opponents show all time when the latest matches were saved without pairings, and say so.

**Accounts**
- The first login uses a one-time code instead of a phone number. The code is shown once to the master and works for 7 days. Accounts that never chose a password of their own need a new code; everyone else logs in as before.

**Add a past result**
- A table that can't be right is no longer saved: wins must equal losses, points won must equal points lost, and each difference must fit the wins, ties and losses. Results saved earlier are unchanged.

**Look**
- On phones the bottom bar floats a little above the edge, with the plus exactly in the middle.
- Every player has a colour of their own; the same two letters get clearly different ones.
- Dates show the year. Two tournaments with the same name on one day are "game 1" and "game 2".
- Tournament names have more room. Grey rows show while the first download runs.
- Averages always have two decimals; a change in matches won is in points; "1 win in a row".

## 2.1.0 – 2026-12-31

**Americano**
- The whole bracket is ready as soon as the tournament is created. Tap any round to play it; the order is up to you. Scores typed for a round stay there while you look at another one. Two phones can score two different rounds.
- New schedule: everyone partners everyone once and meets nobody more than twice as an opponent. (With 6 players one pair has to meet three times; there is no schedule without it.)
- The late player option is gone. If someone is late, play the rounds they sit out, or any others, first.
- A tournament that ended early can be continued with the rounds that were left.

**Every format**
- "End tournament" is now a button on the live round instead of an entry in the menu. It says how many rounds are left and which typed scores would not count.

**Analysis**
- Teammates and opponents are ranked from 2 matches, in every view (was 3 for the latest matches and up to 5 for all time).

**Fixed**
- Names of pairs ran into each other in the Beat the Box table.
- The format page on small tablets: the cards covered the summary beside them.
- On phones: the "…" button of a running tournament's results was cut off, and long names on the podium overlapped.
- Several winners of one tournament ran out of their row in the list.
- Renaming or merging a player keeps the scores typed for a round that isn't finished.

## 2.0.1 – 2026-12-30

- Live round on computers and tablets: the fewer courts, the bigger they are. One court is about a quarter bigger than before, two a little bigger, three the same. From four courts they get smaller, so more fit on the screen.
- With one or two courts, "Sitting out" and Finish round stand beside the courts instead of under them.
- What a court counts in Super Mexicano is on its own line, so the courts of a row line up.
- Phones are unchanged.

## 2.0.0 – 2026-12-30

The whole interface is new, after the "PadelCenter UI and UX guide" (30 December 2026). Formats, pairing, scoring, ranking, accounts and the database work as before, and every saved tournament stays.

**New look**
- Day ("Desert clay") and night ("Night match"). The courts, podium, trophy shelf and players' table are drawn from the real numbers. Fonts are part of the app, so they also work offline.
- Four pages: Home, Tournaments, Players and Watch. The account button holds login, stream settings, Excel backup, merging names and the database.

**What moved**
- Analysis is now on each player's page: Form, Teammates, Opponents and How it's worked out. Old links still open.
- "Record past tournament" is now "Add a past result" under Tournaments.
- Upcoming Americano rounds and the match history are together under Past rounds. All other columns of the table are under "Show every column".
- Photo, nickname, side and account of a player are under Edit on that player's page.

**New**
- New tournament takes three steps: format, players (tap the names), courts and points. "Same 7 as yesterday" fills in the last group.
- Scores are entered on the court. The first press starts level, holding a key runs, and Finish round opens when every court has a score.
- Scores typed for the running round are saved and show at once on other devices, Watch and the shared page.
- Pairs have their own page. The shared page shows the scores on court.

**Fixed**
- One failed database request no longer logs you out.
- Merging two names also moves the login to the name that is kept.
- A saved Americano showed one round too few.
- A nickname or score being typed is no longer lost when the app syncs.
- The start date is right when the page has been open since yesterday.
- A tournament that ends before the first match gives nobody a title.
- Add a past result shows every winner of a shared first place, and allows Hybrid up to 4 players a court plus 3.

## 1.17.0 – 2026-12-30

- **Titles** are career totals again, and so are podiums, title and podium rate, and best finish. With a period filter they are those of that period.
- **Latest 30 matches** is the main view in Player stats and Analysis. **All time** is now a choice beside it and uses every match (also from 30 matches).
- Excel backup: Player stats and Team stats have a second sheet for all time.
- Analysis, all-time view: teammates are ranked from 5 matches together, opponents from 3.
- Players without enough matches for a rank still show their titles.

## 1.16.0 – 2026-12-30

- **Closest rival:** now the opponent with the lowest average margin of everyone the player has faced. The fixed "3 points or less" rule is gone. A dashed line shows the player's average margin against everyone.
- **All-time stats** (Analysis, Player stats, Excel backup): a player needs 30 matches, and only the latest 30 count, titles, podiums and streaks included. An older tournament that fits only partly counts for its last matches; one saved only as a final table counts whole or not at all.
- **Monthly stats** (Analysis, and Player stats when the period is one month): a player needs 2 tournaments in that month.
- Teammates and opponents are ranked from 2 matches in a month, or 3 all-time. Others are listed under "Not enough matches".
- "All players" still lists everyone. Without enough matches there is no rank and no figures, only how many matches are missing.
- Unchanged: tournament tables, the skill rating (20 to 30 matches within 4 months) and the titles tie-break inside a tournament.
- Fixed: the Player stats help text said each tournament's table uses total points; it uses the average.

## 1.15.0 – 2026-12-30

- New **Analysis** page (side menu and phone bar) for one player at a time, all-time or for one month:
  - **Performance:** average points scored, win %, points scored and conceded, and net difference; month-by-month charts; any two months compared.
  - **Teammates:** ranked by win % from 5 matches together, with average points, longest winning run and current run. Others are listed under "Not enough matches".
  - **Opponents:** the closest rival is the one with the most close matches (3 points apart or less), as individual opponents or exact pairs. Under 3 matches it is marked provisional.
  - **How it's calculated:** every definition, and which matches are used.
- It counts finished tournaments and actual match points, like Player stats, and also team formats when both names are given ("Ali & Omar"). Works offline. No database changes.

## 1.14.7 – 2026-12-30

- Average points show up to two decimals (10, 10.5, 9.36) in every table, podium, champion banner, Player stats, the shared page and the Excel backup. Total points stay whole numbers.

## 1.14.6 – 2026-12-30

- Ties: in a tournament (live or recorded), equal average points share a position, including first place and the title (1, 1, 3). Applies to each tournament’s own table, champion banner, podium, the shared page and the backup’s standings sheet, for past tournaments too. All-time player stats (titles, podiums, rating, ranking) are counted as before.

## 1.14.5 – 2026-12-28

- Updated icon (ball with a seam) for the browser tab and installed app. The original logo is back beside "PadelCenter".

## 1.14.4 – 2026-12-28

- The new icon is also the logo beside "PadelCenter" (app and shared page). Menu icons are unchanged.

## 1.14.3 – 2026-12-28

- New app icon on a #123B70 background, for the browser tab and the installed app.

## 1.14.2 – 2026-12-28

- Fixed: a deleted tournament could be saved again by a screen or device that still had it open, bringing its players back into Player stats. A deleted tournament now stays deleted everywhere.

## 1.14.1 – 2026-12-28

- Player cards: the win streak sits on the left edge of the card, larger, instead of beside the name.
- Fixed: streak number floating above the flame, rating and streak splitting over lines on phones, crowding in the player detail panel, and single-word names sitting slightly indented.

## 1.14.0 – 2026-12-28

- Accounts: an account button beside the cloud. The master creates logins (organiser, or the one master) from a player's card under Player stats; the first password is the phone number and must be changed at first login. Five wrong tries lock the account for 15 minutes.
- Once any account exists, the shared organiser key no longer works (when `MASTER_KEY` is set). The master key still does.
- Order everywhere: average points per match, then win %, then titles. In a tournament, "titles" are those won before it started.
- Live stream settings are shown to everyone, disabled without organiser access, with a gap below the database button.
- The four summary cards are removed from New tournament (they stay on Archive).

## 1.13.0 – 2026-12-28

- Americano and Team Americano are always played round by round. Court by court and "Equal games" are removed; the highest average wins.
- Late players: tick them at setup or tap their name during play. Their matches are held back and played later, partners unchanged. Every "late" or "arrived" tap rearranges the round on court at once.
- A court-by-court tournament that was not finished carries on in rounds when opened. Scores of its earlier rounds can no longer be edited.

## 1.12.0 – 2026-12-28

- Americano: every player now partners every other player exactly once, then the tournament ends. With fewer courts than players ÷ 4 this is longer than before. With 6, 7, 10, 11 … players one pair can't be matched, so two players play one match fewer. "Equal games" now applies to Team Americano only.
- Americano: teams are balanced by skill rating, using only changes that don't reduce the mix of opponents.
- Skill rating out of 10 (individual formats): 40% win rate, 25% share of points won, 25% title rate, 10% podium rate, over the last 30 matches within 4 months; none under 20 matches. Fixed for the length of a tournament.
- 🔥 after a name: longest match win streak (from 2) in tournament tables, the shared page and Player stats.

## 1.11.0 – 2026-12-28

- Saved names: every name box on New tournament and Record past has a sorted list of saved players (teams in team formats). Names already entered are left out; new names can still be typed.
- Court by court: rewritten matchmaking to cut court waiting time. A free court can take any four free players who make a valid match, several empty courts are filled together, and nobody is reserved while a court is empty. Teammates still never repeat and match counts are unchanged.
- Rest points (not Americano): a resting player now gets their own average after any number of matches; half the match points if none played.

## 1.10.0 – 2026-12-22

- Americano and Team Americano (including court by court): no more rest points. Only points scored count and the highest average wins.
- Their tables show one points column, "Total pts"; "Matchmaking pts" is gone.
- Tournaments saved earlier no longer show rest awards, and unfinished ones drop them from their totals when resumed.

## 1.9.1 – 2026-12-22

- Fixed: after merging two players, editing an earlier round could use the old name again for partner history. The rename now covers undo snapshots, hybrid challenge history and actions not uploaded yet.
- Fixed: merging players did not upload tournaments that had been trimmed to save space on the device. Their full copies are now downloaded first.
- Merging now syncs first, so a newer copy from another device doesn't undo the rename.
- Installed app: the splash and title-bar colours match the current theme.
- README brought up to date.

## 1.9.0 – 2026-12-22

- **Watch live** is now a screen inside the app (`#/watch`): navigation stays visible; it shows only the view selection, viewer numbers and the video. Scores were removed. `watch.html` redirects there.
- Stream settings have their own button beside Online database (devices with a key only).
- Fixed: merging players during an unfinished court-by-court tournament lost the renamed player's matches.
- Fixed: today's date was rejected as "in the future" just after midnight (Record past).
- Fixed: the offline cache could store error pages.
- Fixed: after a database restore, newer tournaments were removed from devices. Only tournaments deleted on purpose are removed now (new table `deleted_tournaments`).
- Fixed: "Total pts" clipped on narrow phones. Removed the unused `home.js`.

## 1.8.0 – 2026-12-21

- New **Watch live** page: court view and player view from Cloudflare Stream, chosen by the viewer, with the number watching each. Scores of the tournament being played are shown under the video.
- Stream settings (organiser or master key): the two playback links and an on/off switch. New table `app_settings`, created automatically.
- "Watch" in the sidebar and phone bottom bar, and a link on the shared standings page while streaming is on.
- Setup guide: `STREAMING.md`.

## 1.7.3 – 2026-12-21

- The picture header now shows on computers and tablets too. The bottom bar stays phone-only.

## 1.7.2 – 2026-12-21

- Phones: picture behind the page title, and a floating bottom bar.

## 1.7.1 – 2026-12-21

- Back to the earlier layout (replaces the 1.7.0 home page and navigation), with photos in place of the solid blue panels.
- Saved tournaments stay visible even if safe.js is missing from a deploy.

## 1.6.2 – 2026-12-21

- Record a past tournament: the points limit is matches × max points in every format (Super Mexicano wrongly allowed 30% more), and points won plus lost cannot exceed it.

## 1.6.1 – 2026-12-21

- Every points figure on screen is a whole number, including averages and rest-point notes. Exact values are still stored and used for ranking, so two players can show the same average and be ordered by the hidden fraction.

## 1.6.0 – 2026-12-21

**Fixes**
- Security: names and other saved text are cleaned before they are shown or stored, so a crafted name can no longer run code (or read a key) on another device.
- Two devices scoring the same tournament no longer overwrite each other: the server refuses a save built on an old copy, and the app replays its own results on the newer copy. An open tournament refreshes about every 8 seconds. If both score the same match, the first one saved is kept and the other device is told.
- The database's final ranks and winners use the same order as the app. The daily clean-up also corrects tournaments saved earlier.
- Photos and player details added offline now reach every device.
- Organiser key: standings must match the match scores.
- Refreshing the page reopens the live tournament.
- Scores are whole numbers only, with a message when a value is refused or changed.
- Record a past tournament: impossible points, repeated names and future dates are flagged as you type.
- The number of players returns to your choice when courts are reduced.
- View only: Delete tournament (live screen) and photo / detail buttons are hidden.
- One rejected tournament no longer blocks the upload of the others.

**Design and layout**
- "Night court" colours (light and dark), phone bottom tab bar (the menu button stays), tap-to-pick score grid on touch screens, fixed rank and name columns on phones, loading placeholders, messages beside the fields, summary cards only on New tournament and Archive, top-three podium with share button, TV mode on the shared page, and a web address for each page, tournament and player.

## 1.5.0 – 2026-12-21

- Americano and Team Americano: **Court by court** option (on by default). The whole bracket is prepared at the start (no teammate twice; equal matches when "Equal games" is on, rest points when it is off) and followed match by match. Each court submits its own score and takes the next bracket match whose players are all here and free; every court shows its "Next on this court" match, which is kept for it.
- **Late players**: tick them on the setup screen (they rest first), or mark someone late during play. Their matches are pushed back until they arrive. If no bracket match fits a free court, a new match is made from the players who are resting – fresh teammates only, those who have waited longest first, and never 3 players straight back together from the same match – and the rest of the bracket is rebuilt so everyone still plays exactly their number of matches with no repeated teammate. When nothing can be played without the late players, all courts pause.
- Matches are numbered in the order they start and shown in Match history in rounds of one match per court; when a round is complete, those not in it get rest points (matchmaking total only). Scores can be corrected; standings are rebuilt from the match list.
- Americano brackets never repeat a teammate (the schedule is rebuilt until none repeats).
- New **Upcoming** tab next to Leaderboard and Match history: court by court shows the matches on court, the next match of each court and the rest of the bracket (matches waiting for a late player are marked); round by round shows the remaining rounds with who rests; Mexicano-type formats show the round on court.
- Leaderboards (live, final, saved tournaments and the shareable standings page) show **Total pts** – all points scored in matches – next to Avg pts. Hybrid keeps its own Actual pts column.
- Shareable standings page: a Match center with two tabs, **Standings** and **Match history** (on court now, then every round newest first, real court numbers), with a **player filter** – pick a player from the list or tap their name in the standings to see only their matches with W/L/T and a summary (played, W-T-L, total points, average, difference). The tab and filter are kept in the link (`&v=history&p=name`), so a player's own record can be shared. On phones the table keeps Avg, Total pts, Win % and Diff on screen.

## 1.4.0 – 2026-11-09

- Tournament tables (live, archive, champion, titles, backup, shared page, Record past) are ordered by average actual points per match, then win %, then the difference from matches played. Points lost and the difference count matches played only. Total points (with rest points and multipliers) are shown as "Matchmaking pts" and only used to pair players for the next rounds.

- "Remove background" in the photo editor: on-device AI person segmentation (Google MediaPipe, Apache-2.0, ~10 MB downloaded from jsDelivr/Google the first time it is used, then cached). Offline, a plain-background mode removes even backgrounds such as a wall. Photos never leave the device for this. Undo restores the original.

- Photo editor when adding or replacing a player photo: drag to position, zoom (slider, pinch or mouse wheel), rotate, brightness and reset, with a live preview of the card frame. Cut-outs keep their transparency.

- Americano and Team Americano: "Equal games" option (on by default) adds just enough rounds for everyone to play, and rest, the same number of times; the setup screen shows the plan (e.g. 10 players on 2 courts: 10 rounds, each plays 8 and rests 2). Team Americano with more teams than courts now spreads rests evenly in both modes. With the option off, resting players get average points in the tournament table (not in actual points).

- Player stats and the all-time leaderboard add up actual match points (no rest points, no multipliers) for points won, points lost and difference. Each tournament's own table still ranks by total points.

- Player photos now stand on the bottom edge of the card and the details header, without a frame, like a team-sheet player card. Cut-out pictures (transparent background) keep their transparency; ordinary photos fade softly into the card. Players without a photo keep their initials.

- Player cards show average points; "Name" removed from the sort options.
- Layout pass checked at 10 screen widths (320–1440 px): date field stays inside its box (also on iPhone), every button pair has equal width and height, archive and player cards reflow on small phones.

- Edit scores: correct any round from the Match history tab while playing. The tournament is replayed from that round with the same pairings, so points, rests, multipliers and boxes follow. Scores lock when a tournament is finished, or when it is resumed more than 15 minutes after "Save & exit" (the server enforces the lock for the organiser key).
- Excel backup (master key): Overview, Player stats, Team stats, Tournaments, Final standings and Matches sheets, styled and print-ready.
- Merge players (master key): combine two names for the same person across every tournament; photo and details follow.
- Nickname and preferred side for each player (new /api/profiles endpoint and player_profiles table). Adding needs the organiser key; changing needs the master key.
- Shareable read-only standings page (view.html?t=…): table, courts on now and last results, refreshing every 20 seconds.

- Player stats period filter: All time, This month, Last month, Last 3 / 6 months, This year, or custom From / To dates. Stats, ranks and the 30-match leaderboard count only tournaments played in that period.

- Two keys: `ADMIN_KEY` (organiser: create and play, add photos) and the new optional `MASTER_KEY` (also delete tournaments and matches, remove or rename players, change or remove photos). Enforced by the API; the app hides or blocks what your key can't do.
- Daily clean-up (`/api/maintenance`, Vercel cron): when the database passes 300 MB, match history of finished tournaments older than 60 days is removed. Final scores are always kept.
- Phones: the sidebar opens from a menu button (slightly see-through glass) instead of the bottom bar.
- Live tournament page text is 2pt larger. Photo options moved to a quiet link under the player details; players without a photo show their initials.

- New look based on the "rally" Figma design: light and dark themes, sidebar on desktop, icon strip on tablets, bottom navigation on phones.
- Bigger player name boxes; one per line when there isn't room for two.
- Modern buttons (larger, rounded, with icons). "Save & exit" keeps the tournament; "Delete tournament" removes it after confirming (the old "Abandon / exit" did the same as saving).
- Setup form keeps what you typed: changing the format, courts, date or number of players no longer clears player names or a custom tournament name.
- Finished tournaments can be continued: "Continue playing" in the archive or "Reopen & keep playing" on the champion card. Reopened Americano tournaments carry on with extra rounds until you finish them.
- Player stats redesigned as player cards (initials avatar, win %, titles, diff, played, position number) with a detail panel: rank, events, matches, titles, stat bars (win rate, avg points, points won share, podium rate, title rate), W/T/L record and tournament history.
- Two lists: "Leaderboard · 30+ matches" and "All players". Both ranked by win %, then titles, then points difference; sort pills keep 1, 2, 3… numbering.
- Optional player photos: add, change or remove a photo from a player's details. Photos are shrunk to a small JPEG, shown on the cards instead of initials, and synced through the database (new /api/photos endpoint and player_photos table, created automatically).
- Player details show the photo with the name and stats beside it; the tournament history list was removed from the card.
- Every word of a player or team name is capitalised (setup boxes, Record past and Player stats).
- Record past: "Max points per match", columns W / T / L / Pts won / Pts lost / Diff; points lost (matches × max points − points won) and the difference are worked out automatically, and can be overridden.
- Bigger score boxes and court rows; Submit round and Finish tournament are equal-size buttons; button pairs are the same width.
- Live round: larger Submit round / Finish tournament buttons side by side (stacked on phones). "Open archive" sits on the left of the setup form. Breadcrumb removed from the page header.

## 1.3.9 – 2026-11-08

- Player stats: the # column now numbers rows 1, 2, 3… in whatever order the table is sorted (e.g. by Win %). The 👑 stays next to the overall leader's name, also while searching.

## 1.3.8 – 2026-11-07

- Hybrid challenges now end once every court's leaderboard group has changed (at least one promotion or demotion in each group), instead of needing 3 players to move. With 2 courts one swap is enough.
- Challenge safety limit is now 4 rounds for every court count.

## 1.3.7 – 2026-11-07

- Hybrid challenges now continue until 3 players have moved to a different leaderboard group (promoted or demoted), not just shuffled inside their groups. Minimum 1 round (2 with extra players); safety limit = rounds that still give everyone a new teammate (4 with 2 courts, 6 with 3+).
- Challenge pairing never partners two strong players, prefers strongest with weakest, and avoids every teammate and opponent from earlier rounds of the same challenge.
- Fixed: Hybrid round 2 was partly Mexicano (lowest-ranked players always rested; courts could line up with the standings). Rounds 1–2 now ignore the standings completely.

## 1.3.6 – 2026-11-07

- Hybrid **Actual pts** = points from matches actually played (rest points never count). It is frozen for the whole challenge and updates when normal rounds resume.
- Challenge pairing ranks players by Actual pts (frozen at the start of the challenge), so rest points can't affect who is strong or weak.
- Challenge length: at least 1 round (2 with extra players); then it ends once the leaderboard (Pts Won) has moved by 2+ places since the challenge started, otherwise another round is played, up to 3. A third round also gets new partners and opponents.

## 1.3.4 – 2026-11-07

- Hybrid challenge trigger is back to leaderboard groups (as in 1.3.1): one group per court, extras in the lower groups; a challenge starts when any group keeps 4 of 4, 4 of 5 or 5 of 6 of the same players for 2 rounds in a row, whatever the order inside the group. (1.3.3 had switched to same-court repeats; that is undone.)

## 1.3.2 – 2026-11-07

- Mobile: the Archive → View header (tournament name and the format / date / target / courts line) no longer pushes the page wider than the screen; long text and long names now wrap to the next line on every screen. Checked at 320, 375 and 414 px wide.

## 1.3.1 – 2026-11-07

- Hybrid reworked: 2 Americano rounds first; then extras (up to 3) rest by strict rotation and the rest are seeded 4 per court by rank; challenge rounds trigger when a leaderboard group (1–4/5–8, or 1–5/6–10 with extras) keeps its core players for 2 rounds in a row (5 of 6 for groups of 6).
- Challenge rounds pair on the standings frozen before the challenge, give everyone new partners and new opponents versus the previous challenge round, and run until every player has played one (2 rounds with extra players). Challenge rest points: first-round sitters are paid later with their own next challenge score; second-round sitters get their first challenge score.

## 1.3.0 – 2026-11-07

- New **Hybrid** format: Mexicano seeding without multipliers; nobody partners the same player twice in a row; 4–5 players per court with one fair rest per 5-player court; challenge rounds (strongest with weakest) when a court keeps the same players two rounds in a row, until the standings move by 2+ places and everyone has played a challenge match (max 3).
- New **Record past** page: enter an old tournament's details and final table; it is saved to the archive, the database (with the organiser key) and Player stats. Archive shows it as "Recorded".
- Player stats now rank by average points per match (1.0x points ÷ matches played), then win %, then titles, with a new Avg pts column.
- Rest points in the round preview now show as whole numbers like everything else.

## 1.2.5 – 2026-11-03

- Exact points: multiplied scores and rest points are stored with their decimals (4 places) and every calculation, ranking and the winner use the exact values. A total of 14.8 shows as 15, the next round adds to 14.8 (not 15), and 15.3 shows as 15.
- Screens round to the nearest whole number (halves round up); hover over a points value to see the exact figure. The Diff column is shown as shown-won minus shown-lost so the columns add up.
- Database: point columns become exact NUMERIC (from whole numbers or 2 decimal places). The upgrade runs automatically on the next request and keeps existing values.

## 1.2.4 – 2026-11-03

- Points are whole numbers again: multiplied scores and rest points are rounded down (14.2 and 14.6 both become 14; rest 6.5 becomes 6). Tournaments that already recorded decimal points keep them; new rounds add whole numbers. No database change is needed.

## 1.2.0 – 2026-11-03

- Super Mexicano multipliers now depend on how many courts are in use: the bottom court is always 1.0x and higher courts earn more (2 courts 1.1/1.0, 3 courts 1.2/1.1/1.0, 4 courts 1.225/1.15/1.075/1.0, up to a 1.3x cap). Rounds 1–2 stay flat 1.0x; one court has no multipliers. Full table in the README; values in `SUPER_MEXICANO_COURT_MULTIPLIERS` in `app.js`.
- New **Pts (1.0x)** column in the live leaderboard and archive standings: points scored in matches with no multipliers and no rest points. It is used only to work out rest averages, never for ranking or the winner.
- Rest points before a player's first match (e.g. resting in round 1) are now the round's base score: total points scored that round ÷ players who played (previously half the match target).
- Rest points after exactly one game are (round base score + that game's score) ÷ 2, e.g. (8 + 5) ÷ 2 = 6.5; from two games on, the player's own average is used.
- Points now keep decimals (2 places) instead of rounding to whole numbers, so multiplied scores and rest points are exact (16 × 1.075 = 17.2, rest 6.5). The database upgrades itself on the next request: point columns change from whole numbers to NUMERIC(10,2) and existing values are kept.
- Player stats now rank by points won, then win %, then fewest losses, then most ties, then titles; the topper gets a crown. Click **#** to return to this order after sorting by another column.

## 1.1.1 – 2026-11-03

- Super Mexicano with a single court no longer applies multipliers (every match counts 1.0x).
- Rest (bye) points are now the player's average raw match score, multiplied by the multiplier of the court their current standing puts them on. Earlier multipliers and earlier rest awards no longer inflate the average. The resting box shows each player's award before the round is submitted.
- Fixed: reopening a finished tournament from the archive showed the champion but an empty leaderboard table.

## 1.1.0 – 2026-11-02

- Online database: tournaments sync to Postgres (Neon) through Vercel functions in `api/`, so the archive is shared across devices and survives clearing the browser.
- Organiser key (`ADMIN_KEY`): anyone can view; only devices with the key can save or delete. Status and key entry live at the bottom of the sidebar.
- New **Player stats** screen: all-time table for players and teams with titles, podiums, W/T/L, win %, points and per-player tournament history.
- Tournaments already saved on a device upload automatically when the key is added; "☁ Saved online" badge in the archive.
- Archive is no longer capped at 25 tournaments.
- Storage moved from `app.js` to `cloud.js`; service worker cache bumped to v3 and never caches `/api/` calls.

## 1.0.0 – 2026-11-02

- New responsive interface: sidebar on desktop, icon rail on tablet, hamburger drawer on mobile.
- Summary tiles for saved, in-progress and completed tournaments and the live round.
- Tournament engine moved to `app.js`; scheduling, scoring and archive logic unchanged.
- PWA: updated manifest with 192/512px icons, offline-capable service worker, install button.
- Added README, LICENSE, `.gitignore` and a GitHub Pages workflow.
