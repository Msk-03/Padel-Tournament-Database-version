/* Analysis: the calculations behind the Analysis page (analysis-ui.js). No page code here, so every
   chart, card and table uses the same formulas.

   What counts
   - Matches of finished tournaments. Points are match points at 1.0x (no rest points, no multipliers),
     the same as in Player stats. In doubles each player gets the score of their team.
   - A match belongs to the date of its tournament (a calendar day chosen by the organiser), so the
     month never depends on the time zone of the device.
   - Team formats count for both partners when the team is saved as "Ali & Omar".
   - Performance uses each tournament's table, so results recorded from paper count too. Teammates and
     opponents need the match list, which those tournaments don't have; nothing is guessed.
   - Players are told apart by name (ignoring case and extra spaces), like everywhere in the app. */
(g => {
    const CLOSE_MARGIN = 3;    // a match is close when the scores are at most this far apart
    const MIN_TOGETHER = 5;    // matches together before a teammate is ranked
    const MIN_AGAINST = 3;     // matches against before a rival is more than provisional
    const TIME_ZONE = 'Asia/Riyadh';   // decides which month is "now", and so still in progress

    const TEAM_FORMATS = ['team-mexicano', 'team-americano', 'beat-the-box'];
    const key = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    const title = s => (g.titleCaseName ? g.titleCaseName(s) : String(s ?? '').trim().replace(/\s+/g, ' '));
    const exact = n => Math.round((Number(n) || 0) * 10000) / 10000;
    const split = name => String(name ?? '').split(/\s*&\s*/).map(x => x.trim()).filter(Boolean);
    // The two players of a side, or null when it is a team name such as "Red Team".
    const playersOf = name => { const p = split(name); return p.length === 2 && key(p[0]) !== key(p[1]) ? p : null; };
    const monthOf = date => (/^\d{4}-\d{2}/.test(date || '') ? date.slice(0, 7) : '');
    const created = id => Number(String(id).replace(/\D/g, '')) || 0;

    // The current month where the club is ("2026-12").
    function currentMonth(now = new Date()) {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit' }).formatToParts(now).map(x => [x.type, x.value]));
        return `${p.year}-${p.month}`;
    }
    const shiftMonth = (m, n) => { const [y, mo] = m.split('-').map(Number), d = new Date(Date.UTC(y, mo - 1 + n, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };

    /* ---------- the saved tournaments as players, results and matches ---------- */
    function collect(tournaments) {
        const names = new Map();       // key → name as last written
        const results = [];            // one line per player per tournament
        const matches = [];            // every match, oldest first
        const info = { tournaments: 0, tablesOnly: 0, matches: 0, flagged: 0, teamNames: new Set(), from: '', to: '' };
        const list = (tournaments || []).filter(t => t && t.isFinished)
            .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || created(a.id) - created(b.id) || String(a.id).localeCompare(String(b.id)));

        for (const t of list) {
            const team = TEAM_FORMATS.includes(t.format), date = t.date || '', month = monthOf(date), max = Number(t.maxPoints) || 16;
            info.tournaments++;
            if (date) { if (!info.from) info.from = date; info.to = date; }

            // Results per player, from the tournament's table (same figures as Player stats).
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
                people.forEach(n => {
                    names.set(key(n), title(n));
                    results.push({ player: key(n), date, month, team, max, played, wins: p.wins || 0, ties: p.ties || 0, losses: p.losses || 0, won, lost });
                });
            }

            // Matches, in the order they were played.
            const rows = [], ids = new Set();
            (Array.isArray(t.matchHistory) ? t.matchHistory : []).forEach(r => (Array.isArray(r && r.matches) ? r.matches : []).forEach(m => {
                const id = `${t.id}:${r.round}:${m.court}`;
                if (ids.has(id)) return;
                ids.add(id);
                rows.push({ id, m, round: Number(r.round) || 0, court: Number(m.court) || 0 });
            }));
            if (!rows.length) { info.tablesOnly++; continue; }
            rows.sort((a, b) => (a.m.seq && b.m.seq ? a.m.seq - b.m.seq : a.round - b.round || a.court - b.court));
            for (const { id, m, round, court } of rows) {
                const sides = [[m.team1, m.score1], [m.team2, m.score2]].map(([text, score]) => {
                    const people = playersOf(text);
                    return { players: people ? people.map(key) : [], score: Number(score), label: title(text), pair: people ? people.map(key).sort().join(' & ') : key(text) };
                });
                const all = sides.flatMap(s => s.players);
                // Unusable: a missing score or side, or the same player twice. Never repaired, only counted.
                if (sides.some(s => !s.pair || !Number.isFinite(s.score) || s.score < 0) || new Set(all).size !== all.length) { info.flagged++; continue; }
                if (sides[0].score + sides[1].score > max) info.flagged++;   // kept as saved
                info.matches++;
                matches.push({ id, tournament: t.name || '', date, month, team, max, round, court, sides });
            }
        }
        return { names, results, matches, info };
    }

    /* ---------- filters ---------- */
    // filter: { month: 'YYYY-MM' or '' for all time, kind: 'all' | 'individual' | 'team' }
    const inScope = (x, f) => (!f.month || x.month === f.month) && (!f.kind || f.kind === 'all' || x.team === (f.kind === 'team'));

    // Everyone with at least one match, most matches first.
    function players(data, f = {}) {
        const n = new Map();
        data.results.forEach(r => { if (inScope(r, { kind: f.kind })) n.set(r.player, (n.get(r.player) || 0) + r.played); });
        return [...n].map(([k, played]) => ({ key: k, name: data.names.get(k) || k, played })).sort((a, b) => b.played - a.played || a.name.localeCompare(b.name));
    }

    /* ---------- performance ---------- */
    // Totals and averages of one player. null when there are no matches, so nothing shows a false zero.
    function summary(data, player, f = {}) {
        const rows = data.results.filter(r => r.player === player && inScope(r, f));
        const sum = k => exact(rows.reduce((n, r) => n + r[k], 0));
        const matches = sum('played');
        if (!matches) return null;
        const scored = sum('won'), conceded = sum('lost'), dates = rows.map(r => r.date).filter(Boolean).sort();
        return {
            matches, wins: sum('wins'), ties: sum('ties'), losses: sum('losses'),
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
    // Every month from the first to the last one played; `stats` is null for a month without matches.
    function trend(data, player, kind = 'all') {
        const has = months(data, player, kind), out = [];
        if (!has.length) return out;
        for (let m = has[0]; m <= has[has.length - 1]; m = shiftMonth(m, 1)) out.push({ month: m, stats: summary(data, player, { month: m, kind }) });
        return out;
    }
    // The months compared at first: the latest finished month played, against the one before it.
    function defaultComparison(data, player, kind = 'all', now = currentMonth()) {
        const has = months(data, player, kind), done = has.filter(m => m < now);
        const a = done.length ? done[done.length - 1] : has[has.length - 1] || shiftMonth(now, -1);
        const earlier = has.filter(m => m < a);
        return { a, b: earlier.length ? earlier[earlier.length - 1] : shiftMonth(a, -1) };
    }
    // Month A minus month B. `change` is null when either month has no matches.
    function compare(data, player, a, b, kind = 'all') {
        const A = summary(data, player, { month: a, kind }), B = summary(data, player, { month: b, kind });
        const change = A && B ? Object.fromEntries(['matches', 'scored', 'conceded', 'net', 'avgScored', 'avgConceded', 'avgNet', 'winPct'].map(k => [k, exact(A[k] - B[k])])) : null;
        return { a: A, b: B, change };
    }

    /* ---------- one player's matches, always from that player's side ---------- */
    function matchesOf(data, player, f = {}) {
        const out = [];
        for (const m of data.matches) {
            if (!inScope(m, f)) continue;
            const i = m.sides.findIndex(s => s.players.includes(player));
            if (i < 0) continue;
            const mine = m.sides[i], theirs = m.sides[1 - i], diff = exact(mine.score - theirs.score);
            out.push({ ...m, mine, theirs, scored: mine.score, conceded: theirs.score, diff, margin: Math.abs(diff), close: Math.abs(diff) <= CLOSE_MARGIN, result: diff > 0 ? 'W' : diff < 0 ? 'L' : 'T' });
        }
        return out;
    }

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
        const wins = count('W'), scored = sum('scored'), conceded = sum('conceded'), close = list.filter(m => m.close).length;
        return {
            matches: n, wins, ties: count('T'), losses: count('L'), winPct: (100 * wins) / n,
            scored, conceded, net: exact(scored - conceded), avgScored: scored / n, avgConceded: conceded / n,
            close, closePct: (100 * close) / n, avgMargin: sum('margin') / n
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
        return [...by].map(([k, list]) => ({ key: k, name: data.names.get(k) || title(k), ...totals(list), ...streaks(list.map(m => m.result)), list, enough: list.length >= MIN_TOGETHER }))
            .sort((a, b) => (b.enough - a.enough) || (b.winPct - a.winPct) || (b.avgScored - a.avgScored) || (b.longest - a.longest) || (b.matches - a.matches) || a.name.localeCompare(b.name));
    }

    /* ---------- opponents ---------- */
    // by: 'player' (each opponent, whoever they partnered) or 'pair' (the exact two opponents).
    // Ranked: enough matches first, then most close matches, smallest average margin, most matches.
    function opponents(data, player, f = {}, by = 'player') {
        const groups = group(matchesOf(data, player, f), m => (by === 'pair' ? [m.theirs.pair] : m.theirs.players));
        // A pair is written in alphabetical order; a team name is shown as it was saved.
        const nameOf = (k, list) => {
            if (by !== 'pair') return data.names.get(k) || title(k);
            const { players: two, label } = list[list.length - 1].theirs;
            return two.length ? k.split(' & ').map(x => data.names.get(x) || title(x)).join(' & ') : label;
        };
        return [...groups].map(([k, list]) => ({ key: k, name: nameOf(k, list), ...totals(list), list, enough: list.length >= MIN_AGAINST }))
            .sort((a, b) => (b.enough - a.enough) || (b.close - a.close) || (a.avgMargin - b.avgMargin) || (b.matches - a.matches) || a.name.localeCompare(b.name));
    }

    g.Analysis = {
        CLOSE_MARGIN, MIN_TOGETHER, MIN_AGAINST, TIME_ZONE, key,
        collect, players, summary, months, trend, defaultComparison, compare, matchesOf, streaks, teammates, opponents, currentMonth, shiftMonth
    };
})(globalThis);
