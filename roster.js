/* One game people sign up for: who is in, the waiting list, "I'm in" and "I can't make it", and for
   organisers sending the link, changing the details and making the matches. The page behind the link
   (join.html) and the game's page in the app (games.js) both show this. It talks to /api/games. */
window.Roster = (() => {
    const K = Kit, { icon, esc, key } = K;
    const team = g => K.isTeam(g.format), per = g => (team(g) ? 2 : 4), unit = (g, n) => K.plural(n, team(g) ? 'pair' : 'player');

    /* ---------- the server ---------- */
    async function call(body, query = '') {
        const headers = {};
        try {
            const s = JSON.parse(localStorage.getItem('padel_session') || 'null'), k = localStorage.getItem('padel_organiser_key');
            if (s && s.token) headers['x-session'] = s.token;
            if (k) headers['x-admin-key'] = k;
        } catch (e) {}
        if (body) headers['content-type'] = 'application/json';
        let r;
        try { r = await fetch('api/games' + query, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body), cache: 'no-store' }); }
        catch (e) { throw new Error('No connection right now. Try again in a moment.'); }
        const d = await r.json().catch(() => null);
        if (!r.ok || !d) throw Object.assign(new Error(d && d.error || 'That didn’t work. Try again in a moment.'), { status: r.status });
        return d;
    }

    /* ---------- days and times, always as they are at the club ---------- */
    const read = (iso, tz) => { const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).forEach(x => { p[x.type] = x.value; }); return p; };
    const clock = (iso, tz) => { const p = read(iso, tz); return `${p.hour}:${p.minute}`; };
    const dayOf = (iso, tz) => { const p = read(iso, tz); return `${p.weekday} ${p.day} ${p.month}`; };
    const when = g => `${dayOf(g.starts_at, g.tz)}, ${clock(g.starts_at, g.tz)}`;
    function closing(g) {
        const d = dayOf(g.closes_at, g.tz), near = d === dayOf(new Date(), g.tz) ? 'today' : `on ${read(g.closes_at, g.tz).weekday}`;
        return `${new Date(g.closes_at) - new Date() > 6 * 864e5 ? `on ${d}` : near} at ${clock(g.closes_at, g.tz)}`;
    }
    const what = g => `${K.format(g.format).short} on ${K.plural(g.courts, 'court')}, to ${g.points} points`;
    const address = id => new URL('join.html?g=' + encodeURIComponent(id), location.href.split('#')[0]).href;
    // What goes to the group. *Stars* make it bold in WhatsApp.
    const message = (g, n) => `*${g.name.replace(/\*/g, '')}*\n${when(g)}${g.place ? `, ${g.place}` : ''}\n`
        + (g.status === 'drawn' ? `The matches for ${unit(g, Math.min(n, g.places))} are ready:\n` : `${K.format(g.format).short} on ${K.plural(g.courts, 'court')}, ${g.places} places. The list closes ${closing(g)}.\n\nTap here to say you’re in:\n`) + address(g.id);

    /* ---------- the view ---------- */
    // host: { go(tournament id, organiser) → opens the tournament; edit(id); changed(data) }
    function mount(root, id, host = {}) {
        let data = null, names = null, busy = false, stopped = false, timer = null;
        let pick = null;      // choosing a name: { self, first } (first: the partner already chosen, in pair formats)
        let query = '';
        root.innerHTML = '<div class="jo"><div class="jo-main"><div data-z="head"></div><div data-z="act"></div><div data-z="tools"></div></div><div data-z="list"></div></div>';
        const zone = z => root.querySelector(`[data-z=${z}]`);
        const rowOf = name => data.players.findIndex(p => p.name.split(/\s*&\s*/).some(n => key(n) === key(name)));

        function head() {
            const g = data.game;
            const line = (i, t) => `<li class="li">${icon(i)}<span>${esc(t)}</span></li>`;
            return `<h1 class="h1${g.name.length > 14 ? ' long' : ''}">${esc(g.name)}</h1><ul class="jo-facts">${line('calendar', when(g))}${g.place ? line('flag', g.place) : ''}${line('layers', what(g))}${g.closed || g.status !== 'open' ? '' : line('clock', `The list closes ${closing(g)}`)}</ul>`;
        }
        function picker() {
            const g = data.game, self = pick.self, two = team(g);
            const ask = two && pick.first ? `Who’s ${self ? 'your' : `${pick.first}’s`} partner?` : self ? 'Who are you?' : two ? 'Which pair? Start with one name' : 'Who else is coming?';
            const back = pick.first || !self || data.me || data.can || data.players.some(p => p.mine);
            return `<div class="k jo-card"><h2>${esc(ask)}</h2><label class="field">${icon('search', 22, 2.2, 'mu')}<span class="sr-only">Find or type a name</span><input type="search" data-q placeholder="Find or type a name" autocomplete="off" autocapitalize="words" enterkeyhint="done" maxlength="40"></label><div class="chips" data-z="chips"></div>${back ? '<button type="button" class="link" data-act="back">Go back</button>' : ''}</div>`;
        }
        function chips() {
            const box = zone('chips');
            if (!box) return;
            const q = key(query), free = (names || []).filter(n => rowOf(n) < 0 && key(n) !== key(pick.first));
            const list = free.filter(n => !q || key(n).includes(q)).slice(0, 8), typed = K.pair(titleCaseName(cleanText(query))).slice(0, 40), on = q && rowOf(query) >= 0;
            const fresh = q.length > 1 && !on && !free.some(n => key(n) === q) && key(pick.first) !== q;
            K.draw(box, list.map(n => `<button type="button" class="k chip" data-name="${esc(n)}">${K.av(n, 40)}<b>${esc(n)}</b></button>`).join('')
                + (fresh ? `<button type="button" class="k chip two add" data-name="${esc(typed)}"><span class="av" style="width:40px;height:40px">${icon('user-plus', 20)}</span><b>${pick.self && !pick.first ? 'I’m' : 'Add'} ${esc(typed)}</b></button>` : '')
                + (on ? `<p class="hint">${esc(titleCaseName(cleanText(query)))} is on the list already.</p>` : ''));
        }
        function act() {
            const g = data.game, i = data.me ? rowOf(data.me) : -1, full = data.players.length >= g.places;
            if (g.status === 'cancelled') return '<div class="empty"><b>This game is cancelled</b>Ask the organiser about the next one.</div>';
            if (g.deleted) return '<div class="empty"><b>This tournament was deleted</b>Ask the organiser about the next one.</div>';
            if (pick) return picker();
            if (g.status === 'drawn') {
                const me = i < 0 ? '' : i < g.places ? `You’re in, ${esc(data.me)}. ` : `There was no place left this time, ${esc(data.me)}. `;
                return `<div class="k jo-card"><h2>${g.started ? 'The game is on' : 'The matches are ready'}</h2><p class="hint">${me}${g.started ? 'Follow the scores and the standings.' : 'See who plays with whom, round by round.'}</p><button type="button" class="btn pri lg" data-act="open">${icon(data.can ? 'play' : 'trophy')}<span>${data.can && !g.started ? 'Open the tournament' : g.started ? 'Follow the scores' : 'See the matches'}</span></button></div>`;
            }
            if (g.closed) return '<div class="k jo-card" role="status"><h2>The list is closed</h2><p class="hint">The matches are being made. One moment…</p></div>';
            if (i >= 0) {
                const place = i < g.places, nth = i - g.places + 1, others = team(g) ? ` with ${esc(data.players[i].name.split(/\s*&\s*/).find(n => key(n) !== key(data.me)))}` : '';
                return `<div class="k jo-card jo-yes"><div class="hrow g16"><span class="jo-tick${place ? '' : ' wait'}">${icon(place ? 'check' : 'clock', 28, 3)}</span><div class="rn"><b class="big">${place ? `You’re in, ${esc(data.me)}` : `You’re waiting, ${esc(data.me)}`}</b><span>${place ? `Number ${i + 1} of ${g.places}${others}` : `${nth === 1 ? 'Next' : `Number ${nth}`} in line. You move up when someone drops out.`}</span></div></div>
                    <div class="hrow g14 jo-two">${data.players[i].mine || data.can ? '<button type="button" class="btn sec" data-act="leave">I can’t make it</button>' : ''}<button type="button" class="btn sec" data-act="other">${icon('user-plus')}<span>Add someone</span></button></div></div>`;
            }
            const label = full ? 'Join the waiting list' : 'I’m in';
            if (!data.me) return `<div class="k jo-card"><h2>Are you playing too?</h2><div class="hrow g14 jo-two"><button type="button" class="btn sec" data-act="who">${icon('check', 22, 3)}<span>Put me on the list</span></button><button type="button" class="btn sec" data-act="other">${icon('user-plus')}<span>Add someone</span></button></div></div>`;
            return `<div class="k jo-card"><h2>${full ? `All ${g.places} places are taken` : 'Are you playing?'}</h2>${full ? '<p class="hint">Join the waiting list, and you play when someone drops out.</p>' : ''}<button type="button" class="btn pri lg" data-act="in">${icon('check', 24, 3)}<span>${label}, ${esc(data.me)}</span></button><div class="hrow g24 wrap"><button type="button" class="link" data-act="who">I’m not ${esc(data.me)}</button><button type="button" class="link" data-act="other">Add someone else</button></div></div>`;
        }
        function tools() {
            const g = data.game, n = data.players.length;
            if (!data.can || g.status === 'cancelled' || g.deleted) return '';
            const link = (a, i, t, cls = '') => `<button type="button" class="item${cls}" data-act="${a}">${icon(i)}<span>${t}</span></button>`;
            return `<section class="jo-tools"><h3>For organisers</h3><div class="hrow g14 wrap"><a class="btn ${n ? 'sec' : 'pri'}" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(message(g, n))}">${icon('share-2')}<span>Send to WhatsApp</span></a><button type="button" class="btn sec" data-act="copy">${icon('copy')}<span>Copy the message</span></button></div>
                ${g.started ? '' : `<div class="jo-more">${g.status === 'drawn' ? link('other', 'user-plus', 'Add a player<small>The matches are made again</small>'.replace('player', team(g) ? 'pair' : 'player')) : ''}${link('edit', 'pencil', 'Change the details<small>Time, place, courts, points</small>')}${g.status === 'drawn' ? link('again', 'refresh-cw', 'Make new matches<small>Same people, different draw</small>') : n >= per(g) ? link('draw', 'play', 'Close the list and make the matches<small>Without waiting for the closing time</small>') : ''}${link('cancel', 'x', 'Cancel the game', ' warn')}</div>`}</section>`;
        }
        function list() {
            const g = data.game, n = data.players.length, playing = data.players.slice(0, g.places), waiting = data.players.slice(g.places), left = g.places - playing.length;
            if (g.status === 'cancelled' || g.deleted) return '';
            const may = p => (g.status === 'open' && !g.closed ? p.mine || data.can : data.can && !g.started);
            const row = (p, i) => `<li class="jo-row"><b class="rk">${i + 1}</b>${K.av(p.name, 40, team(g) ? 'team' : 'player')}<b class="nm">${esc(K.pair(p.name))}</b>${data.me && p.name.split(/\s*&\s*/).some(x => key(x) === key(data.me)) ? '<span class="you">You</span>' : ''}${may(p) ? `<button type="button" class="jo-x" data-off="${esc(p.name)}" aria-label="Take ${esc(K.pair(p.name))} off the list">${icon('x', 20)}</button>` : ''}</li>`;
            const c = Math.min(g.courts, Math.floor(playing.length / per(g))), out = playing.length - c * per(g);
            const fills = !c ? `At least ${unit(g, per(g))} are needed.` : `${g.status === 'drawn' ? 'Playing on' : 'Fills'} ${K.plural(c, 'court')}${out ? `, ${out} sitting out each round` : ''}.`;
            return `<div class="sh"><h2>${g.status === 'drawn' ? unit(g, playing.length) : `${playing.length} of ${g.places} ${playing.length === 1 ? 'is' : 'are'} in`}</h2>${g.status === 'open' && left ? `<span class="hint">${K.plural(left, 'place')} left</span>` : ''}</div>
                <div class="jo-bar" aria-hidden="true"><i style="width:${(100 * playing.length / g.places).toFixed(1)}%"></i></div>
                ${n ? `<ol class="k jo-list">${playing.map(row).join('')}</ol>` : '<div class="empty"><b>Nobody yet</b>Be the first on the list.</div>'}
                ${n || data.can ? `<p class="hint jo-note">${fills}</p>` : ''}
                ${waiting.length ? `<h3>Waiting list</h3><ol class="k jo-list wait">${waiting.map(row).join('')}</ol>` : ''}`;
        }
        function render() {
            if (!data) return;
            const g = data.game;
            // Someone whose name isn't known here starts with choosing it; for organisers the link comes first.
            if (!pick && g.status === 'open' && !g.closed && !data.me && !data.can) pick = { self: true, first: '' };
            if (pick && (g.status === 'cancelled' || g.started || (g.closed && !data.can))) pick = null;
            if (pick && pick.self && g.status === 'drawn') pick = null;
            root.querySelector('.jo-main').classList.toggle('link-first', data.can && !data.players.length);
            K.draw(zone('head'), head()); K.draw(zone('act'), act()); K.draw(zone('tools'), tools()); K.draw(zone('list'), list());
            if (pick) chips();
        }

        /* ---------- doing things ---------- */
        async function send(body, done) {
            if (busy) return;
            busy = true; root.classList.add('busy');
            try { take(await call({ id, ...body })); if (done) done(); }
            catch (e) { K.toast(e.message); load(); }
            finally { busy = false; root.classList.remove('busy'); }
        }
        function take(d) { const was = data && data.game.status; if (d.names) names = d.names; data = d; render(); if (host.changed) host.changed(d, was); }
        function choose(name) {
            const g = data.game;
            if (team(g) && !pick.first) { pick.first = name; query = ''; render(); const q = root.querySelector('[data-q]'); if (q) q.value = ''; return; }
            const self = pick.self, full = team(g) ? `${pick.first} & ${name}` : name;
            send({ action: 'join', name: full, self }, () => { pick = null; query = ''; render(); if (!self) K.toast(`${K.pair(full)} ${team(g) ? 'are' : 'is'} on the list.`); });
        }
        const start = self => { pick = { self, first: '' }; query = ''; render(); };
        const again = 'The matches are made again, so the rounds change for everyone.';
        root.addEventListener('click', async e => {
            const b = e.target.closest('button');
            if (!b || !data) return;
            const g = data.game, d = b.dataset, drawn = g.status === 'drawn';
            if (d.name) return choose(d.name);
            if (d.off) {
                const mine = data.me && data.players.some(p => p.name === d.off && p.name.split(/\s*&\s*/).some(x => key(x) === key(data.me)));
                const next = data.players[g.places], plays = data.players.findIndex(p => p.name === d.off) < g.places;
                if (!await K.ask({ title: mine ? 'Can’t make it?' : `Take ${K.pair(d.off)} off the list?`, text: drawn && plays ? `${next ? `${K.pair(next.name)} plays instead. ` : ''}${again}` : next && plays ? `${K.pair(next.name)} gets the place.` : '', yes: mine ? 'Take me off' : 'Take off' })) return;
                return send({ action: 'leave', name: d.off });
            }
            switch (d.act) {
                case 'in': if (team(g)) { pick = { self: true, first: data.me }; query = ''; return render(); } return send({ action: 'join', name: data.me, self: true });
                case 'who': return start(true);
                case 'other': return start(false);
                case 'back': query = ''; if (pick.first && !(pick.self && pick.first === data.me)) pick.first = ''; else pick = null; return render();
                case 'leave': return root.querySelector(`[data-off="${CSS.escape(data.players[rowOf(data.me)].name)}"]`).click();
                case 'open': return host.go && host.go(g.tournament_id, data.can);
                case 'edit': return host.edit && host.edit(id);
                case 'copy': try { await navigator.clipboard.writeText(message(g, data.players.length)); K.toast('Copied. Paste it into the group.'); } catch (x) { K.tell('Copy this link', address(id)); } return;
                case 'draw': if (await K.ask({ title: 'Close the list now?', text: `The app makes the matches for ${unit(g, Math.min(g.places, data.players.length))}. After that only organisers can change the list.`, yes: 'Make the matches' })) send({ action: 'draw' }); return;
                case 'again': if (await K.ask({ title: 'Make new matches?', text: again, yes: 'Make new matches' })) send({ action: 'draw' }, () => K.toast('The matches are made again.')); return;
                case 'cancel': if (await K.ask({ title: 'Cancel this game?', text: `Everyone with the link sees that it is off.${drawn ? ' The matches are deleted.' : ''} This can’t be undone.`, yes: 'Cancel the game', no: 'Keep it', danger: true })) send({ action: 'cancel' }); return;
            }
        });
        root.addEventListener('input', e => { if ('q' in e.target.dataset) { query = e.target.value; chips(); } });
        root.addEventListener('keydown', e => {
            if (!('q' in e.target.dataset) || e.key !== 'Enter') return;
            e.preventDefault();
            const all = [...root.querySelectorAll('[data-name]')], b = all.find(x => key(x.dataset.name) === key(query)) || (all.length === 1 && query && all[0]);
            if (b) choose(b.dataset.name);
        });

        /* ---------- keeping up with the others ---------- */
        async function load() {
            clearTimeout(timer);
            if (stopped) return;
            let wait = 10000;
            try {
                if (!busy) { const d = await call(null, `?id=${encodeURIComponent(id)}${names ? '' : '&names=1'}`); if (!stopped && !busy) take(d); }
                if (data && data.game.closed && data.game.status === 'open') wait = 2500;
            } catch (e) {
                if (stopped) return;
                if (e.status === 404) { data = null; root.innerHTML = '<div class="empty"><b>This game isn’t here</b>Ask the organiser for a new link.</div>'; return; }
                if (!data) root.querySelector('[data-z=list]').innerHTML = `<div class="empty"><b>The list can’t be loaded</b>${esc(e.message)}</div>`;
            }
            timer = setTimeout(() => (document.visibilityState === 'visible' ? load() : null), wait);
        }
        const awake = () => { if (document.visibilityState === 'visible') load(); };
        document.addEventListener('visibilitychange', awake);
        load();
        return { refresh: load, stop: () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', awake); }, data: () => data };
    }
    return { mount, call, when, what, closing, clock, per, address, message };
})();
