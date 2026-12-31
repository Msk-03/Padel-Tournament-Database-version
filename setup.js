/* New tournament, in three steps: format, players, courts and points. */
window.SetupPage = (() => {
    const K = Kit, { icon, esc, key } = K;
    const root = document.getElementById('new-screen');
    const POINTS = [8, 16, 20, 24, 32], MAX_COURTS = 8, MANY = 28;
    let s = null;      // what has been chosen so far
    let step = 1, query = '', everyone = false;

    function fresh() {
        const last = getSavedTournaments().filter(t => !t.recorded).sort((a, b) => String(b.id).localeCompare(String(a.id)))[0];
        const format = last && K.FORMATS[last.format] ? last.format : 'super-mexicano';
        s = { format, players: [], pairs: [], half: null, courts: null, points: last && POINTS.includes(last.maxPoints) ? last.maxPoints : 16, name: null, date: null };
        query = ''; everyone = false;
    }
    const team = () => K.isTeam(s.format), way = () => K.WAYS.find(w => w.solo === s.format || w.team === s.format);
    const entries = () => (team() ? s.pairs : s.players), per = () => (team() ? 2 : 4), most = () => (team() ? 16 : 32);
    const unit = n => K.plural(n, team() ? 'pair' : 'player');
    const fills = () => Math.min(MAX_COURTS, Math.floor(entries().length / per()));
    // Hybrid takes at most three extra players; the other formats can leave as many out as there are.
    const fewest = () => (s.format === 'hybrid' ? Math.max(1, Math.ceil((entries().length - 3) / 4)) : 1);
    const courts = () => Math.max(fewest(), Math.min(fills(), s.courts || fills()));
    const enough = () => entries().length >= per();
    const date = () => s.date || K.today();
    // A tournament can be planned up to a year ahead.
    const latest = () => { const t = new Date(); return K.today(new Date(t.getFullYear() + 1, t.getMonth(), t.getDate())); };
    const dateFits = d => /^\d{4}-\d\d-\d\d$/.test(d) && d >= K.earliest() && d <= latest();
    const name = () => (s.name !== null ? s.name : `${K.format(s.format).short}, ${K.parts(date()).d} ${K.MONTHS[K.parts(date()).m - 1]}`);
    const sitting = () => { const out = entries().length - courts() * per(); return out ? `${out} sitting out each round` : 'so nobody sits out'; };

    /* ---------- who has played before ---------- */
    function known() {
        const out = new Map(), pairs = new Map();
        for (const t of getSavedTournaments()) for (const p of K.people(t)) {
            if (!p || !p.name) continue;
            const two = String(p.name).split(/\s*&\s*/).filter(Boolean), stamp = t.date || '';
            if (K.isTeam(t.format) && !pairs.has(key(p.name))) pairs.set(key(p.name), titleCaseName(p.name));
            if (K.isTeam(t.format) && two.length !== 2) continue;
            for (const n of K.isTeam(t.format) ? two : [p.name]) {
                const o = out.get(key(n)) || { name: titleCaseName(n), last: '', n: 0 };
                o.n++; if (stamp > o.last) o.last = stamp;
                out.set(key(n), o);
            }
        }
        return { players: [...out.values()], pairs: [...pairs.values()] };
    }
    // The last group that played this way: "Same 7 as yesterday".
    function lastGroup() {
        const t = getSavedTournaments().filter(t => K.isTeam(t.format) === team() && K.people(t).length >= per())
            .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
        if (!t) return null;
        return { names: K.people(t).map(p => titleCaseName(p.name)), when: K.when(t.date).replace(/^on /, 'on ') };
    }

    /* ---------- pieces ---------- */
    function steps() {
        const names = ['Format', 'Players', 'Courts'], open = [true, true, enough()];
        return `<nav class="steps" aria-label="Steps">${names.map((n, i) => `${i ? '<span class="sl"></span>' : ''}<button type="button" class="st${i + 1 === step ? ' on' : i + 1 < step ? ' done' : ''}" data-step="${i + 1}"${open[i] ? '' : ' disabled'}${i + 1 === step ? ' aria-current="step"' : ''}><span class="sn">${i + 1 < step ? icon('check', 18, 3) : i + 1}</span><span>${n}</span></button>`).join('')}</nav>`;
    }
    const li = (i, t) => `<li class="li">${icon(i)}<span>${t}</span></li>`;
    const panel = (art, title, lines, buttons) => `<aside class="table"><div class="scene">${art}</div><h2 class="tt">${title}</h2><ul class="col g12">${lines.join('')}</ul><div class="hrow foot">${buttons}</div></aside>`;
    const phoneBar = (title, line, button) => `<div class="mfoot"><div class="rn"><b>${title}</b><span>${line}</span></div>${button}</div>`;
    const tick = '<span class="tick">' + icon('check', 18, 3) + '</span>';

    function formatStep() {
        const f = K.format(s.format), t = team(), w = way();
        const art = w.art, bullets = f.bullets(Math.max(2, fills()));
        return `<div class="new"><div>${steps()}
            <h1 class="h1">How do you want to play?</h1>
            <h3 id="partners" class="only-wide">Partners</h3>
            <div class="picks2" role="radiogroup" aria-labelledby="partners">
                ${[[false, 'rotate', 'New partner each round', 'Points count for each player.'], [true, 'pair', 'Same partner all night', 'Points count for each pair.']].map(([v, a, b, c]) =>
                    `<button type="button" class="k pick2${t === v ? ' on' : ''}" role="radio" aria-checked="${t === v}" data-partner="${v ? 'team' : 'solo'}">${Art.img(a)}<span class="rn"><b>${b}</b><span>${c}</span></span>${tick}</button>`).join('')}
            </div>
            <h3 id="who">Who plays who</h3>
            <div class="picks" role="radiogroup" aria-labelledby="who">
                ${K.WAYS.map(x => `<button type="button" class="k pick${x === w ? ' on' : ''}" role="radio" aria-checked="${x === w}" data-way="${x.id}">${Art.img(x.art)}<span class="txt"><b>${x.title}</b><span class="only-wide" style="display:block">${x.text}</span><span class="only-phone">${x.padel}</span></span>${tick}</button>`).join('')}
                <button type="button" class="k pick" data-compare><span class="hq">${icon('circle-help', 36, 2)}</span><span class="txt"><b>Not sure?</b><span>Compare the formats side by side.</span></span></button>
            </div></div>
            ${panel(Art.img(art, 'width:460px;height:394px'), esc(f.name.replace('Standard ', '')), bullets.map(b => li(b[0], b[1])), '<button type="button" class="btn pri lg grow" data-step="2">Choose players</button>')}
            ${phoneBar(esc(f.short), t ? 'Same partner all night' : 'New partner every round', '<button type="button" class="btn pri" data-step="2">Next</button>')}</div>`;
    }

    function playersStep() {
        const t = team(), n = entries().length, k = known(), again = lastGroup();
        const q = key(query), taken = new Set(t ? s.pairs.flatMap(p => p.split(' & ').map(key)) : s.players.map(key));
        const all = new Map(k.players.map(p => [key(p.name), p]));
        (t ? s.pairs.flatMap(p => p.split(' & ')) : s.players).concat(s.half || []).forEach(x => { if (!all.has(key(x))) all.set(key(x), { name: x, last: '9', n: 0 }); });
        let list = [...all.values()];
        // A long list starts with the people who played most recently.
        const cut = !q && !everyone && list.length > MANY;
        if (cut) { const keep = new Set([...list].sort((a, b) => b.last.localeCompare(a.last) || b.n - a.n).slice(0, MANY - 4).map(p => key(p.name))); list = list.filter(p => keep.has(key(p.name)) || taken.has(key(p.name)) || key(s.half) === key(p.name)); }
        if (t) list = list.filter(p => !taken.has(key(p.name)));
        list = list.filter(p => !q || key(p.name).includes(q)).sort((a, b) => a.name.localeCompare(b.name));
        const typed = titleCaseName(cleanText(query)), exact = q && all.has(q), full = n >= most();
        const tile = p => {
            const on = !t && taken.has(key(p.name)), wait = t && key(s.half) === key(p.name);
            return `<button type="button" class="k chip${on ? ' on' : ''}${wait ? ' wait' : ''}" aria-pressed="${on || wait}" data-player="${esc(p.name)}"${full && !on ? ' disabled' : ''}>${on ? `<span class="av" style="width:40px;height:40px">${icon('check', 22, 3.4)}</span>` : K.av(p.name, 40)}<b>${esc(p.name)}</b></button>`;
        };
        const add = !q ? `<button type="button" class="k chip add" data-new>${`<span class="av" style="width:40px;height:40px">${icon('user-plus', 20)}</span>`}<b>New player</b></button>`
            : exact || full ? '' : (t && /&| and /i.test(query) ? `<button type="button" class="k chip two add" data-addpair><span class="av" style="width:40px;height:40px">${icon('user-plus', 20)}</span><b>Add the pair ${esc(K.pair(typed))}</b></button>`
                : `<button type="button" class="k chip two add" data-add><span class="av" style="width:40px;height:40px">${icon('user-plus', 20)}</span><b>Add ${esc(typed)}</b></button>${t ? `<button type="button" class="k chip two add" data-addpair><span class="av" style="width:40px;height:40px">${icon('users', 20)}</span><b>${esc(typed)} is a pair’s name</b></button>` : ''}`);
        const c = fills(), out = n - c * per();
        const line = !enough() ? `Pick at least ${per() === 4 ? '4' : '2 pairs'} to start` : `Fills ${K.plural(c, 'court')}, ${out ? `${out} sitting out each round` : 'so nobody sits out'}`;
        const earlier = t ? k.pairs.filter(p => !s.pairs.some(x => key(x) === key(p)) && !p.split(' & ').some(x => taken.has(key(x))) && (!q || key(p).includes(q))).slice(0, 8) : [];
        const next = `<button type="button" class="btn pri lg grow" data-step="3"${enough() ? '' : ' disabled'}>Set up courts</button>`;
        return `<div class="new"><div>${steps()}
            <h1 class="h1" style="margin-bottom:26px">Who’s playing?</h1>
            <div class="hrow g16 wrap"><label class="field grow" style="flex:1 1 260px">${icon('search', 22, 2.2, 'mu')}<span class="sr-only">Find or add a player</span><input type="search" id="new-search" value="${esc(query)}" placeholder="${matchMedia('(max-width: 759px)').matches ? 'Find or add a name' : 'Find a player, or type a new name'}" autocomplete="off" autocapitalize="words" enterkeyhint="done" maxlength="60"></label>
                ${again ? `<button type="button" class="btn sec quick" data-again>${icon('history')}<span>Same ${again.names.length} as ${again.when}</span></button>` : ''}<button type="button" class="btn sec quick" data-invite>${icon('users')}<span>Let players sign up</span></button></div>
            ${t && s.pairs.length ? `<h3>Pairs</h3><div class="chips">${s.pairs.map(p => `<button type="button" class="k chip two on" aria-pressed="true" data-unpair="${esc(p)}"><span class="av" style="width:40px;height:40px">${icon('check', 22, 3.4)}</span><b>${esc(K.pair(p))}</b></button>`).join('')}</div>` : ''}
            ${earlier.length ? `<h3>Pairs from before</h3><div class="chips">${earlier.map(p => `<button type="button" class="k chip two" data-pair="${esc(p)}"${full ? ' disabled' : ''}>${K.av(p, 40, 'team')}<b>${esc(K.pair(p))}</b></button>`).join('')}</div>` : ''}
            <h3>${t ? (s.half ? `Now tap ${esc(s.half)}’s partner` : 'Tap two partners, one after the other') : 'Tap everyone who’s here'}</h3>
            <div class="chips">${list.map(tile).join('')}${add}</div>
            ${cut ? `<p style="margin-top:22px"><button type="button" class="link" data-everyone>Show all ${all.size} names</button></p>` : ''}
            ${full ? `<p class="hint" style="margin-top:18px">${most()} is the most one tournament can take.</p>` : ''}</div>
            ${panel(Art.img(`table:${Math.max(0, n)}${t ? 'p' : ''}`, 'width:500px;height:442px'), unit(n), [li(enough() ? 'check' : 'info', line), li('users', per() === 4 ? '4 is the fewest you can start with' : '2 pairs is the fewest you can start with')], `<button type="button" class="btn sec lg" data-step="1">Back</button>${next}`)}
            ${phoneBar(unit(n), !enough() ? `Pick at least ${per() === 4 ? '4' : '2 pairs'}` : `Fills ${K.plural(c, 'court')}${out ? `, ${out} sit out` : ''}`, `<button type="button" class="btn pri" data-step="3"${enough() ? '' : ' disabled'}>Next</button>`)}</div>`;
    }

    function courtsStep() {
        const n = entries().length, c = courts(), f = K.format(s.format), own = s.courts && s.courts !== fills();
        const away = !!window.CloudSync && CloudSync.state.api === 'up' && !CloudSync.canWrite();
        const why = own ? `You have ${unit(n)}, ${sitting()}.` : `We picked ${c} because you have ${unit(n)}. Each court takes ${team() ? '2 pairs' : '4'}.`;
        const rounds = s.format === 'americano' ? Pairings.roundCount(n, c) : s.format === 'team-americano' ? teamAmericanoRounds(n) : 0;
        return `<div class="new"><div class="roomy">${steps()}
            <h1 class="h1">Courts and points</h1>
            <div class="only-phone" style="justify-content:center;height:260px;overflow:hidden">${Art.img(`pair-courts:${c}`, 'width:330px;height:292px;margin:-14px 0 -6px')}</div>
            <h3 class="only-wide" style="display:block">How many courts?</h3>
            <div class="hrow courts-row" style="gap:20px"><button type="button" class="key big" data-courts="-1" aria-label="One court fewer"${c <= fewest() ? ' disabled' : ''}>${icon('minus', 30, 3)}</button><div class="num" aria-live="polite"><b>${c}</b><span>${c === 1 ? 'court' : 'courts'}</span></div><button type="button" class="key big" data-courts="1" aria-label="One court more"${c >= fills() ? ' disabled' : ''}>${icon('plus', 30, 3)}</button><p class="hint only-wide" style="display:block;margin-left:16px;max-width:320px">${why}</p></div>
            <h3 id="points">Points in each match</h3>
            <div class="hrow g14 pts" role="radiogroup" aria-labelledby="points">${POINTS.map(p => `<button type="button" class="key pt${p === s.points ? ' on' : ''}" role="radio" aria-checked="${p === s.points}" data-points="${p}">${p}</button>`).join('')}</div>
            <p class="hint" style="margin-top:22px">The two scores in a match always add up to ${s.points}.</p>
            <h3>Name and date</h3>
            <div class="wrap g16"><label class="field" style="flex:2 1 300px"><span class="sr-only">Name</span><input type="text" id="new-name" value="${esc(name())}" maxlength="80" autocomplete="off">${icon('pencil', 20)}</label><label class="field" style="flex:1 1 200px"><span class="sr-only">Date</span><input type="date" min="${K.earliest()}" max="${latest()}" id="new-date" value="${date()}"></label></div>
            ${away ? '<p class="hint" style="margin-top:22px">You are not logged in, so this tournament stays on this device. <button type="button" class="link" data-login>Log in</button></p>' : ''}
            <p class="field-error" id="new-error" role="alert" hidden></p></div>
            ${panel(Art.img(`pair-courts:${c}`, 'width:452px;height:400px'), 'Ready when you are', [li('layers', `${esc(f.name.replace('Standard ', ''))}, ${team() ? 'same partner all night' : 'new partner every round'}`), li('users', `${unit(n)} on ${K.plural(c, 'court')}`), li('trophy', `${s.points} points in each match`), rounds ? li('clock', `${K.plural(rounds, 'round')}, played in any order`) : ''], '<button type="button" class="btn sec lg" data-step="2">Back</button><button type="button" class="btn pri lg grow" data-start>Start tournament</button>')}
            ${phoneBar(unit(n), `${K.plural(c, 'court')}, ${s.points} points`, '<button type="button" class="btn pri" data-start>Start</button>')}</div>`;
    }

    function render() {
        if (root.hidden) return;
        if (!s) fresh();
        if (step === 3 && !enough()) step = 2;
        const search = document.activeElement && document.activeElement.id === 'new-search' ? document.activeElement.selectionStart : null;
        const at = document.activeElement && root.contains(document.activeElement) && document.activeElement.dataset ? { ...document.activeElement.dataset } : null;
        root.innerHTML = [formatStep, playersStep, courtsStep][step - 1]();
        // Keep the keyboard where it was.
        if (search !== null) { const i = document.getElementById('new-search'); i.focus(); i.setSelectionRange(search, search); }
        else if (at) { const [k, v] = Object.entries(at)[0] || []; const el = k && [...root.querySelectorAll(`[data-${k}]`)].find(b => b.dataset[k] === v); if (el && el.offsetParent) el.focus({ preventScroll: true }); }
    }
    function open(part) {
        const want = part === 'courts' ? 3 : part === 'players' ? 2 : 1;
        if (!s || (want === 1 && step === 0)) fresh();
        step = want;
        render();
    }
    const go = n => { query = ''; App.go(['#/new', '#/new/players', '#/new/courts'][n - 1]); };

    function setFormat(f) {
        const was = team();
        s.format = f;
        // Changing between players and pairs keeps the people.
        if (!was && team()) { s.half = null; if (!s.pairs.length) s.pairs = lastPairs(s.players); }
        if (was && !team()) { if (!s.players.length) s.players = s.pairs.flatMap(p => p.split(' & ')); s.half = null; }
        s.courts = null;
        render();
    }
    // Pairs these players have already formed in the latest pair tournament.
    function lastPairs(players) {
        const here = new Set(players.map(key)), used = new Set();
        return known().pairs.filter(p => { const two = p.split(' & ').map(key); if (two.length !== 2 || !two.every(x => here.has(x) && !used.has(x))) return false; two.forEach(x => used.add(x)); return true; });
    }
    function tap(name) {
        const k = key(name);
        if (!team()) {
            const i = s.players.findIndex(p => key(p) === k);
            if (i >= 0) s.players.splice(i, 1); else if (s.players.length < most()) s.players.push(name);
        } else if (s.half && key(s.half) === k) s.half = null;
        else if (s.half) { s.pairs.push(`${s.half} & ${name}`); s.half = null; }
        else s.half = name;
        s.courts = null; query = '';
    }
    function addTyped(asPair) {
        const n = cleanParticipantName(query.replace(/\s+and\s+/i, asPair ? ' & ' : ' and '));
        if (!n) return;
        if (asPair) { if (!s.pairs.some(p => key(p) === key(n)) && s.pairs.length < most()) s.pairs.push(n); s.courts = null; }
        else if (team() || !s.players.some(p => key(p) === key(n))) tap(n);
        query = '';
        render();
        document.getElementById('new-search').focus();
    }

    async function start() {
        const error = startTournament({ format: s.format, points: s.points, courts: courts(), name: name(), date: date(), names: entries() });
        if (error) { const e = document.getElementById('new-error'); e.textContent = error; e.hidden = false; e.scrollIntoView({ block: 'center' }); return; }
        s = null; step = 1;
        App.go('#/live');
    }

    root.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b || b.disabled) return;
        const d = b.dataset;
        if (d.step) return go(+d.step);
        if (d.partner) {
            const w = way(), want = d.partner === 'team';
            if (want === team()) return;
            return setFormat(want ? w.team || 'team-mexicano' : w.solo || 'mexicano');
        }
        if (d.way) {
            const w = K.WAYS.find(x => x.id === d.way), f = (team() ? w.team : w.solo) || w.team || w.solo;
            if (K.isTeam(f) !== team()) K.toast(K.isTeam(f) ? `${w.title} is played with the same partner all night.` : `${w.title} is played with a new partner each round.`);
            return setFormat(f);
        }
        if ('compare' in d) return compare();
        if (d.player) { tap(d.player); return render(); }
        if (d.unpair) { s.pairs = s.pairs.filter(p => p !== d.unpair); s.courts = null; return render(); }
        if (d.pair) { s.pairs.push(d.pair); s.courts = null; query = ''; return render(); }
        if ('invite' in d) { Games.fresh(s.format); return App.go('#/invite'); }
        if ('new' in d) return document.getElementById('new-search').focus();
        if ('add' in d) return addTyped(false);
        if ('addpair' in d) return addTyped(true);
        if ('again' in d) { const g = lastGroup(); if (team()) s.pairs = g.names.slice(0, most()); else s.players = g.names.slice(0, most()); s.half = null; s.courts = null; return render(); }
        if ('everyone' in d) { everyone = true; return render(); }
        if (d.courts) { s.courts = courts() + +d.courts; return render(); }
        if (d.points) { s.points = +d.points; return render(); }
        if ('login' in d) return Account.open();
        if ('start' in d) return start();
    });
    root.addEventListener('input', e => {
        if (e.target.id === 'new-search') { query = e.target.value; render(); }
        if (e.target.id === 'new-name') s.name = e.target.value;
    });
    root.addEventListener('change', e => {
        // Only the name follows the date, so the rest of the page stays as it is while the date is typed.
        if (e.target.id === 'new-date' && dateFits(e.target.value)) { s.date = e.target.value; if (s.name === null) document.getElementById('new-name').value = name(); }
        if (e.target.id === 'new-name') { if (!e.target.value.trim()) { s.name = null; render(); } }
    });
    root.addEventListener('focusout', e => { if (e.target.id === 'new-date' && !dateFits(e.target.value)) { e.target.value = date(); K.toast(`Choose a date from ${K.day(K.earliest())} to ${K.day(latest())}.`); } });
    root.addEventListener('keydown', e => {
        if (e.target.id !== 'new-search' || e.key !== 'Enter') return;
        e.preventDefault();
        const tiles = [...root.querySelectorAll('.chips [data-player]')].filter(b => !b.disabled), same = tiles.find(b => key(b.dataset.player) === key(query)) || (tiles.length === 1 && tiles[0]);
        if (!query.trim()) return;
        if (same) { tap(same.dataset.player); render(); document.getElementById('new-search').focus(); } else addTyped(team() && /&| and /i.test(query));
    });

    /* ---------- "Not sure?": the formats side by side ---------- */
    function compare() {
        const rows = [
            ['Partners', ['A new one each round', 'A new one each round', 'A new one each round', 'The same one all night', 'A new one each round']],
            ['Who you meet', ['Everyone, in turn', 'People near you in the standings', 'People near you in the standings', 'Whoever is in your box', 'Everyone first, then people near you']],
            ['How long', ['Until everyone has partnered everyone', 'You decide when to stop', 'You decide when to stop', 'You decide when to stop', 'You decide when to stop']],
            ['Who wins', ['Best average points a match', 'Best average points a match', 'Best average points a match', 'Whoever is in the top box, then the best average', 'Best average points a match']],
            ['Good for', ['A social night, mixed levels', 'Close matches', 'Close matches with something extra to play for', 'Pairs who want a ladder', 'A longer night with a bit of everything']],
            ['Also with the same partner', ['Yes, as Team Americano', 'Yes, as Team Mexicano', 'No', 'Always', 'No']]
        ];
        const d = document.createElement('dialog');
        d.className = 'dlg wide';
        d.setAttribute('aria-labelledby', 'compare-title');
        d.innerHTML = `<h2 class="tt" id="compare-title">The formats side by side</h2><button type="button" class="round dlg-x" data-close aria-label="Close">${icon('x')}</button>
            <div class="cf-box"><table class="cf"><thead><tr><th><span class="sr-only">What</span></th>${K.WAYS.map(w => `<th scope="col">${Art.img(w.art, 'width:92px;height:79px;margin:0 0 6px -8px')}${w.title}<small>${w.padel}</small></th>`).join('')}</tr></thead>
            <tbody>${rows.map(([h, c]) => `<tr><td>${h}</td>${c.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}
            <tr><td></td>${K.WAYS.map(w => `<td><button type="button" class="btn sec sm" data-way="${w.id}">Choose</button></td>`).join('')}</tr></tbody></table></div>`;
        d.addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            d.close();
            if (b.dataset.way) { const w = K.WAYS.find(x => x.id === b.dataset.way); setFormat((team() ? w.team : w.solo) || w.team || w.solo); }
        });
        d.addEventListener('close', () => d.remove());
        document.body.appendChild(d);
        d.showModal();
    }

    return { open, render, step: () => step, reset: () => { s = null; step = 1; }, back: () => (step > 1 ? go(step - 1) : App.go('#/home')) };
})();
