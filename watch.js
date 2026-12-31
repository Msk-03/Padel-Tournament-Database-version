/* Watch: the live video (two camera views from Cloudflare Stream) beside the scores of the round being
   played. Only the chosen view is loaded, so each visitor uses (and you pay for) one video at a time.
   Also the stream settings dialog. */
window.WatchPage = (() => {
    const K = Kit, { esc } = K;
    const $ = id => document.getElementById(id);
    const root = $('watch-screen');
    const VIEWS = { court: ['Whole court', 'Fixed camera behind the glass'], player: ['Player', 'Worn by someone on court'] };
    const key = () => { try { return localStorage.getItem('padel_organiser_key') || ''; } catch (e) { return ''; } };
    const session = () => { try { return JSON.parse(localStorage.getItem('padel_session')).token; } catch (e) { return ''; } };
    const headers = () => ({ ...(key() ? { 'x-admin-key': key() } : {}), ...(session() ? { 'x-session': session() } : {}) });

    let settings = null, failed = false, open = false, shown = null;
    let selected = new URLSearchParams(location.search).get('v') === 'player' ? 'player' : 'court';
    const count = { court: null, player: null };   // viewers now; null = not known
    const live = { court: null, player: null };    // true / false; null = not known

    const base = v => `https://customer-${v.code}.cloudflarestream.com/${v.id}`;
    const available = () => (settings && settings.enabled ? Object.keys(VIEWS).filter(n => settings.views[n]) : []);
    async function getJson(url, options) {
        const res = await fetch(url, { cache: 'no-store', ...options });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error((data && data.error) || `Request failed (${res.status})`);
        return data;
    }

    /* ---------- the picture ---------- */
    // The video shows once the camera is on (or when Cloudflare can't say); until then, the court.
    function renderStage(force) {
        if (!open || !$('watch-stage')) return;
        const list = available();
        if (list.length && !list.includes(selected)) selected = list[0];
        const view = list.length && live[selected] !== false ? settings.views[selected] : null, want = view ? `${view.code}/${view.id}` : failed ? 'failed' : settings ? 'none' : 'loading';
        if (want !== shown || force) {
            shown = want;
            $('watch-stage').classList.toggle('on', !!view);
            $('watch-stage').innerHTML = view ? `<iframe src="${base(view)}/iframe?autoplay=true&muted=true" title="${VIEWS[selected][0]}" allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>` : Art.img('watch');
            const so = $('watch-note');
            so.hidden = !!view;
            so.innerHTML = want === 'failed' ? '<b>The stream can’t be reached right now</b><span>Trying again in a moment.</span>' : want === 'loading' ? '<b>Looking for the stream…</b>' : '<b>The stream hasn’t started yet</b><span>It plays here as soon as the organiser goes live.</span>';
        }
        const cams = list.length ? list : Object.keys(VIEWS);
        const html = cams.map(n => { const on = n === selected, l = live[n] === true ? `<i></i>Live${count[n] ? `, ${count[n]} watching` : ''}` : ''; return `<button type="button" class="k cam${on ? ' on' : ''}" data-view="${n}" aria-pressed="${on}"><b>${VIEWS[n][0]}</b><span${l ? ' class="cam-live"' : ''}>${l || VIEWS[n][1]}</span></button>`; }).join('');
        const box = $('watch-cams');
        if (box.dataset.now !== html) { const focus = box.contains(document.activeElement) && document.activeElement.dataset.view; box.innerHTML = html; box.dataset.now = html; if (focus) box.querySelector(`[data-view="${focus}"]`).focus(); }
    }

    /* ---------- the scores beside it ---------- */
    const current = () => { const t = HomePage.current(); return t && !K.planned(t) ? t : null; };
    const two = (a, b) => K.list([a, b].filter(Boolean).map(K.pair));
    function scores() {
        const t = current(), id = t && encodeURIComponent(t.id);
        if (t && (t.roundActiveMatches || []).length) {
            const typed = t.draft && t.draft.round === t.currentRound && t.draft.scores || {}, box = t.format === 'beat-the-box' ? 'Box' : 'Court';
            const line = (names, v) => `<div class="cl"><span>${esc(names)}</span><b>${v === undefined ? '–' : v}</b></div>`;
            return `<h2>Round ${t.currentRound} scores</h2><div class="col" style="margin-top:14px" aria-live="polite">${t.roundActiveMatches.map(m => { const d = typed[matchKey(m)] || []; return `<div class="cs"><b class="cc">${box} ${m.courtNum}</b>${line(two(m.p1, m.p2), d[0])}${line(two(m.p3, m.p4), d[1])}</div>`; }).join('')}</div><a class="btn sec" style="margin-top:28px" href="#/results/${id}"><span>Full standings</span></a>`;
        }
        const last = getSavedTournaments().filter(x => x.isFinished).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
        if (!last) return `<h2>No round is being played</h2><p class="hint" style="margin-top:8px">The scores show here during a tournament.</p>`;
        const order = rankStandings(K.people(last), last.format), at = Rating.places(order, last.format);
        return `<h2>Last results</h2><p class="hint" style="margin:6px 0 12px">${esc(K.title(last))}</p><div class="col">${order.slice(0, 5).map((p, i) => `<div class="sr"><b class="rk">${matchesPlayed(p) ? at[i] : '–'}</b>${K.av(p.name, 34, K.isTeam(last.format) ? 'team' : 'player')}<b class="grow">${esc(K.pair(p.name))}</b><span class="n">${matchesPlayed(p) ? K.average2(avgActual(p)) : '–'}</span></div>`).join('')}</div><a class="btn sec" style="margin-top:24px" href="#/results/${encodeURIComponent(last.id)}"><span>Full standings</span></a>`;
    }
    function render() {
        if (root.hidden) return;
        if (!$('watch-stage')) {
            root.innerHTML = `<h1 class="h1" style="margin:0">Watch</h1><div class="watch"><div><div class="stage-box"><div class="stage" id="watch-stage"></div><div class="so" id="watch-note"></div></div><h3 class="only-wide" style="margin-top:28px">Camera</h3><div class="cams" id="watch-cams" role="group" aria-label="Camera"></div></div><aside class="watch-side" id="watch-scores"></aside></div>`;
            shown = null;
        }
        renderStage();
        const html = scores(), side = $('watch-scores');
        if (side.dataset.now !== html) { side.innerHTML = html; side.dataset.now = html; }
    }

    async function refreshSettings() {
        try { settings = await getJson('api/stream', { headers: headers() }); failed = false; }
        catch (e) { if (!settings) failed = navigator.onLine && CloudSync.state.api !== 'none'; if (!settings && !failed) settings = { enabled: false, views: {} }; }
        renderStage();
    }
    // Viewer numbers and live state come straight from Cloudflare.
    async function refreshCounts() {
        await Promise.all(available().map(async n => {
            const view = settings.views[n], was = live[n];
            try { const d = await getJson(base(view) + '/views'); count[n] = Number.isFinite(d.liveViewers) ? d.liveViewers : null; }
            catch (e) { count[n] = null; }
            try { const d = await getJson(base(view) + '/lifecycle'); live[n] = typeof d.live === 'boolean' ? d.live : null; }
            catch (e) { live[n] = null; }
            // The camera has just started: load the player so it picks the stream up.
            if (n === selected && was === false && live[n] === true) renderStage(true);
        }));
        renderStage();
    }

    root.addEventListener('click', e => {
        const b = e.target.closest('button[data-view]');
        if (!b) return;
        selected = b.dataset.view;
        const u = new URL(location.href);
        u.searchParams.set('v', selected);
        history.replaceState(history.state, '', u);
        renderStage();
    });

    // Load and poll only while the page is showing; leaving it stops the video (and its cost).
    function toggle(show) {
        if (show === open) return;
        open = show;
        if (open) { render(); refreshSettings().then(refreshCounts); }
        else { shown = null; root.innerHTML = ''; }
    }
    const every = (ms, fn) => setInterval(() => { if (open && document.visibilityState === 'visible') fn(); }, ms);
    every(30000, refreshSettings);
    every(10000, refreshCounts);
    window.addEventListener('padel:data-changed', render);
    window.addEventListener('padel:engine', render);

    /* ---------- stream settings ---------- */
    async function settingsDialog() {
        const d = $('streamDialog');
        d.showModal();
        $('set-status').textContent = 'Loading…';
        $('set-save').disabled = true;   // so an empty form can't overwrite the saved links
        try {
            const s = await getJson('api/stream', { headers: headers() });
            $('set-enabled').checked = s.enabled;
            for (const n of Object.keys(VIEWS)) $('set-' + n).value = s.views[n] ? base(s.views[n]) + '/iframe' : '';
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
                method: 'PUT', headers: { ...headers(), 'content-type': 'application/json' },
                body: JSON.stringify({ enabled: $('set-enabled').checked, court: $('set-court').value, player: $('set-player').value })
            });
            $('set-status').textContent = '';
            $('streamDialog').close();
            K.toast('Stream settings saved.');
            if (open) { live.court = live.player = null; await refreshSettings(); await refreshCounts(); }
        } catch (err) {
            $('set-status').textContent = err.message;
        }
    });

    // The tournament whose scores show, so cloud.js can fetch them as they come in.
    const follow = () => { const t = open && current(); return t ? t.id : null; };
    return { toggle, render, settings: settingsDialog, follow };
})();
