/* Analysis: the calculations behind a player's page (profile.js). No page code here, so every
   chart, card and table uses the same formulas.

   What counts
   - Matches of finished tournaments. Points are match points at 1.0x (no rest points, no multipliers),
     the same as in the Players ranking. In doubles each player gets the score of their team.
   - Matches are played to 8, 16, 20, 24 or 32 points. In career figures every match counts as one to
     SCALE (16) points: 10 of 20 counts as 8. A tournament's own table keeps the real scores.
   - A match belongs to the date of its tournament (a calendar day chosen by the organiser), so the
     month never depends on the time zone of the device.
   - Team formats count for both partners when the team is saved as "Ali & Omar".
   - Performance uses each tournament's table, so results recorded from paper count too. Teammates and
     opponents need the match list, which those tournaments don't have; nothing is guessed.
   - The main view is a player's latest MAX_MATCHES matches; "All-time" uses every match. Both need
     MIN_MATCHES matches. A month needs MIN_TOURNAMENTS tournaments. The Players ranking, the skill rating
     and the Excel backup take the latest matches in the same way, through takeLatest().
   - Players are told apart by name (ignoring case and extra spaces), like everywhere in the app. */
(g => {
    const MIN_MATCHES = 30;      // latest matches and all-time: matches a player needs
    const MAX_MATCHES = 30;      // latest matches: how many count
    const MIN_TOURNAMENTS = 2;   // one month: tournaments a player needs in that month
    const MIN_PAIR = 2;          // matches with a teammate, or against an opponent, to be ranked (any period)
    const SCALE = 16;            // every match counts as one to this many points
    const TIME_ZONE = 'Asia/Riyadh';   // decides which month is "now", and so still in progress

    const TEAM_FORMATS = ['team-mexicano', 'team-americano', 'beat-the-box'];
    const key = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    const title = s => (g.titleCaseName ? g.titleCaseName(s) : String(s ?? '').trim().replace(/\s+/g, ' '));
    // Removes the noise of adding fractions, nothing more.
    const exact = n => Math.round((Number(n) || 0) * 1e8) / 1e8;
    // What one point of a match to `max` points is worth on the common scale.
    const scaleOf = max => SCALE / (Number(max) || SCALE);
    const split = name => String(name ?? '').split(/\s*&\s*/).map(x => x.trim()).filter(Boolean);
    // The two players of a side, or null when it is a team name such as "Red Team".
    const playersOf = name => { const p = split(name); return p.length === 2 && key(p[0]) !== key(p[1]) ? p : null; };
    const monthOf = date => (/^\d{4}-\d{2}/.test(date || '') ? date.slice(0, 7) : '');
    const created = id => Number(String(id).replace(/\D/g, '')) || 0;
    // Tournaments by date; on the same day, the one created last is the newest.
    const newestFirst = (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || created(b.id) - created(a.id) || String(b.id).localeCompare(String(a.id));

    // The current month where the club is ("2026-12").
    function currentMonth(now = new Date()) {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit' }).formatToParts(now).map(x => [x.type, x.value]));
        return `${p.year}-${p.month}`;
    }
    const shiftMonth = (m, n) => { const [y, mo] = m.split('-').map(Number), d = new Date(Date.UTC(y, mo - 1 + n, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };

    /* ---------- the latest matches ---------- */
    const tally = list => ({
        played: list.length, wins: list.filter(m => m.result === 'W').length, ties: list.filter(m => m.result === 'T').length, losses: list.filter(m => m.result === 'L').length,
        won: exact(list.reduce((n, m) => n + m.scored, 0)), lost: exact(list.reduce((n, m) => n + m.conceded, 0))
    });
    // events: one player's tournaments, newest first: { played, wins, ties, losses, won, lost, list }.
    // Keeps the latest `limit` matches. A tournament that fits only partly is cut to its last matches;
    // one saved as a final table (no match list) can't be cut, so counting stops before it.
    function takeLatest(events, limit = MAX_MATCHES) {
        const out = [];
        let left = limit;
        for (const e of events) {
            if (left <= 0) break;
            if (e.played <= left) { out.push(e); left -= e.played; continue; }
            if (e.list && e.list.length === e.played) { const list = e.list.slice(-left); out.push({ ...e, ...tally(list), list, cut: true }); }
            break;
        }
        return out;
    }

    // The matches of one tournament in the order they were played. Unusable ones (a missing score or
    // side, or the same player twice) are left out and counted, never repaired.
    function readMatches(t) {
        const rows = [], ids = new Set(), out = [];
        let flagged = 0;
        (Array.isArray(t.matchHistory) ? t.matchHistory : []).forEach(r => (Array.isArray(r && r.matches) ? r.matches : []).forEach(m => {
            const id = `${t.id}:${r.round}:${m.court}`;
            if (ids.has(id)) return;
            ids.add(id);
            rows.push({ id, m, round: Number(r.round) || 0, court: Number(m.court) || 0 });
        }));
        rows.sort((a, b) => (a.m.seq && b.m.seq ? a.m.seq - b.m.seq : a.round - b.round || a.court - b.court));
        const max = Number(t.maxPoints) || 16;
        for (const { id, m, round, court } of rows) {
            const sides = [[m.team1, m.score1], [m.team2, m.score2]].map(([text, score]) => {
                const people = playersOf(text);
                return { players: people ? people.map(key) : [], score: Number(score), name: key(text), label: title(text), pair: people ? people.map(key).sort().join(' & ') : key(text) };
            });
            const all = sides.flatMap(s => s.players);
            if (sides.some(s => !s.pair || !Number.isFinite(s.score) || s.score < 0) || new Set(all).size !== all.length) { flagged++; continue; }
            if (sides[0].score + sides[1].score > max) flagged++;   // kept as saved
            out.push({ id, tournament: t.name || '', date: t.date || '', month: monthOf(t.date), team: TEAM_FORMATS.includes(t.format), max, round, court, sides });
        }
        return { matches: out, any: rows.length > 0, flagged };
    }
    // One match seen from side i.
    function seenFrom(m, i) {
        // `diff` is the real difference of the score; scored, conceded and margin are on the common scale.
        const mine = m.sides[i], theirs = m.sides[1 - i], diff = exact(mine.score - theirs.score), k = scaleOf(m.max);
        return { ...m, mine, theirs, scored: mine.score * k, conceded: theirs.score * k, diff, margin: Math.abs(diff) * k, result: diff > 0 ? 'W' : diff < 0 ? 'L' : 'T' };
    }
    // The matches of one entry of a tournament table (a player, or a team in team formats).
    function matchesFor(matches, name, isTeam) {
        const k = key(name), out = [];
        matches.forEach(m => { const i = m.sides.findIndex(s => (isTeam ? s.name === k : s.players.includes(k))); if (i >= 0) out.push(seenFrom(m, i)); });
        return out;
    }

    /* ---------- the saved tournaments as players, results and matches ---------- */
    function collect(tournaments) {
        const names = new Map();       // key → name as last written
        const results = [];            // one line per player per tournament
        const info = { tournaments: 0, tablesOnly: 0, matches: 0, flagged: 0, teamNames: new Set(), from: '', to: '' };
        const list = (tournaments || []).filter(t => t && t.isFinished).sort((a, b) => newestFirst(b, a));

        for (const t of list) {
            const team = TEAM_FORMATS.includes(t.format), date = t.date || '', month = monthOf(date), max = Number(t.maxPoints) || 16;
            const read = readMatches(t);
            info.tournaments++;
            info.flagged += read.flagged;
            info.matches += read.matches.length;
            if (!read.any) info.tablesOnly++;
            if (date) { if (!info.from) info.from = date; info.to = date; }

            // Results per player, from the tournament's table (same figures as the Players ranking).
            const seen = new Set();
            for (const p of t.participants || t.players || []) {
                if (!p || !key(p.name) || seen.has(key(p.name))) continue;
                seen.add(key(p.name));
                const played = p.roundsPlayed || (p.wins || 0) + (p.ties || 0) + (p.losses || 0);
                if (!played) continue;
                const rests = (t.matchHistory || []).reduce((n, r) => n + (r.byesApplied || []).filter(b => b.name === p.name).reduce((m, b) => m + (b.pts || 0), 0), 0);
                const won = typeof p.rawPoints === 'number' ? p.rawPoints : Math.max(0, (p.points || 0) - rests);
                const lost = typeof p.rawPointsLost === 'number' ? p.rawPointsLost : t.recorded ? (p.pointsLost || 0) : Math.max(0, played * max - won);
                const people = team ? playersOf(p.name) : [p.name];
                if (!people) { info.teamNames.add(title(p.name)); continue; }
                const list = matchesFor(read.matches, p.name, team), k = scaleOf(max);
                people.forEach(n => {
                    names.set(key(n), title(n));
                    results.push({ player: key(n), date, month, team, max, played, wins: p.wins || 0, ties: p.ties || 0, losses: p.losses || 0, won: won * k, lost: lost * k, list });
                });
            }
        }
        return { names, results, info };
    }

    /* ---------- filters ---------- */
    // filter: { month: 'YYYY-MM' for one month, or all: true for every match, or neither for the latest
    //           matches; kind: 'all' | 'individual' | 'team' }
    const inScope = (x, f) => (!f.month || x.month === f.month) && (!f.kind || f.kind === 'all' || x.team === (f.kind === 'team'));

    // Everyone with at least one match, most matches first.
    function players(data, f = {}) {
        const n = new Map();
        data.results.forEach(r => { if (inScope(r, { kind: f.kind })) n.set(r.player, (n.get(r.player) || 0) + r.played); });
        return [...n].map(([k, played]) => ({ key: k, name: data.names.get(k) || k, played })).sort((a, b) => b.played - a.played || a.name.localeCompare(b.name));
    }

    /* ---------- which matches count ---------- */
    // A month: every match, if the player played enough tournaments in it. Otherwise the latest matches,
    // or all of them, if the player has enough. `used` holds one result per tournament, oldest first.
    function eligible(data, player, f = {}) {
        const rows = data.results.filter(r => r.player === player && inScope(r, f));
        const matches = rows.reduce((n, r) => n + r.played, 0), tournaments = rows.length;
        const enough = f.month ? tournaments >= MIN_TOURNAMENTS : matches >= MIN_MATCHES;
        return { matches, tournaments, enough, used: !enough ? [] : f.month || f.all ? rows : takeLatest([...rows].reverse()).reverse() };
    }
    const minTogether = () => MIN_PAIR, minAgainst = () => MIN_PAIR;

    /* ---------- performance ---------- */
    // Totals and averages of one player. null when there is not enough to show, so nothing shows a false zero.
    function summary(data, player, f = {}) {
        const e = eligible(data, player, f), rows = e.used;
        const sum = k => exact(rows.reduce((n, r) => n + r[k], 0));
        const matches = sum('played');
        if (!matches) return null;
        const scored = sum('won'), conceded = sum('lost'), dates = rows.map(r => r.date).filter(Boolean).sort();
        return {
            matches, played: e.matches, tournaments: rows.length, wins: sum('wins'), ties: sum('ties'), losses: sum('losses'),
            winPct: (100 * sum('wins')) / matches,
            scored, conceded, net: exact(scored - conceded),
            avgScored: scored / matches, avgConceded: conceded / matches, avgNet: (scored - conceded) / matches,
            from: dates[0] || '', to: dates[dates.length - 1] || '',
            lengths: [...new Set(rows.map(r => r.max))].sort((a, b) => a - b)
        };
    }
    // Months in which the player has matches, oldest first.
    function months(data, player, kind = 'all') {
        return [...new Set(data.results.filter(r => r.player === player && r.month && inScope(r, { kind })).map(r => r.month))].sort();
    }
    // Every month from the first to the last one played; `stats` is null for a month without enough tournaments.
    function trend(data, player, kind = 'all') {
        const has = months(data, player, kind), out = [];
        if (!has.length) return out;
        for (let m = has[0]; m <= has[has.length - 1]; m = shiftMonth(m, 1)) {
            const e = eligible(data, player, { month: m, kind });
            out.push({ month: m, matches: e.matches, tournaments: e.tournaments, stats: e.enough ? summary(data, player, { month: m, kind }) : null });
        }
        return out;
    }
    // The months compared at first: the latest finished month played, against the one before it.
    function defaultComparison(data, player, kind = 'all', now = currentMonth()) {
        const has = months(data, player, kind), good = has.filter(m => eligible(data, player, { month: m, kind }).enough);
        const last = list => list[list.length - 1], before = m => list => last(list.filter(x => x < m));
        const a = before(now)(good) || last(good) || before(now)(has) || last(has) || shiftMonth(now, -1);
        return { a, b: before(a)(good) || before(a)(has) || shiftMonth(a, -1) };
    }
    // Month A minus month B. `change` is null when either month has too little to show.
    function compare(data, player, a, b, kind = 'all') {
        const A = summary(data, player, { month: a, kind }), B = summary(data, player, { month: b, kind });
        const change = A && B ? Object.fromEntries(['matches', 'scored', 'conceded', 'net', 'avgScored', 'avgConceded', 'avgNet', 'winPct'].map(k => [k, exact(A[k] - B[k])])) : null;
        return { a: A, b: B, change };
    }

    /* ---------- one player's matches, always from that player's side, oldest first ---------- */
    const matchesOf = (data, player, f = {}) => eligible(data, player, f).used.flatMap(r => r.list);

    // Longest run of wins and the run at the end. A loss or a tie ends a winning run.
    function streaks(list) {
        let best = 0, bestEnd = -1, run = 0;
        list.forEach((r, i) => { run = r === 'W' ? run + 1 : 0; if (run && run >= best) { best = run; bestEnd = i; } });
        let n = 0;
        while (n < list.length && list[list.length - 1 - n] === list[list.length - 1]) n++;
        return { longest: best, longestFrom: best ? bestEnd - best + 1 : -1, longestTo: bestEnd, current: n, currentResult: list.length ? list[list.length - 1] : '' };
    }

    function totals(list) {
        const n = list.length, count = r => list.filter(m => m.result === r).length, sum = k => exact(list.reduce((t, m) => t + m[k], 0));
        const wins = count('W'), scored = sum('scored'), conceded = sum('conceded');
        return {
            matches: n, wins, ties: count('T'), losses: count('L'), winPct: (100 * wins) / n,
            scored, conceded, net: exact(scored - conceded), avgScored: scored / n, avgConceded: conceded / n,
            avgMargin: sum('margin') / n
        };
    }
    function group(list, keysOf) {
        const out = new Map();
        list.forEach(m => keysOf(m).forEach(k => { if (!out.has(k)) out.set(k, []); out.get(k).push(m); }));
        return out;
    }

    /* ---------- teammates ---------- */
    // Ranked: enough matches together first, then win %, average points, longest win streak.
    function teammates(data, player, f = {}) {
        const by = group(matchesOf(data, player, f), m => m.mine.players.filter(k => k !== player));
        return [...by].map(([k, list]) => ({ key: k, name: data.names.get(k) || title(k), ...totals(list), ...streaks(list.map(m => m.result)), list, enough: list.length >= minTogether(f) }))
            .sort((a, b) => (b.enough - a.enough) || (b.winPct - a.winPct) || (b.avgScored - a.avgScored) || (b.longest - a.longest) || (b.matches - a.matches) || a.name.localeCompare(b.name));
    }

    /* ---------- opponents ---------- */
    // by: 'player' (each opponent, whoever they partnered) or 'pair' (the exact two opponents).
    // The closest rival is the one with the lowest average margin of all opponents: the points between the
    // two scores, whoever won. Ranked: enough matches first, then lowest average margin, then most matches.
    function opponents(data, player, f = {}, by = 'player') {
        const groups = group(matchesOf(data, player, f), m => (by === 'pair' ? [m.theirs.pair] : m.theirs.players));
        // A pair is written in alphabetical order; a team name is shown as it was saved.
        const nameOf = (k, list) => {
            if (by !== 'pair') return data.names.get(k) || title(k);
            const { players: two, label } = list[list.length - 1].theirs;
            return two.length ? k.split(' & ').map(x => data.names.get(x) || title(x)).join(' & ') : label;
        };
        return [...groups].map(([k, list]) => ({ key: k, name: nameOf(k, list), ...totals(list), list, enough: list.length >= minAgainst(f) }))
            .sort((a, b) => (b.enough - a.enough) || (a.avgMargin - b.avgMargin) || (b.matches - a.matches) || a.name.localeCompare(b.name));
    }

    g.Analysis = {
        MIN_MATCHES, MAX_MATCHES, MIN_TOURNAMENTS, MIN_PAIR, SCALE, TIME_ZONE, scaleOf, key, minTogether, minAgainst,
        newestFirst, readMatches, matchesFor, takeLatest, collect, players, eligible, summary, months, trend, defaultComparison, compare, matchesOf, streaks, teammates, opponents, currentMonth, shiftMonth
    };
})(globalThis);
