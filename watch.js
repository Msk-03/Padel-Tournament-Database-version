/* "Watch live" page (watch.html). Two camera views from Cloudflare Stream; the visitor picks one.
   Only the chosen view is loaded, so each visitor uses (and you pay for) one video at a time. */
(() => {
    const $ = id => document.getElementById(id);
    const NAMES = { court: 'Court view', player: 'Player view' };
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const key = () => { try { return localStorage.getItem('padel_organiser_key') || ''; } catch (e) { return ''; } };
    const headers = () => (key() ? { 'x-admin-key': key() } : {});

    let settings = null;
    let selected = new URLSearchParams(location.search).get('v') === 'player' ? 'player' : 'court';
    const count = { court: null, player: null };   // viewers now; null = not known
    const live = { court: null, player: null };    // true / false; null = not known
    let shown = '';                                // what the player area holds
    let formFilled = false;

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
        const list = available();
        if (list.length && !list.includes(selected)) selected = list[0];
        const view = list.length ? settings.views[selected] : null;
        const want = view ? `${view.code}/${view.id}` : 'none';
        if (want === shown && !force) return;
        shown = want;
        $('watch-screen').innerHTML = view
            ? `<iframe src="${base(view)}/iframe?autoplay=true&muted=true" title="${NAMES[selected]}" allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`
            : '<p>There is no live stream right now.</p>';
        $('watch-note').textContent = view ? 'The video starts muted and runs a little behind the court.' : '';
    }

    async function refreshSettings() {
        try {
            settings = await getJson('api/stream', { headers: headers() });
        } catch (e) {
            if (!settings) $('watch-screen').innerHTML = '<p>Can’t reach the stream right now. Retrying…</p>';
            return;
        }
        $('watch-setup').hidden = !settings.canEdit;
        if (settings.canEdit && !formFilled) {
            formFilled = true;
            $('set-enabled').checked = settings.enabled;
            for (const n of Object.keys(NAMES)) $('set-' + n).value = settings.views[n] ? base(settings.views[n]) + '/iframe' : '';
            if (!settings.views.court && !settings.views.player) $('watch-setup').open = true;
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

    /* ---------- scores of the tournament being played ---------- */
    async function refreshScores() {
        const box = $('watch-scores');
        try {
            const { tournaments = [] } = await getJson('api/tournaments');
            const recent = tournaments
                .filter(t => !t.is_finished && Date.now() - Date.parse(t.updated_at) < 12 * 3600e3)
                .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
            if (!recent) { box.hidden = true; return; }
            const data = await getJson('api/tournaments?ids=' + encodeURIComponent(recent.id));
            const t = cleanRecord((data.tournaments || [])[0]);
            if (!t) { box.hidden = true; return; }
            const pair = (a, b) => [a, b].filter(Boolean).map(esc).join(' &amp; ');
            const on = t.roundActiveMatches || [];
            const done = [...(t.matchHistory || [])].sort((a, b) => b.round - a.round)
                .flatMap(r => (r.matches || []).map(m => ({ ...m, round: r.round }))).slice(0, 4);
            box.innerHTML = `
                <div class="watch-head"><h2>${esc(t.name)}</h2><a class="view-badge view-tv" href="view.html?t=${encodeURIComponent(t.id)}">Full standings</a></div>
                ${on.length ? `<h3>On court now</h3>${on.map(m => `<div class="watch-match"><small>Court ${esc(m.courtNum)}</small><span>${pair(m.p1, m.p2)}</span><em>vs</em><span>${pair(m.p3, m.p4)}</span></div>`).join('')}` : ''}
                ${done.length ? `<h3>Latest results</h3>${done.map(m => `<div class="watch-match"><small>Court ${esc(m.playedOn || m.court)}</small><span>${esc(m.team1)}</span><em>${esc(m.score1)} – ${esc(m.score2)}</em><span>${esc(m.team2)}</span></div>`).join('')}` : ''}`;
            box.hidden = false;
        } catch (e) { /* keep what is shown */ }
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
            formFilled = false;
            await refreshSettings();
            await refreshCounts();
        } catch (err) {
            $('set-status').textContent = err.message;
        }
    });

    // Poll while the page is on screen.
    const every = (ms, fn) => setInterval(() => { if (document.visibilityState === 'visible') fn(); }, ms);
    refreshSettings().then(refreshCounts);
    refreshScores();
    every(30000, refreshSettings);
    every(10000, refreshCounts);
    every(15000, refreshScores);
})();
