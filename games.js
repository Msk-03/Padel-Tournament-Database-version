/* Games people sign up for, inside the app: the form for a new one, the weekly settings, the page of the
   weekly game or of one game (drawn by roster.js), the games coming up on Home and Tournaments, and the
   question "Play one more?" when a tournament ends. */
window.Games = (() => {
    const K = Kit, { icon, esc } = K;
    const $ = id => document.getElementById(id);
    const POINTS = [8, 16, 20, 24, 32], tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Riyadh';
    const two = n => String(n).padStart(2, '0');

    /* ---------- coming up ---------- */
    let games = [], week = null, asked = 0;
    async function refresh() {
        if (CloudSync.state.api !== 'up' || Date.now() - asked < 5000) return;
        asked = Date.now();
        try {
            const d = await Roster.call(), now = d.games || [];
            if (JSON.stringify([now, d.week]) !== JSON.stringify([games, week])) { games = now; week = d.week || null; window.dispatchEvent(new Event('padel:data-changed')); }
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
            const p = K.parts(g.date), inn = Math.min(g.n, g.places || 32), more = g.n - inn, drawn = g.status === 'drawn';
            return `<a class="k row" href="${g.week ? '#/week' : `#/games/${encodeURIComponent(g.id)}`}"><span class="date"><b>${p.d}</b><span>${K.shortMonth(g.date)}</span></span><span class="rn"><b>${esc(g.week ? `This week, ${K.format(g.format).short}` : g.name)}</b><span>${esc(`${Roster.clock(g.starts_at, g.tz)}${g.place ? `, ${g.place}` : ''}`)}</span></span>
                <span class="val"><b>${drawn ? g.playing : g.places ? `${inn} of ${g.places}` : inn}</b><span>${drawn ? (g.rounds ? 'being played' : 'matches ready') : more ? `in, ${more} waiting` : inn === 1 && !g.places ? 'is in' : 'are in'}</span></span><span class="chev mu">${icon('chevron-right')}</span></a>`;
        }).join('')}</div></section>`;
    }

    /* ---------- the page of one game ---------- */
    const page = $('game-screen');
    let open = null, openId = '';
    // id: a game, or "week" for the weekly one.
    function show(id) {
        if (open && openId === id && page.querySelector('.jo')) return open.refresh();
        leave();
        openId = id;
        page.innerHTML = `<a class="back only-wide" href="#/home">${icon('chevron-left', 20, 2.6)}<span>Home</span></a><div></div>`;
        open = Roster.mount(page.lastElementChild, id === 'week' ? { week: true } : { id }, {
            // The tournament was made by the server, so this device fetches it first.
            go: async (t, organiser) => {
                if (!getSavedTournaments().some(x => x.id === t) || organiser) await CloudSync.syncNow();
                if (organiser) App.play(t); else App.go(`#/results/${encodeURIComponent(t)}`);
            },
            edit: g => App.go(`#/games/${encodeURIComponent(g)}/edit`),
            settings: () => App.go('#/week/settings'),
            changed: (d, was) => { asked = 0; if (was && was !== d.phase) CloudSync.syncNow(); }
        });
    }
    function leave() { if (open) open.stop(); open = null; openId = ''; }

    /* ---------- the form: a new game, or the details of one ---------- */
    const form = $('invite-screen');
    let s = null, old = null, sending = false;
    const per = () => (K.isTeam(s.format) ? 2 : 4), most = () => (s.format === 'hybrid' ? Math.min(32, (s.courts || 8) * 4 + 3) : K.isTeam(s.format) ? 16 : 32);
    const at = (d, t) => new Date(`${d}T${t}`), split = x => ({ d: K.today(x), t: `${two(x.getHours())}:${two(x.getMinutes())}` });
    const auto = () => { const p = K.parts(s.date); return `${K.format(s.format).short}${p ? `, ${p.d} ${K.MONTHS[p.m - 1]}` : ''}`; };
    // Until someone sets it, the list closes three hours before the start.
    const closeBy = () => { const x = at(s.date, s.time); return Number.isNaN(x.getTime()) ? { d: s.closeDate, t: s.closeTime } : split(new Date(Math.max(x - 3 * 36e5, Math.min(x, Date.now() + 36e5)))); };
    function fresh(format) {
        const last = getSavedTournaments().filter(t => !t.recorded).sort((a, b) => String(b.id).localeCompare(String(a.id)))[0], t = new Date();
        // Courts and players are not asked: the courts follow the list, and there is no limit until someone sets one.
        const f = format || (last && K.FORMATS[last.format] ? last.format : 'americano');
        s = { format: f, points: last && POINTS.includes(last.maxPoints) ? last.maxPoints : 16, courts: 0, places: 0, date: K.today(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)), time: '20:00', place: '', name: null, closing: false };
        try { s.place = localStorage.getItem('padel_place') || ''; } catch (e) {}
    }
    function load(g) {
        const a = split(new Date(g.starts_at)), b = split(new Date(g.closes_at));
        s = { format: g.format, points: g.points, courts: g.courts, places: g.places, date: a.d, time: a.t, place: g.place, name: null, closing: true, closeDate: b.d, closeTime: b.t };
        if (g.name !== auto()) s.name = g.name;
    }
    async function edit(id) {
        old = id || null; sending = false; weekly = null;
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
        K.draw(form, `${top}<p class="lead">${old ? (s.drawn ? 'The matches are already made. If you change the format, courts, points or places, they are made again.' : 'Everyone with the link sees the change at once.') : 'You get a link for your group. Players tap it to say they’re in, and when the list closes the app makes the tournament.'}</p>
            <div class="form"><h3>When and where</h3><div class="grid2">
                ${input('date', 'Date', 'date', s.date, `min="${K.today()}"`)}${input('time', 'Start', 'time', s.time)}
                ${input('place', 'Place (optional)', 'text', s.place, 'maxlength="80" autocomplete="off" placeholder="Name of the club"')}${input('name', 'Name', 'text', s.name === null ? auto() : s.name, 'maxlength="80" autocomplete="off"')}</div>
            <h3>The tournament</h3><div class="grid2">
                <div><label class="lb" for="inv-format">Format</label><select class="in" id="inv-format">${locked && team ? '' : `<optgroup label="New partner every round">${group(false)}</optgroup>`}${locked && !team ? '' : `<optgroup label="Same partner all night">${group(true)}</optgroup>`}</select></div>
                <div><label class="lb" for="inv-points">Points in each match</label><select class="in" id="inv-points">${POINTS.map(p => option(p, p, p === s.points)).join('')}</select></div>
                ${old ? courtFields('inv', s, option) : ''}</div>
            <p class="hint" style="margin-top:12px">${note()}</p>
            ${s.drawn ? '' : `<h3>The list closes</h3><div class="grid2">${input('cdate', 'Date', 'date', s.closeDate, `min="${K.today()}"`)}${input('ctime', 'Time', 'time', s.closeTime)}</div>
            <p class="hint" style="margin-top:12px">Then the matches are made. With fewer than ${team ? '2 pairs' : '4 players'} the list stays open until there are enough.</p>`}
            <p class="field-error" id="inv-error" role="alert" hidden></p>
            <div class="hrow g14 wrap" style="margin-top:28px"><button type="button" class="btn pri lg" data-save>${old ? 'Save' : 'Make the link'}</button>${old ? `<a class="btn sec lg" href="#/games/${encodeURIComponent(old)}">Back</a>` : ''}</div></div>`);
    }
    // Courts and places, once there is a list: automatic and without a limit until an organiser decides otherwise.
    const courtFields = (id, x, option) => {
        const team = K.isTeam(x.format), low = team ? 2 : 4, top = x.format === 'hybrid' ? Math.min(32, (x.courts || 8) * 4 + 3) : team ? 16 : 32;
        return `<div><label class="lb" for="${id}-courts">Courts</label><select class="in" id="${id}-courts">${option(0, 'Automatic', !x.courts)}${Array.from({ length: 8 }, (_, i) => option(i + 1, K.plural(i + 1, 'court'), i + 1 === x.courts)).join('')}</select></div>
                <div><label class="lb" for="${id}-places">Places</label><select class="in" id="${id}-places">${option(0, 'No limit', !x.places)}${Array.from({ length: top - low + 1 }, (_, i) => i + low).map(n => option(n, K.plural(n, team ? 'pair' : 'player'), n === x.places)).join('')}</select></div>`;
    };
    function note(x = s, asked = old) {
        const team = K.isTeam(x.format), low = team ? 2 : 4, limit = x.places ? ` Anyone after ${K.plural(x.places, team ? 'pair' : 'player')} goes on the waiting list.` : '';
        if (!asked) return 'Courts and players are not asked now: the courts follow the list. You can change both later.';
        if (!x.courts) return `The courts follow the list: 1 court up to 6 players, 2 from 7, 3 from 10, 4 from 13.${limit}`;
        const c = x.places ? Math.min(x.courts, Math.floor(x.places / low)) : x.courts, out = x.places ? x.places - c * low : 0;
        return `${K.plural(x.courts, 'court')} at most${out > 0 ? `, with ${out} sitting out each round when the list is full` : ''}${c < x.courts ? `; ${x.places} fill only ${c}` : ''}.${limit}`;
    }
    const problem = t => { const e = $('inv-error') || $('wk-error'); if (!e) return; e.textContent = t; e.hidden = !t; if (t) e.scrollIntoView({ block: 'center' }); };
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
            App.go(d.game.week ? '#/week' : `#/games/${encodeURIComponent(d.game.id)}`, true);
            K.toast(old ? 'The details are changed.' : 'The link is ready. Send it to your group.');
            if (d.phase === 'matches') CloudSync.syncNow();
        } catch (e) { problem(e.message); b.disabled = false; }
        sending = false;
    }
    form.addEventListener('click', e => { if (e.target.closest('[data-login]')) Account.open(); if (e.target.closest('[data-save]')) (weekly ? saveWeek : save)(); });
    form.addEventListener('input', e => { if (weekly) { if (e.target.id === 'wk-place') weekly.place = e.target.value; return; } if (!s) return; if (e.target.id === 'inv-place') s.place = e.target.value; if (e.target.id === 'inv-name') s.name = e.target.value.trim() ? e.target.value : null; });
    form.addEventListener('change', e => {
        if (weekly) return changeWeek(e);
        if (!s) return;
        const v = e.target.value, id = e.target.id.replace('inv-', ''), was = per();
        if (id === 'format') { s.format = v; if (was !== per()) s.places = 0; }
        else if (id === 'courts') s.courts = +v;
        else if (id === 'places') s.places = +v;
        else if (id === 'points') s.points = +v;
        else if (id === 'date') s.date = v; else if (id === 'time') s.time = v;
        else if (id === 'cdate' || id === 'ctime') { s.closing = true; s[id === 'cdate' ? 'closeDate' : 'closeTime'] = v; }
        else { if (id === 'name' && s.name === null) e.target.value = auto(); return; }   // no redraw: it would swallow a press on Save
        if (s.places) s.places = Math.max(per(), Math.min(most(), s.places));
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
    window.addEventListener('padel:data-changed', () => { if (!form.hidden && access() !== shownFor && !CloudSync.state.busy) (form.dataset.for === 'week' ? settings : draw)(); });

    /* ---------- the weekly settings ---------- */
    let weekly = null;
    const TIMES = ['openTime', 'closeTime', 'startTime', 'endTime'];
    async function settings() {
        old = null; s = null; weekly = null; form.dataset.for = 'week'; shownFor = access();
        const top = `<a class="back only-wide" href="#/week">${icon('chevron-left', 20, 2.6)}<span>This week</span></a><h1 class="h1 long" style="margin:0">Weekly settings</h1>`;
        if (CloudSync.state.api === 'checking') return K.draw(form, `${top}<p class="hint" style="margin-top:20px">Loading…</p>`);
        if (!CloudSync.canWrite()) return K.draw(form, `${top}<div class="empty" style="margin-top:28px"><b>Log in to change these</b>Organisers decide when the sign-up opens and how you usually play.<button type="button" class="btn pri" data-login>Log in</button></div>`);
        try { const d = await Roster.call(null, '?week=1'); if (form.dataset.for !== 'week') return; weekly = { ...d.week.settings }; drawWeek(top); }
        catch (e) { K.draw(form, `${top}<div class="empty" style="margin-top:28px"><b>The settings can’t be loaded</b>${esc(e.message)}</div>`); }
    }
    let topOf = '';
    function drawWeek(top = topOf) {
        topOf = top;
        const w = weekly, option = (v, t, on) => `<option value="${v}"${on ? ' selected' : ''}>${t}</option>`, all = Object.keys(K.FORMATS);
        const day = (id, label) => `<div><label class="lb" for="wk-${id}">${label}</label><select class="in" id="wk-${id}">${Roster.DAYS.map((n, i) => option(i, n, i === w[id])).join('')}</select></div>`;
        const time = (id, label) => `<div><label class="lb" for="wk-${id}">${label}</label><input class="in" type="time" id="wk-${id}" value="${w[id]}"></div>`;
        K.draw(form, `${top}<p class="lead">One link for every week. The sign-up opens by itself, the matches are made when it closes, and the results stay until the next sign-up.</p>
            <div class="form"><label class="check" style="margin-top:22px"><input type="checkbox" id="wk-on"${w.on ? ' checked' : ''}><span>We play every week</span></label>
            ${w.on ? `<h3>Sign-up</h3><div class="grid2">${day('openDay', 'Opens on')}${time('openTime', 'At')}${day('playDay', 'We play on')}${time('closeTime', 'Sign-up closes')}</div>
            <h3>The evening</h3><div class="grid2">${time('startTime', 'Start')}${time('endTime', 'Results final at')}<div><label class="lb" for="wk-place">Place (optional)</label><input class="in" type="text" id="wk-place" value="${esc(w.place)}" maxlength="80" autocomplete="off" placeholder="Name of the club"></div></div>
            <h3>How we usually play</h3><div class="grid2"><div><label class="lb" for="wk-format">Format</label><select class="in" id="wk-format"><optgroup label="New partner every round">${all.filter(x => !K.isTeam(x)).map(x => option(x, K.format(x).name, x === w.format)).join('')}</optgroup><optgroup label="Same partner all night">${all.filter(K.isTeam).map(x => option(x, K.format(x).name, x === w.format)).join('')}</optgroup></select></div>
                <div><label class="lb" for="wk-points">Points in each match</label><select class="in" id="wk-points">${POINTS.map(p => option(p, p, p === w.points)).join('')}</select></div>${courtFields('wk', w, option)}</div>
            <p class="hint" style="margin-top:12px">${note(w, true)} For one week only, use “Change this week” on its page.</p>` : '<p class="hint" style="margin-top:10px">The link then shows the last results.</p>'}
            <p class="field-error" id="wk-error" role="alert" hidden></p><div class="hrow g14 wrap" style="margin-top:28px"><button type="button" class="btn pri lg" data-save>Save</button><a class="btn sec lg" href="#/week">Back</a></div></div>`);
    }
    function changeWeek(e) {
        const id = e.target.id.replace('wk-', ''), v = e.target.value, w = weekly;
        if (id === 'on') w.on = e.target.checked;
        else if (TIMES.includes(id)) { w[id] = v; return; }
        else if (id === 'format') { if (K.isTeam(v) !== K.isTeam(w.format)) w.places = 0; w.format = v; }
        else if (['openDay', 'playDay', 'points', 'courts', 'places'].includes(id)) w[id] = +v;
        else return;
        const top = w.format === 'hybrid' ? Math.min(32, (w.courts || 8) * 4 + 3) : K.isTeam(w.format) ? 16 : 32;
        if (w.places > top) w.places = top;
        drawWeek();
        const el = $(e.target.id); if (el) el.focus({ preventScroll: true });
    }
    async function saveWeek() {
        if (sending) return;
        sending = true; problem('');
        try { await Roster.call({ action: 'week', settings: weekly }); asked = 0; refresh(); App.go('#/week', true); K.toast('Saved. This week’s list follows it while the sign-up is open.'); }
        catch (e) { problem(e.message); }
        sending = false;
    }

    /* ---------- a tournament has just ended: play one more? ---------- */
    async function ended(id) {
        if (!CloudSync.canWrite()) return;
        let d = null;
        // The last score has to reach the server first.
        for (let i = 0; i < 4; i++) {
            await CloudSync.syncNow();
            try { d = await Roster.call(null, `?t=${encodeURIComponent(id)}&names=1`); } catch (e) { return; }
            if (!d.game) return;
            if (d.phase === 'results') break;
            await new Promise(ok => setTimeout(ok, 700));
        }
        const t = getSavedTournaments().find(x => x.id === id), last = d.tours[d.tours.length - 1];
        if (!t || d.phase !== 'results' || d.final || last.id !== id) return;
        const where = d.game.week ? { week: true } : { id: d.game.id }, home = d.game.week ? '#/week' : `#/games/${encodeURIComponent(d.game.id)}`;
        Night.ask(t, d.tours.length, {
            more: () => Night.staying(t, d.tours.length, d.names, async choice => { const x = await Roster.call({ ...where, action: 'more', ...choice }); await CloudSync.syncNow(); App.play(x.tours[x.tours.length - 1].id); K.toast(`Game ${x.tours.length} is ready.`); }),
            over: async () => { try { await Roster.call({ ...where, action: 'over' }); } catch (e) { return K.toast(e.message); } App.go(home); }
        });
    }

    // The weekly game, if there is one: { game (while it is coming or on), next, tz }.
    const weekly1 = () => (week && week.on ? { ...week, game: games.find(g => g.week) || null } : null);
    return { settings, ended, week: weekly1, isWeek: () => openId === 'week', cards, refresh, show, leave, edit, list: () => games, fresh: f => { form.dataset.for = ''; fresh(f); }, title: () => { const d = open && open.data(); return openId === 'week' ? 'This week' : d && d.game ? d.game.name : 'Game'; } };
})();
