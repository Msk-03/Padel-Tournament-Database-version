/* The page behind the link, for the weekly game and for a single one. It follows the evening: the sign-up
   list, then the matches with the standings, then the results (night.js draws those two). The pages
   week.html and join.html show it, and the app (games.js). It talks to /api/games. */
window.Roster = (() => {
    const K = Kit, { icon, esc, key } = K;
    const team = g => K.isTeam(g.format), per = g => (team(g) ? 2 : 4), unit = (g, n) => K.plural(n, team(g) ? 'pair' : 'player');
    // Courts to have ready for so many players: 1 up to 6, 2 from 7, 3 from 10, 4 from 13, 5 from 17 …
    // A court needs four, so from 7 and from 10 it counts on one or two more to come.
    const courtsFor = n => Math.min(8, n < 7 ? 1 : n < 10 ? 2 : Math.ceil(n / 4));
    const planned = (g, n) => g.courts || courtsFor(n * (team(g) ? 2 : 1));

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
    const clock = (iso, tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)).replace(/\s/g, ' ');
    const dayOf = (iso, tz) => { const p = read(iso, tz); return `${p.weekday} ${p.day} ${p.month}`; };
    const when = g => `${dayOf(g.starts_at, g.tz)}, ${clock(g.starts_at, g.tz)}`;
    // "today at 5:00 PM", "on Tuesday at 5:00 PM", "on Tuesday 19 January at …" when it is further away.
    function soon(iso, tz) {
        const day = dayOf(iso, tz);
        return `${day === dayOf(new Date(), tz) ? 'today' : new Date(iso) - new Date() > 6.5 * 864e5 ? `on ${day}` : `on ${read(iso, tz).weekday}`} at ${clock(iso, tz)}`;
    }
    const closing = g => soon(g.closes_at, g.tz);
    const what = g => `${K.format(g.format).short}${g.courts ? ` on ${K.plural(g.courts, 'court')}` : ''}, to ${g.points} points`;
    // The weekly game goes by its day, "Tue 5 January", unless it was given a name.
    const title = g => (g.week && K.isAuto(g) ? `${dayOf(g.starts_at, g.tz).slice(0, 3)} ${dayOf(g.starts_at, g.tz).split(' ').slice(1).join(' ')}` : g.name);
    const page = file => new URL(file, location.href.split('#')[0]).href;
    const address = g => page(g.week ? 'week.html' : 'join.html?g=' + encodeURIComponent(g.id));
    // What goes to the group. *Stars* make it bold in WhatsApp.
    const message = (g, n) => `*${title(g).replace(/\*/g, '')}*\n${when(g)}${g.place ? `, ${g.place}` : ''}\n`
        + (g.status === 'drawn' ? `The matches for ${unit(g, Math.min(n, g.seats))} are ready:\n` : `${what(g)}${g.places ? `, ${g.places} places` : ''}. The list closes ${closing(g)}.\n\nTap here to say you’re in:\n`) + address(g);
    // The line for the group's description: once, for every week.
    const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const short = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };
    const groupText = w => `Sign-up opens ${DAYS[w.openDay]} ${short(w.openTime)}. Matches ${DAYS[w.playDay]} ${short(w.closeTime)}. Results ${DAYS[w.playDay]} night. Same link every week.\n${page('week.html')}`;

    /* ---------- the view ---------- */
    // where: { week: true } or { id }. host: { go(tournament, organiser), edit(id), settings(), changed(data) }
    function mount(root, where, host = {}) {
        let data = null, names = null, busy = false, stopped = false, timer = null;
        let pick = null;      // choosing a name: { self, first } (first: the partner already chosen, in pair formats)
        let query = '';
        const full = new Map();                                     // tournaments with their matches, by id
        const ui = { game: null, tab: 'matches', round: null, few: false };     // what is on show: tournament of the night, tab on a phone, round, main columns only
        root.innerHTML = '<div class="jo">' + ['head', 'act', 'show', 'tools', 'list'].map(z => `<div data-z="${z}"></div>`).join('') + '</div>';
        const zone = z => root.querySelector(`[data-z=${z}]`);
        const rowOf = name => data.players.findIndex(p => p.name.split(/\s*&\s*/).some(n => key(n) === key(name)));
        const tours = () => data.tours.map(t => full.get(t.id)).filter(Boolean);
        const matchDay = () => data.phase === 'matches', oldNews = () => ['results', 'idle', 'cancelled', 'deleted', 'off'].includes(data.phase);
        const nextUp = () => { const w = data.week; return w && w.next ? `<p class="hint jo-next">${w.nextSkipped ? `No game on ${K.weekday(w.skipped[0])}. ` : ''}<b>Next sign-up</b> opens ${soon(w.next, w.tz)}.</p>` : ''; };
        // Which tournament of the night is on show: the one being played, until another is chosen.
        const shown = () => { const l = tours(), live = l.findIndex(t => !t.isFinished); return ui.game !== null && (ui.game === 'all' || l[ui.game]) ? ui.game : matchDay() && live >= 0 ? live : null; };

        function head() {
            const g = data.game, l = tours(), line = (i, t) => `<li class="li">${icon(i)}<span>${esc(t)}</span></li>`, at = shown();
            const h = (over, big, lead) => `${over ? `<p class="jo-over">${esc(over)}</p>` : ''}<h1 class="h1${big.length > 14 ? ' long' : ''}">${esc(big)}</h1>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}`;
            if (matchDay() && l.length) {
                const t = l[at === 'all' || at === null ? l.length - 1 : at];
                if (t.isFinished) return h(K.weekday(t.date), `Game ${l.indexOf(t) + 1}`, Night.headline([t], { game: 0 }));
                return h(`${g ? when(g) : K.weekday(t.date)}${g && g.place ? `, ${g.place}` : ''}`, Night.roundTitle(t, ui.round), data.late ? 'Scores still to come. The results go final when they’re in.' : Night.facts(t));
            }
            if (oldNews() && l.length) {
                const lead = Night.headline(l, { game: at });
                if (data.phase === 'results' && !data.final) return h(K.weekday(l[0].date), `Game ${l.length} is finished`, lead);
                return h(K.weekday(l[0].date), data.phase === 'results' ? 'Final results' : 'Last results', lead);
            }
            if (!g || oldNews()) return h('', data.phase === 'cancelled' && g ? title(g) : 'Padel', '');
            return `${h('', title(g), '')}<ul class="jo-facts">${line('calendar', title(g) === g.name ? when(g) : `${clock(g.starts_at, g.tz)}${data.players.length >= per(g) ? `, ${K.plural(planned(g, Math.min(g.seats, data.players.length)), 'court')}` : ''}${g.places ? `, ${g.places} places` : ''}`)}${g.place ? line('flag', g.place) : ''}${line('layers', what(g))}${data.phase === 'signup' ? line('clock', g.past || new Date(g.closes_at) <= new Date(data.now) ? `Sign-up stays open until ${team(g) ? '2 pairs' : '4 players'} are in` : `Sign-up closes ${closing(g)}`) : ''}</ul>`;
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
        const card = (h, text, buttons = '') => `<div class="k jo-card"><h2>${h}</h2>${text ? `<p class="hint">${text}</p>` : ''}${buttons ? `<div class="hrow g14 wrap">${buttons}</div>` : ''}</div>`;
        const button = (act, text, ic, main) => `<button type="button" class="btn ${main ? 'pri' : 'sec'}" data-act="${act}">${ic ? icon(ic) : ''}<span>${text}</span></button>`;
        function act() {
            const g = data.game, w = data.week, l = tours(), i = data.me && g ? rowOf(data.me) : -1;
            if (pick) return picker();
            if (data.phase === 'cancelled') return g.week ? card(`No padel on ${esc(dayOf(g.starts_at, g.tz))}`, 'This week is skipped.', data.can && new Date(g.starts_at) > new Date(data.now) ? button('unskip', 'Play after all', 'undo-2') : '') : card('This game is cancelled', 'Ask the organiser about the next one.');
            if (data.phase === 'off') return card('There is no weekly game', data.can ? 'Switch it on in the weekly settings, and the sign-up opens by itself every week.' : 'Ask the organiser about the next one.', data.can ? button('settings', 'Weekly settings', 'settings', true) : '');
            if (data.phase === 'deleted' && !w) return card('This tournament was deleted', 'Ask the organiser about the next one.');
            if (data.phase === 'idle' || data.phase === 'deleted') return card(`Sign-up opens ${soon(w.next, w.tz)}`, `${w.nextSkipped ? `There is no game on ${esc(K.weekday(w.skipped[0]))}. ` : ''}Then tap your name here to say you’re in.`);
            if (data.phase === 'results') {
                const t = l[l.length - 1];
                return data.can && !data.final && t ? card('Play one more?', `Same ${esc(Night.facts(t))}. You can change these next.`, button('more', 'Yes, play one more', 'play', true) + button('over', 'No, show the results')) : '';
            }
            if (matchDay()) {
                const t = l.find(x => !x.isFinished);
                if (data.can) return t && !data.late ? `<div class="hrow g14 wrap jo-go">${button('open', g.started ? 'Enter the scores' : 'Open the tournament', 'play', true)}</div>` : t ? card('Scores still to come', 'Enter the last scores, or end the tournament, and the results go final.', button('open', 'Enter the scores', 'play', true)) : '';
                if (g.started || i < 0) return '';
                return i < g.seats ? card(`You’re in, ${esc(data.me)}`, `The matches are ready. First one ${soon(g.starts_at, g.tz)}.`, data.players[i].mine ? button('leave', 'I can’t make it') : '')
                    : card(`You’re waiting, ${esc(data.me)}`, 'All places are taken. You play when someone drops out before the first score.', data.players[i].mine ? button('leave', 'Take me off') : '');
            }
            if (data.phase === 'drawing') return '<div class="k jo-card" role="status"><h2>The list is closed</h2><p class="hint">The matches are being made. One moment…</p></div>';
            const full = data.players.length >= g.seats;
            if (i >= 0) {
                const place = i < g.seats, nth = i - g.seats + 1, others = team(g) ? ` with ${esc(data.players[i].name.split(/\s*&\s*/).find(n => key(n) !== key(data.me)))}` : '';
                return `<div class="k jo-card jo-yes"><div class="hrow g16"><span class="jo-tick${place ? '' : ' wait'}">${icon(place ? 'check' : 'clock', 28, 3)}</span><div class="rn"><b class="big">${place ? `You’re in, ${esc(data.me)}` : `You’re waiting, ${esc(data.me)}`}</b><span>${place ? `Number ${i + 1}${g.places ? ` of ${g.places}` : ' on the list'}${others}` : `${nth === 1 ? 'Next' : `Number ${nth}`} in line. You move up when someone drops out.`}</span></div></div>
                    <div class="hrow g14 jo-two">${data.players[i].mine || data.can ? '<button type="button" class="btn sec" data-act="leave">I can’t make it</button>' : ''}<button type="button" class="btn sec" data-act="other">${icon('user-plus')}<span>Add someone</span></button></div></div>`;
            }
            const label = full ? 'Join the waiting list' : 'I’m in';
            if (!data.me) return `<div class="k jo-card"><h2>Are you playing too?</h2><div class="hrow g14 jo-two"><button type="button" class="btn sec" data-act="who">${icon('check', 22, 3)}<span>Put me on the list</span></button><button type="button" class="btn sec" data-act="other">${icon('user-plus')}<span>Add someone</span></button></div></div>`;
            return `<div class="k jo-card"><h2>${full ? `All ${g.seats} places are taken` : 'Are you playing?'}</h2>${full ? '<p class="hint">Join the waiting list, and you play when someone drops out.</p>' : ''}<button type="button" class="btn pri lg" data-act="in">${icon('check', 24, 3)}<span>${label}, ${esc(data.me)}</span></button><div class="hrow g24 wrap"><button type="button" class="link" data-act="who">I’m not ${esc(data.me)}</button><button type="button" class="link" data-act="other">Add someone else</button></div></div>`;
        }
        function tools() {
            const g = data.game, w = data.week, n = data.players.length, ph = data.phase;
            if (!data.can || (!w && ['cancelled', 'deleted'].includes(ph))) return '';
            const item = (a, i, t, sub = '', cls = '') => `<button type="button" class="item${cls}" data-act="${a}">${icon(i)}<span>${t}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
            const open = ph === 'signup' || ph === 'drawing', fresh = matchDay() && !g.started, change = open || fresh;
            const wa = (text, main) => `<a class="btn ${main ? 'pri' : 'sec'}" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">${icon('share-2')}<span>Send to WhatsApp</span></a>`;
            const top = w ? (ph === 'off' ? '' : `<div class="hrow g14 wrap">${button('copygroup', 'Copy text for the group', 'copy')}${open || fresh ? wa(message(g, n)) : ''}</div>`) : open || matchDay() ? `<div class="hrow g14 wrap">${wa(message(g, n), !n)}${button('copy', 'Copy the message', 'copy')}</div>` : '';
            const list = [
                fresh ? item('other', 'user-plus', `Add a ${team(g) ? 'pair' : 'player'}`, 'The matches are made again') : '',
                change ? item('edit', 'pencil', w ? 'Change this week' : 'Change the details', 'Courts, places, time, format, points') : '',
                fresh ? item('again', 'refresh-cw', 'Make new matches', 'Same people, different draw') : open && n >= per(g) ? item('draw', 'play', 'Close the list and make the matches', 'Without waiting for the closing time') : '',
                ph === 'results' && data.final && !data.last ? item('more', 'play', 'Play one more', 'Another game for the same evening') : '',
                change && !w ? item('cancel', 'x', 'Cancel the game', '', ' warn') : '',
                w && change ? item('skip', 'x', 'Skip this week', 'The link says so and shows the last results', ' warn') : '',
                w && w.on && !change && !matchDay() ? (w.nextSkipped ? item('unskipnext', 'undo-2', `Play on ${K.weekday(w.skipped[0])} after all`) : item('skipnext', 'x', 'Skip next week', 'No sign-up opens for it', ' warn')) : '',
                w && ph !== 'off' ? item('settings', 'settings', 'Weekly settings', 'Days, times and the usual format') : ''].join('');
            return top || list ? `<section class="jo-tools"><h3>For organisers</h3>${top}${list ? `<div class="jo-more">${list}</div>` : ''}</section>` : '';
        }
        // How many courts the list needs, and what a missing player means.
        function courtLine(g, playing) {
            const n = playing.length * (team(g) ? 2 : 1), can = Math.floor(n / 4), want = planned(g, playing.length), c = Math.min(g.courts || 8, can), out = n - c * 4;
            const rest = out ? `, ${out} sitting out each round` : '';
            if (!c) return `At least ${team(g) ? '2 pairs' : '4 players'} are needed.`;
            if (g.status === 'drawn') return `Playing on ${K.plural(c, 'court')}${rest}.`;
            if (want > can) return `${K.plural(want, 'court')} from ${n} players. ${K.plural(want * 4 - n, 'more player')} ${want * 4 - n === 1 ? 'fills' : 'fill'} ${want - can > 1 ? 'them' : want === 2 ? 'the second' : 'the last one'}; without ${want * 4 - n === 1 ? 'that one' : 'them'} the matches are on ${K.plural(c, 'court')}${rest}.`;
            return `${n} players fill ${K.plural(c, 'court')}${rest}.`;
        }
        function list() {
            const g = data.game;
            if (!g || !(data.phase === 'signup' || data.phase === 'drawing' || (matchDay() && !g.started))) return '';
            const n = data.players.length, playing = data.players.slice(0, g.seats), waiting = data.players.slice(g.seats), left = g.places - playing.length, open = data.phase === 'signup', c = planned(g, playing.length);
            const me = p => data.me && p.name.split(/\s*&\s*/).some(x => key(x) === key(data.me));
            const row = (p, i) => { const may = p.mine || data.can, name = esc(K.pair(p.name)); return `<li class="jo-row"><b class="rk">${i + 1}</b>${K.av(p.name, 40, team(g) ? 'team' : 'player')}${may && me(p) ? `<button type="button" class="nm" data-off="${esc(p.name)}">${name}</button><span class="you">You</span>` : `<b class="nm">${name}</b>`}${may ? `<button type="button" class="jo-x" data-off="${esc(p.name)}" aria-label="Take ${name} off the list">${icon('x', 20)}</button>` : ''}</li>`; };
            return `<div class="sh"><h2>${!open ? 'Who’s playing' : g.places ? `${playing.length} of ${g.places} ${playing.length === 1 ? 'is' : 'are'} in` : n ? `${n} ${n === 1 ? 'is' : 'are'} in` : 'Who’s in'}</h2><span class="hint">${open && g.places && left ? `${K.plural(left, 'place')} left` : n >= per(g) ? K.plural(open ? c : Math.min(g.courts || 8, Math.floor(playing.length / per(g))), 'court') : ''}</span></div>
                ${g.places && open ? `<div class="jo-bar" aria-hidden="true"><i style="width:${(100 * playing.length / g.places).toFixed(1)}%"></i></div>` : '<div style="height:16px"></div>'}
                ${n ? `<ol class="k jo-list">${playing.map(row).join('')}</ol>` : '<div class="empty"><b>Nobody yet</b>Be the first on the list.</div>'}
                <p class="hint jo-note">${courtLine(g, playing)}</p>
                ${data.players.some(p => p.mine && me(p)) ? '<p class="hint jo-note">Can’t make it any more? Tap your name to leave the list.</p>' : ''}
                ${waiting.length ? `<h3>Waiting list</h3><ol class="k jo-list wait">${waiting.map(row).join('')}</ol>` : ''}`;
        }
        // The matches or the results.
        function show() {
            const l = tours(), at = shown();
            if (!l.length) return data.tours.length && (matchDay() || oldNews()) ? '<p class="hint">Loading…</p>' : data.phase === 'results' ? '' : oldNews() ? nextUp() : '';
            if (matchDay()) {
                const i = at === 'all' || at === null ? l.length - 1 : at, t = l[i];
                const games = l.length > 1 ? `<div class="nt-tabs"><div class="seg" role="group" aria-label="Game">${l.map((x, k) => `<button type="button" aria-pressed="${k === i}" data-game="${k}">Game ${k + 1}</button>`).join('')}</div></div>` : '';
                return games + (t.isFinished ? Night.results([t], { game: 0, few: ui.few }) : Night.matches(t, ui));
            }
            return oldNews() ? Night.results(l, { game: at, few: ui.few }, { more: data.phase === 'results' && data.final ? nextUp() : '' }) : '';
        }
        function render() {
            if (!data) return;
            const g = data.game, open = data.phase === 'signup', jo = root.querySelector('.jo');
            // Someone whose name isn't known here starts with choosing it; for organisers the link comes first.
            if (!pick && open && !data.me && !data.can) pick = { self: true, first: '' };
            if (pick && !open && !(data.can && !pick.self && matchDay() && !g.started)) pick = null;
            jo.classList.toggle('link-first', open && data.can && !data.players.length && !data.week);
            jo.classList.toggle('wide', !open && data.phase !== 'drawing');
            K.draw(zone('head'), head()); K.draw(zone('act'), act()); K.draw(zone('show'), show()); K.draw(zone('tools'), tools()); K.draw(zone('list'), list());
            root.querySelectorAll('.under').forEach(u => { u.hidden = !matchMedia('(max-width: 759px)').matches; });
            if (pick) chips();
        }

        /* ---------- doing things ---------- */
        async function send(body, done, fail) {
            if (busy) return;
            busy = true; root.classList.add('busy');
            try { take(await call({ ...where, ...body })); if (done) done(); }
            catch (e) { if (fail) fail(e); else { K.toast(e.message); load(); } }
            finally { busy = false; root.classList.remove('busy'); }
        }
        function take(d) {
            const was = data && data.phase;
            if (d.names) names = d.names;
            K.setNames([...(names || []), ...d.players.flatMap(p => p.name.split(/\s*&\s*/))]);
            if (data && (was !== d.phase || data.tours.length !== d.tours.length)) Object.assign(ui, { game: null, round: null });
            data = d; render(); fetchTours();
            if (host.changed) host.changed(d, was);
        }
        // The tournaments themselves: only the ones that are new here or have changed.
        async function fetchTours() {
            const need = data.tours.filter(t => !full.has(t.id) || full.get(t.id).updatedAt !== t.updated_at).map(t => t.id);
            if (!need.length) return;
            try {
                const r = await fetch('api/tournaments?ids=' + need.map(encodeURIComponent).join(','), { cache: 'no-store' });
                if (!r.ok) return;
                ((await r.json()).tournaments || []).forEach(t => full.set(t.id, cleanRecord(t)));
                if (!stopped) render();
            } catch (e) { /* the next look tries again */ }
        }
        // One more tournament for tonight: who stays, then the server makes it.
        function more() {
            const l = tours(), t = l[l.length - 1];
            Night.staying(t, l.length, names, choice => new Promise((ok, no) => send({ action: 'more', ...choice }, () => { ok(); K.toast(`Game ${l.length + 1} is ready.`); if (host.go) host.go(data.tours[data.tours.length - 1].id, true); }, no)));
        }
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
            const g = data.game, d = b.dataset, drawn = !!g && g.status === 'drawn';
            if (d.tab) { ui.tab = d.tab; return render(); }
            if (d.game) { ui.game = d.game === 'all' ? 'all' : +d.game; ui.round = null; return render(); }
            if (d.round) { ui.round = +d.round; return render(); }
            if (d.few !== undefined) { ui.few = !!d.few; return render(); }
            if (d.name) return choose(d.name);
            if (d.off) {
                const mine = data.me && data.players.some(p => p.name === d.off && p.name.split(/\s*&\s*/).some(x => key(x) === key(data.me)));
                const next = data.players[g.seats], plays = data.players.findIndex(p => p.name === d.off) < g.seats;
                if (!await K.ask({ title: mine ? 'Can’t make it?' : `Take ${K.pair(d.off)} off the list?`, text: drawn && plays ? `${next ? `${K.pair(next.name)} plays instead. ` : ''}${again}` : next && plays ? `${K.pair(next.name)} gets the place.` : '', yes: mine ? 'Take me off' : 'Take off' })) return;
                return send({ action: 'leave', name: d.off });
            }
            switch (d.act) {
                case 'in': if (team(g)) { pick = { self: true, first: data.me }; query = ''; return render(); } return send({ action: 'join', name: data.me, self: true });
                case 'who': return start(true);
                case 'other': return start(false);
                case 'back': query = ''; if (pick.first && !(pick.self && pick.first === data.me)) pick.first = ''; else pick = null; return render();
                case 'leave': return root.querySelector(`[data-off="${CSS.escape(data.players[rowOf(data.me)].name)}"]`).click();
                case 'open': { const t = data.tours.find(x => !x.finished) || data.tours[data.tours.length - 1]; return host.go && host.go(t.id, data.can); }
                case 'edit': return host.edit && host.edit(g.id);
                case 'settings': return host.settings && host.settings();
                case 'more': return more();
                case 'over': return send({ action: 'over' }, () => K.toast('The night is over. These are the final results.'));
                case 'picture': { const l = tours(), at = shown(), t = matchDay() && l[at === 'all' || at === null ? l.length - 1 : at]; return t ? Night.picture([t], { game: 0 }, () => address(g)) : Night.picture(l, { game: at }, () => (g || data.week ? page(data.week ? 'week.html' : 'join.html?g=' + encodeURIComponent(g.id)) : '')); }
                case 'skip': if (await K.ask({ title: 'Skip this week?', text: `The link says there is no padel this week and shows the last results.${drawn ? ' The matches are deleted.' : ''}`, yes: 'Skip this week', no: 'Keep it', danger: true })) send({ action: 'skip' }); return;
                case 'skipnext': return send({ action: 'skip', next: true }, () => K.toast('Next week is skipped.'));
                case 'unskip': return send({ action: 'unskip' });
                case 'unskipnext': return send({ action: 'unskip', next: true });
                case 'copygroup': try { await navigator.clipboard.writeText(groupText(data.week)); K.toast('Copied. Paste it into the group’s description.'); } catch (x) { K.tell('Copy this link', page('week.html')); } return;
                case 'copy': try { await navigator.clipboard.writeText(message(g, data.players.length)); K.toast('Copied. Paste it into the group.'); } catch (x) { K.tell('Copy this link', address(g)); } return;
                case 'draw': if (await K.ask({ title: 'Close the list now?', text: `The app makes the matches for ${unit(g, Math.min(g.seats, data.players.length))}. After that only organisers can change the list.`, yes: 'Make the matches' })) send({ action: 'draw' }); return;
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
                if (!busy) { const d = await call(null, `?${where.week ? 'week=1' : 'id=' + encodeURIComponent(where.id)}${names ? '' : '&names=1'}`); if (!stopped && !busy) take(d); }
                if (data && data.phase === 'drawing') wait = 2500;
            } catch (e) {
                if (stopped) return;
                if (e.status === 404) { data = null; root.innerHTML = '<div class="empty"><b>This game isn’t here</b>Ask the organiser for a new link.</div>'; return; }
                if (!data) zone('head').innerHTML = `<div class="empty"><b>The list can’t be loaded</b>${esc(e.message)}</div>`;
            }
            timer = setTimeout(() => (document.visibilityState === 'visible' ? load() : null), wait);
        }
        const awake = () => { if (document.visibilityState === 'visible') load(); };
        document.addEventListener('visibilitychange', awake);
        const wide = matchMedia('(max-width: 759px)');
        wide.addEventListener('change', render);
        load();
        return { refresh: load, more, stop: () => { stopped = true; clearTimeout(timer); wide.removeEventListener('change', render); document.removeEventListener('visibilitychange', awake); }, data: () => data };
    }
    return { mount, call, when, what, title, closing, soon, clock, per, courtsFor, planned, DAYS, short };
})();
