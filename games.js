/* Games people sign up for, inside the app: the form for a new one, the page of one game (its list is
   drawn by roster.js), and the games coming up, shown on Home and Tournaments. */
window.Games = (() => {
    const K = Kit, { icon, esc } = K;
    const $ = id => document.getElementById(id);
    const POINTS = [8, 16, 20, 24, 32], tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Riyadh';
    const two = n => String(n).padStart(2, '0');

    /* ---------- coming up ---------- */
    let games = [], asked = 0;
    async function refresh() {
        if (CloudSync.state.api !== 'up' || Date.now() - asked < 5000) return;
        asked = Date.now();
        try {
            const now = (await Roster.call()).games || [];
            if (JSON.stringify(now) !== JSON.stringify(games)) { games = now; window.dispatchEvent(new Event('padel:data-changed')); }
            // A tournament the server has just made: fetch it.
            const here = new Set(getSavedTournaments().map(t => t.id));
            if (now.some(g => g.status === 'drawn' && !here.has(g.tournament_id))) CloudSync.syncNow();
        } catch (e) { /* the next one tries again */ }
    }
    let seen = 0;
    window.addEventListener('padel:data-changed', () => { const s = CloudSync.state.lastSync; if (s && s !== seen) { seen = s; refresh(); } });
    setInterval(() => { if (document.visibilityState === 'visible' && ['home', 'tournaments'].includes(window.App && App.page())) refresh(); }, 30000);
    function cards() {
        if (!games.length) return '';
        return `<section class="coming"><div class="sh"><h2>Coming up</h2></div><div class="col g14 list">${games.map(g => {
            const p = K.parts(g.date), inn = Math.min(g.n, g.places), more = g.n - inn;
            return `<a class="k row" href="#/games/${encodeURIComponent(g.id)}"><span class="date"><b>${p.d}</b><span>${K.shortMonth(g.date)}</span></span><span class="rn"><b>${esc(g.name)}</b><span>${esc(`${Roster.clock(g.starts_at, g.tz)}${g.place ? `, ${g.place}` : ''}`)}</span></span>
                <span class="val"><b>${g.status === 'drawn' ? inn : `${inn} of ${g.places}`}</b><span>${g.status === 'drawn' ? 'matches ready' : more ? `in, ${more} waiting` : 'are in'}</span></span><span class="chev mu">${icon('chevron-right')}</span></a>`;
        }).join('')}</div></section>`;
    }

    /* ---------- the page of one game ---------- */
    const page = $('game-screen');
    let open = null, openId = '';
    function show(id) {
        if (open && openId === id && page.querySelector('.jo')) return open.refresh();
        leave();
        openId = id;
        page.innerHTML = `<a class="back only-wide" href="#/home">${icon('chevron-left', 20, 2.6)}<span>Home</span></a><div></div>`;
        open = Roster.mount(page.lastElementChild, id, {
            // The tournament was made by the server, so this device fetches it first.
            go: async (t, organiser) => {
                if (!getSavedTournaments().some(x => x.id === t) || organiser) await CloudSync.syncNow();
                if (organiser) App.play(t); else App.go(`#/results/${encodeURIComponent(t)}`);
            },
            edit: g => App.go(`#/games/${encodeURIComponent(g)}/edit`),
            changed: (d, was) => { asked = 0; if (was && was !== d.game.status) CloudSync.syncNow(); }
        });
    }
    function leave() { if (open) open.stop(); open = null; openId = ''; }

    /* ---------- the form: a new game, or the details of one ---------- */
    const form = $('invite-screen');
    let s = null, old = null, sending = false;
    const per = () => (K.isTeam(s.format) ? 2 : 4), most = () => (s.format === 'hybrid' ? Math.min(32, s.courts * 4 + 3) : K.isTeam(s.format) ? 16 : 32);
    const at = (d, t) => new Date(`${d}T${t}`), split = x => ({ d: K.today(x), t: `${two(x.getHours())}:${two(x.getMinutes())}` });
    const auto = () => { const p = K.parts(s.date); return `${K.format(s.format).short}${p ? `, ${p.d} ${K.MONTHS[p.m - 1]}` : ''}`; };
    // Until someone sets it, the list closes three hours before the start.
    const closeBy = () => { const x = at(s.date, s.time); return Number.isNaN(x.getTime()) ? { d: s.closeDate, t: s.closeTime } : split(new Date(Math.max(x - 3 * 36e5, Math.min(x, Date.now() + 36e5)))); };
    function fresh(format) {
        const last = getSavedTournaments().filter(t => !t.recorded).sort((a, b) => String(b.id).localeCompare(String(a.id)))[0], t = new Date();
        const f = format || (last && K.FORMATS[last.format] ? last.format : 'americano'), courts = Math.max(1, Math.min(8, last && last.totalCourts || 3));
        s = { format: f, points: last && POINTS.includes(last.maxPoints) ? last.maxPoints : 16, courts, places: 0, date: K.today(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)), time: '20:00', place: '', name: null, closing: false };
        try { s.place = localStorage.getItem('padel_place') || ''; } catch (e) {}
        s.places = courts * per();
    }
    function load(g) {
        const a = split(new Date(g.starts_at)), b = split(new Date(g.closes_at));
        s = { format: g.format, points: g.points, courts: g.courts, places: g.places, date: a.d, time: a.t, place: g.place, name: null, closing: true, closeDate: b.d, closeTime: b.t };
        if (g.name !== auto()) s.name = g.name;
    }
    async function edit(id) {
        old = id || null; sending = false;
        if (!id) { if (!s || form.dataset.for) { form.dataset.for = ''; fresh(); } return draw(); }
        form.dataset.for = id; s = null;
        form.innerHTML = '<p class="hint">Loading…</p>';
        try { const d = await Roster.call(null, `?id=${encodeURIComponent(id)}`); if (old !== id) return; if (d.game.started) { K.toast('The tournament has started. Change it on its own page.'); return App.go(`#/games/${encodeURIComponent(id)}`, true); } load(d.game); s.drawn = d.game.status === 'drawn'; s.count = d.players.length; draw(); }
        catch (e) { form.innerHTML = `<div class="empty"><b>This game can’t be changed now</b>${esc(e.message)}</div>`; }
    }
    // What the form depends on besides itself: is the database there, and may this person save.
    const access = () => `${CloudSync.state.api}|${CloudSync.canWrite()}`;
    let shownFor = '';
    function draw() {
        if (form.hidden) return;
        shownFor = access();
        const st = CloudSync.state, back = `<a class="back only-wide" href="${old ? `#/games/${encodeURIComponent(old)}` : '#/home'}">${icon('chevron-left', 20, 2.6)}<span>${old ? 'The game' : 'Home'}</span></a>`;
        const top = `${back}<h1 class="h1 long" style="margin:0">${old ? 'Change the details' : 'Invite players'}</h1>`;
        if (st.api === 'checking') return K.draw(form, `${top}<p class="hint" style="margin-top:20px">Loading…</p>`);
        if (!CloudSync.canWrite()) {
            const why = st.api === 'up' ? '<b>Log in to invite players</b>Organisers make the list; everyone with the link can put their name on it.<button type="button" class="btn pri" data-login>Log in</button>' : '<b>This needs the online database</b>The list is shared with everyone, so it can’t be made without a connection.';
            return K.draw(form, `${top}<div class="empty" style="margin-top:28px">${why}</div>`);
        }
        if (!s) return;
        if (!s.closing) { const c = closeBy(); s.closeDate = c.d; s.closeTime = c.t; }
        const option = (v, t, on) => `<option value="${v}"${on ? ' selected' : ''}>${t}</option>`, all = Object.keys(K.FORMATS), team = K.isTeam(s.format), locked = old && s.count > 0;
        const group = f => all.filter(x => K.isTeam(x) === f).map(x => option(x, K.format(x).name, x === s.format)).join('');
        const input = (id, label, type, value, extra = '') => `<div><label class="lb" for="inv-${id}">${label}</label><input class="in" type="${type}" id="inv-${id}" value="${esc(value)}" ${extra}></div>`;
        const list = Array.from({ length: most() - per() + 1 }, (_, i) => i + per()).filter(n => n % per() === 0 || n === s.places || s.format === 'hybrid' || n > (s.courts - 1) * per());
        K.draw(form, `${top}<p class="lead">${old ? (s.drawn ? 'The matches are already made. If you change the format, courts, points or places, they are made again.' : 'Everyone with the link sees the change at once.') : 'You get a link for your group. Players tap it to say they’re in, and when the list closes the app makes the tournament.'}</p>
            <div class="form"><h3>When and where</h3><div class="grid2">
                ${input('date', 'Date', 'date', s.date, `min="${K.today()}"`)}${input('time', 'Start', 'time', s.time)}
                ${input('place', 'Place (optional)', 'text', s.place, 'maxlength="80" autocomplete="off" placeholder="Name of the club"')}${input('name', 'Name', 'text', s.name === null ? auto() : s.name, 'maxlength="80" autocomplete="off"')}</div>
            <h3>The tournament</h3><div class="grid2">
                <div><label class="lb" for="inv-format">Format</label><select class="in" id="inv-format">${locked && team ? '' : `<optgroup label="New partner every round">${group(false)}</optgroup>`}${locked && !team ? '' : `<optgroup label="Same partner all night">${group(true)}</optgroup>`}</select></div>
                <div><label class="lb" for="inv-points">Points in each match</label><select class="in" id="inv-points">${POINTS.map(p => option(p, p, p === s.points)).join('')}</select></div>
                <div><label class="lb" for="inv-courts">Courts</label><select class="in" id="inv-courts">${Array.from({ length: 8 }, (_, i) => option(i + 1, K.plural(i + 1, 'court'), i + 1 === s.courts)).join('')}</select></div>
                <div><label class="lb" for="inv-places">Places</label><select class="in" id="inv-places">${list.map(n => option(n, K.plural(n, team ? 'pair' : 'player'), n === s.places)).join('')}</select></div></div>
            <p class="hint" style="margin-top:12px">${note()}</p>
            ${s.drawn ? '' : `<h3>The list closes</h3><div class="grid2">${input('cdate', 'Date', 'date', s.closeDate, `min="${K.today()}"`)}${input('ctime', 'Time', 'time', s.closeTime)}</div>
            <p class="hint" style="margin-top:12px">Then the matches are made. With fewer than ${team ? '2 pairs' : '4 players'} the list stays open until there are enough.</p>`}
            <p class="field-error" id="inv-error" role="alert" hidden></p>
            <div class="hrow g14 wrap" style="margin-top:28px"><button type="button" class="btn pri lg" data-save>${old ? 'Save' : 'Make the link'}</button>${old ? `<a class="btn sec lg" href="#/games/${encodeURIComponent(old)}">Back</a>` : ''}</div></div>`);
    }
    function note() {
        const c = Math.min(s.courts, Math.floor(s.places / per())), out = s.places - c * per(), unit = K.plural(s.places, K.isTeam(s.format) ? 'pair' : 'player');
        return `${unit} fill ${K.plural(c, 'court')}${out ? `, with ${out} sitting out each round` : ''}${c < s.courts ? ', so not all courts are used' : ''}. Anyone after that goes on the waiting list.`;
    }
    const problem = t => { const e = $('inv-error'); if (!e) return; e.textContent = t; e.hidden = !t; if (t) e.scrollIntoView({ block: 'center' }); };
    async function save() {
        if (sending) return;
        const starts = at(s.date, s.time), closes = at(s.closeDate, s.closeTime);
        if (Number.isNaN(starts.getTime())) return problem('Choose a date and a start time.');
        if (!s.drawn && Number.isNaN(closes.getTime())) return problem('Choose when the list closes.');
        const body = { action: old ? 'edit' : 'create', format: s.format, points: s.points, courts: s.courts, places: s.places, name: (s.name || '').trim() || auto(), place: s.place, startsAt: starts.toISOString(), tz };
        if (old) body.id = old;
        // After the matches are made the closing time no longer matters; it only has to stay before the start.
        if (!s.drawn) body.closesAt = closes.toISOString(); else if (starts < closes) body.closesAt = starts.toISOString();
        sending = true; problem('');
        const b = form.querySelector('[data-save]'); b.disabled = true;
        try {
            const d = await Roster.call(body);
            try { localStorage.setItem('padel_place', s.place); } catch (e) {}
            s = null; form.dataset.for = ''; asked = 0; refresh();
            App.go(`#/games/${encodeURIComponent(d.game.id)}`, true);
            K.toast(old ? 'The details are changed.' : 'The link is ready. Send it to your group.');
            if (d.game.status === 'drawn') CloudSync.syncNow();
        } catch (e) { problem(e.message); b.disabled = false; }
        sending = false;
    }
    form.addEventListener('click', e => { if (e.target.closest('[data-login]')) Account.open(); if (e.target.closest('[data-save]')) save(); });
    form.addEventListener('input', e => { if (!s) return; if (e.target.id === 'inv-place') s.place = e.target.value; if (e.target.id === 'inv-name') s.name = e.target.value.trim() ? e.target.value : null; });
    form.addEventListener('change', e => {
        if (!s) return;
        const v = e.target.value, id = e.target.id.replace('inv-', ''), was = per();
        if (id === 'format') { const all = s.places === s.courts * was; s.format = v; if (all || was !== per()) s.places = s.courts * per(); }
        else if (id === 'courts') { const all = s.places === s.courts * was; s.courts = +v; if (all || s.format === 'hybrid') s.places = s.courts * per(); }
        else if (id === 'places') s.places = +v;
        else if (id === 'points') s.points = +v;
        else if (id === 'date') s.date = v; else if (id === 'time') s.time = v;
        else if (id === 'cdate' || id === 'ctime') { s.closing = true; s[id === 'cdate' ? 'closeDate' : 'closeTime'] = v; }
        else { if (id === 'name' && s.name === null) e.target.value = auto(); return; }   // no redraw: it would swallow a press on Save
        s.places = Math.max(per(), Math.min(most(), s.places));
        // While a date is being typed the page stays as it is; what follows from it is filled in.
        if (['date', 'time', 'cdate', 'ctime'].includes(id)) {
            if (s.name === null) $('inv-name').value = auto();
            if (!s.closing && s.date && s.time) { const c = closeBy(); s.closeDate = $('inv-cdate').value = c.d; s.closeTime = $('inv-ctime').value = c.t; }
            return;
        }
        draw();
        const el = $(e.target.id); if (el) el.focus({ preventScroll: true });
    });
    // After logging in the form appears by itself.
    window.addEventListener('padel:data-changed', () => { if (!form.hidden && access() !== shownFor && !CloudSync.state.busy) draw(); });

    return { cards, refresh, show, leave, edit, list: () => games, fresh: f => { form.dataset.for = ''; fresh(f); }, title: () => { const d = open && open.data(); return d ? d.game.name : 'Game'; } };
})();
