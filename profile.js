/* One player: titles on the shelf, the figures, and four tabs (Form, Teammates, Opponents, How it's
   worked out). All calculations are in analysis.js and players.js. Pairs have a shorter page. */
window.ProfilePage = (() => {
    const K = Kit, A = Analysis, { icon, esc } = K;
    const root = document.getElementById('profile-screen');
    const TABS = [['form', 'Form'], ['teammates', 'Teammates'], ['opponents', 'Opponents'], ['how', 'How it’s worked out']];
    const PLACE = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
    const ui = { kind: 'player', key: '', tab: 'form', period: 'latest', by: 'player', line: 'avgScored', a: '', b: '', open: '', matches: 'individual', more: {} };
    let data = null, plots = {};
    const phone = matchMedia('(max-width: 759px)');

    const load = () => data || (data = A.collect(getSavedTournaments()));
    const nameOf = k => load().names.get(k) || titleCaseName(k);
    const isMonth = () => /^\d{4}-\d{2}$/.test(ui.period);
    const scope = () => ({ kind: ui.matches, month: isMonth() ? ui.period : '', all: ui.period === 'all' });
    const pct = n => `${Math.round(n)}%`;
    const games = n => K.plural(n, 'match', 'matches');
    const record = x => `${x.wins} won, ${x.ties} tied, ${x.losses} lost`;
    const base = () => `#/${ui.kind === 'team' ? 'pairs' : 'players'}/${encodeURIComponent(ui.key)}`;
    const ordinal = n => PLACE[n] || n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
    const signedAvg = n => (Math.abs(n) < .005 ? '0.00' : `${n > 0 ? '+' : '−'}${K.average(Math.abs(n))}`);

    /* ---------- top: name, sentence, three figures, shelf ---------- */
    function top(r, rows) {
        const ranked = rows.filter(x => x.ranked).length, prof = CloudSync.getProfile(ui.kind, ui.key) || {}, unit = ui.kind === 'team' ? 'pair' : 'player';
        const where = isMonth() ? ` in ${K.month(ui.period)}` : '';
        const from = K.plural(r.finals, 'tournament'), titles = r.titles ? `with ${K.plural(r.titles, 'title')} from ${from}` : `after ${from}`;
        const first = r.ranked ? `${ranked > 1 ? `${ordinal(r.rank)} of ${K.plural(ranked, 'ranked ' + unit)}${where}` : `The only ranked ${unit}${where}`}, ${titles}.`
            : `${games(r.played)}${where || ' so far'}${r.titles ? `, ${titles}` : ` in ${from}`}. Ranked from ${isMonth() ? `${A.MIN_TOURNAMENTS} tournaments in the month` : games(A.MIN_MATCHES)}.`;
        const more = [prof.nickname ? `Known as “${prof.nickname}”.` : '', [prof.side === 'both' ? 'Plays both sides' : prof.side ? `Plays on the ${prof.side}` : '', r.rating ? `${prof.side ? 'skill' : 'Skill'} ${r.rating.toFixed(1)} out of 10` : ''].filter(Boolean).join(', ')].filter(Boolean).map(x => x.replace(/([^.])$/, '$1.')).join(' ');
        const photo = CloudSync.getPhoto(ui.kind, ui.key), show = r.ranked, name = K.pair(r.name);
        return `<div class="pf-top"><div class="pf-shelf">${Art.img(`shelf:${r.titles}`)}</div><div class="pf-text">
            <a class="back only-wide" href="#/players">${icon('chevron-left', 20, 2.6)}<span>Players</span></a>
            <div class="pf-name only-wide">${photo ? K.av(r.name, 96, ui.kind) : ''}<h1 class="h0${name.length > 10 ? ' long' : ''}">${esc(name)}</h1></div>
            <div class="pf-lead">${photo ? `<span class="only-phone">${K.av(r.name, 64, ui.kind)}</span>` : ''}<p class="lead">${esc(first)} ${more ? `<span class="only-wide" style="display:inline">${esc(more)}</span><span class="only-phone pf-more">${esc(more)}</span>` : ''}</p></div>
            ${show ? `<div class="stats"><div class="stat"><b>${K.average2(r.avg)}</b><span>points a match</span></div><div class="stat"><b>${pct(r.winPct)}</b><span><span class="only-wide" style="display:inline">matches </span>won</span></div><div class="stat"><b>${K.signed(r.diff)}</b><span><span class="only-wide" style="display:inline">point </span>difference</span></div></div>` : ''}</div></div>`;
    }
    function tools(months, both) {
        const select = (id, label, options, value) => `<div class="k sel s"><select data-pick="${id}" aria-label="${label}">${options.map(([v, t]) => `<option value="${v}"${v === value ? ' selected' : ''}>${t}</option>`).join('')}</select>${icon('chevron-down', 18)}</div>`;
        const may = CloudSync.state.api !== 'up' || CloudSync.canWrite();
        return `<div class="pf-tools">${ui.kind === 'team' ? '<span></span>' : `<div class="seg" role="tablist" aria-label="About this player">${TABS.map(([k, t]) => `<a role="tab" id="tab-${k}" aria-selected="${ui.tab === k}" href="${base()}${k === 'form' ? '' : '/' + k}" class="${ui.tab === k ? 'on' : ''}">${t}</a>`).join('')}</div>`}
            <div class="hrow g12 wrap">${ui.tab === 'how' ? '' : select('period', 'Which matches', [['latest', `Latest ${A.MAX_MATCHES} matches`], ['all', 'All time'], ...months.map(m => [m, K.month(m)])], ui.period)}
            ${both && ui.tab !== 'how' ? select('matches', 'Partners', [['individual', 'New partners'], ['team', 'Fixed partners'], ['all', 'All partners']], ui.matches) : ''}
            ${may ? `<button type="button" class="btn sec sm" data-edit>${icon('pencil', 18)}<span>Edit</span></button>` : ''}</div></div>`;
    }

    /* ---------- charts, drawn at the width they get ---------- */
    const text = (x, y, s, size, cls = 'c-mu', anchor = 'middle', bold) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" class="${cls}" text-anchor="${anchor}"${bold ? ' font-weight="600"' : ''}>${s}</text>`;
    const svg = (w, h, label, inner) => `<svg class="chart" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${inner}</svg>`;
    function monthChart(w, all) {
        const L = 34, R = w - 14, T = 27.5, B = 200, gap = w < 480 ? 64 : 80, list = all.slice(-Math.max(2, Math.floor((R - L - 72) / gap) + 1)), rate = ui.line === 'winPct';
        const v = list.map(d => (d.stats ? d.stats[ui.line] : null)), hi = Math.max(...v.map(x => x || 0)), step = rate ? 25 : hi > 25 ? 10 : hi > 10 ? 5 : hi > 4 ? 2 : 1, max = rate ? 100 : Math.max(step, Math.ceil(hi / step) * step);
        const X = i => (list.length === 1 ? (L + R) / 2 : L + 36 + i * (R - L - 72) / (list.length - 1)), Y = n => B - (B - T) * n / max;
        let out = '';
        for (let n = 0; n <= max; n += step) out += `<line x1="${L}" x2="${R}" y1="${Y(n).toFixed(1)}" y2="${Y(n).toFixed(1)}" class="grid"/>${text(L - 12, Y(n) + 5, n, 14, 'c-mu', 'end')}`;
        for (let i = 1; i < v.length; i++) if (v[i] !== null && v[i - 1] !== null) out += `<line x1="${X(i - 1).toFixed(1)}" y1="${Y(v[i - 1]).toFixed(1)}" x2="${X(i).toFixed(1)}" y2="${Y(v[i]).toFixed(1)}" class="line"/>`;
        const wide = list.length < 2 || (R - L - 72) / (list.length - 1) > 84;
        list.forEach((d, i) => {
            const x = X(i);
            out += text(x, 226, K.shortMonth(d.month + '-01'), 15, 'c-in') + text(x, 246, wide ? games(d.matches) : d.matches, 14);
            if (v[i] === null) return;
            const y = Y(v[i]), l = v[i - 1], r = v[i + 1], under = [l, r].filter(n => n !== null && n !== undefined).length && [l, r].every(n => n === null || n === undefined || n > v[i]) && y < B - 34;
            out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" class="spot"/>` + (i === 0 && wide && r !== undefined && r !== null && !under ? text(x + (r < v[i] ? 16 : -4), y - (r < v[i] ? 8 : 16), rate ? pct(v[i]) : K.average(v[i]), 17, 'c-in', r < v[i] ? 'start' : 'middle', 1) : text(x, y + (under ? 30 : -16), rate ? pct(v[i]) : K.average(v[i]), 17, 'c-in', 'middle', 1));
        });
        return svg(w, 252, `${rate ? 'Matches won' : 'Points a match'} by month: ${list.map((d, i) => `${K.month(d.month)} ${v[i] === null ? 'too few tournaments' : rate ? pct(v[i]) : K.average(v[i])}`).join(', ')}`, out);
    }
    // One bar for every match: up is won, down is lost, by how many points.
    function marginChart(w, all, name) {
        const list = all.slice(-Math.max(1, Math.floor(w / 44))), step = Math.min(84, w / list.length), bw = Math.round(step * .62), up = Math.max(0, ...list.map(m => m.diff)), down = Math.max(0, ...list.map(m => -m.diff));
        const k = Math.min(10, 120 / Math.max(1, up + down)), y0 = 32 + up * k, h = y0 + down * k + (down ? 26 : 8) + 34, size = step < 56 ? 14 : 16;
        let out = `<line x1="0" x2="${Math.min(w, step * list.length + 12)}" y1="${y0}" y2="${y0}" class="base"/>`;
        list.forEach((m, i) => {
            const x = i * step + (step - bw) / 2 + 6, cx = x + bw / 2, len = Math.abs(m.diff) * k;
            out += m.diff ? `<rect x="${x.toFixed(1)}" y="${(m.diff > 0 ? y0 - len : y0).toFixed(1)}" width="${bw}" height="${Math.max(3, len).toFixed(1)}" rx="${Math.min(6, len / 2).toFixed(1)}" class="${m.diff > 0 ? 'won' : 'lost'}"/>${text(cx, m.diff > 0 ? y0 - len - 8 : y0 + len + 20, K.signed(m.diff), size, 'c-in', 'middle', 1)}`
                : `<rect x="${x.toFixed(1)}" y="${y0 - 3}" width="${bw}" height="6" rx="3" class="tied"/>${text(cx, y0 - 13, 'Tie', size, 'c-in', 'middle', 1)}`;
        });
        for (let i = 0; i < list.length;) {
            let j = i; while (j + 1 < list.length && list[j + 1].date === list[i].date) j++;
            const p = K.parts(list[i].date), room = (j - i + 1) * step;
            if (p && room > 40) out += text(((i + j + 1) / 2) * step + 6, h - 6, room > 96 ? `${p.d} ${K.MONTHS[p.m - 1]}` : `${p.d} ${K.shortMonth(list[i].date)}`, 14);
            i = j + 1;
        }
        return svg(w, h, `Matches against ${name}, oldest first: ${list.map(m => (m.diff ? `${m.diff > 0 ? 'won' : 'lost'} by ${Math.abs(m.diff)}` : 'tied')).join(', ')}`, out);
    }
    const plot = (id, draw) => { plots[id] = draw; return `<div data-plot="${id}"></div>`; };
    function draw() {
        root.querySelectorAll('[data-plot]').forEach(b => { const w = Math.min(600, Math.floor(b.clientWidth)); if (w > 80) b.innerHTML = plots[b.dataset.plot](w); });
        root.querySelectorAll('.wtl span').forEach(s => { const d = s.parentElement, w = d.clientWidth; s.textContent = d.dataset.long; if (s.offsetWidth > w - 14) s.textContent = d.dataset.n; if (s.offsetWidth > w - 2) s.textContent = ''; });
    }

    /* ---------- pieces ---------- */
    const wtl = x => `<div class="wtl" role="img" aria-label="${record(x)}">${[['w', x.wins, ' won'], ['t', x.ties, ''], ['l', x.losses, '']].filter(s => s[1]).map(([c, n, l]) => `<div class="${c}" style="flex:${n}" data-n="${n}" data-long="${n}${l}"><span></span></div>`).join('')}</div><div class="legend" style="margin-top:12px"><span><i class="w"></i>Won</span><span><i class="t"></i>Tied</span><span><i class="l"></i>Lost</span></div>`;
    const person = (k, name) => `<a href="#/players/${encodeURIComponent(k)}">${esc(name)}</a>`;
    const side = (s, first) => (s.players.length ? [...s.players].sort((a, b) => (b === first) - (a === first)).map(k => esc(nameOf(k))).join('<br>') : esc(s.label));
    function log(list, id) {
        const n = ui.more[id] || 8, rows = [...list].reverse().slice(0, n);
        return `<div class="mlog">${rows.map(m => { const p = K.parts(m.date); return `<div class="match"><span class="mc">${p ? `${p.d} ${K.shortMonth(m.date)}` : ''}</span><div class="mt1${m.diff > 0 ? ' wn' : ''}">${side(m.mine, ui.key)}</div><div class="ms"><b class="${m.diff > 0 ? 'wn' : ''}">${m.mine.score}</b><b class="${m.diff < 0 ? 'wn' : ''}">${m.theirs.score}</b></div><div class="mt2${m.diff < 0 ? ' wn' : ''}">${side(m.theirs, ui.open)}</div></div>`; }).join('')}${list.length > n ? `<button type="button" class="link" style="margin-top:14px" data-more="${id}">Show more of ${games(list.length)}</button>` : ''}</div>`;
    }
    const empty = (title, line) => `<div class="empty" style="margin-top:28px"><b>${title}</b>${line}</div>`;
    function shortfall() {
        const e = A.eligible(load(), ui.key, scope());
        return isMonth() ? empty(`Not enough tournaments in ${K.month(ui.period)}`, `${e.tournaments ? `${K.plural(e.tournaments, 'tournament')} played.` : 'None played.'} A month counts from ${A.MIN_TOURNAMENTS}.`)
            : empty('Not enough matches yet', `${games(e.matches)} so far. These figures start at ${A.MIN_MATCHES}, so one good night doesn’t decide them.`);
    }

    /* ---------- Form ---------- */
    function form(r) {
        const s = A.summary(load(), ui.key, scope()), months = A.trend(load(), ui.key, ui.matches), good = months.filter(m => m.stats), rate = ui.line === 'winPct';
        const hint = [!rate && good.some(m => m.stats.lengths.some(n => n !== A.SCALE)) ? `Every match counts as one to ${A.SCALE} points, so months can be compared.` : '', good.length < months.filter(m => m.matches).length ? `A month counts from ${A.MIN_TOURNAMENTS} tournaments.` : ''].filter(Boolean).join(' ');
        const left = `<div><div class="hrow sb g16 wrap"><h2>${rate ? 'Matches won' : 'Points a match'}, by month</h2>${good.length ? `<button type="button" class="link" data-line="${rate ? 'avgScored' : 'winPct'}">${rate ? 'Show points a match' : 'Show matches won'}</button>` : ''}</div>
            ${good.length ? `${hint ? `<p class="hint" style="margin:6px 0 14px">${hint}</p>` : '<div style="height:14px"></div>'}${plot('months', w => monthChart(w, months))}` : `<div class="empty" style="margin-top:16px">Shows from the first month with ${A.MIN_TOURNAMENTS} tournaments.</div>`}</div>`;
        const rivals = s ? A.opponents(load(), ui.key, scope()).filter(x => x.enough) : [], best = rivals[0];
        const right = s ? `<div class="lead-in"><h2>${games(s.matches)}${s.matches < s.played ? ` <span class="hint" style="display:inline;font-weight:400">of ${s.played}</span>` : ''}</h2>${wtl(s)}
            ${best ? `<div class="rival">${K.av(best.name, 48)}<div class="rn"><b>Closest rival: ${person(best.key, best.name).replace('<a ', '<a style="color:inherit;font-size:inherit;font-weight:inherit" ')}</b><span>Their ${games(best.matches)} ended ${K.average(best.avgMargin)} points apart on average.</span></div></div>${plot('rival', w => marginChart(w, best.list, best.name))}` : ''}</div>`
            : `<div>${shortfall().replace(' style="margin-top:28px"', '')}</div>`;
        return `<div class="pf-grid">${left}${right}${good.length > 1 ? compare(good) : ''}${tournaments(r)}</div>`;
    }
    function compare(good) {
        const start = A.defaultComparison(load(), ui.key, ui.matches), has = m => good.some(g => g.month === m);
        if (!has(ui.a)) ui.a = start.a;
        if (!has(ui.b) || ui.b === ui.a) ui.b = has(start.b) && start.b !== ui.a ? start.b : good.map(g => g.month).filter(m => m !== ui.a).pop();
        const { a, b, change: c } = A.compare(load(), ui.key, ui.a, ui.b, ui.matches);
        // On a phone the year only shows when the months are from more than one.
        const years = new Set(good.map(g => g.month.slice(0, 4))).size > 1, short = m => K.shortMonth(m + '-01') + (years ? ` ${m.slice(0, 4)}` : '');
        const pick = (id, v, no) => `<span class="k sel s"><select data-pick="${id}" aria-label="${id === 'a' ? 'Month' : 'Compare with'}">${[...good].reverse().filter(g => g.month !== no).map(g => `<option value="${g.month}"${g.month === v ? ' selected' : ''}>${phone.matches ? short(g.month) : K.month(g.month)}</option>`).join('')}</select>${icon('chevron-down', 18)}</span>`;
        const rows = [['Points a match', 'avgScored', K.average, signedAvg], ['Points lost a match', 'avgConceded', K.average, signedAvg], ['Won', 'winPct', pct, n => { const v = Math.round(n); return `${K.signed(v)} ${Math.abs(v) === 1 ? 'point' : 'points'}`; }], ['Matches', 'matches', String, n => K.signed(K.whole(n))], ['Point difference', 'net', n => K.signed(K.whole(n)), n => K.signed(K.whole(n))]];
        return `<div><h2>Compare two months</h2><table class="cmp"><thead><tr><th></th><th>${pick('a', ui.a, ui.b)}</th><th>${pick('b', ui.b, ui.a)}</th><th>Change</th></tr></thead><tbody>${rows.map(([t, k, f, d]) => `<tr><td>${t}</td><td>${a ? f(a[k]) : '–'}</td><td>${b ? f(b[k]) : '–'}</td><td>${c ? d(c[k]) : '–'}</td></tr>`).join('')}</tbody></table></div>`;
    }
    function tournaments(r) {
        const all = r.events0 || r.events, n = ui.more.t || 6;
        return `<div><h2>Tournaments</h2><div class="col" style="margin-top:8px">${all.slice(0, n).map(e => { const t = getSavedTournaments().find(x => x.id === e.id) || { name: e.tName, date: e.date, format: e.format }, at = place(t); return `<a class="sr" style="min-height:58px" href="#/results/${encodeURIComponent(e.id)}"><b class="rk">${at || '–'}</b><span class="grow" style="min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(K.listName(t))}</b><small class="mu" style="font-size:15px">${K.day(e.date)}${K.game(t) ? `, ${K.game(t)}` : ''}, ${games(e.played)}</small></span><span class="n">${e.played ? K.average2(e.real / e.played) : '–'}</span></a>`; }).join('')}</div>${all.length > n ? `<button type="button" class="link" style="margin-top:16px" data-more="t">Show more of ${K.plural(all.length, 'tournament')}</button>` : ''}</div>`;
    }
    // This player's place in one tournament, shared places included.
    function place(t) {
        const order = rankStandings(K.people(t), t.format), i = order.findIndex(p => K.key(p.name) === ui.key);
        return i >= 0 && matchesPlayed(order[i]) ? Rating.places(order, t.format)[i] : 0;
    }

    /* ---------- Teammates and Opponents ---------- */
    function people(list, few, min, nums, detail, word) {
        const row = (x, i) => { const open = ui.open === x.key; return `<div><button type="button" class="k row mate" aria-expanded="${open}" data-open="${esc(x.key)}"><b class="rk">${i === null ? '–' : i + 1}</b>${K.av(x.name, 42, /&/.test(x.name) ? 'team' : 'player')}<span class="p-name">${esc(K.pair(x.name))}<small class="only-phone">${nums(x).slice(1, nums(x)[0][2] ? 2 : 3).map(([v, l]) => `${v} ${l}`).join(', ')}</small></span><span class="val only-phone"><b>${nums(x)[0][0]}</b><span>${nums(x)[0][2] || nums(x)[0][1]}</span></span><span class="nums only-wide">${nums(x).map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</span><span class="mu">${icon(open ? 'chevron-up' : 'chevron-down')}</span></button>${open ? detail(x) : ''}</div>`; };
        const n = ui.more.few || 5;
        return `<div class="mates">${list.map(row).join('')}</div>${few.length ? `<h2 style="margin-top:36px">Not enough matches yet</h2><p class="hint" style="margin:6px 0 16px">${word} are ranked from ${min} matches.</p><div class="mates">${few.slice(0, n).map(x => row(x, null)).join('')}</div>${few.length > n ? `<button type="button" class="link" style="margin-top:18px" data-more="few">Show all ${few.length}</button>` : ''}` : ''}`;
    }
    // When the latest matches were all saved as final tables there are no pairings in them: look at all time instead.
    function pairings() {
        const f = scope();
        if (ui.period !== 'latest' || !A.summary(load(), ui.key, f) || A.matchesOf(load(), ui.key, f).length) return { f, other: '' };
        const all = { ...f, all: true };
        return A.matchesOf(load(), ui.key, all).length ? { f: all, other: 'The latest matches were saved as final tables, without who played with whom, so this shows all time. ' } : { f, other: '' };
    }
    const missing = (s, f) => { const n = s.matches - A.matchesOf(load(), ui.key, f).length; return n > 0 ? ` ${n === 1 ? 'One match is' : `${n} matches are`} left out: only the final table was saved.` : ''; };
    const run = (n, r) => (!n ? '–' : `${n} ${({ W: 'won', L: 'lost', T: 'tied' })[r]}`);
    function teammates() {
        const { f, other } = pairings(), s = A.summary(load(), ui.key, f), min = A.minTogether(f);
        if (!s) return shortfall();
        const all = A.teammates(load(), ui.key, f), good = all.filter(x => x.enough), few = all.filter(x => !x.enough).sort((a, b) => b.matches - a.matches || a.name.localeCompare(b.name)), best = good[0];
        if (!all.length) return empty('No teammates to show', 'Only the final tables of these tournaments were saved, without who played with whom.');
        return `<div class="pf-people"><h2>${best ? `Best teammate: ${esc(best.name)}` : 'Teammates'}</h2><p class="hint" style="margin:6px 0 20px">${other}Ranked by matches won together, then by points.${missing(s, f)} Press a name to see the matches.</p>${people(good, few, min, x => [[pct(x.winPct), 'won'], [x.matches, x.matches === 1 ? 'match' : 'matches'], [K.average2(x.avgScored), 'points'], [x.longest || '–', x.longest === 1 ? 'win in a row' : 'wins in a row']],
            x => `<p class="hint mnote">${record(x)}. ${x.current > 1 ? `The last ${x.current} together were all ${({ W: 'won', L: 'lost', T: 'tied' })[x.currentResult]}. ` : ''}${person(x.key, `Open ${x.name}’s page`)}</p>${log(x.list, 'log')}`, 'Teammates')}</div>`;
    }
    function opponents() {
        const { f, other } = pairings(), s = A.summary(load(), ui.key, f), min = A.minAgainst(f), pair = ui.by === 'pair';
        if (!s) return shortfall();
        const all = A.opponents(load(), ui.key, f, ui.by), good = all.filter(x => x.enough), few = all.filter(x => !x.enough).sort((a, b) => b.matches - a.matches || a.name.localeCompare(b.name)), best = good[0];
        const seg = `<div class="seg" role="group" aria-label="Show">${[['player', 'Players'], ['pair', 'Pairs']].map(([v, t]) => `<button type="button" data-by="${v}" aria-pressed="${ui.by === v}">${t}</button>`).join('')}</div>`;
        const found = A.matchesOf(load(), ui.key, f), usual = found.length ? found.reduce((n, m) => n + m.margin, 0) / found.length : 0;
        return `<div class="pf-people"><div class="hrow sb g16 wrap"><h2>${best ? `Closest ${pair ? 'rivals' : 'rival'}: ${esc(K.pair(best.name))}` : 'Opponents'}</h2>${seg}</div><p class="hint" style="margin:6px 0 20px">${other}Closest first: the points between the two scores, whoever won.${best ? ` Against everyone the average is ${K.average(usual)}.` : ''}${missing(s, f)} Press a name to see the matches.</p>
            ${all.length ? people(good, few, min, x => [[K.average2(x.avgMargin), 'points apart', 'apart'], [x.matches, x.matches === 1 ? 'match' : 'matches'], [pct(x.winPct), 'won'], [K.signed(K.whole(x.net)), 'difference']],
                x => `<div class="mchart">${plot('m-' + x.key, w => marginChart(w, x.list, x.name))}</div><p class="hint mnote">${record(x)}, ${x.list.reduce((n, m) => n + m.mine.score, 0)} points to ${x.list.reduce((n, m) => n + m.theirs.score, 0)}.${pair ? '' : ` ${person(x.key, `Open ${x.name}’s page`)}`}</p>${log(x.list, 'log')}`, pair ? 'Pairs' : 'Opponents')
                : empty('No opponents to show', found.length ? 'The other sides were saved under a team name. Try Pairs.' : 'Only the final tables of these tournaments were saved, without who played whom.')}</div>`;
    }

    /* ---------- How it's worked out ---------- */
    function how() {
        const d = items => `<dl>${items.map(([t, x]) => `<dt>${t}</dt><dd>${x}</dd>`).join('')}</dl>`, i = load().info;
        const left = [i.tablesOnly ? `${K.plural(i.tablesOnly, 'tournament')} saved as a final table only: the results count, but not in Teammates and Opponents.` : '', i.flagged ? `${games(i.flagged)} with scores that don’t add up.` : '', i.teamNames.size ? `Results under a team name instead of two players: ${K.list([...i.teamNames].map(esc))}.` : ''].filter(Boolean);
        return `<div class="how" style="margin-top:32px">
            <div class="k"><h2>The figures</h2>${d([['Points a match', 'All points won, divided by matches played. Both partners get the full score of their side. Rest points and court multipliers never count.'], [`Matches of other lengths`, `Every match counts as one to ${A.SCALE} points: 10 points out of 20 count as 8, and 6 out of 8 as 12. A tournament’s own table keeps the real scores.`], ['Won', 'Matches won out of matches played. A tie counts as played, not as won.'], ['Point difference', 'Points won minus points lost.'], ['Titles', 'First places in finished tournaments. When first place is shared, everyone who shares it gets the title.']])}</div>
            <div class="k"><h2>Which matches count</h2>${d([[`Latest ${A.MAX_MATCHES} matches`, `The normal view. It starts at ${A.MIN_MATCHES} matches. Older tournaments saved as a final table can’t be split, so for some players a few less than ${A.MAX_MATCHES} count. The number stands beside each name.`], ['All time', `Every match, also from ${A.MIN_MATCHES} matches.`], ['A month or chosen dates', `From ${A.MIN_TOURNAMENTS} tournaments in that time. A tournament belongs to the date the organiser chose.`], ['Ranking', 'Points a match first, then matches won, then point difference. Players who are equal in all three share the place.']])}</div>
            <div class="k"><h2>Teammates and opponents</h2>${d([['Best teammate', `The highest share of matches won together, then the most points a match, then the longest run of wins. From ${A.MIN_PAIR} matches together.`], ['Closest rival', `The fewest points between the two scores on average, whoever won. From ${A.MIN_PAIR} matches against each other.`]])}</div>
            <div class="k"><h2>Skill</h2>${d([['A number from 0 to 10', 'Matches won count for 40%, the share of points won for 25%, titles for 25% and top-three places for 10%. It uses the latest matches in the same way as the ranking, up to 30, from the last 4 months, and starts at 20 matches. It doesn’t change the ranking.']])}${left.length ? `<h2 style="margin-top:26px">Left out</h2><p class="hint" style="margin-top:10px;line-height:1.5">${left.join(' ')}</p>` : ''}</div></div>`;
    }

    /* ---------- the page ---------- */
    function rowsNow() {
        const rows = Players.careerRows(ui.kind, ui.period === 'all' ? 'all' : 'latest', isMonth() ? ui.period : '');
        let r = rows.find(x => x.key === ui.key);
        const full = Players.careerRows(ui.kind, 'all').find(x => x.key === ui.key);
        if (!r && full) r = { ...full, ranked: false, rank: null, played: 0, titles: 0, finals: 0 };   // nothing in that month
        if (!r && ui.kind === 'player' && load().names.has(ui.key)) {   // only ever played with a fixed partner
            const e = A.eligible(load(), ui.key, { kind: 'team' });
            r = { key: ui.key, name: nameOf(ui.key), ranked: false, played: e.matches, finals: e.tournaments, titles: 0, events: [], onlyTeam: true };
        }
        if (r && full) r.events0 = full.events;
        return { rows, r };
    }
    function render() {
        if (root.hidden) return;
        plots = {};
        const { rows, r } = rowsNow();
        if (!r) {
            K.draw(root, `<a class="back only-wide" href="#/players">${icon('chevron-left', 20, 2.6)}<span>Players</span></a><div class="empty" style="margin-top:20px">${!CloudSync.state.lastSync && CloudSync.state.api !== 'none' ? 'Loading…' : `<b>No one called ${esc(titleCaseName(ui.key))}</b>The name may have been changed or merged. <a href="#/players">See all players</a>`}</div>`);
            return;
        }
        const kinds = new Set(load().results.filter(x => x.player === ui.key).map(x => (x.team ? 'team' : 'individual'))), both = kinds.size > 1;
        if (!both) ui.matches = kinds.has('team') ? 'team' : 'individual';
        const months = ui.kind === 'team' ? [...new Set((r.events0 || []).filter(e => e.finished && e.played).map(e => e.date.slice(0, 7)))].sort().reverse() : A.months(load(), ui.key, 'all').reverse();
        const body = ui.kind === 'team' ? pairBody(r) : { form, teammates, opponents, how }[ui.tab](r);
        K.draw(root, `${top(r, rows)}${tools(months, both)}${body}`);
        draw();
        const on = root.querySelector('.pf-tools .seg .on');   // keep the chosen tab in view on a narrow phone
        if (on) on.parentElement.scrollLeft = on.offsetLeft - 20;
    }
    function pairBody(r) {
        const two = r.name.split(/\s*&\s*/).filter(Boolean), done = r.wins + r.ties + r.losses;
        return `<div class="pf-grid"><div><h2>${r.ranked ? games(done) : 'Not enough matches yet'}</h2>${r.ranked ? wtl(r) : `<p class="hint" style="margin-top:8px">${games(r.played)} so far. Pairs are ranked from ${isMonth() ? `${A.MIN_TOURNAMENTS} tournaments in the month` : games(A.MIN_MATCHES)}.</p>`}
            ${two.length === 2 ? `<h2 style="margin-top:36px">The two players</h2><div class="col g14" style="margin-top:16px">${two.map(n => `<a class="k row" href="#/players/${encodeURIComponent(K.key(n))}">${K.av(n, 42)}<b class="p-name">${esc(titleCaseName(n))}</b><span class="chev mu">${icon('chevron-right')}</span></a>`).join('')}</div>` : ''}</div>${tournaments(r)}</div>`;
    }

    function open(kind, key, tab) {
        const k = K.key(key);
        if (k !== ui.key || kind !== ui.kind) Object.assign(ui, { key: k, kind, period: isMonth() ? 'latest' : ui.period, open: '', a: '', b: '', matches: 'individual', more: {} });
        const next = TABS.some(t => t[0] === tab) ? tab : 'form';
        if (next !== ui.tab) { ui.open = ''; ui.more = {}; }
        ui.tab = next;
        render();
    }
    // Redraw in place, keeping the scroll position and the focus.
    function again(selector) {
        const y = scrollY;
        render();
        scrollTo(0, y);
        const el = selector && root.querySelector(selector);
        if (el) el.focus({ preventScroll: true });
    }
    root.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        const d = b.dataset;
        if ('edit' in d) return Players.edit(ui.kind, (rowsNow().r || {}).name || ui.key);
        if (d.line) { ui.line = d.line; return again('[data-line]'); }
        if (d.by) { ui.by = d.by; ui.open = ''; return again(`[data-by="${d.by}"]`); }
        if (d.more) { ui.more[d.more] = d.more === 'few' ? 999 : (ui.more[d.more] || (d.more === 't' ? 6 : 8)) + 12; return again(`[data-more="${d.more}"]`); }
        if (d.open !== undefined) { ui.open = ui.open === d.open ? '' : d.open; delete ui.more.log; again(); const x = [...root.querySelectorAll('[data-open]')].find(y => y.dataset.open === d.open); if (x) x.focus({ preventScroll: true }); }
    });
    root.addEventListener('change', e => { const id = e.target.dataset.pick; if (id) { ui[id] = e.target.value; ui.open = ''; again(`[data-pick="${id}"]`); } });
    let width = innerWidth;
    addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if (!root.hidden) draw(); } });
    const fresh = () => { data = null; if (!root.hidden) again(); };
    window.addEventListener('padel:data-changed', fresh);
    window.addEventListener('padel:engine', e => { if (e.detail !== 'score') data = null; });

    return { open, render: fresh, title: () => (load().names.get(ui.key) || K.pair(titleCaseName(ui.key))) };
})();
