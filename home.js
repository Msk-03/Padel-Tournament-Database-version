/* Home: what comes next, the latest tournaments and the top three players. */
window.HomePage = (() => {
    const K = Kit, { icon, esc } = K;
    const root = document.getElementById('home-screen');
    const LAMP = '<rect x="-37" y="-18" width="74" height="36" rx="9" class="lampbox" stroke-width="2"/><ellipse class="halo" rx="70" ry="44" fill="url(#lamp-glow)"/>'
        + [-24, -8, 8, 24].map(x => `<circle cx="${x}" cy="-7" r="5.2" class="bulb"/><circle cx="${x}" cy="7" r="5.2" class="bulb"/>`).join('');
    // The two floodlights behind the courts: on at night, off by day.
    const LIGHTS = `<svg class="lights" width="940" height="600" viewBox="0 0 940 600" aria-hidden="true"><defs>
        <radialGradient id="lamp-glow"><stop offset="0" stop-color="#E6F9FF" stop-opacity=".75"/><stop offset=".45" stop-color="#8FE6FF" stop-opacity=".28"/><stop offset="1" stop-color="#1FD8FF" stop-opacity="0"/></radialGradient>
        <linearGradient id="beam1" gradientUnits="userSpaceOnUse" x1="262" y1="20" x2="190" y2="470"><stop stop-color="#DDF7FF" stop-opacity=".42"/><stop offset="1" stop-color="#7FE3FF" stop-opacity="0"/></linearGradient>
        <linearGradient id="beam2" gradientUnits="userSpaceOnUse" x1="826" y1="14" x2="640" y2="400"><stop stop-color="#DDF7FF" stop-opacity=".42"/><stop offset="1" stop-color="#7FE3FF" stop-opacity="0"/></linearGradient></defs>
        <g class="halo" style="mix-blend-mode:screen"><path class="l1" d="M232 28L-10 430L350 520L292 26Z" fill="url(#beam1)" style="filter:blur(9px)"/><path d="M794 36L470 340L800 450L852 50Z" fill="url(#beam2)" style="filter:blur(9px)"/></g>
        <g class="l1"><path d="M262 26V196" class="pole" stroke-width="4" stroke-linecap="round"/><g transform="translate(262 26) rotate(14)">${LAMP}</g></g>
        <path d="M822 40V186" class="pole" stroke-width="4" stroke-linecap="round"/><g transform="translate(822 40) rotate(18)">${LAMP}</g></svg>`;

    // The tournament to carry on with: the open one, else the latest unfinished one.
    function current() {
        const list = getSavedTournaments().filter(t => !t.isFinished && !t.recorded);
        const now = list.filter(t => !K.planned(t));   // one that is on goes before one made for another day
        return now.find(t => t.id === tournamentId) || (now.length ? now : list).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0] || null;
    }
    const names = (a, b) => K.list([a, b].filter(Boolean).map(K.pair));

    function courtTags(matches, info) {
        const n = info.length, small = n > 3;
        return info.map((c, i) => {
            const m = matches[i];
            if (!m) return '';
            const four = [names(m.p1, m.p2), names(m.p3, m.p4)];
            // Above the far left corner; the last of three courts has its label in front, clear of the lamp.
            let x = c.back[0] + 17, y = c.back[1] - 21, up = true;
            if (n === 3 && i === 2) { x = 694; y = 368; up = false; }
            if (small) { x = c.centre[0]; y = c.centre[1]; }
            const place = small ? 'translate(-50%,-50%)' : up ? 'translateY(-100%)' : 'none';
            return `<div class="tag${small ? ' s' : ''}" style="left:calc(${Math.max(small ? 60 : 0, x).toFixed(0)}px * var(--k));top:calc(${Math.max(small ? 20 : 74, y).toFixed(0)}px * var(--k));transform:${place}"><b>Court ${m.courtNum || i + 1}</b>${small ? '' : four.map(x => `<span>${esc(x)}</span>`).join('')}</div>`;
        }).join('');
    }
    function hero(matches, courts) {
        const n = Math.max(1, Math.min(8, matches.length || courts || 3)), key = `courts:${n}m`, { info } = Art.get(key), t = [1.15, 1.4, 1.25];
        return `<div class="hero3" aria-hidden="true">${Art.img(key)}<div class="over">${LIGHTS}<div class="rally">${info.map((c, i) =>
            `<i class="bs" style="offset-path:path('${c.shadow}');animation-duration:${t[i % 3]}s"></i><i class="bl" style="offset-path:path('${c.ball}');animation-duration:${t[i % 3]}s"></i>`).join('')}</div></div>${courtTags(matches, info)}</div>`;
    }

    function headline(t) {
        const canRun = !CloudSync.state || CloudSync.state.api !== 'up' || CloudSync.canWrite() || !t || !t._synced;
        if (t) {
            const visitor = CloudSync.state.api === 'up' && !CloudSync.canWrite() && Games.week();
            const done = K.rounds(t), round = t.currentRound || done + 1, name = K.isAuto(t) ? `Your ${K.format(t.format).short} from ${K.dayShort(t.date)}` : t.name;
            const played = done ? `with ${K.plural(done, 'round')} already played` : 'and nobody has played yet';
            if (K.planned(t)) return {
                title: 'The matches<br>are ready', lead: `${esc(K.isAuto(t) ? `Your ${K.format(t.format).short}` : t.name)} is on ${K.dayShort(t.date)}, with ${K.size(t)} on ${K.plural(t.totalCourts || 1, 'court')}.`,
                phone: `${K.dayShort(t.date)}, ${K.size(t)}, ${K.plural(t.totalCourts || 1, 'court')}`,
                go: canRun ? `<button type="button" class="btn pri lg" data-continue="${esc(t.id)}">${icon('play')}<span>Open the tournament</span></button>` : `<a class="btn pri lg" href="#/results/${encodeURIComponent(t.id)}"><span>See the matches</span></a>`, second: ''
            };
            return {
                title: `Round ${round} is<br>${canRun ? 'ready to play' : 'being played'}`,
                lead: canRun ? `${esc(name)} is waiting, ${played}.` : `${esc(K.title(t))}, ${done ? `${K.plural(done, 'round')} done` : 'just started'}. Scores appear on Watch as they come in.`,
                phone: `${K.size(t)}, ${K.plural(t.totalCourts || 1, 'court')}, ${K.plural(done, 'round')} done`,
                go: canRun ? `<button type="button" class="btn pri lg" data-continue="${esc(t.id)}">${icon('play')}<span>Continue round ${round}</span></button>`
                    : visitor ? `<a class="btn pri lg" href="#/week">${icon('calendar')}<span>This week’s game</span></a>` : `<a class="btn pri lg" href="#/watch">${icon('video')}<span>Follow the scores</span></a>`,
                second: `<a class="btn sec lg only-wide" href="#/results/${encodeURIComponent(t.id)}"><span>Standings</span></a>`
            };
        }
        const last = getSavedTournaments().filter(x => x.isFinished).sort(byDate)[0], won = last ? K.leaders(last) : [];
        // The weekly game: for visitors it is the main thing here, for organisers the second button.
        const w = Games.week(), g = w && w.game, run = CloudSync.canWrite(), thisWeek = main => `<a class="btn ${main ? 'pri' : 'sec'} lg" href="#/week">${icon('calendar')}<span>This week’s game</span></a>`;
        const invite = !run ? '' : w ? thisWeek() : `<a class="btn sec lg" href="#/invite">${icon('users')}<span>Invite players</span></a>`;
        if (w && !run) {
            const day = g && K.weekday(g.date).split(' ')[0], open = g && g.status === 'open';
            return {
                title: open ? (g.n ? `${g.n} ${g.n === 1 ? 'is' : 'are'} in<br>for ${day}` : `Who’s in<br>for ${day}?`) : 'Padel,<br>every week',
                lead: open ? `Sign-up closes ${Roster.closing(g)}. Tap your name and you’re in.` : `The next sign-up opens ${Roster.soon(w.next, w.tz)}.`, phone: '',
                go: thisWeek(true), second: last ? `<a class="btn sec lg" href="#/results/${encodeURIComponent(last.id)}"><span>Last results</span></a>` : ''
            };
        }
        return last ? {
            title: 'Who’s up for<br>a game?', lead: won.length ? `${esc(K.list(won.map(K.pair)))} won ${esc(K.isAuto(last) ? `the last ${K.format(last.format).short}` : last.name)} ${esc(K.when(last.date))}.` : 'No tournament is running right now.', phone: '',
            go: `<a class="btn pri lg" href="#/new">${icon('plus')}<span>New tournament</span></a>`, second: invite || `<a class="btn sec lg" href="#/results/${encodeURIComponent(last.id)}"><span>Last results</span></a>`
        } : {
            title: 'Set up your<br>first round', lead: 'Pick a format, tap who is here, and the app makes the matches and keeps the score.', phone: '',
            go: `<a class="btn pri lg" href="#/new">${icon('plus')}<span>New tournament</span></a>`, second: invite || `<a class="btn sec lg" href="#/record"><span>Add a past result</span></a>`
        };
    }
    const byDate = (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));

    function render() {
        if (root.hidden) return;
        const t = current(), h = headline(t), all = getSavedTournaments(), done = all.filter(x => x.isFinished).sort(byDate).slice(0, 3);
        const matches = t && t.roundActiveMatches || [];
        const top = Players.careerRows('player', 'latest').filter(r => r.ranked).slice(0, 3);
        const loading = K.loading();
        K.draw(root, `<div class="hero"><div class="hero-stack"><div class="hero-text">
                ${loading ? '<div role="status"><span class="sr-only">Loading…</span><i class="sk big" style="width:88%"></i><i class="sk big" style="width:62%"></i><i class="sk" style="width:74%;margin-top:26px"></i></div>' : `<h1 class="h0">${h.title}</h1>
                <p class="lead"><span class="${h.phone ? 'only-wide' : ''}">${h.lead}</span>${h.phone ? `<span class="only-phone">${esc(h.phone)}</span>` : ''}</p>
                <div class="hero-go">${h.go}${h.second}</div>`}</div>
                ${hero(matches, t ? t.totalCourts : 3)}</div></div>
            ${Games.cards()}
            <div class="home-lists">
                <div><div class="sh"><h2><span class="only-wide">Recent tournaments</span><span class="only-phone">Recent</span></h2>${all.length ? `<a class="link" href="#/tournaments">See all ${all.length}</a>` : ''}</div>
                    ${done.length ? `<div class="col g14 list">${done.map(row).join('')}</div>` : loading ? K.placeholders(3) : `<div class="empty"><b>No finished tournaments yet</b>They appear here with the winner as soon as you finish one.</div>`}</div>
                <div><div class="sh"><h2>Top players</h2><a class="link" href="#/players">See all</a></div>
                    ${top.length ? `<div class="col g14 list">${top.map(r => `<a class="k row" href="#/players/${encodeURIComponent(r.key)}"><b class="rk">${r.rank}</b>${K.av(r.name, 42)}<span class="rn"><b>${esc(r.name)}</b></span><span class="val"><b>${K.average2(r.avg)}</b><span>points a match</span></span></a>`).join('')}</div>`
                        : loading ? K.placeholders(3) : `<div class="empty"><b>Nobody is ranked yet</b>Players are ranked from ${Analysis.MIN_MATCHES} matches.</div>`}</div>
            </div>`);
        fit();
    }
    function row(t) {
        const won = K.leaders(t), p = K.parts(t.date);
        return `<a class="k row" href="#/results/${encodeURIComponent(t.id)}"><span class="date y"><b>${p ? p.d : '–'}</b><span>${p ? `${K.shortMonth(t.date)} ${p.y}` : ''}</span></span>
            <span class="rn"><b><span class="only-wide">${esc(K.listName(t))}</span><span class="only-phone">${esc(K.listName(t, true))}</span></b><span>${K.size(t)}<span class="only-wide" style="display:inline">, ${K.plural(t.totalCourts || 1, 'court')}</span>${K.game(t) ? `, ${K.game(t)}` : ''}</span></span>
            ${won.length ? K.cup(K.list(won.map(K.pair))) : ''}<span class="chev mu">${icon('chevron-right')}</span></a>`;
    }
    // The courts keep their shape at every width.
    function fit() {
        const box = root.querySelector('.hero3');
        if (!box || root.hidden) return;
        const phone = matchMedia('(max-width: 759px)').matches, w = root.clientWidth;
        box.style.setProperty('--k', phone ? (Math.min(560, w + 90) / 940).toFixed(4) : Math.min(1, Math.max(.52, (w - 442) / 870)).toFixed(4));
        if (phone) box.style.left = `${(w - 940 * box.style.getPropertyValue('--k')) / 2}px`; else box.style.left = '';
    }
    addEventListener('resize', fit);
    root.addEventListener('click', e => { const b = e.target.closest('[data-continue]'); if (b) App.play(b.dataset.continue); });

    return { render, current };
})();
