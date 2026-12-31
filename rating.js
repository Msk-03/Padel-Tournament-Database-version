// Standings order, names, skill rating (0–10) and win streaks. Used by the app and the shared standings page.

// Names are shown and saved with every word capitalised: "marzouq al hassan" → "Marzouq Al Hassan",
// "ali & omar" → "Ali & Omar", "al-noor" → "Al-Noor". The rest of each word is kept as typed.
function titleCaseName(str) {
    return String(str == null ? '' : str).trim().replace(/\s+/g, ' ')
        .replace(/(^|[\s&\-'(/])(\p{Ll})/gu, (m, a, b) => a + b.toLocaleUpperCase());
}

// A match by who plays whom, whatever the order of the names: the key of its typed scores.
function matchKey(m) { return [[m.p1, m.p2], [m.p3, m.p4]].map(side => side.filter(Boolean).sort().join('&')).sort().join('|'); }

/* ---------- tournament standings order ----------
   Every tournament table (live, results, titles, backup, shared page) is ordered by:
   1. average actual points per match (match points at 1.0x – no rest points, no multipliers),
   2. win % (wins ÷ matches played),
   3. titles won before this tournament (fixed when it starts),
   4. actual points difference (actual points won − actual points lost).
   Beat the Box keeps its box order first. */
function actualPts(p) { return typeof p.rawPoints === 'number' ? p.rawPoints : (p.points || 0); }
function actualLost(p) { return typeof p.rawPointsLost === 'number' ? p.rawPointsLost : (p.pointsLost || 0); }
function matchesPlayed(p) { return p.roundsPlayed || ((p.wins || 0) + (p.ties || 0) + (p.losses || 0)); }
function avgActual(p) { const n = matchesPlayed(p); return n ? actualPts(p) / n : 0; }
function winRate(p) { const n = matchesPlayed(p); return n ? (p.wins || 0) / n : 0; }
function actualDiff(p) { return Math.round((actualPts(p) - actualLost(p)) * 10000) / 10000; }
function standingsComparator(fmt) {
    return (a, b) => {
        if (fmt === 'beat-the-box' && a.currentBox && b.currentBox && a.currentBox !== b.currentBox) return a.currentBox - b.currentBox;
        const av = avgActual(b) - avgActual(a);
        if (Math.abs(av) > 1e-9) return av;
        const wr = winRate(b) - winRate(a);
        if (Math.abs(wr) > 1e-9) return wr;
        const ti = (b.titles || 0) - (a.titles || 0);
        if (ti) return ti;
        const df = actualDiff(b) - actualDiff(a);
        if (Math.abs(df) > 1e-9) return df;
        return ((b.points || 0) - (a.points || 0)) || String(a.name).localeCompare(String(b.name));
    };
}
function rankStandings(list, fmt) { return [...(list || [])].sort(standingsComparator(fmt)); }
// On the server these files are modules, where a function is not global by itself.
Object.assign(globalThis, { titleCaseName, matchKey, actualPts, actualLost, matchesPlayed, avgActual, winRate, actualDiff, standingsComparator, rankStandings });

// Rating: a player's latest 30 matches (counted like the ranking, see takeLatest in analysis.js) from
// finished tournaments of the last 4 months. Under 20 matches there is no rating. Team results count
// for both partners. Everyone who shares first place gets the title.
//   40% win rate · 25% share of points won · 25% title rate · 10% podium rate
(g => {
    const MIN_MATCHES = 20, MAX_MATCHES = 30, MONTHS = 4;
    const TEAM_FORMATS = ['team-mexicano', 'team-americano', 'beat-the-box'];
    const key = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    const members = name => key(name).split(/\s*&\s*/).filter(Boolean);
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    // Map of player (name in lower case) → { rating: number | null, matches }
    // Average points as shown: always two decimals.
    const average = n => (Math.round((Number(n) || 0) * 100 + 1e-7) / 100).toFixed(2);

    // The position of each entry of an already sorted table. Equal average points share a position
    // (1, 1, 3); win %, titles and difference then only decide the order they are listed in.
    // Beat the Box shares only inside one box. Someone who has not played shares with nobody.
    function places(sorted, format) {
        const played = p => p.roundsPlayed || (p.wins || 0) + (p.ties || 0) + (p.losses || 0);
        const avg = p => (typeof p.rawPoints === 'number' ? p.rawPoints : p.points || 0) / played(p);
        const tied = (a, b) => played(a) > 0 && played(b) > 0 && Math.abs(avg(a) - avg(b)) < 1e-9
            && !(format === 'beat-the-box' && a.currentBox !== b.currentBox);
        const out = [];
        sorted.forEach((p, i) => out.push(i && tied(sorted[i - 1], p) ? out[i - 1] : i + 1));
        return out;
    }
    // Everyone in first place.
    const winners = (sorted, format) => { const at = places(sorted, format); return sorted.filter((p, i) => at[i] === 1); };

    function compute(tournaments, now = new Date()) {
        const since = iso(new Date(now.getFullYear(), now.getMonth() - MONTHS, now.getDate())), today = iso(now);
        const events = new Map();
        const recent = tournaments.filter(t => t.isFinished && t.date >= since && t.date <= today)
            .sort(g.Analysis.newestFirst);
        for (const t of recent) {
            const seen = new Set(), team = TEAM_FORMATS.includes(t.format), order = g.rankStandings(t.participants || [], t.format), at = places(order, t.format);
            const read = g.Analysis.readMatches(t).matches, scale = g.Analysis.scaleOf(t.maxPoints);
            order.forEach((p, i) => {
                const played = p.roundsPlayed || (p.wins || 0) + (p.ties || 0) + (p.losses || 0);
                if (!played) return;
                const won = typeof p.rawPoints === 'number' ? p.rawPoints : p.points || 0;
                const lost = typeof p.rawPointsLost === 'number' ? p.rawPointsLost : Math.max(0, played * (t.maxPoints || 16) - won);
                const matches = g.Analysis.matchesFor(read, p.name, team);
                for (const k of team ? members(p.name) : [key(p.name)]) {
                    if (!k || seen.has(k)) continue;
                    seen.add(k);
                    if (!events.has(k)) events.set(k, []);
                    events.get(k).push({ played, wins: p.wins || 0, won: won * scale, lost: lost * scale, list: matches, title: at[i] === 1 ? 1 : 0, podium: at[i] <= 3 ? 1 : 0 });
                }
            });
        }
        const out = new Map();
        events.forEach((list, k) => {
            const sum = { n: 0, played: 0, wins: 0, won: 0, lost: 0, title: 0, podium: 0 };
            for (const e of g.Analysis.takeLatest(list, MAX_MATCHES)) {
                sum.n++;
                for (const f of ['played', 'wins', 'won', 'lost', 'title', 'podium']) sum[f] += e[f];
            }
            if (!sum.played) { out.set(k, { rating: null, matches: 0 }); return; }
            const score = 0.4 * (sum.wins / sum.played) + 0.25 * (sum.won + sum.lost ? sum.won / (sum.won + sum.lost) : 0)
                + 0.25 * (sum.title / sum.n) + 0.1 * (sum.podium / sum.n);
            out.set(k, { rating: sum.played >= MIN_MATCHES ? Math.round(score * 100) / 10 : null, matches: sum.played });
        });
        return out;
    }

    // Tournaments won by each name, shared ones included, for the tie-break. Team titles belong to the team.
    function titles(tournaments, isTeam, before = '9999') {
        const out = new Map();
        for (const t of tournaments) {
            if (!t.isFinished || TEAM_FORMATS.includes(t.format) !== isTeam || !(t.date < before)) continue;
            const order = g.rankStandings(t.participants || [], t.format), first = order[0];
            const played = first && (first.roundsPlayed || (first.wins || 0) + (first.ties || 0) + (first.losses || 0));
            if (played) winners(order, t.format).forEach(p => out.set(key(p.name), (out.get(key(p.name)) || 0) + 1));
        }
        return out;
    }

    // Longest run of match wins of each name in one tournament. A tie or a loss ends a run.
    function streaks(history, names, isTeam) {
        const all = [];
        (history || []).forEach(r => (r.matches || []).forEach(m => all.push({ m, round: r.round || 0 })));
        all.sort((a, b) => (a.m.seq && b.m.seq ? a.m.seq - b.m.seq : a.round - b.round));
        const run = new Map(), best = new Map();
        for (const { m } of all) {
            for (const [side, mine, theirs] of [[m.team1, m.score1, m.score2], [m.team2, m.score2, m.score1]]) {
                for (const k of isTeam ? [key(side)] : members(side)) {
                    const n = mine > theirs ? (run.get(k) || 0) + 1 : 0;
                    run.set(k, n);
                    if (n > (best.get(k) || 0)) best.set(k, n);
                }
            }
        }
        return new Map(names.map(n => [n, best.get(key(n)) || 0]));
    }

    // Shown after a name: the rating, and 🔥 with the longest win streak (from 2 wins).
    const chip = rating => typeof rating === 'number' ? `<span class="rating-chip" title="Skill rating out of 10">${rating.toFixed(1)}</span>` : '';
    const fire = streak => streak >= 2 ? `<span class="streak" title="Longest win streak: ${Number(streak)} matches"><i>🔥</i><b>${Number(streak)}</b></span>` : '';
    // Together after a name in a table, so they never split over two lines.
    function badges(rating, streak) {
        const both = chip(rating) + fire(streak);
        return both ? `<span class="badges">${both}</span>` : '';
    }

    g.Rating = { average, places, winners, compute, titles, streaks, badges, chip, fire, isTeamFormat: f => TEAM_FORMATS.includes(f), key };
})(globalThis);
