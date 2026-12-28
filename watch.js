/* "Watch live" screen. Two camera views from Cloudflare Stream; the visitor picks one.
   Only the chosen view is loaded, so each visitor uses (and you pay for) one video at a time. */
(() => {
    const $ = id => document.getElementById(id);
    const NAMES = { court: 'Court view', player: 'Player view' };
    const key = () => { try { return localStorage.getItem('padel_organiser_key') || ''; } catch (e) { return ''; } };
    const session = () => { try { return JSON.parse(localStorage.getItem('padel_session')).token; } catch (e) { return ''; } };
    const headers = () => ({ ...(key() ? { 'x-admin-key': key() } : {}), ...(session() ? { 'x-session': session() } : {}) });

    let settings = null;
    let selected = new URLSearchParams(location.search).get('v') === 'player' ? 'player' : 'court';
    const count = { court: null, player: null };   // viewers now; null = not known
    const live = { court: null, player: null };    // true / false; null = not known
    let shown = '';                                // what the player area holds
    let open = false;                              // is the screen showing

    const base = v => `https://customer-${v.code}.cloudflarestream.com/${v.id}`;
    const available = () => (settings && settings.enabled ? Object.keys(NAMES).filter(n => settings.views[n]) : []);

    async function getJson(url, options) {
        const res = await fetch(url, { cache: 'no-store', ...options });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error((data && data.error) || `Request failed (${res.status})`);
        return data;
    }

    function renderTabs() {
        const list = available();
        $('watch-views').innerHTML = list.map(n => `
            <button type="button" role="tab" data-view="${n}" aria-selected="${n === selected}" class="watch-view${n === selected ? ' active' : ''}">
                <strong>${NAMES[n]}</strong>
                <small>${live[n] === true ? '<i class="watch-dot"></i>Live' : live[n] === false ? 'Not live' : ''}${count[n] === null ? '' : ` · ${count[n]} watching`}</small>
            </button>`).join('');
        const known = list.filter(n => count[n] !== null);
        const total = known.reduce((sum, n) => sum + count[n], 0);
        $('watch-total').hidden = !known.length;
        $('watch-total').textContent = `${total} watching now`;
    }

    function renderPlayer(force) {
        if (!open) return;
        const list = available();
        if (list.length && !list.includes(selected)) selected = list[0];
        const view = list.length ? settings.views[selected] : null;
        const want = view ? `${view.code}/${view.id}` : 'none';
        if (want === shown && !force) return;
        shown = want;
        $('watch-screen').innerHTML = view
            ? `<iframe src="${base(view)}/iframe?autoplay=true&muted=true" title="${NAMES[selected]}" allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`
            : '<p>There is no live stream right now.</p>';
    }

    async function refreshSettings() {
        try {
            settings = await getJson('api/stream', { headers: headers() });
        } catch (e) {
            if (!settings) $('watch-screen').innerHTML = '<p>Can’t reach the stream right now. Retrying…</p>';
            return;
        }
        renderPlayer();
        renderTabs();
    }

    // Viewer numbers and live state come straight from Cloudflare.
    async function refreshCounts() {
        const list = available();
        await Promise.all(list.map(async n => {
            const view = settings.views[n];
            const was = live[n];
            try { const d = await getJson(base(view) + '/views'); count[n] = Number.isFinite(d.liveViewers) ? d.liveViewers : null; }
            catch (e) { count[n] = null; }
            try { const d = await getJson(base(view) + '/lifecycle'); live[n] = typeof d.live === 'boolean' ? d.live : null; }
            catch (e) { live[n] = null; }
            // The camera has just started: reload the player so it picks the stream up.
            if (n === selected && was === false && live[n] === true) renderPlayer(true);
        }));
        renderTabs();
    }

    $('watch-views').addEventListener('click', e => {
        const b = e.target.closest('button[data-view]');
        if (!b) return;
        selected = b.dataset.view;
        const u = new URL(location.href);
        u.searchParams.set('v', selected);
        history.replaceState(null, '', u);
        renderPlayer();
        renderTabs();
    });

    /* ---------- stream settings dialog ---------- */
    async function loadForm() {
        $('set-status').textContent = 'Loading…';
        $('set-save').disabled = true;   // so an empty form can't overwrite the saved links
        try {
            const s = await getJson('api/stream', { headers: headers() });
            $('set-enabled').checked = s.enabled;
            for (const n of Object.keys(NAMES)) $('set-' + n).value = s.views[n] ? base(s.views[n]) + '/iframe' : '';
            $('set-status').textContent = '';
            $('set-save').disabled = false;
        } catch (err) {
            $('set-status').textContent = err.message;
        }
    }

    $('watch-form').addEventListener('submit', async e => {
        e.preventDefault();
        $('set-status').textContent = 'Saving…';
        try {
            await getJson('api/stream', {
                method: 'PUT',
                headers: { ...headers(), 'content-type': 'application/json' },
                body: JSON.stringify({ enabled: $('set-enabled').checked, court: $('set-court').value, player: $('set-player').value })
            });
            $('set-status').textContent = 'Saved.';
            if (open) { await refreshSettings(); await refreshCounts(); }
        } catch (err) {
            $('set-status').textContent = err.message;
        }
    });

    // Load and poll only while the screen is showing; leaving it stops the video (and its cost).
    function toggle(show) {
        if (show === open) return;
        open = show;
        if (open) refreshSettings().then(refreshCounts);
        else { shown = ''; $('watch-screen').innerHTML = ''; }
    }
    const every = (ms, fn) => setInterval(() => { if (open && document.visibilityState === 'visible') fn(); }, ms);
    every(30000, refreshSettings);
    every(10000, refreshCounts);

    window.WatchLive = { toggle, loadForm };
})();
