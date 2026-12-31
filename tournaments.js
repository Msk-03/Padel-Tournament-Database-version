/* Tournaments (what is running, then everything finished) and Results (one tournament: podium, table,
   round by round). */
window.TournamentsPage = (() => {
    const K = Kit, { icon, esc } = K;
    const root = document.getElementById('tournaments-screen');
    const PAGE = 40;
    let filter = 'all', shown = PAGE;

    const byDate = (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    const mayRun = t => CloudSync.state.api !== 'up' || CloudSync.canWrite() || !t._synced;
    const next = t => t.currentRound || K.rounds(t) + 1;

    function pinned(t) {
        const lead = K.leaders(t).map(K.pair), run = mayRun(t), id = encodeURIComponent(t.id);
        const line = `Round ${next(t)} is next.${lead.length ? ` ${esc(K.list(lead))} ${lead.length > 1 ? 'share the lead' : 'leads'}.` : ''}`;
        const p = K.parts(t.date), short = K.isAuto(t) && p ? `${K.format(t.format).short}, ${p.d} ${K.shortMonth(t.date)}` : K.title(t);
        const go = run ? `<button type="button" class="btn pri lg" data-continue="${esc(t.id)}">${icon('play', 22, 2.2, 'only-wide')}<span>Continue</span></button>` : `<a class="btn pri lg" href="#/results/${id}"><span>Standings</span></a>`;
        return `<div class="k prog">${Art.img(`courts:${Math.max(1, Math.min(8, t.totalCourts || 1))}`)}<div class="prog-foot grow hrow" style="gap:24px"><div class="rn grow"><b class="big"><span class="only-wide">${esc(K.title(t))}</span><span class="only-phone">${esc(short)}</span></b><span class="only-wide">${line}</span><span class="only-phone">Round ${next(t)} is next</span></div>${go}</div></div>`;
    }
    function row(t) {
        const p = K.parts(t.date), won = t.isFinished ? K.leaders(t).map(K.pair) : [], n = K.rounds(t), own = !K.isAuto(t), nth = K.game(t);
        const end = t.isFinished ? (won.length ? K.cup(K.list(won)) : '<span class="mid">No winner</span>') : `<span class="mid">Round ${next(t)} is next</span>`;
        return `<a class="k row t" href="#/results/${encodeURIComponent(t.id)}"><span class="date"><b>${p ? p.d : '–'}</b><span>${K.shortMonth(t.date)}</span></span>
            <b class="tn"><span>${esc(K.listName(t, true))}</span>${own || nth ? `<small>${esc(own ? [K.format(t.format).short, nth].filter(Boolean).join(', ') : nth.replace(/^g/, 'G'))}</small>` : ''}</b>
            <span class="rn only-phone" style="flex-direction:column;gap:2px"><b>${esc(K.listName(t, true))}</b><span>${K.size(t)}${nth ? `, ${nth}` : ''}</span></span>
            <span class="mid w1">${K.size(t)}</span><span class="mid opt w2">${K.plural(t.totalCourts || 1, 'court')}</span><span class="mid opt w3">${t.recorded ? 'Final table' : n ? K.plural(n, 'round') : ''}</span>
            <span class="only-wide w4" style="display:block">${end}</span><span class="only-phone" style="min-width:0;max-width:44%">${end}</span><span class="chev mu">${icon('chevron-right')}</span></a>`;
    }
    function render() {
        if (root.hidden) return;
        const all = getSavedTournaments().sort(byDate), open = all.filter(t => !t.isFinished), done = all.filter(t => t.isFinished);
        const first = HomePage.current(), view = filter === 'open' ? open : filter === 'done' ? done : all.filter(t => t !== first && !(first && t.id === first.id));
        const list = view.slice(0, shown), months = [];
        list.forEach(t => { const m = String(t.date || '').slice(0, 7); if (!months.length || months[months.length - 1].m !== m) months.push({ m, rows: [] }); months[months.length - 1].rows.push(t); });
        const seg = `<div class="seg only-wide" role="group" aria-label="Show">${[['all', 'All', all.length], ['open', 'In progress', open.length], ['done', 'Finished', done.length]].map(([k, l, n]) => `<button type="button" aria-pressed="${filter === k}" data-filter="${k}">${l} ${n}</button>`).join('')}</div>`;
        const loading = K.loading();
        K.draw(root, `<div class="hrow sb g16 wrap"><h1 class="h1" style="margin:0">Tournaments</h1><div class="hrow g14 only-wide"><a class="btn sec" href="#/record">${icon('history')}<span>Add a past result</span></a><a class="btn sec" href="#/invite">${icon('users')}<span>Invite players</span></a></div></div>
            <a class="btn sec only-phone" style="margin-top:20px" href="#/invite">${icon('users')}<span>Invite players</span></a>
            ${Games.cards()}
            ${first && filter !== 'done' ? pinned(first) : ''}
            ${all.length ? '' : loading ? `<div style="margin-top:28px">${K.placeholders(6)}</div>` : `<div class="empty" style="margin-top:28px"><b>No tournaments yet</b>Start one, or add the result of one you played without the app.<div class="hrow g12 wrap" style="justify-content:center"><a class="btn pri sm" href="#/new">New tournament</a><a class="btn sec sm" href="#/record">Add a past result</a></div></div>`}
            ${all.length && !list.length && filter !== 'all' ? `<div class="hrow sb" style="margin:34px 0 18px"><h2></h2>${seg}</div><div class="empty">${filter === 'open' ? '<b>Nothing is running</b>Every tournament is finished.' : '<b>Nothing is finished yet</b>'}</div>` : ''}
            ${months.map((g, i) => `<div class="hrow sb list-head" style="margin:${i ? '36px 0 20px' : '34px 0 18px'}"><h2>${K.month(g.m)}</h2>${i ? '' : seg}</div><div class="col g14 list">${g.rows.map(row).join('')}</div>`).join('')}
            ${view.length > shown ? '<button type="button" class="btn sec" style="margin:28px auto 0" data-more>Show older tournaments</button>' : ''}
            ${all.length ? `<a class="btn sec only-phone" style="margin-top:28px" href="#/record">${icon('history')}<span>Add a past result</span></a>` : ''}`);
    }
    root.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.continue) return App.play(b.dataset.continue);
        if (b.dataset.filter) { filter = b.dataset.filter; shown = PAGE; render(); root.querySelector(`[data-filter="${filter}"]`).focus(); }
        if ('more' in b.dataset) { shown += PAGE; render(); }
    });
    return { render, mayRun, next };
})();

