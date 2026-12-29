/* Read-only standings page (view.html?t=<tournament id>). Reads the tournament from the online
   database and refreshes every 20 seconds while the page is open, so players can follow along. */
(() => {
    const $ = id => document.getElementById(id);
    const id = new URLSearchParams(location.search).get('t');
    const TEAM_FORMATS = ['team-mexicano', 'team-americano', 'beat-the-box'];
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const show = n => { const v = Math.round((Number(n) || 0) * 10000) / 10000; return Math.sign(v) * Math.round(Math.abs(v) + 1e-9) || 0; };
    const fmtName = f => String(f || '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const keyOf = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();
    const title = s => String(s || '').trim().replace(/(^|[\s&\-'(/])(\p{Ll})/gu, (m, a, b) => a + b.toLocaleUpperCase());
    let photos = {}, lastStamp = '', timer = null, current = null;
    // TV mode (&tv=1): courts and standings side by side, large, for a screen at the club.
    const tv = new URLSearchParams(location.search).get('tv') === '1';
    document.body.classList.toggle('tv', tv);
    const tvLink = $('tv-link');
    if (tvLink) {
        const u = new URL(location.href);
        if (tv) u.searchParams.delete('tv'); else u.searchParams.set('tv', '1');
        tvLink.href = u.href;
        tvLink.textContent = tv ? 'Exit TV mode' : 'TV mode';
        tvLink.hidden = !id;
    }
    let tab = new URLSearchParams(location.search).get('v') === 'history' ? 'history' : 'standings';
    let filterKey = keyOf(new URLSearchParams(location.search).get('p') || '');   // match history: one player's / team's matches
    const act = p => (typeof p.rawPoints === 'number' ? p.rawPoints : (p.points || 0));
    const lost = p => (typeof p.rawPointsLost === 'number' ? p.rawPointsLost : (p.pointsLost || 0));
    const played = p => p.roundsPlayed || ((p.wins || 0) + (p.ties || 0) + (p.losses || 0));
    const avg = p => (played(p) ? act(p) / played(p) : 0);
    const win = p => (played(p) ? (p.wins || 0) / played(p) : 0);

    function ranked(t) {
        // Same order as the app: average actual points per match → win % → actual difference.
        return [...(t.participants || [])].sort((a, b) => {
            if (t.format === 'beat-the-box' && a.currentBox && b.currentBox && a.currentBox !== b.currentBox) return a.currentBox - b.currentBox;
            const av = avg(b) - avg(a); if (Math.abs(av) > 1e-9) return av;
            const wr = win(b) - win(a); if (Math.abs(wr) > 1e-9) return wr;
            if ((b.titles || 0) !== (a.titles || 0)) return (b.titles || 0) - (a.titles || 0);
            const df = (act(b) - lost(b)) - (act(a) - lost(a)); if (Math.abs(df) > 1e-9) return df;
            return (b.points || 0) - (a.points || 0);
        });
    }
    function initials(name) {
        const parts = String(name).replace(/&/g, ' ').trim().split(/\s+/).filter(Boolean);
        return ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0] || '')[1] || '')).toUpperCase();
    }
    function hue(key) { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
    function avatar(name, kind) {
        const k = keyOf(name), ph = photos[kind + ':' + k];
        return ph ? `<span class="pl-avatar has-photo view-av"><img src="${ph}" alt=""></span>`
                  : `<span class="pl-avatar view-av" style="--h:${hue(k)}">${esc(initials(name))}</span>`;
    }

    // Names on one side of a logged match ("A & B" for pairs; the team name in team formats).
    const sideNames = (txt, team) => (team ? [String(txt)] : String(txt).split(' & '));

    function historyHtml(t, team) {
        const log = [...(t.matchHistory || [])].sort((a, b) => b.round - a.round);
        if (!log.length) return '';
        const people = [...(t.participants || [])].map(p => p.name).sort((a, b) => title(a).localeCompare(title(b)));
        const who = filterKey ? people.find(n => keyOf(n) === filterKey) : null;
        const mine = side => !!who && sideNames(side, team).some(n => keyOf(n) === filterKey);
        let summary = '';
        if (who) {
            const p = (t.participants || []).find(x => keyOf(x.name) === filterKey) || {};
            const d = show(act(p)) - show(lost(p));
            summary = `<div class="vh-sum">
                ${avatar(who, team ? 'team' : 'player')}<b>${esc(title(who))}</b>
                <span><small>Played</small>${played(p)}</span><span><small>W-T-L</small>${p.wins || 0}-${p.ties || 0}-${p.losses || 0}</span>
                <span><small>Total pts</small>${show(act(p))}</span><span><small>Avg</small>${Rating.average(avg(p))}</span>
                <span><small>Diff</small>${d > 0 ? '+' : ''}${d}</span></div>`;
        }
        const rounds = log.map(r => {
            let matches = [...(r.matches || [])].sort((a, b) => (a.playedOn || a.court) - (b.playedOn || b.court));
            if (who) matches = matches.filter(m => mine(m.team1) || mine(m.team2));
            if (!matches.length) return '';
            const inProgress = r.flow && !r.complete && !t.isFinished;
            return `<div class="vh-round"><div class="vh-title">Round ${r.round}${inProgress ? ' · in progress' : ''}</div>
                ${matches.map(m => {
                    let tag = '';
                    if (who) {
                        const onLeft = mine(m.team1), a = onLeft ? m.score1 : m.score2, b = onLeft ? m.score2 : m.score1;
                        tag = a > b ? '<i class="vh-res win">W</i>' : a < b ? '<i class="vh-res loss">L</i>' : '<i class="vh-res tie">T</i>';
                    }
                    const hl = side => (mine(side) ? ' class="vh-me"' : '');
                    return `<div class="view-court vh-line"><span class="court-id"><small>COURT</small><b>${String(m.playedOn || m.court).padStart(2, '0')}</b></span>
                        <span class="view-teams"><span${hl(m.team1)}>${esc(title(m.team1))}</span><em class="view-score">${m.score1} – ${m.score2}</em><span${hl(m.team2)}>${esc(title(m.team2))}</span></span>${tag}</div>`;
                }).join('')}</div>`;
        }).join('');
        return `<div class="vh-head">
            <label class="vh-filter"><span>Show</span><select id="vh-filter" aria-label="Show the matches of">
                <option value="">All ${team ? 'teams' : 'players'}</option>
                ${people.map(n => `<option value="${esc(keyOf(n))}"${keyOf(n) === filterKey ? ' selected' : ''}>${esc(title(n))}</option>`).join('')}
            </select></label></div>
            ${summary}
            <div class="view-courts vh-list">${rounds || '<p class="helper-text">No matches yet.</p>'}</div>`;
    }
    function syncUrl() {
        const u = new URL(location.href);
        if (filterKey) u.searchParams.set('p', filterKey); else u.searchParams.delete('p');
        if (tab === 'history') u.searchParams.set('v', 'history'); else u.searchParams.delete('v');
        history.replaceState(null, '', u);
    }
    function setFilter(k) {
        filterKey = k || '';
        syncUrl();
        if (current) render(current);
    }
    function setTab(v) {
        tab = v;
        syncUrl();
        if (current) render(current);
    }

    function render(t) {
        current = t;
        const kind = TEAM_FORMATS.includes(t.format) ? 'team' : 'player';
        const list = ranked(t);
        const at = Rating.places(list, t.format);
        const champions = list.filter((p, i) => at[i] === 1);
        const top = list.map((p, i) => ({ p, n: at[i] })).filter(e => e.n <= 3);
        const steps = top.length === 3 ? [top[1], top[0], top[2]] : top;
        const onCourt = !t.isFinished && (t.roundActiveMatches || []).length ? t.roundActiveMatches : [];
        const resting = !t.isFinished ? (t.sittingOutThisRound || []) : [];
        const team = TEAM_FORMATS.includes(t.format);
        const side = (a, b) => team ? esc(title(a)) : `${esc(title(a))} &amp; ${esc(title(b))}`;
        document.title = `${t.name} · standings`;
        const runs = Rating.streaks(t.matchHistory, list.map(p => p.name), team);
        $('view-root').innerHTML = `
        <section class="detail-card">
          <div class="spotlight view-hero">
            <div class="spot-text">
              <span class="chip chip-lime">${t.isFinished ? '🏆 COMPLETED' : `● LIVE · ROUND ${t.currentRound || 1}`}</span>
              <h1 class="view-title">${esc(t.name)}</h1>
              <p class="spot-meta"><svg><use href="#i-calendar"/></svg><span>${esc(t.date || '')}</span><span class="spot-sep">·</span><span class="fmt-chip">${esc(fmtName(t.format).toUpperCase())}</span></p>
            </div>
            ${t.isFinished ? champions.map(c => `<div class="view-champ">${avatar(c.name, kind)}<div><small>${champions.length > 1 ? 'Shared champion' : 'Champion'}</small><b>${esc(title(c.name))}</b></div></div>`).join('') : ''}
          </div>
          ${t.isFinished && steps.length ? `<div class="view-podium">${steps.map(({ p, n }) =>
              `<div class="pod pod-${n}"><span class="pod-name">${esc(title(p.name))}</span><span class="pod-avg">${Rating.average(avg(p))} avg</span><b>${n}</b></div>`).join('')}</div>` : ''}
          <div class="match-center">
            <div class="mc-head"><h2 class="panel-title">Match center</h2>${t.isFinished ? '' : `<span class="chip chip-green">● Round ${t.currentRound || 1}</span>`}</div>
            <div class="tabs view-tabs">
              <button class="tab-btn${tab === 'standings' ? ' active' : ''}" data-tab="standings">Standings</button>
              <button class="tab-btn${tab === 'history' ? ' active' : ''}" data-tab="history">Match history</button>
            </div>
            <div class="view-pane view-standings"${tv || tab === 'standings' ? '' : ' hidden'}>
            <div class="table-responsive"><table class="leaderboard-table view-table">
              <thead><tr><th>#</th><th>${team ? 'Team' : 'Player'}</th><th>Avg</th><th title="All points scored in the matches played">Total pts</th><th>Win %</th><th>Diff</th><th class="vt-wide">W-T-L</th><th class="vt-wide">Played</th></tr></thead>
              <tbody>${list.map((p, i) => {
                  const diff = show(act(p)) - show(lost(p));
                  return `<tr class="${at[i] === 1 ? 'view-lead' : ''}"><td><strong>${at[i] === 1 ? '👑' : at[i]}</strong></td>
                    <td><button class="view-name vh-pick" data-k="${esc(keyOf(p.name))}" title="Show their matches">${avatar(p.name, kind)}<strong>${esc(title(p.name))}</strong></button>${Rating.badges(p.rating, runs.get(p.name))}</td>
                    <td><strong>${Rating.average(avg(p))}</strong></td><td>${show(act(p))}</td><td>${Math.round(win(p) * 100)}%</td><td style="color:${diff >= 0 ? 'var(--c-pos)' : 'var(--c-loss)'}">${diff > 0 ? '+' : ''}${diff}</td>
                    <td class="vt-wide">${p.wins || 0}-${p.ties || 0}-${p.losses || 0}</td><td class="vt-wide">${p.roundsPlayed || 0}</td></tr>`;
              }).join('')}</tbody>
            </table></div>
            </div>
            <div class="view-pane view-matches"${tv || tab === 'history' ? '' : ' hidden'}>
            ${onCourt.length ? `<h3 class="vh-title vh-now">On court now</h3>
              <div class="view-courts">${onCourt.map(m => `<div class="view-court"><span class="court-id"><small>COURT</small><b>${String(m.courtNum).padStart(2, '0')}</b></span>
                <span class="view-teams"><span>${side(m.p1, m.p2)}</span><em>vs</em><span>${side(m.p3, m.p4)}</span></span></div>`).join('')}</div>
              ${resting.length ? `<p class="helper-text">Resting: ${resting.map(r => esc(title(r.name))).join(', ')}</p>` : ''}` : ''}
            ${historyHtml(t, team)}
            </div>
          </div>
        </section>`;
        document.querySelectorAll('.view-tabs .tab-btn').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
        const sel = $('vh-filter');
        if (sel) sel.addEventListener('change', () => setFilter(sel.value));
        document.querySelectorAll('.vh-pick').forEach(b => b.addEventListener('click', () => {
            filterKey = b.dataset.k;
            setTab('history');
            const h = document.querySelector('.view-tabs');
            if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }));
    }

    async function load() {
        if (!id) { $('view-root').innerHTML = '<p class="pl-empty">This link is missing the tournament. Ask the organiser for a new one.</p>'; return; }
        try {
            const res = await fetch('api/tournaments?ids=' + encodeURIComponent(id), { cache: 'no-store' });
            if (!res.ok) throw new Error(res.status);
            const data = await res.json();
            const t = cleanRecord((data.tournaments || [])[0]);
            if (!t) { $('view-root').innerHTML = '<p class="pl-empty">This tournament isn’t in the online database (yet). If it has just started, try again in a minute.</p>'; schedule(30000); return; }
            if (t.updatedAt !== lastStamp) { lastStamp = t.updatedAt; render(t); }
            $('view-foot').textContent = (t.isFinished ? 'Final standings.' : 'Updates automatically every 20 seconds.') + ` Last change ${new Date(t.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`;
            if (!t.isFinished) schedule(tv ? 10000 : 20000);
        } catch (e) {
            $('view-foot').textContent = 'Can’t reach the standings right now. Retrying…';
            schedule(30000);
        }
    }
    function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => { if (document.visibilityState === 'visible') load(); else schedule(ms); }, ms); }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });

    fetch('api/photos', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => {
        (d && d.photos || []).forEach(p => { if (p.data) photos[p.kind + ':' + p.key] = p.data; });
        if (lastStamp) { lastStamp = ''; load(); }
    }).catch(() => {});
    load();
    fetch('api/stream', { cache: 'no-store' }).then(r => r.ok ? r.json() : null)
        .then(s => { const link = $('watch-link'); if (link && s && s.enabled) link.hidden = false; }).catch(() => {});
})();
