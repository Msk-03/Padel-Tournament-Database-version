/* What the link shows on the night and after it: the matches with the standings, the results of each
   tournament and of the night together, and "Play one more?" for organisers. roster.js puts these on the
   page and handles the buttons. */
window.Night = (() => {
    const K = Kit, { icon, esc, key } = K;
    const team = t => K.isTeam(t.format);
    const facts = t => `${K.size(t)}, ${K.plural(t.totalCourts || 1, 'court')}, to ${t.maxPoints || 16} points`;
    const seg = (items, on, name, label) => `<div class="seg" role="group" aria-label="${label}">${items.map(([v, l]) => `<button type="button" aria-pressed="${String(v) === String(on)}" data-${name}="${v}">${l}</button>`).join('')}</div>`;

    /* ---------- the matches ---------- */
    // The round on show: the chosen one, else the one being played, else the last one played.
    function roundOf(t, chosen) {
        const list = Board.listRounds(t);
        return { list, r: list.find(x => x.n === chosen) || list.find(x => x.now) || [...list].reverse().find(x => x.log) || list[0] };
    }
    const bracket = t => /americano/.test(t.format) && !t.playingExtraRounds;
    const roundTitle = (t, chosen) => { const { list, r } = roundOf(t, chosen); return r ? `Round ${r.n}${bracket(t) ? ` of ${list.length}` : ''}` : 'Matches'; };
    function matches(t, { round, tab }) {
        const { list, r } = roundOf(t, round), order = rankStandings(K.people(t), t.format), at = Rating.places(order, t.format);
        if (!r) return '<div class="empty"><b>No matches yet</b></div>';
        const i = list.indexOf(r), out = r.log ? [...new Set((r.log.byesApplied || []).map(b => b.name))] : (r.plan.byes || []).filter(Boolean).map(b => b.name);
        const played = (t.matchHistory || []).length, state = r.log ? 'Played' : r.now && (played || t.draft) ? 'On court now' : r.now ? 'First round' : 'Still to play';
        const step = (n, name, ic) => `<button type="button" class="key xs" data-round="${n || ''}" aria-label="${name}"${n ? '' : ' disabled'}>${icon(ic, 20)}</button>`;
        return `<div class="only-phone nt-tabs">${seg([['matches', 'Matches'], ['standings', 'Standings']], tab, 'tab', 'Show')}</div>
            <div class="nt ${tab}"><section class="nt-m" aria-label="Matches"><div class="hrow sb nt-head"><span class="chip2${state === 'On court now' ? '' : ' plain'}">${state}</span><div class="hrow" style="gap:10px">${step(i > 0 && list[i - 1].n, 'Round before', 'chevron-left')}${step(i < list.length - 1 && list[i + 1].n, 'Next round', 'chevron-right')}</div></div>
                <div class="nt-courts">${(r.log ? r.log.matches : r.plan.matches).map((m, x) => `<div class="k nt-court">${Board.match(t, m, x, r)}</div>`).join('')}</div>
                ${out.length ? `<p class="hint nt-out"><b>${r.log ? 'Sat out' : 'Sitting out'}:</b> ${esc(K.list(out.map(K.pair)))}</p>` : ''}
                ${list.length > 1 ? `<div class="rounds" role="group" aria-label="Rounds">${list.map(x => `<button type="button" class="key r${x === r ? ' on' : x.log ? '' : ' next'}" data-round="${x.n}" aria-label="Round ${x.n}${x.log ? '' : ', not played yet'}"${x === r ? ' aria-current="true"' : ''}>${x.n}</button>`).join('')}</div>` : ''}</section>
            <section class="nt-s" aria-label="Standings"><h2 class="only-wide">Standings</h2>${Board.table(t, order, at)}</section></div>`;
    }

    /* ---------- the results ---------- */
    const winners = t => K.leaders(t).map(K.pair);
    const first = (names, what = 'wins') => (!names.length ? 'Nobody has played' : names.length > 1 ? `${K.list(names)} share first place` : `${names[0]} ${what}`);
    // The night together: all points divided by all matches, for everyone who played in any of its tournaments.
    // With different lengths, or pairs in one and single players in another, matches count as one to 16 points
    // and partners each get the points of their pair.
    function together(list) {
        const split = new Set(list.map(team)).size > 1, scale = new Set(list.map(t => t.maxPoints || 16)).size > 1, all = new Map();
        list.forEach((t, i) => {
            const f = scale ? Analysis.scaleOf(t.maxPoints) : 1, order = rankStandings(K.people(t), t.format), at = Rating.places(order, t.format);
            order.forEach((p, x) => { if (!matchesPlayed(p)) return; for (const name of split && team(t) ? p.name.split(/\s*&\s*/) : [p.name]) {
                const k = key(name), o = all.get(k) || { name, rawPoints: 0, rawPointsLost: 0, roundsPlayed: 0, wins: 0, ties: 0, losses: 0, games: [] };
                o.rawPoints += actualPts(p) * f; o.rawPointsLost += actualLost(p) * f; o.roundsPlayed += matchesPlayed(p); o.wins += p.wins || 0; o.ties += p.ties || 0; o.losses += p.losses || 0;
                o.games[i] = { avg: avgActual(p) * f, first: at[x] === 1 };
                all.set(k, o);
            } });
        });
        const format = split || !team(list[0]) ? 'americano' : list[0].format === 'beat-the-box' ? 'team-americano' : list[0].format, order = rankStandings([...all.values()], format);
        return { order, at: Rating.places(order, format), format, scale };
    }
    // The other columns of the night together. Games to different points have no points won in common.
    const totals = scale => [...(scale ? [] : [['Points won', p => K.whole(actualPts(p)), 'Points\nwon'], ['Points lost', p => K.whole(actualLost(p)), 'Points\nlost'], ['Difference', p => K.signed(K.whole(actualPts(p)) - K.whole(actualLost(p))), 'Diff']]),
        ['Won', p => `${Math.round(winRate(p) * 100)}%`], ['Matches', p => matchesPlayed(p)], ['W', p => p.wins], ['T', p => p.ties], ['L', p => p.losses]];
    const bothWord = n => (n === 2 ? 'Both together' : 'All together');
    // few: only the main columns, chosen under the table.
    function results(list, { game, few }, { more = '', last = false } = {}) {
        const all = list.length > 1 && (game === null || game === 'all'), t = list[all ? 0 : Math.min(list.length - 1, game === null || game === 'all' ? 0 : +game)];
        const tabs = list.length > 1 ? `<div class="nt-tabs">${seg([['all', bothWord(list.length)], ...list.map((x, i) => [i, `Game ${i + 1}`])], all ? 'all' : list.indexOf(t), 'game', 'Results of')}</div>` : '';
        const toggle = `<button type="button" class="link nt-cols" data-few="${few ? '' : 1}">${few ? 'Show every column' : 'Show fewer columns'}</button>`;
        const foot = `<div class="hrow g14 wrap nt-foot"><button type="button" class="btn sec" data-act="picture">${icon('share-2')}<span>Share the picture</span></button>${all || t.recorded ? '' : `<a class="btn sec" href="view.html?t=${encodeURIComponent(t.id)}"><span>Every round</span></a>`}</div>${more}`;
        if (all) {
            const { order, at, format, scale } = together(list), cols = few ? [] : totals(scale);
            return `${tabs}<div class="nt two${few ? '' : ' full-cols'}"><div>${Board.podium(order, at, { format })}</div><div><div class="nt-all"><table><thead><tr><th></th><th>${format === 'americano' ? 'Player' : 'Pair'}</th>${list.map((x, i) => `<th>Game ${i + 1}</th>`).join('')}<th>${bothWord(list.length)}</th>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${order.map((p, i) => `<tr><td>${at[i]}</td><td><b>${esc(K.pair(p.name))}</b></td>${list.map((x, j) => (p.games[j] ? `<td class="${p.games[j].first ? 'w' : ''}">${K.average2(p.games[j].avg)}</td>` : '<td>–</td>')).join('')}<td><b>${K.average2(avgActual(p))}</b></td>${cols.map(c => `<td>${c[1](p)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${toggle}
                <p class="hint nt-note">Points a match. Each game’s winners are in red. “${bothWord(list.length)}” is all points divided by all matches${scale ? ', every match counted as one to 16 points' : ''}. Each game counts as its own tournament for titles and rankings.</p>${foot}</div></div>`;
        }
        const order = rankStandings(K.people(t), t.format), at = Rating.places(order, t.format);
        return `${tabs}<div class="nt two${few ? '' : ' full-cols'}"><div>${order.some(matchesPlayed) ? Board.podium(order, at, t) : ''}</div><div>${few ? Board.table(t, order, at) : Board.wide(t, order, at)}${toggle}${foot}</div></div>`;
    }
    function headline(list, { game }) {
        if (list.length > 1 && (game === null || game === 'all')) { const x = together(list), n = x.order.filter((p, i) => x.at[i] === 1).map(p => K.pair(p.name)); return n.length > 1 ? `${K.list(n)} share first place over ${list.length === 2 ? 'both' : 'all'} games` : `${n[0]} is first over ${list.length === 2 ? 'both' : 'all'} games`; }
        return first(winners(list[game === null || game === 'all' ? 0 : +game] || list[0]));
    }
    function picture(list, { game }, link) {
        const all = list.length > 1 && (game === null || game === 'all'), t = list[all || game === null || game === 'all' ? 0 : +game];
        if (!all) return Picture.open(Picture.ofTournament(t), Picture.fileName(`${K.title(t)} ${t.date || ''}`), `${K.title(t)}: final standings`, link);
        const { order, at, format, scale } = together(list), cols = totals(scale), title = `Padel, ${K.dayShort(list[0].date)}`;
        return Picture.open({
            title, lines: [`${K.day(list[0].date)}, ${K.plural(list.length, 'game')} together`, `Points a match${scale ? ', counted as one to 16' : ''}`], badge: 'Final results',
            podium: order.map((p, i) => ({ n: at[i], name: K.pair(p.name), value: K.average2(avgActual(p)) })).filter(e => e.n <= 3).slice(0, 5),
            head: [format === 'americano' ? 'Player' : 'Pair', ...list.map((x, i) => `Game ${i + 1}`), 'Together', ...cols.map(c => c[2] || c[0])], strong: list.length,
            rows: order.map((p, i) => ({ place: at[i], name: K.pair(p.name), raw: p.name, kind: format === 'americano' ? 'player' : 'team', cells: [...list.map((x, j) => (p.games[j] ? K.average2(p.games[j].avg) : '–')), K.average2(avgActual(p)), ...cols.map(c => c[1](p))] }))
        }, Picture.fileName(`${title} ${list[0].date}`), `${title}: final results`, link);
    }

    /* ---------- "Play one more?" ---------- */
    function dialog(html, title) {
        const d = document.createElement('dialog');
        d.className = 'dlg'; d.setAttribute('aria-labelledby', title); d.innerHTML = html;
        d.addEventListener('close', () => d.remove());
        document.body.appendChild(d); d.showModal();
        return d;
    }
    // n: which tournament has just ended. more(): choose who stays. over(): the night is over.
    function ask(t, n, { more, over }) {
        if (document.querySelector('dialog.more')) return;
        const order = rankStandings(K.people(t), t.format), at = Rating.places(order, t.format);
        const d = dialog(`<p class="hint">${esc(K.weekday(t.date))}</p><h2 class="tt" id="more-title">Game ${n} is finished</h2>
            <ol class="more-top">${order.slice(0, 3).map((p, i) => `<li><b class="rk">${at[i]}</b><span>${esc(K.pair(p.name))}</span><b>${matchesPlayed(p) ? K.average2(avgActual(p)) : '–'}</b></li>`).join('')}</ol>
            <h2 class="tt">Play one more?</h2><p class="hint">Same ${esc(facts(t))}. You can change these next.</p>
            <div class="dlg-foot stack"><button type="button" class="btn pri" value="yes">Yes, play one more</button><button type="button" class="btn sec" value="no">No, show the results</button></div>
            <button type="button" class="round dlg-x" data-close aria-label="Decide later">${icon('x')}</button>`, 'more-title');
        d.classList.add('more');
        d.addEventListener('click', e => { const b = e.target.closest('button[value]'); if (!b) return; d.close(); b.value === 'yes' ? more() : over(); });
        d.querySelector('[value=yes]').focus();
    }
    // Who is staying: everyone is ticked. send(choice) starts the game; it returns a promise.
    function staying(t, n, names, send) {
        const pairs = team(t), s = { on: new Map(K.people(t).map(p => [p.name, true])), format: t.format, courts: 0, points: t.maxPoints || 16 }, per = pairs ? 2 : 4;
        const option = (v, l, on) => `<option value="${v}"${on ? ' selected' : ''}>${l}</option>`;
        const d = dialog(`<h2 class="tt" id="stay-title">Who’s staying?</h2><button type="button" class="round dlg-x" data-close aria-label="Close">${icon('x')}</button>
            <p class="hint">Untick anyone who is leaving.</p><div class="chips" data-z="who"></div>
            <form class="hrow g12" data-add style="margin-top:16px"><label class="field grow"><span class="sr-only">Add a name</span><input type="text" placeholder="${pairs ? 'Add a pair: Ali and Omar' : 'Add someone'}" maxlength="80" autocomplete="off" autocapitalize="words" list="stay-names"><datalist id="stay-names">${(names || []).slice(0, 300).map(x => `<option value="${esc(x)}">`).join('')}</datalist></label><button class="btn sec">Add</button></form>
            <div class="grid2 stay" style="margin-top:20px"><div><label class="lb" for="stay-format">Format</label><select class="in" id="stay-format">${Object.keys(K.FORMATS).filter(f => K.isTeam(f) === pairs).map(f => option(f, K.format(f).name, f === s.format)).join('')}</select></div>
                <div><label class="lb" for="stay-courts">Courts</label><select class="in" id="stay-courts">${option(0, 'Automatic', true)}${Array.from({ length: 8 }, (_, i) => option(i + 1, K.plural(i + 1, 'court'))).join('')}</select></div>
                <div><label class="lb" for="stay-points">Points</label><select class="in" id="stay-points">${[8, 16, 20, 24, 32].map(p => option(p, p, p === s.points)).join('')}</select></div></div>
            <div class="stay-foot"><p class="hint" data-z="sum" role="status"></p><p class="field-error" role="alert" data-z="err" hidden></p><button type="button" class="btn pri" data-start>Start game ${n + 1}</button></div>`, 'stay-title');
        const z = x => d.querySelector(`[data-z=${x}]`), chosen = () => [...s.on].filter(x => x[1]).map(x => x[0]);
        function draw() {
            z('who').innerHTML = [...s.on].map(([name, on]) => `<button type="button" class="k chip${pairs ? ' two' : ''}${on ? ' on' : ''}" aria-pressed="${on}" data-who="${esc(name)}">${on ? `<span class="av" style="width:36px;height:36px">${icon('check', 20, 3.4)}</span>` : K.av(name, 36, pairs ? 'team' : 'player')}<b>${esc(K.pair(name))}</b></button>`).join('');
            const n = chosen().length, c = Math.min(s.courts || 8, Math.floor(n / per)), out = n - c * per;
            z('sum').textContent = c ? `${K.plural(n, pairs ? 'pair' : 'player')} on ${K.plural(c, 'court')}${out ? `, ${out} sitting out each round` : ''}.` : `At least ${pairs ? '2 pairs' : '4 players'} are needed.`;
            d.querySelector('[data-start]').disabled = !c;
        }
        d.addEventListener('click', async e => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.who) { s.on.set(b.dataset.who, !s.on.get(b.dataset.who)); return draw(); }
            if (!('start' in b.dataset)) return;
            b.disabled = true; z('err').hidden = true;
            try { await send({ names: chosen(), format: s.format, courts: s.courts, points: s.points }); d.close(); }
            catch (x) { z('err').textContent = x.message; z('err').hidden = false; b.disabled = false; }
        });
        d.querySelector('[data-add]').addEventListener('submit', e => {
            e.preventDefault();
            const i = d.querySelector('[data-add] input'), name = titleCaseName(cleanText(pairs ? i.value.replace(/\s+and\s+/i, ' & ') : i.value)).trim();
            if (!name) return;
            if (pairs && !/^[^&]+ & [^&]+$/.test(name)) return K.toast('Type both names: Ali and Omar.');
            const there = [...s.on.keys()].find(x => key(x) === key(name));
            s.on.set(there || name, true); i.value = ''; draw(); i.focus();
        });
        d.addEventListener('change', e => { const v = e.target.value; if (e.target.id === 'stay-format') s.format = v; else if (e.target.id === 'stay-courts') s.courts = +v; else if (e.target.id === 'stay-points') s.points = +v; else return; draw(); });
        draw();
    }
    return { matches, results, headline, picture, roundTitle, facts, ask, staying, together };
})();