window.ResultsPage = (() => {
    const K = Kit, { icon, esc } = K;
    const root = document.getElementById('results-screen');
    let id = '', round = null, full = false, editing = null, waiting = false;

    const record = () => getSavedTournaments().find(t => t.id === id) || null;
    const loaded = () => id === tournamentId && participants.length > 0;
    // Whoever runs the tournament corrects what is not locked yet; the master corrects everything, also later.
    const fresh = r => loaded() && canEditRound(r);
    const tableOnly = t => !!(t.isFinished && (t.recorded || t.historyPurgedAt));
    const rounds = t => Board.rounds(t, { round, editing, can: r => fresh(r) || CloudSync.mayCorrect(t), play: () => !t.isFinished && !t.playingExtraRounds && TournamentsPage.mayRun(t), locked: loaded() && !t.isFinished })
        + (tableOnly(t) && CloudSync.mayCorrect(t) ? `<a class="btn sec sm" style="margin-top:18px" href="#/record/${encodeURIComponent(t.id)}">${icon('pencil', 20)}<span>Correct the table</span></a>` : '');

    function menu(t) {
        const items = [t._synced ? `<a href="view.html?t=${encodeURIComponent(t.id)}&tv=1" target="_blank" rel="noopener">${icon('tv')}Show on a TV</a>` : '',
            t.isFinished && !t.recorded && TournamentsPage.mayRun(t) ? `<button type="button" data-do="more">${icon('play')}Play more rounds</button>` : '',
            CloudSync.mayDeleteTournament(t) ? `<button type="button" class="warn" data-do="delete">${icon('trash-2')}Delete tournament</button>` : ''].filter(Boolean);
        return items.length ? `<div class="menu"><button type="button" class="round" style="width:54px;height:54px" data-menu aria-haspopup="true" aria-expanded="false" aria-label="More">${icon('ellipsis')}</button><div class="pop" hidden>${items.join('')}</div></div>` : '';
    }

    function render() {
        if (root.hidden) return;
        const t = record();
        if (!t) {
            waiting = !CloudSync.state.lastSync && CloudSync.state.api !== 'none';
            K.draw(root, `<a class="back only-wide" href="#/tournaments">${icon('chevron-left', 20, 2.6)}<span>Tournaments</span></a><div class="empty" style="margin-top:20px">${waiting ? 'Loading the results…' : '<b>This tournament isn’t here</b>It may have been deleted, or it is saved on another device only.'}</div>`);
            return;
        }
        waiting = false;
        const order = rankStandings(K.people(t), t.format), at = Rating.places(order, t.format), n = K.rounds(t), any = order.some(p => matchesPlayed(p)), title = K.title(t);
        const run = !t.isFinished && !t.recorded && TournamentsPage.mayRun(t);
        K.draw(root, `<a class="back only-wide" href="#/tournaments">${icon('chevron-left', 20, 2.6)}<span>Tournaments</span></a>
            <div class="res-head"><div style="min-width:0"><h1 class="h1${title.length > 14 ? ' long' : ''}">${esc(title)}</h1><p class="lead">${esc(K.format(t.format).name)}, ${K.day(t.date)}${K.game(t) ? `, ${K.game(t)}` : ''}. ${K.size(t)}, ${K.plural(t.totalCourts || 1, 'court')}, to ${t.maxPoints || 16} points. ${t.recorded ? 'Added as a final table.' : `${K.plural(n, 'round')} played${t.isFinished ? '' : ' so far'}.`}</p></div>
                <div class="hrow g14 res-act"><button type="button" class="btn sec" data-do="share" aria-label="Share">${icon('share-2')}<span>Share</span></button>${run ? `<button type="button" class="btn pri" data-do="play">${icon('play')}<span>Continue<span class="which"> round ${TournamentsPage.next(t)}</span></span></button>` : ''}${menu(t)}</div></div>
            ${any ? `<div class="res"${full ? ' style="grid-template-columns:minmax(0,1fr)"' : ''}><div class="col" style="gap:30px${full ? ';max-width:620px' : ''}">${Board.podium(order, at, t)}${full ? '' : rounds(t)}</div>
                <div class="res-table">${full ? Board.wide(t, order, at) : Board.table(t, order, at)}<div class="hrow sb" style="margin-top:20px"><div class="legend">${full ? '' : '<span><i class="w"></i>Won</span><span><i class="t"></i>Tied</span><span><i class="l"></i>Lost</span>'}</div><button type="button" class="link" data-full>${full ? 'Show fewer columns' : 'Show every column'}</button></div></div>${full ? `<div class="res-more">${rounds(t)}</div>` : ''}</div>`
                : `<div class="res"><div>${rounds(t)}</div><div class="empty"><b>The standings start after the first round</b>Nobody has played a match yet.</div></div>`}`);
        root.querySelectorAll('.under').forEach(u => { u.hidden = !matchMedia('(max-width: 759px)').matches; });
    }

    function open(newId, part) {
        if (newId !== id) { round = null; editing = null; full = false; }
        id = newId;
        const at = /^round-(\d+)$/.exec(part || '');
        if (at) { round = +at[1]; editing = null; }
        render();
        if (part === 'rounds' || at) { const el = document.getElementById('rounds'); if (el) el.scrollIntoView({ block: 'start' }); }
    }

    async function save() {
        const n = editing, t = record(), log = t && (t.matchHistory || []).find(r => r.round === n), error = document.getElementById('edit-error');
        if (!log) return;
        const max = t.maxPoints || 16, replay = fresh(n), was = (m, i) => scores[i][0] === m.score1 && scores[i][1] === m.score2;
        const scores = log.matches.map((m, i) => [1, 2].map(k => { const v = root.querySelector(`[data-edit="${i}"][data-n="${k}"]`).value.trim(); return /^\d+$/.test(v) ? +v : NaN; }));
        if (scores.some(([a, b]) => Number.isNaN(a) || Number.isNaN(b))) { error.textContent = 'Fill in both scores on every court.'; return; }
        if (log.matches.some((m, i) => !was(m, i) && scores[i][0] + scores[i][1] !== max)) { error.textContent = `The two scores of a match add up to ${max}.`; return; }
        if (log.matches.every(was)) { editing = null; return render(); }
        if (!replay) return correct(n, log, scores);
        const last = lastPlayedRound();
        if (last > n && !isAmericanoFormat() && !await K.ask({ title: `Change round ${n}?`, text: `Round${last > n + 1 ? `s ${n + 1} to ${last} keep their` : ` ${last} keeps its`} pairings. The points and standings are worked out again.`, yes: 'Save the scores' })) return;
        editing = null;
        if (!editRoundScores(n, scores)) await K.tell('These scores are locked', 'The tournament was closed for more than 15 minutes, so earlier rounds can no longer be changed.');
        else K.toast(`Round ${n} is corrected.`);
        render();
    }
    // The master corrects a round that is locked. A new winner is worth a question.
    async function correct(n, log, scores) {
        const keys = logKeys(log), copy = JSON.parse(JSON.stringify(record())), before = K.leaders(record()).map(K.pair);
        if (!correctRound(copy, n, scores)) return K.tell('This round can’t be corrected', 'Its names don’t match the table any more.');
        const after = K.leaders(copy).map(K.pair), names = l => K.list(l);
        if (copy.isFinished && names(after) !== names(before) && !await K.ask({ title: 'This changes the winner', text: `${names(after)} ${after.length > 1 ? 'share first place' : 'wins'} instead of ${names(before)}. Titles and averages follow.`, yes: 'Save the scores' })) return;
        // A tournament that was trimmed on this device is fetched in full first.
        if (copy._slim && !await CloudSync.loadFull(id)) return K.tell('This can’t be saved now', 'The full tournament is in the online database. Connect to the internet and try again.');
        editing = null;
        if (correctScores(id, n, keys, scores)) K.toast(`Round ${n} is corrected.`); else await K.tell('This round has changed', 'Someone else changed it a moment ago. Look at it again.');
        render();
    }
    root.addEventListener('click', async e => {
        const b = e.target.closest('button');
        if (!b || b.disabled) { if (!e.target.closest('.menu')) close(); return; }
        const d = b.dataset;
        if ('menu' in d) { const p = b.nextElementSibling; p.hidden = !p.hidden; b.setAttribute('aria-expanded', !p.hidden); return; }
        close();
        if (d.round) { round = +d.round; editing = null; const y = scrollY; render(); scrollTo(0, y); const k = root.querySelector('.key.r.on'); if (k) k.focus({ preventScroll: true }); return; }
        if ('full' in d) { full = !full; return render(); }
        if (d.editOn) { editing = round = +d.editOn; render(); const i = root.querySelector('[data-edit]'); if (i) { i.focus(); i.select(); } return; }
        if ('editOff' in d) { editing = null; return render(); }
        if ('editSave' in d) return save();
        const t = record();
        if (d.do === 'share') return App.share(id);
        if (d.playRound) { const n = +d.playRound; round = null; await App.play(id); if (tournamentId === id) chooseRound(n); return; }
        if (d.do === 'play') return App.play(id);
        if (d.do === 'delete') return App.remove(id, t.name);
        if (d.do === 'more' && await K.ask({ title: 'Keep playing?', text: 'The scores stay as they are, and the winner is decided again when you finish.', yes: 'Play more rounds' })) App.play(id, true);
    });
    const close = () => root.querySelectorAll('.pop').forEach(p => { p.hidden = true; p.previousElementSibling.setAttribute('aria-expanded', 'false'); });
    // One corrected score sets the other.
    root.addEventListener('input', e => {
        const d = e.target.dataset;
        if (d.edit === undefined) return;
        const v = e.target.value.replace(/\D/g, ''), other = root.querySelector(`[data-edit="${d.edit}"][data-n="${3 - +d.n}"]`);
        const max = record().maxPoints || 16;
        e.target.value = v === '' ? '' : String(Math.min(max, +v));
        other.value = v === '' ? '' : String(max - +e.target.value);
    });
    root.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); if (editing) { editing = null; render(); } } if (e.key === 'Enter' && e.target.dataset.edit !== undefined) save(); });
    matchMedia('(max-width: 759px)').addEventListener('change', render);
    const refresh = () => { if (editing === null) { const y = scrollY; render(); if (!root.hidden) scrollTo(0, y); } };
    window.addEventListener('padel:engine', e => { if (e.detail !== 'score' && id === tournamentId) refresh(); });

    return { open, render: refresh, id: () => id, title: () => { const t = record(); return t ? K.title(t) : 'Results'; } };
})();
