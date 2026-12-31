/* The shared page (view.html?t=<tournament id>): the standings of one tournament, for everyone with the
   link. It reads the online database and refreshes by itself, so players can follow along.
   &p=<name> shows one player's matches. &tv=1 is for a screen at the club: courts and table side by
   side, as large as the screen allows. */
(() => {
    const $ = id => document.getElementById(id);
    const K = Kit, { icon, esc, key } = K;
    const root = $('view-root'), query = new URLSearchParams(location.search), id = query.get('t'), tv = query.get('tv') === '1';
    let who = key(query.get('p') || ''), round = null, full = !tv, current = null, stamp = '', timer = null;
    window.viewPhotos = {};
    document.body.classList.toggle('tv', tv);

    /* ---------- one player's matches ---------- */
    function mine(t) {
        const team = K.isTeam(t.format), names = side => (team ? [side] : String(side).split(/\s*&\s*/)).map(key);
        const p = K.people(t).find(x => key(x.name) === who);
        if (!p) return '';
        const rows = Board.listRounds(t).filter(r => r.log).flatMap(r => r.log.matches.filter(m => names(m.team1).includes(who) || names(m.team2).includes(who)).map(m => ({ r, m })));
        return `<div id="rounds"><div class="sh"><h2>${esc(K.pair(p.name))}</h2><button type="button" class="link" data-all>Show everyone</button></div>
            <p class="hint" style="margin-bottom:8px">${p.wins || 0} won, ${p.ties || 0} tied, ${p.losses || 0} lost. ${matchesPlayed(p) ? `${K.average(avgActual(p))} points a match.` : ''}</p>
            ${rows.map(({ r, m }) => Board.match(t, m, 0, r).replace(/<span class="mc">[^<]*/, `<span class="mc">Round ${r.n}`)).join('') || '<p class="hint">No matches yet.</p>'}</div>`;
    }
    /* ---------- the round being played ---------- */
    function now(t, big) {
        const typed = t.draft && t.draft.round === t.currentRound && t.draft.scores || {}, out = (t.sittingOutThisRound || []).filter(p => p && p.name).map(p => K.pair(p.name)), box = t.format === 'beat-the-box' ? 'Box' : 'Court';
        const side = (a, b) => esc(K.list([a, b].filter(Boolean).map(K.pair)));
        return `<div class="courts-now${big ? t.roundActiveMatches.length > 4 ? ' big' : ' big one' : ''}">${t.roundActiveMatches.map(m => { const d = typed[matchKey(m)] || ['–', '–']; return `<div class="k"><b class="cc">${box} ${m.courtNum}</b><div class="cl"><span>${side(m.p1, m.p2)}</span><b>${d[0]}</b></div><div class="cl"><span>${side(m.p3, m.p4)}</span><b>${d[1]}</b></div></div>`; }).join('')}</div>${out.length ? `<p class="hint" style="margin-top:16px">Sitting out: ${esc(K.list(out))}</p>` : ''}`;
    }

    function render(t) {
        current = t;
        const order = rankStandings(K.people(t), t.format), at = Rating.places(order, t.format), any = order.some(p => matchesPlayed(p)), title = K.title(t), live = !t.isFinished && (t.roundActiveMatches || []).length > 0;
        const lead = K.leaders(t).map(K.pair), won = lead.length ? `${K.list(lead)} ${t.isFinished ? (lead.length > 1 ? 'share first place' : 'wins') : lead.length > 1 ? 'share the lead' : 'leads'}.` : '';
        document.title = `${title} · PadelCenter`;
        const head = `<div class="res-head"><div style="min-width:0"><h1 class="h1${title.length > 14 ? ' long' : ''}">${esc(title)}</h1><p class="lead">${K.planned(t) ? `On ${K.day(t.date)}. The matches are ready, round by round.` : `${t.isFinished ? '' : `Round ${t.currentRound || 1}. `}${esc(won) || 'Nobody has played yet.'}`}</p></div>${t.isFinished || K.planned(t) ? '' : '<span class="chip2 todo live-chip">Live</span>'}</div>`;
        const table = Board.table(t, order, at), below = who ? mine(t) : Board.rounds(t, { round });
        if (tv) root.innerHTML = `${head}<div class="res">${`<div>${live ? now(t, true) : any ? Board.podium(order, at, t) : ''}</div>`}<div class="res-table">${table}</div></div>`;
        else root.innerHTML = `${head}${live ? `<h2 style="margin:26px 0 14px">${K.planned(t) ? 'Round 1' : 'On court now'}</h2>${now(t)}` : ''}
            <div class="res"${full ? ' style="grid-template-columns:minmax(0,1fr)"' : ''}><div class="col" style="gap:30px${full ? ';max-width:620px' : ''}">${any ? Board.podium(order, at, t) : ''}${full ? '' : below}</div>
            <div class="res-table">${full ? Board.wide(t, order, at) : table}<div class="hrow sb" style="margin-top:20px"><div class="legend">${full ? '' : '<span><i class="w"></i>Won</span><span><i class="t"></i>Tied</span><span><i class="l"></i>Lost</span>'}</div><button type="button" class="link" data-full>${full ? 'Show fewer columns' : 'Show every column'}</button></div></div>${full ? `<div class="res-more">${below}</div>` : ''}</div>`;
        root.querySelectorAll('.under').forEach(u => { u.hidden = tv || !matchMedia('(max-width: 759px)').matches; });
        fit();
    }
    // TV: the largest size at which everything still fits on the screen.
    function fit() {
        if (!tv) return;
        const z = document.body.style, fits = v => { z.zoom = v; return document.querySelector('.top').offsetHeight + root.offsetHeight + $('view-foot').offsetHeight <= innerHeight / v; };
        let low = .4, high = innerWidth / 1280;
        if (fits(high)) return;
        for (let i = 0; i < 9; i++) { const mid = (low + high) / 2; if (fits(mid)) low = mid; else high = mid; }
        z.zoom = low;
    }
    addEventListener('resize', fit);
    if (document.fonts) document.fonts.ready.then(fit);

    function address() {
        const u = new URL(location.href);
        if (who) u.searchParams.set('p', who); else u.searchParams.delete('p');
        history.replaceState(null, '', u);
    }
    root.addEventListener('click', e => {
        const a = e.target.closest('[data-player]'), b = e.target.closest('button');
        if (a && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            who = a.dataset.player; address(); render(current);
            const r = $('rounds'); if (r && !tv) r.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
        if (!b || b.disabled) return;
        const y = scrollY;
        if ('all' in b.dataset) { who = ''; address(); render(current); }
        if (b.dataset.round) { round = +b.dataset.round; render(current); }
        if ('full' in b.dataset) { full = !full; render(current); }
        scrollTo(0, y);
    });

    const say = (title, line) => { root.innerHTML = `<div class="empty"><b>${title}</b>${line}</div>`; };
    async function load() {
        if (!id) return say('This link is not complete', 'Ask the organiser for a new one.');
        try {
            const res = await fetch('api/tournaments?ids=' + encodeURIComponent(id), { cache: 'no-store' });
            if (!res.ok) throw new Error(res.status);
            const t = cleanRecord(((await res.json()).tournaments || [])[0]);
            if (!t) { stamp = ''; say('This tournament isn’t online', 'If it has just started, it shows here in a minute.'); $('view-foot').textContent = ''; return schedule(30000); }
            if (t.updatedAt !== stamp) { stamp = t.updatedAt; const y = scrollY; render(t); scrollTo(0, y); }
            $('view-foot').textContent = `${t.isFinished ? 'Final standings.' : 'This page updates by itself.'} Last change at ${new Date(t.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`;
            schedule(t.isFinished ? 300000 : tv ? 10000 : 15000);
        } catch (e) {
            if (!current) say('The standings can’t be reached right now', 'Trying again in a moment.');
            $('view-foot').textContent = current ? 'No connection right now. Trying again…' : '';
            schedule(20000);
        }
    }
    function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => { if (document.visibilityState === 'visible') load(); else schedule(ms); }, ms); }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });

    /* ---------- header ---------- */
    const theme = $('themeBtn');
    function mode(t, keep) {
        document.documentElement.dataset.theme = t;
        if (keep) try { localStorage.setItem('padel_theme', t); } catch (e) {}
        document.querySelector('meta[name="theme-color"]').content = t === 'dark' ? '#060A14' : '#F0E3CB';
        theme.setAttribute('aria-label', t === 'dark' ? 'Change to day' : 'Change to night');
        Art.paint();
    }
    theme.innerHTML = icon('sun', 22, 2.2, 'ic-sun') + icon('moon', 22, 2.2, 'ic-moon');
    theme.addEventListener('click', () => mode(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true));
    mode(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
    if (id) {
        const u = new URL(location.href);
        if (tv) u.searchParams.delete('tv'); else u.searchParams.set('tv', '1');
        $('tv-link').href = u.href; $('tv-link').hidden = false;
        if (tv) $('tv-link').textContent = 'Leave TV view';
    }
    fetch('api/photos', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(d => {
        (d && d.photos || []).forEach(p => { if (p.data && /^data:image\//.test(p.data)) viewPhotos[`${p.kind}:${p.key}`] = p.data; });
        if (current) render(current);
    }).catch(() => {});
    fetch('api/games?names=1').then(r => (r.ok ? r.json() : null)).then(d => { if (d && d.names) { K.setNames(d.names); if (current) render(current); } }).catch(() => {});
    fetch('api/stream', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(s => { if (s && s.enabled) $('watch-link').hidden = false; }).catch(() => {});
    load();
})();
