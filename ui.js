/* The frame around the pages: which page is open (from the web address), the header, day and night,
   opening, sharing and deleting tournaments, the installed app. Pages are drawn by their own files. */
window.App = (() => {
    const K = Kit;
    const $ = id => document.getElementById(id);
    const phone = matchMedia('(max-width: 759px)');
    const saved = id => getSavedTournaments().find(t => t.id === id);
    const hasLive = () => !!tournamentId && participants.length > 0 && !isTournamentFinished;

    /* ---------- the pages. nav: which button is lit; back: the arrow on a phone; bare: no bar at the bottom ---------- */
    const PAGES = {
        home: { nav: 'home', title: () => 'Home', show: () => { HomePage.render(); Games.refresh(); } },
        tournaments: { nav: 'tournaments', title: () => 'Tournaments', show: () => { TournamentsPage.render(); Games.refresh(); } },
        results: { nav: 'tournaments', title: () => ResultsPage.title(), short: 'Results', back: '#/tournaments', show: (id, part) => ResultsPage.open(id, part) },
        players: { nav: 'players', title: () => 'Players', show: () => Players.render() },
        profile: { nav: 'players', title: () => ProfilePage.title(), back: '#/players', show: (kind, key, tab) => ProfilePage.open(kind, key, tab) },
        watch: { nav: 'watch', title: () => 'Watch' },
        record: { nav: 'tournaments', title: () => Recorder.title(), back: () => Recorder.back(), show: id => Recorder.open(id) },
        new: { nav: '', title: () => 'New tournament', back: () => SetupPage.back(), bare: true, show: part => SetupPage.open(part) },
        invite: { nav: 'home', title: () => 'Invite players', back: '#/home', show: id => (id === 'week' ? Games.settings() : Games.edit(id)) },
        game: { nav: 'home', title: () => Games.title(), get short() { return Games.isWeek() ? 'This week' : 'Game'; }, back: '#/home', show: id => Games.show(id) },
        live: { nav: 'home', title: () => LivePage.title(), back: '#/home', bare: true, show: () => LivePage.render() }
    };
    let page = '';        // the open page
    let waiting = '';     // an address whose tournament has not been downloaded yet

    function read(hash) {
        const [, name = '', a = '', b = ''] = String(hash || '').split('/').map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
        switch (name) {
            case '': case 'home': return ['home'];
            case 'new': return ['new', a];
            case 'live': return ['live', a];
            case 'week': return a === 'settings' ? ['invite', 'week'] : ['game', 'week'];
            case 'invite': return ['invite', ''];
            case 'games': return a ? (b === 'edit' ? ['invite', a] : ['game', a]) : ['home'];
            case 'tournaments': return ['tournaments'];
            case 'results': return a ? ['results', a, b] : ['tournaments'];
            case 'players': return a ? ['profile', 'player', a, b] : ['players'];
            case 'pairs': return a ? ['profile', 'team', a, b] : ['players'];
            case 'watch': return ['watch'];
            case 'record': return ['record', a];
            // addresses from before version 2
            case 'archive': return a ? ['results', a] : ['tournaments'];
            case 'analysis': return a ? ['profile', 'player', a, { teammates: 'teammates', opponents: 'opponents', method: 'how' }[b] || ''] : ['players'];
            default: return ['home'];
        }
    }
    function route() {
        const hash = location.hash;
        let [name, ...args] = read(hash);
        waiting = '';
        if (name === 'live') {
            const id = args[0], t = id && saved(id);
            if (id && !t && id !== tournamentId) { waiting = hash; if (synced()) { K.toast('That tournament isn’t here any more.'); return go('#/home', true); } name = 'home'; }
            else if (t && (t.isFinished || t.recorded || !TournamentsPage.mayRun(t))) return go(`#/results/${encodeURIComponent(id)}`, true);
            else if (id && id !== tournamentId) { play(id, false, true); return; }
            else if (!hasLive()) return go('#/home', true);
            else if (!id) { history.replaceState(history.state, '', `#/live/${encodeURIComponent(tournamentId)}`); }
        }
        if (name === 'results' && !saved(args[0])) waiting = hash;
        show(name, args);
    }
    const synced = () => CloudSync.state.api === 'none' || !!CloudSync.state.lastSync;

    function show(name, args) {
        const p = PAGES[name], fresh = name !== page;
        if (fresh) LivePage.closePad();
        if (name !== 'game') Games.leave();
        document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== `${name}-screen`; });
        page = name;
        document.body.classList.toggle('no-bar', !!p.bare);
        if (p.show) p.show(...args);
        WatchPage.toggle(name === 'watch');
        header();
    }
    // The main button: a new tournament for whoever runs them, this week's game for everyone else.
    function mainButton() {
        const week = CloudSync.state.api === 'up' && !CloudSync.canWrite() && Games.week(), href = week ? '#/week' : '#/new', name = week ? 'This week’s game' : 'New tournament';
        [[$('topNew'), 22, 2.2], [document.querySelector('.mplus'), 30, 2.6]].forEach(([a, size, w]) => {
            if (a.getAttribute('href') === href) return;
            a.setAttribute('href', href); a.setAttribute('aria-label', name);
            a.innerHTML = K.icon(week ? 'calendar' : 'plus', size, w) + (a.id ? `<span>${name}</span>` : '');
        });
    }
    function header() {
        mainButton();
        const p = PAGES[page], title = p.title();
        document.title = page === 'home' ? 'PadelCenter' : `${title} · PadelCenter`;
        document.querySelectorAll('[data-nav]').forEach(a => { const on = a.dataset.nav === p.nav; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
        document.body.classList.toggle('inner', !!p.back);
        $('topBack').hidden = $('topTitle').hidden = !p.back;
        $('topTitle').firstElementChild.textContent = p.short || title;
        $('topNew').hidden = page === 'new';
        $('topClose').hidden = page !== 'new';
    }

    /* ---------- moving between pages; Back returns to the same place on the page ---------- */
    const spots = new Map();
    let entry = 0, last = 0;
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    addEventListener('scroll', () => { last = scrollY; }, { passive: true });
    function arrive(back) {
        const before = page, id = (history.state || {}).pc, known = back && id !== undefined && spots.has(id);
        spots.set(entry, last);
        if (id === undefined) { entry = Date.now() + Math.random(); history.replaceState({ ...(history.state || {}), pc: entry }, ''); } else entry = id;
        const from = read.path; read.path = location.hash.split('/').slice(0, 3).join('/');
        route();
        if (known) scrollTo(0, spots.get(id)); else if (before !== page || from !== read.path) { if (!/\/rounds$/.test(location.hash)) scrollTo(0, 0); }
    }
    addEventListener('popstate', () => arrive(true));
    function go(hash, replace) {
        if (hash === location.hash) return arrive(false);
        if (replace) { history.replaceState(history.state, '', hash); return arrive(false); }
        spots.set(entry, last);
        history.pushState(null, '', hash);
        arrive(false);
    }
    // Links inside the app: the same as go(), so the old page's place is kept.
    document.addEventListener('click', e => {
        const a = e.target.closest('a[href^="#/"]');
        if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        const hash = a.getAttribute('href');
        if (hash === '#/new' && page !== 'new') SetupPage.reset();
        // Tabs of one page replace each other, so Back leaves the page.
        go(hash, a.getAttribute('role') === 'tab' || (page === 'new' && /^#\/new/.test(hash)));
    });
    $('topBack').addEventListener('click', () => { const b = PAGES[page].back; if (typeof b === 'function') b(); else go(b); });

    /* ---------- tournaments: open to play, finish, share, delete ---------- */
    async function play(id, more, quiet) {
        const t = saved(id);
        if (!t) return K.toast('This tournament is not on this device.');
        if (t.recorded || (t.isFinished && !more)) return go(`#/results/${encodeURIComponent(id)}`, quiet);
        const problem = await openTournament(id, { reopen: !!more });
        if (problem) { K.tell('It can’t be opened now', problem); if (quiet) go('#/home', true); return; }
        const hash = `#/live/${encodeURIComponent(id)}`;
        if (location.hash === hash) show('live', [id]); else go(hash, quiet);
    }
    function finished(id) {
        go(`#/results/${encodeURIComponent(id)}`, true);
        confetti();
        Games.ended(id);
    }
    // The table as a picture; the link is there too (picture.js).
    function share(id) {
        if (id === tournamentId && hasLive()) autoSaveCurrentTournament();
        const t = saved(id);
        if (!t) return;
        const text = `${K.title(t)}: ${t.isFinished ? 'final standings' : 'live standings'}`;
        // The address of the shared page. quiet: no message when there is none yet.
        const link = quiet => {
            const now = saved(id), online = CloudSync.state.api === 'up';
            if (now && (now._synced || (online && CloudSync.canWrite()))) return new URL('view.html?t=' + encodeURIComponent(id), location.href).href;
            if (!quiet) K.tell('There is no link yet', online ? 'This tournament is only on this device. Log in, and it is saved online so everyone can open the link.' : 'The link needs the online database, which can’t be reached right now.');
            return '';
        };
        return Picture.open(Picture.ofTournament(t), Picture.fileName(`${K.title(t)} ${t.date || ''}`), text, link);
    }
    async function remove(id, name) {
        const t = saved(id);
        if (!CloudSync.mayDeleteTournament(t || null)) return K.tell('Only the master can delete this', 'It is saved online. Ask the master to delete it.');
        if (!await K.ask({ title: 'Delete this tournament?', text: `${t ? K.title(t) : name} disappears for everyone, and its matches no longer count for the players. This can’t be undone.`, yes: 'Delete', danger: true })) return;
        const here = id === tournamentId && page === 'live';
        if (here) go('#/tournaments', true);
        deleteTournament(id);
        if (page === 'results') go('#/tournaments', true);
        K.toast('The tournament is deleted.');
    }

    /* ---------- a little confetti for the winner ---------- */
    function confetti() {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const c = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight, x = c.getContext('2d'), css = getComputedStyle(document.documentElement);
        const colours = ['--pri', '--acc', '--third', '--tie', '--ink'].map(v => css.getPropertyValue(v).trim());
        c.id = 'confetti'; c.width = W * dpr; c.height = H * dpr;
        document.body.appendChild(c);
        x.scale(dpr, dpr);
        const bits = Array.from({ length: phone.matches ? 90 : 160 }, () => ({ x: W * Math.random(), y: -20 - H * .5 * Math.random(), v: 2 + 2.6 * Math.random(), s: 6 + 6 * Math.random(), a: 6.3 * Math.random(), r: .16 * Math.random() - .08, d: 1.6 * Math.random() - .8, c: colours[Math.floor(4.4 * Math.random())] }));
        const end = performance.now() + 4200;
        (function frame(now) {
            x.clearRect(0, 0, W, H);
            x.globalAlpha = Math.max(0, Math.min(1, (end - now) / 900));
            for (const b of bits) { b.y += b.v; b.x += b.d; b.a += b.r; x.save(); x.translate(b.x, b.y); x.rotate(b.a); x.fillStyle = b.c; x.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); x.restore(); }
            if (now < end) requestAnimationFrame(frame); else c.remove();
        })(performance.now());
    }

    /* ---------- day and night ---------- */
    function theme(t, keep) {
        document.documentElement.dataset.theme = t;
        if (keep) try { localStorage.setItem('padel_theme', t); } catch (e) {}
        document.querySelector('meta[name="theme-color"]').content = t === 'dark' ? '#060A14' : '#F0E3CB';
        const label = t === 'dark' ? 'Change to day' : 'Change to night';
        $('themeBtn').title = label; $('themeBtn').setAttribute('aria-label', label);
        Art.paint();
    }
    $('themeBtn').addEventListener('click', () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true));
    // Until someone presses the button, the app follows the device.
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => { let own = null; try { own = localStorage.getItem('padel_theme'); } catch (x) {} if (!own) theme(e.matches ? 'dark' : 'light'); });

    /* ---------- dialogs close with their button, or by pressing beside them ---------- */
    document.addEventListener('click', e => {
        const b = e.target.closest('[data-close]'), d = e.target.closest('dialog');
        if (b && d && d.open) d.close();
    });
    document.addEventListener('pointerdown', e => {
        const d = e.target;
        if (d.nodeName !== 'DIALOG' || !d.open || d.id === 'photoDialog') return;
        const r = d.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    });

    /* ---------- when something changes: redraw the page that shows it ---------- */
    let soon = 0;
    function refresh() {
        clearTimeout(soon);
        soon = setTimeout(() => {
            if (waiting) {
                const hash = waiting, [name, id] = read(hash);
                if (location.hash === hash && (saved(id) || synced())) return route();
            }
            const y = scrollY;
            if (page === 'home') HomePage.render();
            if (page === 'tournaments') TournamentsPage.render();
            if (page === 'results') ResultsPage.render();
            if (page === 'players') Players.render();
            if (scrollY !== y) scrollTo(0, y);
            header();
        }, 30);
    }
    window.addEventListener('padel:data-changed', refresh);
    window.addEventListener('padel:engine', e => { if (e.detail !== 'score') refresh(); });
    // Other people's scores come in on the page that shows them.
    CloudSync.follow(() => (page === 'watch' ? WatchPage.follow() : page === 'results' ? (saved(ResultsPage.id()) || {}).isFinished ? null : ResultsPage.id() : page === 'home' ? (HomePage.current() || {}).id : null));

    /* ---------- installing, and working offline ---------- */
    let install = null;
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; $('installBtn').hidden = false; });
    $('installBtn').addEventListener('click', async () => { if (!install) return; install.prompt(); await install.userChoice; install = null; $('installBtn').hidden = true; });
    addEventListener('appinstalled', () => { $('installBtn').hidden = true; });
    if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(err => console.log('Service worker not registered:', err)));

    /* ---------- start: carry on with the tournament that was open, then the page in the address ---------- */
    async function start() {
        theme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
        const id = activeTournamentId(), t = id && saved(id);
        if (t && !t.recorded && !t.isFinished && TournamentsPage.mayRun(t)) await openTournament(id, { restore: true });
        if (!location.hash) history.replaceState(history.state, '', '#/home');
        arrive(false);
    }
    start();

    return { go, play, finished, share, remove, page: () => page };
})();
