/* The page behind the sign-up link (join.html?g=<game>): the list of one game, for everyone in the group.
   The list itself is drawn by roster.js. */
(() => {
    const $ = id => document.getElementById(id), root = $('join-root'), theme = $('themeBtn');
    const id = new URLSearchParams(location.search).get('g');
    window.viewPhotos = {};
    function mode(t, keep) {
        document.documentElement.dataset.theme = t;
        if (keep) try { localStorage.setItem('padel_theme', t); } catch (e) {}
        document.querySelector('meta[name="theme-color"]').content = t === 'dark' ? '#060A14' : '#F0E3CB';
        theme.setAttribute('aria-label', t === 'dark' ? 'Change to day' : 'Change to night');
    }
    theme.innerHTML = Kit.icon('sun', 22, 2.2, 'ic-sun') + Kit.icon('moon', 22, 2.2, 'ic-moon');
    theme.addEventListener('click', () => mode(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true));
    mode(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
    if (!id) { root.innerHTML = '<div class="empty"><b>This link is not complete</b>Ask the organiser for a new one.</div>'; return; }
    const list = Roster.mount(root, id, {
        go: (t, organiser) => { location.href = organiser ? `./#/live/${encodeURIComponent(t)}` : `view.html?t=${encodeURIComponent(t)}`; },
        edit: g => { location.href = `./#/games/${encodeURIComponent(g)}/edit`; },
        changed: d => { document.title = `${d.game.name} · PadelCenter`; }
    });
    fetch('api/photos', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(d => {
        (d && d.photos || []).forEach(p => { if (p.data && /^data:image\//.test(p.data)) viewPhotos[`${p.kind}:${p.key}`] = p.data; });
        if (Object.keys(viewPhotos).length) list.refresh();
    }).catch(() => {});
})();
