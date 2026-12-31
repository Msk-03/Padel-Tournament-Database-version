/* The standings of one tournament: podium, table and round by round. Used by the Results page
   (tournaments.js) and by the shared page (view.js). It only draws; the pages handle the buttons. */
window.Board = (() => {
    const K = Kit, { icon, esc, key } = K;
    const home = /(view|week|join)\.html$/.test(location.pathname) ? './' : '';
    const kind = t => (K.isTeam(t.format) ? 'team' : 'player');

    // A player's name leads to their page; on the shared page (view.js) to their matches there.
    const to = name => `href="${home}#/players/${encodeURIComponent(key(name))}" data-player="${esc(key(name))}"`;

    // Everyone on the podium: up to five, places as in the table (shared places share a step).
    function podium(order, at, t) {
        const top = order.map((p, i) => ({ p, n: at[i] })).filter(e => e.n <= 3), some = top.slice(0, 5), more = top.length - some.length;
        const art = `podium:${some.map(e => e.n).join(',')}`, { heads } = Art.get(art);
        // A label is never wider than the distance to the next one, so long names wrap or get smaller instead of colliding.
        const xs = heads.slice(0, some.length).map(h => h[0] / 6.9).sort((a, b) => a - b), room = Math.min(40, ...xs.slice(1).map((x, i) => x - xs[i] - 1));
        const link = e => (kind(t) === 'player' ? `<a ${to(e.p.name)}` : '<div');
        return `<div class="pod3">${Art.img(art)}${some.map((e, i) => `${link(e)} class="pn" style="left:${(heads[i][0] / 6.9).toFixed(2)}%;top:${(heads[i][1] / 4.6).toFixed(2)}%;max-width:${room.toFixed(1)}%"><b style="--fit:${(room / .62 / Math.max(...K.pair(e.p.name).split(' ').map(w => w.length))).toFixed(2)}cqw">${esc(K.pair(e.p.name))}</b><span>${K.average2(avgActual(e.p))}</span>${kind(t) === 'player' ? '</a>' : '</div>'}`).join('')}</div>${more > 0 ? `<p class="hint">${K.plural(more, 'more player')} on the same points ${more === 1 ? 'is' : 'are'} in the table.</p>` : ''}`;
    }

    /* ---------- the table ---------- */
    function squares(p) {
        const n = matchesPlayed(p), w = p.wins || 0, t = p.ties || 0, l = p.losses || 0;
        return `<div class="dots" style="--dg:${n <= 9 ? 4 : n <= 14 ? 3 : 2}px" role="img" aria-label="${w} won, ${t} tied, ${l} lost">${'<i class="w"></i>'.repeat(w)}${'<i class="t"></i>'.repeat(t)}${'<i class="l"></i>'.repeat(l)}</div>`;
    }
    const diffOf = p => K.whole(actualPts(p)) - K.whole(actualLost(p));
    function table(t, order, at) {
        const player = kind(t) === 'player';
        return `<div role="table" aria-label="Standings"><div class="tr th" role="row"><span class="c1" role="columnheader"><span class="sr-only">Place</span></span><span class="c2" role="columnheader">${player ? 'Player' : 'Pair'}</span><span class="c3" role="columnheader">Points a match</span><span class="c4" role="columnheader">Won, tied, lost</span><span class="c5" role="columnheader">Diff<span class="long">erence</span></span></div>
            ${order.map((p, i) => { const n = matchesPlayed(p), name = esc(K.pair(p.name)); return `<div class="tr" role="row"><b class="c1" role="cell">${n ? at[i] : '–'}</b><div class="c2" role="cell">${K.av(p.name, 32, kind(t))}<div style="min-width:0">${player ? `<a ${to(p.name)} style="color:inherit;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>${name}</b></a>` : `<b>${name}</b>`}${t.format === 'beat-the-box' ? `<small class="mu">Box ${p.currentBox || '–'}</small>` : ''}<div class="under" hidden style="margin-top:4px">${squares(p)}</div></div></div><b class="c3" role="cell">${n ? K.average2(avgActual(p)) : '–'}</b><div class="c4" role="cell">${squares(p)}</div><span class="c5" role="cell">${n ? K.signed(diffOf(p)) : '–'}</span></div>`; }).join('')}</div>`;
    }
    // Everything the app knows about each player in this tournament: [name of the column, its value for p,
    // the name on two lines for the picture]. The full table and the shared picture show the same.
    function columns(t, order) {
        const runs = Rating.streaks(t.matchHistory, order.map(p => p.name), K.isTeam(t.format)), log = (t.matchHistory || []).length > 0, mm = !/americano/.test(t.format) && !t.recorded, hybrid = t.format === 'hybrid' && !t.recorded;
        return [['Points a match', p => K.average2(avgActual(p)), 'Points\na match'], ['Points won', p => K.whole(actualPts(p)), 'Points\nwon'], ['Points lost', p => K.whole(actualLost(p)), 'Points\nlost'], ['Difference', p => K.signed(diffOf(p)), 'Diff'], ['Won', p => `${Math.round(winRate(p) * 100)}%`],
            ['Matches', p => matchesPlayed(p)], ['W', p => p.wins || 0], ['T', p => p.ties || 0], ['L', p => p.losses || 0], ...(log ? [['Best run', p => runs.get(p.name) || 0, 'Best\nrun']] : []), ...(t.format === 'beat-the-box' ? [['Box', p => p.currentBox || '–']] : []),
            ...(t.recorded ? [] : [['Rests', p => p.byeCount || 0]]), ...(hybrid && typeof getActualPoints === 'function' ? [['For challenges', p => K.whole(getActualPoints(p, t.hybridState, t.matchHistory)), 'For\nchallenges']] : []), ...(mm ? [['For pairing', p => K.whole(p.points), 'For\npairing']] : []), ...(order.some(p => typeof p.rating === 'number') ? [['Skill', p => (typeof p.rating === 'number' ? p.rating.toFixed(1) : '–')]] : [])];
    }
    function wide(t, order, at) {
        const cols = columns(t, order), player = kind(t) === 'player';
        return `<div class="full"><table><thead><tr><th></th><th>${player ? 'Player' : 'Pair'}</th>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${order.map((p, i) => `<tr><td>${matchesPlayed(p) ? at[i] : '–'}</td><td>${player ? `<a ${to(p.name)} style="color:inherit">` : ''}<b style="font-weight:600">${esc(K.pair(p.name))}</b>${player ? '</a>' : ''}</td>${cols.map(c => `<td>${c[1](p)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
            ${cols.some(c => c[0] === 'For pairing') ? '<p class="hint" style="margin-top:12px;font-size:15px">“For pairing” adds rest points and court multipliers. It only decides who meets whom, never the ranking.</p>' : ''}`;
    }

    /* ---------- round by round ---------- */
    function listRounds(t) {
        const log = (t.matchHistory || []).filter(r => r && (r.matches || []).length), out = new Map(log.map(r => [r.round, { n: r.round, log: r }]));
        if (!t.isFinished && !t.recorded) {
            (/americano/.test(t.format) && !t.playingExtraRounds ? t.fullPrecomputedSchedule || [] : []).filter(r => r.round !== t.currentRound).forEach(r => { if (r.matches.length && !out.has(r.round)) out.set(r.round, { n: r.round, plan: r }); });
            if ((t.roundActiveMatches || []).length && !out.has(t.currentRound)) out.set(t.currentRound, { n: t.currentRound, plan: { matches: t.roundActiveMatches, byes: t.sittingOutThisRound }, now: true });
        }
        return [...out.values()].sort((a, b) => a.n - b.n);
    }
    const two = text => String(text).split(/\s*&\s*/).map(esc).join('<br>');
    function match(t, m, i, r, edit) {
        const court = t.format === 'beat-the-box' ? 'Box' : 'Court', x = Number(m.mUsed) || 1;
        const live = (r.now ? t.draft && t.draft.round === r.n && t.draft.scores : r.plan && t.drafts && t.drafts[r.n]) || {}, d = r.plan && live[matchKey(m)];
        const a = r.log ? m.team1 : [m.p1, m.p2].filter(Boolean).join(' & '), b = r.log ? m.team2 : [m.p3, m.p4].filter(Boolean).join(' & ');
        const s1 = r.log ? m.score1 : d ? d[0] : null, s2 = r.log ? m.score2 : d ? d[1] : null;
        const box = (v, won, n) => (edit ? `<input type="text" inputmode="numeric" maxlength="2" data-edit="${i}" data-n="${n}" value="${v}" aria-label="${court} ${m.playedOn || m.court}, points for ${esc(K.pair(n === 1 ? a : b))}">` : `<b class="${won ? 'wn' : ''}">${v === null ? '–' : v}</b>`);
        return `<div class="match"><span class="mc">${court} ${m.playedOn || m.court || m.courtNum}${x > 1 ? `<small>${x} times</small>` : ''}</span><div class="mt1${s1 > s2 ? ' wn' : ''}">${two(a)}</div><div class="ms">${box(s1, s1 > s2, 1)}${box(s2, s2 > s1, 2)}</div><div class="mt2${s2 > s1 ? ' wn' : ''}">${two(b)}</div></div>`;
    }
    // round: the round to show (else the last one played); editing: the round whose scores are being
    // corrected; can(n): may round n be corrected; locked: say why not.
    function rounds(t, { round = null, editing = null, can = () => false, play = () => false, locked = false } = {}) {
        const list = listRounds(t);
        if (!list.length) return `<div class="empty">${t.historyPurgedAt ? '<b>The matches are no longer kept</b>After 60 days they can be removed to save space. The final table stays.' : t.recorded ? '<b>Only the final table was added</b>There are no matches to show for this one.' : '<b>No matches yet</b>'}</div>`;
        const played = list.filter(r => r.log), latest = played.length ? played.reduce((a, b) => (t.matchHistory.indexOf(b.log) > t.matchHistory.indexOf(a.log) ? b : a)).n : 0;
        const r = list.find(x => x.n === round) || played.find(x => x.n === latest) || list[0], at = list.indexOf(r);
        const may = r.log && can(r.n), edit = editing === r.n;
        const out = r.log ? [...new Set((r.log.byesApplied || []).map(b => b.name))] : (r.plan.byes || []).filter(Boolean).map(b => b.name);
        const type = r.log && r.log.type === 'challenge' ? 'Challenge round' : r.now && !K.planned(t) ? 'On court now' : r.plan ? 'Not played' : '';
        return `<div id="rounds"><div class="sh"><div class="hrow g12 wrap"><h2>Round ${r.n}</h2>${type ? `<span class="chip2${r.now && !K.planned(t) ? '' : ' plain'}">${type}</span>` : ''}</div><div class="hrow" style="gap:10px"><button type="button" class="key xs" data-round="${at > 0 ? list[at - 1].n : ''}" aria-label="Round before"${at > 0 ? '' : ' disabled'}>${icon('chevron-left', 20)}</button><button type="button" class="key xs" data-round="${at < list.length - 1 ? list[at + 1].n : ''}" aria-label="Round after"${at < list.length - 1 ? '' : ' disabled'}>${icon('chevron-right', 20)}</button></div></div>
            ${(r.log ? r.log.matches : r.plan.matches).map((m, i) => match(t, m, i, r, edit)).join('')}
            ${out.length ? `<p class="hint" style="margin-top:14px;font-size:15px">${r.log ? 'Sat out' : 'Sitting out'}: ${esc(K.list(out.map(K.pair)))}</p>` : ''}
            ${edit ? `<p class="err hint" id="edit-error" role="alert"></p><div class="hrow g12" style="margin-top:18px"><button type="button" class="btn sec sm" data-edit-off>Cancel</button><button type="button" class="btn pri sm" data-edit-save>Save the scores</button></div>`
                : may ? `<button type="button" class="btn sec sm" style="margin-top:18px" data-edit-on="${r.n}">${icon('pencil', 20)}Correct the scores</button>`
                : r.plan && !r.now && play(r.n) ? `<button type="button" class="btn pri sm" style="margin-top:18px" data-play-round="${r.n}">${icon('play', 20)}Play this round</button>`
                : r.log && locked ? `<p class="hint hrow g8" style="margin-top:16px;font-size:15px">${icon('lock', 18)}These scores are locked: the tournament was closed for more than 15 minutes.</p>` : ''}
            <div class="rounds" role="group" aria-label="Rounds">${list.map(x => `<button type="button" class="key r${x === r ? ' on' : x.log ? '' : ' next'}" data-round="${x.n}" aria-label="Round ${x.n}${x.log ? '' : ', not played yet'}"${x === r ? ' aria-current="true"' : ''}>${x.log && played.length < list.length ? icon('check', 15, 3) : ''}${x.n}</button>`).join('')}</div></div>`;
    }

    return { kind, podium, table, columns, wide, rounds, listRounds, match };
})();
