/* The pages behind the links: week.html (the weekly game: one address, for every week) and
   join.html?g=<game> (a single game). The page itself is drawn by roster.js and night.js. */
(() => {
    const $ = id => document.getElementById(id), root = $('join-root'), theme = $('themeBtn');
    const id = new URLSearchParams(location.search).get('g');
    window.viewPhotos = {};
    function mode(t, keep) {
        document.documentElement.dataset.theme = t;
        if (keep) try { localStorage.setItem('padel_theme', t); } catch (e) {}
        document.querySelector('meta[name="theme-color"]').content = t === 'dark' ? '#060A14' : '#F0E3CB';
        theme.setAttribute('aria-label', t === 'dark' ? 'Change to day' : 'Change to night');
        Art.paint();
    }
    theme.innerHTML = Kit.icon('sun', 22, 2.2, 'ic-sun') + Kit.icon('moon', 22, 2.2, 'ic-moon');
    theme.addEventListener('click', () => mode(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true));
    mode(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
    const week = /week(\.html)?$/.test(location.pathname);
    if (!id && !week) { root.innerHTML = '<div class="empty"><b>This link is not complete</b>Ask the organiser for a new one.</div>'; return; }
    const list = Roster.mount(root, week ? { week: true } : { id }, {
        go: (t, organiser) => { location.href = organiser ? `./#/live/${encodeURIComponent(t)}` : `view.html?t=${encodeURIComponent(t)}`; },
        edit: g => { location.href = `./#/games/${encodeURIComponent(g)}/edit`; },
        settings: () => { location.href = './#/week/settings'; },
        changed: d => { document.title = `${d.game && !week ? d.game.name : 'This week’s padel'} · PadelCenter`; Art.paint(); }
    });
    fetch('api/photos', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(d => {
        (d && d.photos || []).forEach(p => { if (p.data && /^data:image\//.test(p.data)) viewPhotos[`${p.kind}:${p.key}`] = p.data; });
        if (Object.keys(viewPhotos).length) list.refresh();
    }).catch(() => {});
})();
