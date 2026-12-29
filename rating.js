// Skill rating (0–10) and win streaks. Used by the app and the shared standings page.
//
// Rating: a player's finished tournaments from the last 4 months, newest first, until 30 matches
// are covered. Under 20 matches there is no rating. Team results count for both partners.
//   40% win rate · 25% share of points won · 25% title rate · 10% podium rate
(g => {
    const MIN_MATCHES = 20, MAX_MATCHES = 30, MONTHS = 4;
    const TEAM_FORMATS = ['team-mexicano', 'team-americano', 'beat-the-box'];
    const key = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    const members = name => key(name).split(/\s*&\s*/).filter(Boolean);
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    // Map of player (name in lower case) → { rating: number | null, matches }
    // Average points as shown: up to two decimals.
    const average = n => String(Math.round((Number(n) || 0) * 100 + 1e-7) / 100);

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
            .sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
        for (const t of recent) {
            const seen = new Set();
            g.rankStandings(t.participants || [], t.format).forEach((p, i) => {
                const played = p.roundsPlayed || (p.wins || 0) + (p.ties || 0) + (p.losses || 0);
                if (!played) return;
                const won = typeof p.rawPoints === 'number' ? p.rawPoints : p.points || 0;
                const lost = typeof p.rawPointsLost === 'number' ? p.rawPointsLost : Math.max(0, played * (t.maxPoints || 16) - won);
                for (const k of TEAM_FORMATS.includes(t.format) ? members(p.name) : [key(p.name)]) {
                    if (!k || seen.has(k)) continue;
                    seen.add(k);
                    if (!events.has(k)) events.set(k, []);
                    events.get(k).push({ played, wins: p.wins || 0, won, lost, title: i === 0 ? 1 : 0, podium: i < 3 ? 1 : 0 });
                }
            });
        }
        const out = new Map();
        events.forEach((list, k) => {
            const sum = { n: 0, played: 0, wins: 0, won: 0, lost: 0, title: 0, podium: 0 };
            for (const e of list) {
                if (sum.played >= MAX_MATCHES) break;
                sum.n++;
                for (const f of ['played', 'wins', 'won', 'lost', 'title', 'podium']) sum[f] += e[f];
            }
            const score = 0.4 * (sum.wins / sum.played) + 0.25 * (sum.won + sum.lost ? sum.won / (sum.won + sum.lost) : 0)
                + 0.25 * (sum.title / sum.n) + 0.1 * (sum.podium / sum.n);
            out.set(k, { rating: sum.played >= MIN_MATCHES ? Math.round(score * 100) / 10 : null, matches: sum.played });
        });
        return out;
    }

    // Tournaments won by each name, for the tie-break. Team titles belong to the team.
    function titles(tournaments, isTeam, before = '9999') {
        const out = new Map();
        for (const t of tournaments) {
            if (!t.isFinished || TEAM_FORMATS.includes(t.format) !== isTeam || !(t.date < before)) continue;
            const first = g.rankStandings(t.participants || [], t.format)[0];
            if (first) out.set(key(first.name), (out.get(key(first.name)) || 0) + 1);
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
