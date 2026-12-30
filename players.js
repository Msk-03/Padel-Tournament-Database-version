/* Players: everyone's career, from all saved tournaments on this device (cloud.js keeps them in step
   with the online database, so it also works offline). The ranking, the photo editor, the "edit" dialog
   and merging two names. One player's page is profile.js. */
window.Players = (() => {
    const K = Kit, { icon, esc } = K;
    const $ = id => document.getElementById(id);
    const root = $('players-screen');
    const TEAM_FORMATS = ['team-mexicano', 'team-americano', 'beat-the-box'];
    const ui = { span: 'latest', from: '', to: '', preset: 'latest', kind: 'player', group: 'main', includeUnfinished: false, query: '', sort: 'rank', dir: 1 };
    // Who is ranked, and which matches count (the same rules as the Analysis page, see analysis.js):
    //   latest      – the main view: from 30 matches, and only the latest 30 count
    //   all         – all time: from 30 matches, every match counts
    //   one month   – from 2 tournaments in that month
    //   other dates – from 30 matches in that period
    // "All players" also lists the others, without a rank or figures (except for other dates).
    // Titles, podiums and best finish are career totals, or those of the period when dates are chosen.
    const minMatches = () => (typeof window.PLAYER_MIN_MATCHES === 'number' ? window.PLAYER_MIN_MATCHES : Analysis.MIN_MATCHES);
    const lastDay = d => { const [y, m] = d.split('-').map(Number), e = new Date(y, m, 0); return `${d.slice(0, 7)}-${String(e.getDate()).padStart(2, '0')}`; };
    const scope = () => (!ui.from && !ui.to ? ui.span : /-01$/.test(ui.from) && ui.to === lastDay(ui.from) ? 'month' : 'range');
    const need = n => (scope() === 'month' ? `${Analysis.MIN_TOURNAMENTS}+ tournaments` : `${n}+ matches`);

    // Exact points for sums and ranking; whole numbers (nearest) on screen, exact value on hover.
    const exact = n => Math.round((Number(n) || 0) * 10000) / 10000;
    const show = K.whole;
    const keyOf = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();

    // Same ordering as the in-app leaderboard.
    function ranked(t) {
        // Same order as the tournament's own table (avg actual points → win % → actual diff).
        return rankStandings(t.participants || t.players || [], t.format);
    }

    function compute() {
        const people = new Map();
        const kindsSeen = new Set();
        const span = scope();
        for (const t of getSavedTournaments()) {
            const kind = TEAM_FORMATS.includes(t.format) ? 'team' : 'player';
            kindsSeen.add(kind);
            if (kind !== ui.kind || (!t.isFinished && !ui.includeUnfinished)) continue;
            if ((ui.from && (t.date || '') < ui.from) || (ui.to && (t.date || '9999') > ui.to)) continue;
            const order = ranked(t), seen = new Set();
            const read = Analysis.readMatches(t).matches;
            // 1.0x points: match points with no multipliers and no rest points. Older saves without
            // rawPoints: total points minus rest awards from the match history.
            const restPts = name => (t.matchHistory || []).reduce((n, r) =>
                n + (r.byesApplied || []).filter(b => b.name === name).reduce((m, b) => m + (b.pts || 0), 0), 0);
            const rawOf = p => (typeof p.rawPoints === 'number' ? p.rawPoints : Math.max(0, (p.points || 0) - restPts(p.name)));
            // Actual points conceded in matches (1.0x, no rests). Older saves: every match adds up to the
            // match points, so lost = matches × match points − actual points won. Recorded tables keep what was typed.
            const rawLostOf = p => typeof p.rawPointsLost === 'number' ? p.rawPointsLost
                : t.recorded ? (p.pointsLost || 0)
                : Math.max(0, (p.roundsPlayed || 0) * (t.maxPoints || 16) - rawOf(p));
            order.forEach((p, i) => {
                const key = keyOf(p.name || '');
                if (!key || seen.has(key)) return;
                seen.add(key);
                let rec = people.get(key);
                if (!rec) people.set(key, rec = { key, kind, name: titleCaseName(p.name), lastDate: '', events: [] });
                if ((t.date || '') >= rec.lastDate) { rec.lastDate = t.date || ''; rec.name = titleCaseName(p.name); }
                rec.events.push({
                    id: t.id, tName: t.name, date: t.date || '', format: t.format, finished: !!t.isFinished,
                    rank: i + 1, field: order.length, won: rawOf(p), lost: rawLostOf(p), list: Analysis.matchesFor(read, p.name, kind === 'team'),
                    played: matchesPlayed(p), wins: p.wins || 0, ties: p.ties || 0, losses: p.losses || 0
                });
            });
        }
        const ratings = Rating.compute(getSavedTournaments()); // current rating, whatever period is shown
        const rows = [...people.values()].map(r => {
            r.events.sort(Analysis.newestFirst);
            const allPlayed = r.events.reduce((n, e) => n + e.played, 0), entered = r.events.filter(e => e.played).length;
            const enough = span === 'month' ? entered >= Analysis.MIN_TOURNAMENTS : allPlayed >= minMatches();
            // Latest matches: an older tournament can count for its last matches only.
            const events = span === 'latest' && enough ? Analysis.takeLatest(r.events) : r.events;
            const sum = f => exact(events.reduce((n, e) => n + e[f], 0));
            const wins = sum('wins'), ties = sum('ties'), losses = sum('losses'), decided = wins + ties + losses;
            const fin = r.events.filter(e => e.finished);   // titles and finishes: every tournament of the period, or the whole career
            return {
                ...r, events, enough, finals: fin.length,
                ranked: enough || span === 'range',
                tournaments: r.events.length,   // tournaments and matches played in all; `counted` is what the figures use
                played: allPlayed, counted: sum('played'), entered,
                rating: r.kind === 'player' && ratings.has(r.key) ? ratings.get(r.key).rating : null,
                streak: Math.max(0, ...events.map(e => Analysis.streaks(e.list.map(m => m.result)).longest)),
                titles: fin.filter(e => e.rank === 1 && e.played).length,
                podiums: fin.filter(e => e.rank <= 3 && e.played).length,
                wins, ties, losses,
                winPct: decided ? (100 * wins) / decided : 0,
                avg: sum('played') ? exact(sum('won') / sum('played')) : 0,
                // Actual match points (no rest points, no multipliers).
                points: sum('won'), lost: sum('lost'), diff: show(sum('won')) - show(sum('lost')),
                best: fin.some(e => e.played) ? Math.min(...fin.filter(e => e.played).map(e => e.rank)) : null
            };
        });
        return { rows, kindsSeen };
    }

    // Sort by a column. 'rank' is the official order.
    // Official order, 1st to last: best average points, then win %, then titles, then points difference.
    function officialOrder(a, b) {
        return (b.avg - a.avg) || (b.winPct - a.winPct) ||
               (b.titles - a.titles) ||
               (b.diff - a.diff) ||
               a.name.localeCompare(b.name);
    }


    /* ---------- the page ---------- */
    const COLUMNS = [['rank', 'p-avg', 'Points a match'], ['winPct', 'p-win', 'Won'], ['titles', 'p-tit', 'Titles'], ['played', 'p-num', 'Matches']];
    function sorted(rows) {
        const d = ui.dir, k = ui.sort;
        return rows.sort((a, b) => (b.ranked - a.ranked) || (!a.ranked ? b.played - a.played || a.name.localeCompare(b.name) : k === 'rank' ? d * (a.rank - b.rank) : d * (a[k] - b[k]) || a.rank - b.rank));
    }
    const link = r => `#/${r.kind === 'team' ? 'pairs' : 'players'}/${encodeURIComponent(r.key)}`;
    const profileOf = r => (CloudSync.getProfile ? CloudSync.getProfile(r.kind, r.key) : null);
    const fewText = r => (scope() === 'month' ? `${K.plural(r.entered, 'tournament')} this month, ranked from ${Analysis.MIN_TOURNAMENTS}` : `${K.plural(r.played, 'match', 'matches')}, ranked from ${minMatches()}`);

    function podium(rows) {
        const top = rows.filter(r => r.ranked).sort((a, b) => a.rank - b.rank).slice(0, 3);
        if (!top.length) return '';
        const art = `podium:${top.map(r => r.rank).join(',')}`, { heads } = Art.get(art);
        return `<div class="pod3">${Art.img(art)}${top.map((r, i) => `<a class="pn xl" href="${link(r)}" style="left:${(heads[i][0] / 6.9).toFixed(2)}%;top:${(heads[i][1] / 4.6).toFixed(2)}%"><b>${esc(K.pair(r.name))}</b><span>${K.average2(r.avg)}</span></a>`).join('')}</div>`;
    }
    function row(r) {
        const prof = profileOf(r), few = !r.ranked;
        return `<a class="k row p" href="${link(r)}"><b class="rk">${r.ranked ? r.rank : '–'}</b>${K.av(r.name, 40, r.kind)}<span class="p-name">${esc(K.pair(r.name))}${prof && prof.nickname ? ` <span class="few only-wide" style="display:inline;font-weight:400">“${esc(prof.nickname)}”</span>` : ''}<small class="only-phone" style="font-size:15px">${few ? fewText(r) : `${r.winPct.toFixed(0)}% won`}</small></span>
            ${few ? `<span class="few only-wide" style="display:block">${fewText(r)}${r.titles ? `, ${K.plural(r.titles, 'title')}` : ''}</span>` : `<span class="p-avg" style="color:var(--ink)">${K.average2(r.avg)}</span><span class="p-win">${r.winPct.toFixed(0)}%</span><span class="p-tit">${r.titles}</span><span class="p-num">${r.played}</span><span class="val"><b>${K.average2(r.avg)}</b></span>`}</a>`;
    }
    function note(min) {
        const span = scope(), unit = ui.kind === 'team' ? 'pairs' : 'players';
        const which = span === 'latest' ? ` Each ${ui.kind === 'team' ? 'pair' : 'player'}’s latest ${Analysis.MAX_MATCHES} matches count; titles and matches are career totals.` : span === 'all' ? ' Every match counts.' : span === 'month' ? ' Only that month counts.' : ` Tournaments ${periodText()} count.`;
        return `Ranked by average points a match. Only ${unit} with ${span === 'month' ? `${Analysis.MIN_TOURNAMENTS} or more tournaments that month` : `${min} or more matches`} are ranked, so one good night doesn’t win it.${which}`;
    }
    function periodText() {
        return ui.from && ui.to ? `from ${K.day(ui.from)} to ${K.day(ui.to)}` : ui.from ? `from ${K.day(ui.from)}` : ui.to ? `up to ${K.day(ui.to)}` : 'on any date';
    }

    function render() {
        if (root.hidden) return;
        let { rows, kindsSeen } = compute();
        if (kindsSeen.size === 1 && !kindsSeen.has(ui.kind)) { ui.kind = [...kindsSeen][0]; rows = compute().rows; }
        const min = minMatches(), all = rows;
        rows = ui.group === 'main' ? rows.filter(r => r.enough) : rows;
        rows.filter(r => r.ranked).sort(officialOrder).forEach((r, i) => { r.rank = i + 1; });
        const q = keyOf(ui.query), hit = r => !q || r.key.includes(q) || keyOf((profileOf(r) || {}).nickname || '').includes(q);
        const pod = podium(rows), found = sorted(rows.filter(hit));
        const list = pod && !q && ui.sort === 'rank' && ui.dir > 0 ? found.filter(r => !r.ranked || r.rank > 3) : found;
        const typing = document.activeElement && document.activeElement.id === 'pl-search' ? document.activeElement.selectionStart : null;
        const seg = (label, items) => `<div class="seg" role="group" aria-label="${label}">${items.map(([k, v, t]) => `<button type="button" aria-pressed="${ui[k] === v}" data-set="${k}" data-value="${v}">${t}</button>`).join('')}</div>`;
        const loading = CloudSync.state.api === 'checking' && !all.length;
        const empty = loading ? 'Loading players…' : !all.length ? (scope() === 'latest' || scope() === 'all' ? '<b>No players yet</b>They appear here after the first finished tournament.' : `<b>Nobody played ${periodText()}</b>Choose a longer period.`)
            : q ? '<b>No one by that name</b>Check the spelling, or look under Everyone.' : `<b>Nobody has ${need(min)} yet</b>Look under Everyone to see who is close.`;
        K.draw(root, `<div class="pl-head"><div class="pl-title"><h1 class="h1">Players</h1><div class="sel k s only-phone">${periodSelect('pl-range-m')}</div></div>
                <div class="pl-tools">${kindsSeen.size > 1 ? seg('Who', [['kind', 'player', 'Players'], ['kind', 'team', 'Pairs']]) : ''}
                    <label class="field s">${icon('search', 20)}<span class="sr-only">Find a player</span><input type="search" id="pl-search" placeholder="Find a player" value="${esc(ui.query)}" autocomplete="off"></label>
                    <div class="sel k only-wide">${periodSelect('pl-range')}</div>
                    ${seg('Which players', [['group', 'main', need(min)], ['group', 'all', 'Everyone']])}</div></div>
            ${ui.preset === 'custom' ? `<div class="dates"><label class="hrow g8">From <input class="in" type="date" id="pl-from" value="${ui.from}" style="width:auto"></label><label class="hrow g8">To <input class="in" type="date" id="pl-to" value="${ui.to}" style="width:auto"></label><label class="check"><input type="checkbox" id="pl-unfinished"${ui.includeUnfinished ? ' checked' : ''}> Include tournaments still in progress</label></div>` : ''}
            ${rows.length ? `<div class="pl"><div class="pl-pod">${pod}<p class="hint pl-note">${note(min)}</p></div>
                <div class="pl-list">${list.length ? `<div class="lh"><span class="p-name">${ui.kind === 'team' ? 'Pair' : 'Player'}</span>${COLUMNS.map(([k, c, t]) => `<button type="button" class="${c}${ui.sort === k ? ' on' : ''}" data-sort="${k}" aria-label="Sort by ${t.toLowerCase()}">${t}${ui.sort === k && !(k === 'rank' && ui.dir > 0) ? (ui.dir > 0 ? ' ↑' : ' ↓') : ''}</button>`).join('')}</div>
                    <div class="col g14 list">${list.map(row).join('')}</div>` : q ? `<div class="empty">${empty}</div>` : ''}</div></div>`
                : `<div class="empty" style="margin-top:28px">${empty}</div>`}`);
        if (typing !== null) { const i = $('pl-search'); i.focus(); i.setSelectionRange(typing, typing); }
    }
    const PERIODS = [['latest', `Latest ${Analysis.MAX_MATCHES} matches`], ['all', 'All time'], ['this-month', 'This month'], ['last-month', 'Last month'], ['3m', 'Last 3 months'], ['6m', 'Last 6 months'], ['this-year', 'This year'], ['custom', 'Choose dates']];
    const periodSelect = id => `<select id="${id}" aria-label="Period">${PERIODS.map(([v, t]) => `<option value="${v}"${v === ui.preset ? ' selected' : ''}>${t}</option>`).join('')}</select>${icon('chevron-down', 20)}`;

    /* ---------- period filter ---------- */
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const nice = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
    function presetRange(v) {
        const now = new Date(), y = now.getFullYear(), m = now.getMonth();
        switch (v) {
            case 'this-month': return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
            case 'last-month': return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
            case '3m': return [iso(new Date(y, m - 2, 1)), iso(now)];
            case '6m': return [iso(new Date(y, m - 5, 1)), iso(now)];
            case 'this-year': return [iso(new Date(y, 0, 1)), iso(new Date(y, 11, 31))];
            default: return ['', ''];   // latest, all
        }
    }

    /* ---------- editing a player: photo, nickname, side, account ---------- */
    const SIDES = [['', 'Not set'], ['left', 'Left'], ['right', 'Right'], ['both', 'Both']];
    function edit(kind, name) {
        const d = $('playerDialog'), key = keyOf(name), prof = CloudSync.getProfile(kind, key) || { nickname: '', side: '' }, photo = CloudSync.getPhoto(kind, key);
        const mayN = CloudSync.mayChangeProfile(kind, key, 'nickname'), mayS = CloudSync.mayChangeProfile(kind, key, 'side');
        d.innerHTML = `<h2 class="tt" id="playerDialogTitle">${esc(K.pair(name))}</h2><button type="button" class="round dlg-x" data-close aria-label="Close">${icon('x')}</button>
            <div class="hrow g16 wrap" style="margin-top:22px">${K.av(name, 96, kind)}<div class="col g12"><button type="button" class="btn sec sm" data-photo="set">${icon('camera', 20)}${photo ? 'Change photo' : 'Add a photo'}</button>${photo ? '<button type="button" class="link" data-photo="remove">Remove photo</button>' : ''}</div></div>
            <form id="playerForm"><div class="fg"><label class="lb" for="pd-nick">Nickname</label><input class="in" id="pd-nick" maxlength="40" value="${esc(prof.nickname)}" placeholder="For example The Wall" autocomplete="off"${mayN ? '' : ' disabled'}></div>
            ${kind === 'player' ? `<div class="fg"><span class="lb" id="pd-side">Plays on the</span><div class="seg" role="radiogroup" aria-labelledby="pd-side">${SIDES.map(([v, t]) => `<button type="button" role="radio" aria-checked="${prof.side === v}" aria-pressed="${prof.side === v}" data-side="${v}"${mayS ? '' : ' disabled'}>${t}</button>`).join('')}</div></div>` : ''}
            ${mayN && mayS ? '' : '<p class="hint">Only the master can change what is already saved.</p>'}
            <div class="dlg-foot"><button type="submit" class="btn pri">Save</button></div></form>
            ${kind === 'player' ? `<div data-account-slot="${esc(name)}"></div>` : ''}`;
        d.dataset.kind = kind; d.dataset.name = name; d.dataset.side = prof.side;
        if (!d.open) d.showModal();
        if (kind === 'player' && window.Account) Account.fill();
    }
    function initEdit() {
        const d = $('playerDialog');
        d.addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.photo) return photoAction(d.dataset.kind, d.dataset.name, b.dataset.photo === 'remove');
            if (b.dataset.side !== undefined) { d.dataset.side = b.dataset.side; d.querySelectorAll('[data-side]').forEach(x => { const on = x === b; x.setAttribute('aria-pressed', on); x.setAttribute('aria-checked', on); }); }
        });
        d.addEventListener('submit', e => {
            if (e.target.id !== 'playerForm') return;
            e.preventDefault();
            CloudSync.setProfile(d.dataset.kind, keyOf(d.dataset.name), { nickname: $('pd-nick').value, side: d.dataset.side });
            d.close();
            K.toast('Saved.');
            window.dispatchEvent(new Event('padel:data-changed'));
        });
        // A new photo shows at once; what is being typed stays.
        window.addEventListener('padel:data-changed', () => {
            if (!d.open) return;
            const photo = CloudSync.getPhoto(d.dataset.kind, keyOf(d.dataset.name)), has = !!d.querySelector('[data-photo=remove]');
            const img = d.querySelector('.av img');
            if (!!photo === has && (!img || img.getAttribute('src') === photo)) return;
            const typed = $('pd-nick').value, side = d.dataset.side;
            edit(d.dataset.kind, d.dataset.name);
            $('pd-nick').value = typed;
            const b = [...d.querySelectorAll('[data-side]')].find(x => x.dataset.side === side); if (b) b.click();
        });
    }

    /* ---------- photo editor: position, zoom, rotate, brightness before saving ---------- */
    const OUT_W = 360, OUT_H = 450;           // saved size (4:5)
    const ed = { img: null, cutout: false, rot: 0, zoom: 1, x: 0, y: 0, bright: 100, base: 1 };

    // Does the picture have a transparent background (a cut-out)?
    function hasTransparency(img, type) {
        if (!/png|webp|gif/i.test(type || '')) return false;
        const sc = Math.min(1, 300 / Math.max(img.naturalWidth, img.naturalHeight));
        const t = document.createElement('canvas');
        t.width = Math.max(1, Math.round(img.naturalWidth * sc)); t.height = Math.max(1, Math.round(img.naturalHeight * sc));
        const tx = t.getContext('2d', { willReadFrequently: true });
        tx.drawImage(img, 0, 0, t.width, t.height);
        const px = tx.getImageData(0, 0, t.width, t.height).data;
        let clear = 0;
        for (let i = 3; i < px.length; i += 4) if (px[i] < 20) clear++;
        return clear > (px.length / 4) * 0.05;
    }
    const rotated = () => ed.rot % 180 !== 0;
    const srcW = () => (rotated() ? ed.img.naturalHeight : ed.img.naturalWidth);
    const srcH = () => (rotated() ? ed.img.naturalWidth : ed.img.naturalHeight);
    // Zoom 1 = the picture just fills the frame (photo) or just fits inside it (cut-out).
    function baseScale() {
        return ed.cutout ? Math.min(OUT_W / srcW(), OUT_H / srcH()) : Math.max(OUT_W / srcW(), OUT_H / srcH());
    }
    // Keep a photo covering the whole frame (no empty edges); cut-outs may move freely.
    function clampOffsets() {
        const sc = ed.base * ed.zoom, w = srcW() * sc, h = srcH() * sc;
        if (!ed.cutout) {
            const mx = Math.max(0, (w - OUT_W) / 2), my = Math.max(0, (h - OUT_H) / 2);
            ed.x = Math.max(-mx, Math.min(mx, ed.x)); ed.y = Math.max(-my, Math.min(my, ed.y));
        } else {
            ed.x = Math.max(-OUT_W / 2, Math.min(OUT_W / 2, ed.x)); ed.y = Math.max(-OUT_H / 2, Math.min(OUT_H / 2, ed.y));
        }
    }
    function drawEdit(ctx, w, h) {
        const k = w / OUT_W, sc = ed.base * ed.zoom * k;
        ctx.clearRect(0, 0, w, h);
        ctx.save();
        ctx.filter = ed.bright !== 100 ? `brightness(${ed.bright}%)` : 'none';
        ctx.translate(w / 2 + ed.x * k, h / 2 + ed.y * k);
        ctx.rotate(ed.rot * Math.PI / 180);
        ctx.drawImage(ed.img, -ed.img.naturalWidth * sc / 2, -ed.img.naturalHeight * sc / 2, ed.img.naturalWidth * sc, ed.img.naturalHeight * sc);
        ctx.restore();
    }
    function paintPreview() {
        const cv = $('photo-canvas'), dpr = window.devicePixelRatio || 1;
        const w = cv.clientWidth || 240, h = Math.round(w * OUT_H / OUT_W);
        if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
        drawEdit(cv.getContext('2d'), cv.width, cv.height);
    }
    function resetEdit(keepRot) {
        if (!keepRot) ed.rot = 0;
        ed.zoom = 1; ed.x = 0; ed.y = ed.cutout ? 0 : 0; ed.bright = 100;
        ed.base = baseScale();
        // ordinary photos start a little towards the top, where faces usually are
        if (!ed.cutout) { const sc = ed.base, h = srcH() * sc; ed.y = Math.max(0, (h - OUT_H) / 2) * 0.4; clampOffsets(); }
        $('photo-zoom').value = 100; $('photo-bright').value = 100;
        paintPreview();
    }
    // Final image: 360×450 JPEG for photos; for cut-outs, a transparent WebP/PNG trimmed to the person.
    function exportEdit() {
        const c = document.createElement('canvas');
        c.width = OUT_W; c.height = OUT_H;
        const cx = c.getContext('2d', { willReadFrequently: true });
        if (!ed.cutout) {
            cx.fillStyle = '#fff'; cx.fillRect(0, 0, OUT_W, OUT_H);
            drawEdit(cx, OUT_W, OUT_H);
            // drawEdit clears the canvas, so paint the white backing underneath afterwards
            cx.globalCompositeOperation = 'destination-over'; cx.fillStyle = '#fff'; cx.fillRect(0, 0, OUT_W, OUT_H);
            return c.toDataURL('image/jpeg', 0.85);
        }
        drawEdit(cx, OUT_W, OUT_H);
        const px = cx.getImageData(0, 0, OUT_W, OUT_H).data;
        let minX = OUT_W, minY = OUT_H, maxX = -1, maxY = -1;
        for (let y = 0; y < OUT_H; y++) for (let x = 0; x < OUT_W; x++) {
            if (px[(y * OUT_W + x) * 4 + 3] < 20) continue;
            if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
        if (maxX < 0) return null;
        // keep the bottom of the frame (feet / chest on the card edge) and trim the sides and top
        const t = document.createElement('canvas');
        t.width = maxX - minX + 1; t.height = OUT_H - minY;
        t.getContext('2d').drawImage(c, minX, minY, t.width, t.height, 0, 0, t.width, t.height);
        let out = t.toDataURL('image/webp', 0.88);
        if (!/^data:image\/webp/.test(out)) out = t.toDataURL('image/png');
        return out;
    }
    async function openPhotoEditor(file) {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.src = url;
        try { await img.decode(); } catch (e) { URL.revokeObjectURL(url); throw e; }
        ed.img = img; ed.url = url; ed.original = null;
        ed.cutout = hasTransparency(img, file.type);
        $('photo-removebg').hidden = ed.cutout; $('photo-undo-bg').hidden = true;
        if (!ed.cutout && window.BgRemove) BgRemove.warmUp();
        $('photo-frame').classList.toggle('is-cutout-frame', ed.cutout);
        $('photo-kind').textContent = ed.cutout
            ? 'Cut-out picture (no background): it will stand on the bottom edge of the card.'
            : 'Drag to move. Use the slider or pinch to zoom.';
        $('photoDialog').showModal();
        requestAnimationFrame(() => resetEdit());
    }
    async function removeBackground() {
        if (!ed.img || !window.BgRemove) return;
        const btns = ['photo-removebg', 'photo-save', 'photo-rotate', 'photo-reset'].map(id => $(id));
        btns.forEach(b => { b.disabled = true; });
        $('photo-frame').classList.add('is-busy');
        $('photo-kind').textContent = 'Removing the background… The first time can take a few seconds.';
        try {
            const { canvas, method } = await BgRemove.remove(ed.img);
            const img = new Image();
            img.src = canvas.toDataURL('image/png');
            await img.decode();
            ed.original = { img: ed.img, cutout: ed.cutout };
            ed.img = img; ed.cutout = true;
            $('photo-frame').classList.add('is-cutout-frame');
            $('photo-removebg').hidden = true; $('photo-undo-bg').hidden = false;
            $('photo-kind').textContent = method === 'ai'
                ? 'Background removed. Check the edges, then save – or undo.'
                : 'Background removed (plain-background mode, the AI could not be loaded). Check the edges, then save – or undo.';
            resetEdit(true);
        } catch (e) {
            $('photo-kind').textContent = 'Couldn\u2019t remove the background' + (e && e.message ? ': ' + e.message : '.') + ' You can still save the photo as it is.';
        } finally {
            btns.forEach(b => { b.disabled = false; });
            $('photo-frame').classList.remove('is-busy');
        }
    }

    function closePhotoEditor() {
        $('photoDialog').close();
        if (ed.url) URL.revokeObjectURL(ed.url);
        ed.img = null; ed.url = null;
    }
    function initPhotoEditor() {
        const cv = $('photo-canvas');
        const pointers = new Map();
        let last = null, pinch = null;
        cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; });
        cv.addEventListener('pointermove', e => {
            if (!pointers.has(e.pointerId) || !ed.img) return;
            pointers.set(e.pointerId, [e.clientX, e.clientY]);
            const k = OUT_W / cv.clientWidth;
            if (pointers.size === 2) {
                const [a, b] = [...pointers.values()];
                const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
                if (pinch) { ed.zoom = Math.max(1, Math.min(4, ed.zoom * d / pinch)); $('photo-zoom').value = Math.round(ed.zoom * 100); }
                pinch = d;
            } else if (last) {
                ed.x += (e.clientX - last[0]) * k; ed.y += (e.clientY - last[1]) * k;
            }
            last = [e.clientX, e.clientY];
            clampOffsets(); paintPreview();
        });
        const up = e => { pointers.delete(e.pointerId); pinch = null; last = pointers.size ? [...pointers.values()][0] : null; };
        cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
        cv.addEventListener('wheel', e => { e.preventDefault(); ed.zoom = Math.max(1, Math.min(4, ed.zoom * (e.deltaY < 0 ? 1.08 : 0.92))); $('photo-zoom').value = Math.round(ed.zoom * 100); clampOffsets(); paintPreview(); }, { passive: false });
        $('photo-zoom').addEventListener('input', e => { ed.zoom = e.target.value / 100; clampOffsets(); paintPreview(); });
        $('photo-bright').addEventListener('input', e => { ed.bright = +e.target.value; paintPreview(); });
        $('photo-rotate').addEventListener('click', () => { ed.rot = (ed.rot + 90) % 360; resetEdit(true); });
        $('photo-reset').addEventListener('click', () => resetEdit());
        $('photo-removebg').addEventListener('click', removeBackground);
        $('photo-undo-bg').addEventListener('click', () => {
            if (!ed.original) return;
            ed.img = ed.original.img; ed.cutout = ed.original.cutout; ed.original = null;
            $('photo-frame').classList.toggle('is-cutout-frame', ed.cutout);
            $('photo-undo-bg').hidden = true; $('photo-removebg').hidden = false;
            $('photo-kind').textContent = 'Background restored.';
            resetEdit(true);
        });
        $('photo-cancel').addEventListener('click', () => { photoTarget = null; closePhotoEditor(); });
        $('photo-input').addEventListener('change', async e => {
            const file = e.target.files && e.target.files[0];
            if (!file || !photoTarget) return;
            try { await openPhotoEditor(file); }
            catch (err) { photoTarget = null; K.tell('That picture could not be opened', 'Try a JPEG or PNG photo.'); }
        });
        $('photoDialog').addEventListener('cancel', () => { photoTarget = null; if (ed.url) URL.revokeObjectURL(ed.url); ed.img = null; });
        // arrow keys nudge the picture (keyboard users)
        cv.addEventListener('keydown', e => {
            const step = e.shiftKey ? 20 : 5, d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
            if (!d) return; e.preventDefault(); ed.x += d[0]; ed.y += d[1]; clampOffsets(); paintPreview();
        });
        $('photo-save').addEventListener('click', () => {
            if (!ed.img || !photoTarget) return closePhotoEditor();
            const data = exportEdit();
            if (!data) { K.toast('The picture is empty. Move it back into the frame.'); return; }
            CloudSync.setPhoto(photoTarget.kind, photoTarget.key, data);
            photoTarget = null;
            closePhotoEditor();
            window.dispatchEvent(new Event('padel:data-changed'));
        });
    }

    let photoTarget = null;
    // Pick a picture for a player or pair, then place it.
    async function photoAction(kind, name, remove) {
        if (CloudSync.getPhoto(kind, name) && !CloudSync.mayChangePhoto(kind, name)) return K.tell('Only the master can change this', 'The photo is already in the online database.');
        if (remove) { if (await K.ask({ title: 'Remove the photo?', text: `${K.pair(name)} gets initials again.`, yes: 'Remove', danger: true })) { CloudSync.setPhoto(kind, name, null); window.dispatchEvent(new Event('padel:data-changed')); } return; }
        photoTarget = { kind, key: keyOf(name) };
        $('photo-input').value = '';
        $('photo-input').click();
    }

    /* ---------- merge two players (master key) ---------- */
    // Everyone who has played, by name key, for the merge lists (all time, finished or not).
    function allPeople(kind) {
        const people = new Map();
        for (const t of getSavedTournaments()) {
            if ((TEAM_FORMATS.includes(t.format) ? 'team' : 'player') !== kind) continue;
            for (const p of (t.participants || t.players || [])) {
                const key = keyOf(p.name || '');
                if (!key) continue;
                const rec = people.get(key) || { key, name: titleCaseName(p.name), ids: new Set() };
                rec.ids.add(t.id);
                people.set(key, rec);
            }
        }
        return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
    }

    // Replace one name with another everywhere it appears in a saved tournament, including the
    // undo snapshots (used when an earlier round is edited) and actions not uploaded yet.
    function renameInRecord(t, fromKey, toName) {
        const team = TEAM_FORMATS.includes(t.format);
        const swap = n => (typeof n === 'string' && keyOf(n) === fromKey ? toName : n);
        const swapTeamText = txt => typeof txt !== 'string' ? txt
            : keyOf(txt) === fromKey ? toName : txt.split(' & ').map(swap).join(' & ');
        // Keys are a name, or a pair of names in alphabetical order ("a:::b").
        const swapKeys = obj => obj && typeof obj === 'object' && !Array.isArray(obj)
            ? Object.fromEntries(Object.entries(obj).map(([k, v]) => [k.split(':::').map(swap).sort().join(':::'), Array.isArray(v) ? v.map(swap) : swap(v)])) : obj;
        const swapMatch = m => { if (m) ['p1', 'p2', 'p3', 'p4'].forEach(f => { if (m[f]) m[f] = swap(m[f]); }); };
        // The engine state: the tournament itself and each undo snapshot of it.
        const swapState = s => {
            (s.participants || s.players || []).forEach(p => { p.name = swap(p.name); });
            (s.roundActiveMatches || []).forEach(swapMatch);
            (s.flowQueue || []).forEach(swapMatch);
            (s.sittingOutThisRound || []).forEach(x => { if (x) x.name = swap(x.name); });
            ['partnerCountMatrix', 'lastPartnerRound', 'teamOpponentCount', 'lastTeamOpponentRound'].forEach(f => { if (s[f]) s[f] = swapKeys(s[f]); });
            const h = s.hybridState;
            if (!h) return;
            ['lastPartner', 'lastOpponents', 'phasePartners', 'phaseOpponents'].forEach(f => { if (h[f]) h[f] = swapKeys(h[f]); });
            if (h.prevChallenge) ['partners', 'opponents'].forEach(f => { h.prevChallenge[f] = swapKeys(h.prevChallenge[f]); });
        };
        swapState(t);
        (t.roundSnapshots || []).forEach(swapState);
        t.winner = typeof t.winner === 'string' ? t.winner.split(', ').map(swapTeamText).join(', ') : t.winner;
        (t.matchHistory || []).forEach(r => {
            (r.matches || []).forEach(m => { m.team1 = swapTeamText(m.team1); m.team2 = swapTeamText(m.team2); });
            (r.byesApplied || []).forEach(b => { b.name = swap(b.name); });
        });
        (t.fullPrecomputedSchedule || []).forEach(r => { (r.matches || []).forEach(swapMatch); (r.byes || []).forEach(x => { if (x) x.name = swap(x.name); }); });
        // Pending actions identify a match by its names (same form as matchKey in app.js).
        const swapMatchKey = k => k.split('|').map(side => (team ? [side] : side.split('&')).map(swap).sort().join('&')).sort().join('|');
        const swapScores = o => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [swapMatchKey(k), v])) : o);
        if (t.draft) t.draft.scores = swapScores(t.draft.scores);
        if (t.drafts) Object.keys(t.drafts).forEach(n => { t.drafts[n] = swapScores(t.drafts[n]); });
        (t._ops || []).forEach(op => {
            if (op.t === 'court' || op.t === 'score') op.key = swapMatchKey(op.key);
            if (op.t === 'round') op.keys = op.keys.map(swapMatchKey);
            if (op.t === 'edit') op.keys = op.keys.map(k => k.split('|').map(swapTeamText).join('|'));
        });
        t.updatedAt = new Date().toISOString();
        delete t._synced;
    }

    function openMerge() {
        const kinds = ['player', 'team'].filter(k => allPeople(k).length > 1);
        if (!kinds.length) return K.tell('There is nothing to merge', 'There are not enough names yet.');
        $('merge-kind-box').hidden = kinds.length < 2;
        $('merge-kind').value = kinds[0];
        fillMerge();
        $('mergeDialog').showModal();
    }
    function fillMerge() {
        const opts = allPeople($('merge-kind').value).map(p => `<option value="${esc(p.key)}">${esc(K.pair(p.name))} (${K.plural(p.ids.size, 'tournament')})</option>`).join('');
        $('merge-keep').innerHTML = $('merge-from').innerHTML = opts;
        $('merge-from').selectedIndex = 1;
        mergePreview();
    }
    function mergePreview() {
        const people = new Map(allPeople($('merge-kind').value).map(p => [p.key, p]));
        const keep = people.get($('merge-keep').value), from = people.get($('merge-from').value);
        const both = keep && from ? [...from.ids].filter(id => keep.ids.has(id)) : [];
        let msg = '', ok = false;
        if (!keep || !from || keep === from) msg = 'Choose two different names.';
        else if (both.length) {
            const names = getSavedTournaments().filter(t => both.includes(t.id)).map(t => t.name), some = names.slice(0, 2).join(', ') + (names.length > 2 ? ` and ${names.length - 2} more` : '');
            msg = `Both names played in the same tournament (${some}), so they must be different people.`;
        } else {
            ok = true;
            msg = `“${from.name}” (${K.plural(from.ids.size, 'tournament')}) becomes “${keep.name}” everywhere, and the results are added together. This can’t be undone.`;
        }
        $('merge-preview').textContent = msg;
        $('merge-go').disabled = !ok;
    }
    async function doMerge() {
        const kind = $('merge-kind').value;
        let people = new Map(allPeople(kind).map(p => [p.key, p]));
        const keep = people.get($('merge-keep').value), from = people.get($('merge-from').value);
        if (!keep || !from || keep === from || [...from.ids].some(id => keep.ids.has(id))) return;
        // The live tournament is saved first, then reloaded with the new name.
        const liveId = typeof tournamentId !== 'undefined' && participants.length && !isTournamentFinished ? tournamentId : null;
        if (liveId) autoSaveCurrentTournament();
        $('merge-go').disabled = true;
        // Start from the latest copies, so another device's newer save doesn't undo the rename.
        await CloudSync.syncNow();
        people = new Map(allPeople(kind).map(p => [p.key, p]));
        const ids = people.has(from.key) ? people.get(from.key).ids : new Set();
        if (!ids.size || [...ids].some(id => people.has(keep.key) && people.get(keep.key).ids.has(id))) return mergePreview();
        // Tournaments trimmed to save space can't be uploaded, so fetch their full copies first.
        const full = new Map();
        for (const t of getSavedTournaments().filter(t => ids.has(t.id) && t._slim)) {
            const rec = await CloudSync.fetchOne(t.id);
            if (!rec) {
                $('merge-preview').textContent = `Couldn't download “${t.name}” from the online database. Nothing was changed. Check the connection and try again.`;
                $('merge-go').disabled = false;
                return;
            }
            full.set(t.id, rec);
        }
        if (!$('mergeDialog').open) return;   // cancelled while downloading
        const list = getSavedTournaments().map(t => full.get(t.id) || t);
        list.filter(t => ids.has(t.id)).forEach(t => renameInRecord(t, from.key, keep.name));
        if (!CloudSync.writeLocal(list)) return;   // out of storage: nothing was written
        // Photo and details follow the player if the kept name has none.
        const ph = CloudSync.getPhoto(kind, from.key);
        if (ph) { if (!CloudSync.getPhoto(kind, keep.key)) CloudSync.setPhoto(kind, keep.key, ph); CloudSync.setPhoto(kind, from.key, null); }
        const pr = CloudSync.getProfile(kind, from.key);
        if (pr) { if (!CloudSync.getProfile(kind, keep.key)) CloudSync.setProfile(kind, keep.key, pr); CloudSync.setProfile(kind, from.key, { nickname: '', side: '' }); }
        if (liveId && ids.has(liveId)) reloadOpenTournament(liveId);
        CloudSync.queueSave();
        const note = kind === 'player' ? await Account.renamed(from.name, keep.name) : '';
        $('mergeDialog').close();
        K.toast(`${from.name} is now ${keep.name}.${note}`);
        window.dispatchEvent(new Event('padel:data-changed'));
    }

    function init() {
        root.addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            const d = b.dataset;
            if (d.set) { ui[d.set] = d.value; if (d.set === 'kind') { ui.sort = 'rank'; ui.dir = 1; } render(); const x = [...root.querySelectorAll('[data-set]')].find(y => y.dataset.set === d.set && y.dataset.value === d.value); if (x) x.focus(); }
            if (d.sort) { ui.dir = ui.sort === d.sort ? -ui.dir : d.sort === 'rank' ? 1 : -1; ui.sort = d.sort; render(); root.querySelector(`[data-sort="${d.sort}"]`).focus(); }
        });
        root.addEventListener('input', e => { if (e.target.id === 'pl-search') { ui.query = e.target.value; render(); } });
        root.addEventListener('change', e => {
            const v = e.target.value;
            if (/^pl-range/.test(e.target.id)) {
                ui.preset = v;
                if (v !== 'custom') { [ui.from, ui.to] = presetRange(v); ui.includeUnfinished = false; }
                ui.span = v === 'all' ? 'all' : 'latest';
                render();
                const again = $(e.target.id); if (again) again.focus();
            }
            if (e.target.id === 'pl-from') { ui.from = v; render(); }
            if (e.target.id === 'pl-to') { ui.to = v; render(); }
            if (e.target.id === 'pl-unfinished') { ui.includeUnfinished = e.target.checked; render(); }
        });
        $('merge-kind').addEventListener('change', fillMerge);
        $('merge-keep').addEventListener('change', mergePreview);
        $('merge-from').addEventListener('change', mergePreview);
        $('merge-go').addEventListener('click', doMerge);
        initPhotoEditor();
        initEdit();
    }

    // Rows for the Excel backup: completed tournaments, ranked like the leaderboard, from the latest
    // matches (span 'latest') or from every match ('all').
    // Those without enough matches come last, without a rank. A month ("2026-11") is ranked on its own.
    function careerRows(kind, span = 'latest', month = '') {
        const saved = { kind: ui.kind, span: ui.span, from: ui.from, to: ui.to, includeUnfinished: ui.includeUnfinished };
        Object.assign(ui, { kind, span, from: month && `${month}-01`, to: month && lastDay(`${month}-01`), includeUnfinished: false });
        try {
            const rows = compute().rows.sort((a, b) => (b.ranked - a.ranked) || (a.ranked ? officialOrder(a, b) : b.played - a.played || a.name.localeCompare(b.name)));
            rows.forEach((r, i) => { r.rank = r.ranked ? i + 1 : null; r.profile = profileOf(r); });
            return rows;
        } finally {
            Object.assign(ui, saved);
        }
    }

    init();
    return { render, careerRows, edit, openMerge, photo: photoAction };
})();
