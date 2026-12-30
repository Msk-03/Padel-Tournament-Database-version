/* Analysis page: performance by month, best teammates and closest rivals of one player. All figures
   come from analysis.js; this file only shows them. Built from the tournaments on this device, which
   cloud.js keeps in step with the online database, so it also works offline. */
window.AnalysisPage = (() => {
    const A = window.Analysis, $ = id => document.getElementById(id);
    const PLAYER_STORE = 'padel_analysis_player';
    const SECTIONS = ['performance', 'teammates', 'opponents', 'method'];
    const TOP = 8;              // rows in a ranked chart (the table below lists everyone)
    const TREND_MONTHS = 12;    // months in a line chart (its table lists all of them)
    const ui = { player: '', section: 'performance', kind: 'all', period: 'latest', month: '', a: '', b: '', monthPicked: false, comparePicked: false, by: 'player', mate: '', rival: '', rows: {} };
    let data = null, signature = '', plots = {}, shownState = '';

    /* ---------- text ---------- */
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthName = m => (m ? `${MONTHS[m.slice(5) - 1]} ${m.slice(0, 4)}` : '');
    const monthShort = m => MONTHS[m.slice(5) - 1].slice(0, 3);
    const niceDate = d => (d ? `${Number(d.slice(8, 10))} ${MONTHS[d.slice(5, 7) - 1].slice(0, 3)} ${d.slice(0, 4)}` : 'No date');
    const range = (from, to) => (!from ? 'no dates saved' : from === to ? niceDate(from) : `${niceDate(from)} – ${niceDate(to)}`);
    const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
    const games = n => plural(n, 'match', 'matches');
    const pts = n => { const v = Math.round((Number(n) || 0) * 10000) / 10000; return Math.sign(v) * Math.round(Math.abs(v) + 1e-9) || 0; };
    const avg = n => Rating.average(n);
    // Two decimals like Rating.average, and safe for values below zero.
    const avgAny = n => (n < 0 ? '-' : '') + Rating.average(Math.abs(n));
    const signed = (n, f = pts) => { const s = String(f(n)); return Number(s) > 0 ? '+' + s : s === '-0' ? '0' : s; };
    const pct = n => `${Math.round(n)}%`;
    const inProgress = m => m >= A.currentMonth();
    const WORD = { W: ['win', 'wins'], T: ['tie', 'ties'], L: ['loss', 'losses'] };
    const runText = (n, r) => (n ? `${n} ${WORD[r][n === 1 ? 0 : 1]}` : '–');
    const recordText = x => [plural(x.wins, 'win'), x.ties ? plural(x.ties, 'tie') : '', plural(x.losses, 'loss', 'losses')].filter(Boolean).join(', ');
    const me = () => (data.names.get(ui.player) || '');
    const nameOf = k => data.names.get(k) || k;
    const scope = () => ({ month: ui.period === 'month' ? ui.month : '', all: ui.period === 'all', kind: ui.kind });
    // latest (the main view) | all | month
    const periodName = () => (ui.period === 'month' ? monthName(ui.month) : ui.period === 'all' ? 'All-time' : `Latest ${A.MAX_MATCHES} matches`);
    const rounds = n => plural(n, 'tournament');
    // Why there are no figures for this period.
    function shortfall() {
        const e = A.eligible(data, ui.player, scope()), name = esc(me());
        if (ui.period !== 'month') return `These figures need ${A.MIN_MATCHES} matches. ${name} has ${e.matches} so far.`;
        return e.matches ? `Monthly figures need ${A.MIN_TOURNAMENTS} tournaments in the month. ${name} played ${e.tournaments} in ${periodName()}.` : `${name} has no matches in ${periodName()}. Choose another month.`;
    }
    const monthOption = (m, sel, e) => `<option value="${m}"${m === sel ? ' selected' : ''}>${monthName(m)}${!e.matches ? ' (no matches)' : !e.enough ? ` (${rounds(e.tournaments)})` : inProgress(m) ? ' (in progress)' : ''}</option>`;
    const monthOptions = (list, sel) => [...new Set(list)].sort().reverse().map(m => monthOption(m, sel, A.eligible(data, ui.player, { month: m, kind: ui.kind }))).join('');
    // The line above each section: who, which period, how many matches.
    const scopeLine = (from, to, n, played, extra = '') => `<p class="an-scope"><b>${esc(me())}</b> · ${ui.period === 'latest' ? `Latest ${games(n)}${played > n ? ` of ${played}` : ''} · ${range(from, to)}`
        : `${periodName()}${ui.period === 'month' && inProgress(ui.month) ? ' (in progress)' : ''} · ${range(from, to)} · ${games(n)}`}${extra}</p>`;
    // Everything shown on hover, tap or keyboard focus: "strong text|line|line".
    const tip = (...lines) => { const t = lines.filter(Boolean); return `data-tip="${esc(t.join('|'))}" tabindex="0" aria-label="${esc(t.join(', '))}"`; };

    function avatar(name, key) {
        const photo = window.CloudSync && CloudSync.getPhoto ? CloudSync.getPhoto('player', key) : null;
        if (photo) return `<span class="pl-avatar has-photo an-av" aria-hidden="true"><img src="${esc(photo)}" alt=""></span>`;
        let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 360;
        const parts = name.replace(/&/g, ' ').trim().split(/\s+/);
        return `<span class="pl-avatar an-av" style="--h:${h}" aria-hidden="true">${esc(((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0] || '')[1] || '')).toUpperCase())}</span>`;
    }

    /* ---------- building blocks ---------- */
    const table = (head, rows, cls = 'an-tbl') => `<div class="table-responsive"><table class="${cls}"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const asTable = (id, inner) => `<details class="an-details" id="an-d-${id}"><summary>Show as table</summary>${inner}</details>`;
    const legend = items => `<ul class="an-legend">${items.map(([cls, text]) => `<li><i class="${cls}"></i>${text}</li>`).join('')}</ul>`;
    const card = (heading, sub, inner, cls = '') => `<section class="panel an-chart ${cls}"><h3>${heading}</h3>${sub ? `<p class="an-sub">${sub}</p>` : ''}${inner}</section>`;
    const note = text => `<p class="an-note"><b aria-hidden="true">!</b><span>${text}</span></p>`;
    const plot = (id, draw) => { plots[id] = draw; return `<div class="an-plot" data-plot="${id}"></div>`; };
    const empty = text => `<p class="an-empty">${text}</p>`;
    const tile = (label, value, sub, extra = '') => `<div class="an-tile"><span>${label}</span><strong>${value}</strong><small>${sub}</small>${extra}</div>`;
    const how = '<p class="an-how"><button type="button" data-go="method">How is this calculated?</button></p>';
    // Long lists show their first rows and a button for the rest.
    function more(id, list, first) {
        const n = ui.rows[id] || first;
        return { rows: list.slice(0, n), button: list.length > n ? `<button type="button" class="btn btn-secondary btn-sm an-more" data-more="${id}" data-n="${id === 'log' ? n + first : list.length}">Show ${id === 'log' ? Math.min(first, list.length - n) + ' more' : 'all ' + list.length}</button>` : '' };
    }

    /* ---------- charts drawn to the width of their box ---------- */
    // Whole, evenly spaced steps from 0 to at least max.
    function ticks(max, count = 4) {
        max = Math.max(max, 1);
        const raw = max / count, mag = 10 ** Math.floor(Math.log10(raw));
        const step = Math.max(1, [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw && Number.isInteger(s)) || Math.ceil(raw));
        const out = [0]; while (out[out.length - 1] < max - 1e-9) out.push(out[out.length - 1] + step);
        return out;
    }
    const text = (x, y, s, cls = '', anchor = 'middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}">${esc(s)}</text>`;
    const svg = (w, h, label, inner) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="group" aria-label="${esc(label)}">${inner}</svg>`;

    // A monthly value. Months without matches leave a gap; they are never drawn as zero.
    function lineChart(w, items, { label, max, unit = '', format }) {
        const h = 220, L = 38, R = 14, T = 22, B = 44, ys = max === 100 ? [0, 25, 50, 75, 100] : ticks(max), top = ys[ys.length - 1];
        const band = (w - L - R) / items.length, X = i => L + band * (i + .5), Y = v => T + (h - T - B) * (1 - v / top);
        let out = ys.map(v => `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v ? 'grid' : 'axis'}"/>${text(L - 8, Y(v) + 4, v + unit, 'tick', 'end')}`).join('');
        let path = '', open = false;
        items.forEach((d, i) => { if (d.v === null) { open = false; return; } path += `${open ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(d.v).toFixed(1)}`; open = true; });
        out += `<path d="${path}" class="line"/>`;
        const last = items.map(d => d.v !== null).lastIndexOf(true);
        // The value sits above its dot, or below it where the line comes down to the dot.
        const falling = i => i > 0 && items[i - 1].v !== null && Y(items[i].v) - Y(items[i - 1].v) > 12 && Y(items[i].v) + 24 < h - B;
        items.forEach((d, i) => {
            out += text(X(i), h - B + 17, d.short, `tick${d.selected ? ' on' : ''}`) + text(X(i), h - B + 32, d.n || '–', 'tick count');
            const dot = d.v === null ? '' : `<circle cx="${X(i)}" cy="${Y(d.v)}" r="${d.selected ? 6 : 4.5}" class="dot${d.now ? ' now' : ''}"/>${i === last || d.selected ? text(X(i), Y(d.v) + (falling(i) ? 20 : -11), format(d.v), 'value') : ''}`;
            out += `<g class="hit" role="img" ${tip(...d.tip)}><rect x="${X(i) - band / 2}" y="0" width="${band}" height="${h}"/><line x1="${X(i)}" x2="${X(i)}" y1="${T}" y2="${h - B}" class="cross"/>${dot}</g>`;
        });
        return svg(w, h, label, out);
    }

    // Columns standing on a zero line; values below zero hang under it.
    function columnChart(w, groups, { label }) {
        const h = 230, L = 44, R = 10, T = 22, B = 30, all = groups.flatMap(g => g.bars.map(b => b.v));
        const hi = Math.max(0, ...all), lo = Math.min(0, ...all), step = ticks(Math.max(hi, -lo))[1];
        const top = Math.ceil(hi / step) * step, bottom = Math.floor(lo / step) * step || 0, span = top - bottom || 1;
        const Y = v => T + (h - T - B - (lo < 0 ? 14 : 0)) * (1 - (v - bottom) / span), ys = [];
        for (let v = bottom; v <= top; v += step) ys.push(v);
        let out = ys.map(v => `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v ? 'grid' : 'axis'}"/>${text(L - 8, Y(v) + 4, v, 'tick', 'end')}`).join('');
        const band = (w - L - R) / groups.length, bw = 24, gap = 14;
        groups.forEach((g, i) => {
            const cx = L + band * (i + .5), total = g.bars.length * bw + (g.bars.length - 1) * gap;
            g.bars.forEach((b, k) => {
                const x = cx - total / 2 + k * (bw + gap), y0 = Y(0), y1 = Y(b.v), len = Math.abs(y1 - y0), r = Math.min(4, len), up = b.v >= 0;
                const shape = len < .5 ? '' : up ? `M${x} ${y0}V${y1 + r}Q${x} ${y1} ${x + r} ${y1}H${x + bw - r}Q${x + bw} ${y1} ${x + bw} ${y1 + r}V${y0}Z` : `M${x} ${y0}V${y1 - r}Q${x} ${y1} ${x + r} ${y1}H${x + bw - r}Q${x + bw} ${y1} ${x + bw} ${y1 - r}V${y0}Z`;
                out += `<g class="hit" role="img" ${tip(...b.tip)}><rect x="${x - gap / 2}" y="${T}" width="${bw + gap}" height="${h - T - B}"/><path d="${shape}" class="${b.cls}"/>${text(x + bw / 2, up ? y1 - 7 : y1 + 15, b.text, 'value')}</g>`;
            });
            out += text(cx, h - 9, g.label, 'tick');
        });
        return svg(w, h, label, out);
    }

    // One mark per match: above the line for wins, below for losses, on it for ties.
    function marginChart(w, list, label) {
        const L = 38, R = 12, T = 14, B = 34, h = 230, fit = Math.max(6, Math.floor((w - L - R) / 22)), shown = list.slice(-fit);
        const top = ticks(Math.max(4, ...shown.map(m => m.margin)), 2), max = top[top.length - 1], Y = v => T + (h - T - B) * (1 - (v + max) / (2 * max));
        const band = (w - L - R) / shown.length, X = i => L + band * (i + .5);
        let out = '';
        [...top.slice(1).map(v => -v).reverse(), ...top].forEach(v => { out += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v ? 'grid' : 'axis'}"/>${text(L - 8, Y(v) + 4, v > 0 ? '+' + v : v, 'tick', 'end')}`; });
        let lastX = -99;
        shown.forEach((m, i) => {
            const x = X(i), y = Y(m.diff), mark = m.result === 'W' ? `<circle cx="${x}" cy="${y}" r="5.5" class="m-win"/>` : m.result === 'L' ? `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" rx="1.5" class="m-loss"/>` : `<path d="M${x} ${y - 7}L${x + 7} ${y}L${x} ${y + 7}L${x - 7} ${y}Z" class="m-tie"/>`;
            out += `<g class="hit" role="img" ${tip(`${WORD[m.result][0][0].toUpperCase()}${WORD[m.result][0].slice(1)} ${m.scored}–${m.conceded}`, m.result === 'T' ? 'Level' : `Margin ${m.margin}`, `With ${partner(m)} v ${m.theirs.label}`, niceDate(m.date))}><rect x="${x - band / 2}" y="0" width="${band}" height="${h - B}"/><line x1="${x}" x2="${x}" y1="${Y(0)}" y2="${y}" class="stem s-${m.result}"/>${mark}</g>`;
            const first = i === 0 || shown[i - 1].date !== m.date;
            if (first && x - lastX > 52 && x < w - R - 14) { out += text(Math.max(x, L + 14), h - 12, m.date ? `${Number(m.date.slice(8))} ${monthShort(m.month)}` : '–', 'tick'); lastX = x; }
        });
        return svg(w, h, label, out);
    }

    function drawPlots() {
        document.querySelectorAll('#an-body [data-plot]').forEach(box => { const w = Math.floor(box.clientWidth); if (w > 60 && plots[box.dataset.plot]) box.innerHTML = plots[box.dataset.plot](w); });
        // A count that does not fit inside its part of the bar is left out (the tip and the table have it).
        document.querySelectorAll('#an-body .an-seg').forEach(s => { s.textContent = s.dataset.n; if (s.scrollWidth > s.clientWidth || s.clientWidth < 16) s.textContent = ''; });
        const latest = document.querySelector('#an-body .an-latest');
        if (latest) { const n = document.querySelectorAll('#an-body [data-plot=margins] .hit').length; latest.textContent = n < Number(latest.dataset.count) ? `The latest ${n} of ${latest.dataset.count} matches; the table has all of them.` : ''; }
    }

    /* ---------- ranked rows (names on the left, bars on the right) ---------- */
    const who = (x, pick) => `<button type="button" class="an-name" ${pick}="${esc(x.key)}" title="Show ${esc(x.name)}"><b>${esc(x.name)}</b><small>${games(x.matches)}</small></button>`;
    const bar = (value, max, cls, label, tips) => `<span class="an-line"><i class="${cls}" role="img" ${tip(...tips)} style="width:${max ? Math.max(0, (100 * value) / max).toFixed(2) : 0}%"></i><em>${label}</em></span>`;
    const ranked = (list, pick, inner) => `<div class="an-rows">${list.map(x => `<div class="an-row">${who(x, pick)}<div class="an-bars">${inner(x)}</div></div>`).join('')}</div>`;
    const topNote = n => (n > TOP ? ` Top ${TOP} of ${n}; everyone is in the table below.` : '');

    /* ---------- performance ---------- */
    function performance() {
        const f = scope(), s = A.summary(data, ui.player, f);
        const head = s ? scopeLine(s.from, s.to, s.matches, s.played) : '';
        const cards = !s ? empty(shortfall()) : `<div class="an-tiles">
            ${tile('Average points scored', avg(s.avgScored), `per match · ${avg(s.avgConceded)} conceded`)}
            ${tile('Win percentage', pct(s.winPct), `${s.wins} won · ${s.ties} tied · ${s.losses} lost`)}
            ${tile('Points scored – conceded', `${pts(s.scored)} – ${pts(s.conceded)}`, `total in ${games(s.matches)}`)}
            ${tile('Net point difference', signed(s.net), `total · ${signed(s.avgNet, avgAny)} per match`)}
        </div>`;

        const all = A.trend(data, ui.player, ui.kind), shown = all.slice(-TREND_MONTHS), lengths = [...new Set(all.flatMap(t => (t.stats ? t.stats.lengths : [])))].sort((a, b) => a - b);
        let trends = '';
        if (shown.length && !all.some(t => t.stats)) trends = empty(`Monthly charts start with the first month in which ${esc(me())} plays ${A.MIN_TOURNAMENTS} tournaments.`);
        else if (shown.length) {
            const span = `${monthName(shown[0].month)}${shown.length > 1 ? ' – ' + monthName(shown[shown.length - 1].month) : ''}${all.length > TREND_MONTHS ? ` (latest ${TREND_MONTHS} of ${all.length} months; all are in the table)` : ''}`;
            const items = pick => shown.map(({ month, stats, matches }) => ({ v: stats ? pick(stats) : null, n: matches, short: monthShort(month), now: inProgress(month), selected: ui.period === 'month' && month === ui.month }));
            const tips = (list, value) => list.map((d, i) => { const { month, stats, matches, tournaments } = shown[i]; return { ...d, tip: stats ? [value(stats), monthName(month) + (d.now ? ' (in progress)' : ''), `${games(stats.matches)}: ${recordText(stats)}`] : [matches ? 'Not enough' : 'No matches', monthName(month), matches ? `${rounds(tournaments)}, ${games(matches)}` : ''] }; });
            const a = tips(items(x => x.avgScored), x => `${avg(x.avgScored)} points per match`), b = tips(items(x => x.winPct), x => `${pct(x.winPct)} won`);
            const key = `Small numbers: matches played.${shown.some(t => !t.stats && t.matches) ? ` No dot: fewer than ${A.MIN_TOURNAMENTS} tournaments.` : ''}${shown.some(t => inProgress(t.month) && t.stats) ? ' Hollow dot: month in progress.' : ''}`;
            const rows = [...all].reverse().map(({ month, stats, matches, tournaments }) => [monthName(month) + (inProgress(month) ? ' (in progress)' : ''), tournaments, matches, ...(stats ? [avg(stats.avgScored), pct(stats.winPct), `${stats.wins}-${stats.ties}-${stats.losses}`] : ['–', '–', '–'])]);
            const head = ['Month', 'Tournaments', 'Matches', 'Avg points', 'Win %', 'W-T-L'];
            trends = `<div class="an-grid">
                ${card('Average points scored per match', `By month, ${span}. ${key}`, plot('avg', w => lineChart(w, a, { label: 'Average points scored per match by month', max: Math.max(...a.map(d => d.v || 0)), format: avg }))
                    + (lengths.length > 1 ? note(`Matches were played to different totals (${lengths.join(', ')} points). Longer matches give higher averages.`) : '') + asTable('avg', table(head, rows)))}
                ${card('Win percentage', `By month, ${span}. ${key}`, plot('win', w => lineChart(w, b, { label: 'Win percentage by month', max: 100, unit: '%', format: pct })) + asTable('win', table(head, rows)))}
            </div>`;
        }
        return `${head}${cards}${trends}${all.some(t => t.stats) ? comparison() : ''}${how}`;
    }

    function comparison() {
        const { a, b, change: c } = A.compare(data, ui.player, ui.a, ui.b, ui.kind), has = A.months(data, ui.player, ui.kind);
        const options = sel => monthOptions([...has, ui.a, ui.b], sel);
        const A1 = monthName(ui.a), B1 = monthName(ui.b), name = esc(me());
        const notes = [];
        for (const [stats, m] of [[a, ui.a], [b, ui.b]]) if (!stats) {
            const e = A.eligible(data, ui.player, { month: m, kind: ui.kind });
            notes.push(`Not enough match data: ${name} ${e.matches ? `played ${rounds(e.tournaments)} in ${monthName(m)} and a month needs ${A.MIN_TOURNAMENTS}` : `has no matches in ${monthName(m)}`}. Choose another month to compare.`);
        }
        for (const [stats, m] of [[a, ui.a], [b, ui.b]]) if (stats && inProgress(m)) notes.push(`${monthName(m)} is still in progress, so its totals can still grow.`);
        if (c && a.matches !== b.matches) notes.push(`${A1} has ${games(a.matches)} and ${B1} has ${games(b.matches)}. Totals grow with every match, so use the per-match rows to compare fairly.`);
        if (c && a.lengths.join() !== b.lengths.join()) notes.push(`Matches were to ${a.lengths.join(' and ')} points in ${A1} and ${b.lengths.join(' and ')} in ${B1}, which changes the averages too.`);

        const step = (n, up, down) => (pts(n) === 0 ? null : `${Math.abs(pts(n))} ${n > 0 ? up : down}`);
        const more = c && step(c.scored, 'more', 'fewer'), against = c && step(c.conceded, 'more', 'fewer');
        const sentence = c ? `<p class="an-read">In ${A1}, ${name} ${more && against ? `scored ${more} points and conceded ${against} than` : more ? `scored ${more} points than in ${B1} and conceded the same number as` : against ? `conceded ${against} points than in ${B1} and scored the same number as` : 'scored and conceded the same number of points as'} in ${more && against || !more && !against ? B1 : 'that month'}. The net difference ${pts(c.net) === 0 ? `stayed at ${signed(a.net)}` : `went from ${signed(b.net)} to ${signed(a.net)} (<b>${signed(c.net)}</b>)`}.</p>` : '';

        const cell = (s, k, f) => (s ? f(s[k]) : '–');
        // For points conceded, fewer is better.
        const delta = (k, f, goodUp = 1) => { if (!c) return '–'; const v = signed(c[k], f), n = Number(v) * goodUp; return `<b class="${goodUp && n > 0 ? 'good' : goodUp && n < 0 ? 'bad' : ''}">${v}</b>`; };
        const row = (label, k, f, goodUp, sign) => [label, cell(a, k, sign ? n => signed(n, f) : f), cell(b, k, sign ? n => signed(n, f) : f), delta(k, f, goodUp)];
        const rows = [row('Matches', 'matches', pts, 0), row('Points scored', 'scored', pts, 1), row('Points conceded', 'conceded', pts, -1), row('Net point difference', 'net', pts, 1, true),
            row('Scored per match', 'avgScored', avgAny, 1), row('Conceded per match', 'avgConceded', avgAny, -1), row('Net per match', 'avgNet', avgAny, 1, true)];

        const months = [[a, ui.a], [b, ui.b]].filter(x => x[0]);
        const charts = !months.length ? '' : `<div class="an-pair">
            <div><h4>Points scored and conceded</h4><p class="an-sub">Totals, ${months.map(([, m]) => monthName(m)).join(' and ')}</p>${legend([['c-for', 'Scored'], ['c-against', 'Conceded']])}${plot('points', w => columnChart(w, months.map(([s, m]) => ({ label: monthName(m), bars: [
                { v: s.scored, text: pts(s.scored), cls: 'c-for', tip: [`${pts(s.scored)} scored`, monthName(m), `${games(s.matches)}, ${avg(s.avgScored)} per match`] },
                { v: s.conceded, text: pts(s.conceded), cls: 'c-against', tip: [`${pts(s.conceded)} conceded`, monthName(m), `${games(s.matches)}, ${avg(s.avgConceded)} per match`] }] })), { label: 'Points scored and conceded in the two months' }))}</div>
            <div><h4>Net point difference</h4><p class="an-sub">Scored minus conceded, ${months.map(([, m]) => monthName(m)).join(' and ')}</p>${legend([['c-up', 'Above zero'], ['c-down', 'Below zero']])}${plot('net', w => columnChart(w, months.map(([s, m]) => ({ label: monthName(m), bars: [
                { v: s.net, text: signed(s.net), cls: s.net < 0 ? 'c-down' : 'c-up', tip: [`${signed(s.net)} net`, monthName(m), `${pts(s.scored)} scored, ${pts(s.conceded)} conceded`] }] })), { label: 'Net point difference in the two months' }))}</div>
        </div>`;
        return `<section class="panel an-compare">
            <div class="an-compare-head"><div><h3>Compare two months</h3><p class="an-sub">Points scored against points conceded, by month</p></div>
                <div class="an-selects"><label class="an-f"><span>Compare</span><select id="an-a">${options(ui.a)}</select></label><label class="an-f"><span>Against</span><select id="an-b">${options(ui.b)}</select></label></div></div>
            ${notes.map(note).join('')}${sentence}${charts}
            ${table(['', A1, B1, 'Change'], rows, 'an-tbl an-cmp')}
        </section>`;
    }

    /* ---------- shared by teammates and opponents ---------- */
    const partner = m => m.mine.players.filter(k => k !== ui.player).map(nameOf).join('') || '–';
    function coverage(list) {
        const s = A.summary(data, ui.player, scope()), found = A.matchesOf(data, ui.player, scope()), missing = (s ? s.matches : 0) - found.length;
        return { s, found, text: s ? scopeLine(s.from, s.to, s.matches, s.played, missing > 0 ? ` <span class="an-missing">${missing === 1 ? '1 of them is' : missing + ' of them are'} saved only as a final table, without who played whom, and not used here.</span>` : '') : '' };
    }
    const noMatches = s => empty(s ? 'These matches are saved only as final tables, without who played whom.' : shortfall());
    function matchLog(list, withRival) {
        const { rows, button } = more('log', [...list].reverse(), 10);
        return table(['Date', 'Result', 'With', 'Against', 'Margin', 'Tournament'], rows.map(m => [niceDate(m.date), `<b class="r-${m.result}">${m.result}</b> ${m.scored}–${m.conceded}`, esc(partner(m)), esc(m.theirs.label), `${m.margin}`, esc(m.tournament)]), 'an-tbl an-log') + button;
    }
    const picker = (id, label, list, sel) => `<label class="an-f"><span>${label}</span><select id="${id}">${[...list].sort((a, b) => a.name.localeCompare(b.name)).map(x => `<option value="${esc(x.key)}"${x.key === sel ? ' selected' : ''}>${esc(x.name)} (${games(x.matches)})</option>`).join('')}</select></label>`;
    const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;

    /* ---------- teammates ---------- */
    function teammates() {
        const { s, found, text: head } = coverage(), min = A.minTogether(scope());
        if (!found.length) return head + noMatches(s) + how;
        const list = A.teammates(data, ui.player, scope()), enough = list.filter(x => x.enough), few = list.filter(x => !x.enough);
        if (!list.length) return head + empty('No teammates found in these matches.') + how;
        if (!list.some(x => x.key === ui.mate)) ui.mate = (enough[0] || [...few].sort((a, b) => b.matches - a.matches)[0]).key;
        const best = enough[0], mate = list.find(x => x.key === ui.mate), top = enough.slice(0, TOP), most = [...few].sort((a, b) => b.matches - a.matches)[0];

        const hero = best ? `<section class="panel an-hero">${avatar(best.name, best.key)}<div class="an-hero-text"><p class="eyebrow">BEST TEAMMATE · ${periodName().toUpperCase()}</p><h3>${esc(best.name)}</h3><p class="an-sub">Won ${pct(best.winPct)} of ${games(best.matches)} together (${recordText(best)}).</p></div>
                <dl class="an-facts">${fact('Win %', pct(best.winPct))}${fact('Matches', best.matches)}${fact('Avg team points', avg(best.avgScored))}${fact('Longest winning run', best.longest || '–')}${fact('Current run', runText(best.current, best.currentResult))}</dl></section>`
            : `<section class="panel an-hero"><div class="an-hero-text"><p class="eyebrow">BEST TEAMMATE · ${periodName().toUpperCase()}</p><h3>Not enough matches yet</h3><p class="an-sub">A teammate is ranked from ${min} matches together. The most is ${most.matches}, with ${esc(most.name)}.</p></div></section>`;

        const charts = !top.length ? '' : `<div class="an-grid">
            ${card('Win percentage by teammate', `${periodName()}. ${min} or more together.${topNote(enough.length)}`, ranked(top, 'data-mate', x => bar(x.winPct, 100, 'c-for', pct(x.winPct), [`${pct(x.winPct)} won`, `With ${x.name}`, `${games(x.matches)}: ${recordText(x)}`])))}
            ${card('Average points with each teammate', `${periodName()}. Points per match.`, legend([['c-for', 'Scored'], ['c-against', 'Conceded']]) + (() => { const max = Math.max(...top.flatMap(x => [x.avgScored, x.avgConceded])); return ranked(top, 'data-mate', x => bar(x.avgScored, max, 'c-for', avg(x.avgScored), [`${avg(x.avgScored)} scored per match`, `With ${x.name}`, games(x.matches)]) + bar(x.avgConceded, max, 'c-against', avg(x.avgConceded), [`${avg(x.avgConceded)} conceded per match`, `With ${x.name}`, games(x.matches)])); })())}
        </div>`;

        const run = mate.current, len = mate.list.length;
        const timeline = card(`Results with ${esc(mate.name)}`, `${periodName()}. ${games(len)}, oldest first. A loss or a tie ends a winning run.`,
            `<div class="an-pick">${picker('an-mate', 'Teammate', list, ui.mate)}<p><b>Longest winning run:</b> ${mate.longest || '–'} · <b>Current run:</b> ${runText(run, mate.currentResult)}</p></div>
            <ol class="an-streak">${mate.list.map((m, i) => `<li class="r-${m.result}${mate.longest > 1 && i >= mate.longestFrom && i <= mate.longestTo ? ' in-best' : ''}${i >= len - run ? ' in-now' : ''}" role="img" ${tip(`${m.scored}–${m.conceded}`, `${WORD[m.result][0][0].toUpperCase()}${WORD[m.result][0].slice(1)} v ${m.theirs.label}`, niceDate(m.date))}>${m.result}</li>`).join('')}</ol>
            <ul class="an-legend an-streak-key"><li><i class="k-best"></i>Longest winning run</li><li><i class="k-now"></i>Current run</li></ul>
            <details class="an-details" id="an-d-mate"><summary>Show as table</summary>${matchLog(mate.list)}</details>`, 'an-wide');

        const cols = ['#', 'Teammate', 'Matches', 'Win %', 'W-T-L', 'Avg points', 'Avg conceded', 'Longest run', 'Current run'];
        const line = (x, i) => [i === null ? '–' : `<strong>${i + 1}</strong>`, `<button type="button" class="an-link" data-mate="${esc(x.key)}">${esc(x.name)}</button>`, x.matches, `<strong>${pct(x.winPct)}</strong>`, `${x.wins}-${x.ties}-${x.losses}`, avg(x.avgScored), avg(x.avgConceded), x.longest || '–', runText(x.current, x.currentResult)];
        const full = more('mates', enough, 15), rest = more('few', [...few].sort((a, b) => b.matches - a.matches || b.winPct - a.winPct || a.name.localeCompare(b.name)), 10);
        const tables = (enough.length ? card('All ranked teammates', `${periodName()}. Order: win %, then average points, then longest winning run.`, table(cols, full.rows.map(line), 'leaderboard-table an-full') + full.button, 'an-wide') : '')
            + (few.length ? card('Not enough matches', `Fewer than ${min} matches together, so not ranked. Most matches first.`, table(cols, rest.rows.map(x => line(x, null)), 'leaderboard-table an-full') + rest.button, 'an-wide') : '');
        return head + hero + charts + timeline + tables + how;
    }

    /* ---------- opponents ---------- */
    function opponents() {
        const { s, found, text: head } = coverage(), min = A.minAgainst(scope());
        const pair = ui.by === 'pair', unit = pair ? 'pair' : 'opponent';
        const toggle = `<div class="an-by"><div class="seg" role="group" aria-label="Opponents shown as"><button type="button" data-by="player" class="${pair ? '' : 'active'}" aria-pressed="${!pair}">Individual opponents</button><button type="button" data-by="pair" class="${pair ? 'active' : ''}" aria-pressed="${pair}">Opposing pairs</button></div><small>${pair ? 'The exact two players on the other side.' : 'Each opponent, whoever they partnered.'}</small></div>`;
        if (!found.length) return head + noMatches(s) + how;
        const list = A.opponents(data, ui.player, scope(), ui.by), enough = list.filter(x => x.enough), few = list.filter(x => !x.enough).sort((a, b) => b.matches - a.matches || a.avgMargin - b.avgMargin || a.name.localeCompare(b.name));
        if (!list.length) return head + toggle + empty('The opponents in these matches were saved under team names. Try “Opposing pairs”.') + how;
        if (!list.some(x => x.key === ui.rival)) ui.rival = (enough[0] || few[0]).key;
        const best = enough[0], rival = list.find(x => x.key === ui.rival), top = enough.slice(0, TOP);
        const usual = found.reduce((n, m) => n + m.margin, 0) / found.length;   // this player's average margin against everyone
        const lengths = [...new Set(found.map(m => m.max))].sort((a, b) => a - b);

        const hero = `<section class="panel an-hero">${best && !pair ? avatar(best.name, best.key) : ''}<div class="an-hero-text"><p class="eyebrow">CLOSEST ${pair ? 'RIVAL PAIR' : 'RIVAL'} · ${periodName().toUpperCase()}</p>${best
            ? `<h3>${esc(best.name)}</h3><p class="an-sub">The lowest average margin of all ${pair ? 'opposing pairs' : 'opponents'}: ${avg(best.avgMargin)} points in ${games(best.matches)}. ${esc(me())}’s average against everyone is ${avg(usual)}.</p></div>
                <dl class="an-facts">${fact('Avg margin', avg(best.avgMargin))}${fact('Matches', best.matches)}${fact('W-T-L', `${best.wins}-${best.ties}-${best.losses}`)}${fact('Points', `${pts(best.scored)} – ${pts(best.conceded)}`)}${fact('Net', signed(best.net))}</dl>`
            : `<h3>Not enough matches yet</h3><p class="an-sub">${pair ? 'A pair' : 'An opponent'} is ranked from ${min} matches. The most is ${few[0].matches}, against ${esc(few[0].name)}.</p></div>`}</section>`;

        const far = Math.max(4, ...top.flatMap(x => x.list.map(m => m.margin))), marks = ticks(far, 4).filter(v => v <= far), at = v => ((100 * v) / far).toFixed(2);
        const maxPts = Math.max(...top.flatMap(x => [x.scored, x.conceded])), maxN = Math.max(...top.map(x => x.matches)), widest = Math.max(usual, ...top.map(x => x.avgMargin)) || 1;
        const byMargin = x => { const n = new Map(); x.list.forEach(m => n.set(m.margin, (n.get(m.margin) || 0) + 1)); return [...n].sort((a, b) => a[0] - b[0]); };
        const dots = x => byMargin(x).map(([m, c]) => { const d = Math.min(26, 11 + 4 * Math.sqrt(c - 1) + (c > 1 ? 5 : 0)); return `<i class="an-dot" role="img" ${tip(`${games(c)} by ${plural(m, 'point')}`, `Against ${x.name}`)} style="left:${at(m)}%;--d:${d.toFixed(0)}px">${c > 1 ? c : ''}</i>`; }).join('');
        const seg = (x, k, cls, word) => (x[k] ? `<i class="an-seg ${cls}" data-n="${x[k]}" role="img" ${tip(plural(x[k], ...word), `Against ${x.name}`, `${games(x.matches)}, ${pct(x.winPct)} won`)} style="flex:${x[k]}"></i>` : '');
        const charts = !top.length ? '' : `<div class="an-grid">
            ${card('Average margin', `${periodName()}. Points between the two sides, whoever won; a shorter bar is a closer rival. ${min} or more matches.${topNote(enough.length)}`, legend([['c-for', `Against each ${unit}`], ['k-usual', `Against everyone: ${avg(usual)}`]])
                + `<div class="an-usual" style="--at:${((100 * usual) / widest).toFixed(2)}">${ranked(top, 'data-rival', x => bar(x.avgMargin, widest, 'c-for', avg(x.avgMargin), [`${avg(x.avgMargin)} points apart on average`, `Against ${x.name}`, `${games(x.matches)}: ${recordText(x)}`]))}</div>`
                + (lengths.length > 1 ? note(`Matches were played to different totals (${lengths.join(', ')} points). Margins tend to be larger in longer matches.`) : ''))}
            ${card('Margin of every match', `${periodName()}. Further left is closer; a number in a dot means several matches.`, `<div class="an-rows an-dots">${top.map(x => `<div class="an-row">${who(x, 'data-rival')}<div class="an-strip">${dots(x)}<span class="an-mean" style="left:${at(x.avgMargin)}%"></span></div></div>`).join('')}<div class="an-row an-axis"><span></span><div>${marks.map(v => `<span style="left:${at(v)}%">${v}</span>`).join('')}</div></div></div>` + legend([['k-dot', 'Match'], ['k-mean', 'Average']]) + asTable('dots', table([pair ? 'Pair' : 'Opponent', 'Matches by margin'], top.map(x => [esc(x.name), byMargin(x).map(([m, c]) => `${m} pts: ${c}`).join(' · ')]))))}
            ${card('Won and lost', `${periodName()}. Matches against each ${unit}.`, legend([['c-up', 'Won'], ['c-tie', 'Tied'], ['c-down', 'Lost']]) + ranked(top, 'data-rival', x => `<span class="an-stack" style="width:${((100 * x.matches) / maxN).toFixed(2)}%">${seg(x, 'wins', 'c-up', ['win', 'wins'])}${seg(x, 'ties', 'c-tie', ['tie', 'ties'])}${seg(x, 'losses', 'c-down', ['loss', 'losses'])}</span>`))}
            ${card('Total points scored and conceded', `${periodName()}. All matches against each ${unit}.`, legend([['c-for', 'Scored'], ['c-against', 'Conceded']]) + ranked(top, 'data-rival', x => bar(x.scored, maxPts, 'c-for', pts(x.scored), [`${pts(x.scored)} scored`, `Against ${x.name}`, `Net ${signed(x.net)}`]) + bar(x.conceded, maxPts, 'c-against', pts(x.conceded), [`${pts(x.conceded)} conceded`, `Against ${x.name}`, `Net ${signed(x.net)}`])))}
        </div>`;

        const timeline = card(`Match by match against ${esc(rival.name)}`, `${periodName()}. ${games(rival.matches)}. Points won by (above zero) or lost by (below).`,
            `<div class="an-pick">${picker('an-rival', pair ? 'Opposing pair' : 'Opponent', list, ui.rival)}${legend([['k-win', 'Won'], ['k-loss', 'Lost'], ['k-tie', 'Tied']])}</div>`
            + plot('margins', w => marginChart(w, rival.list, `Margin of each match against ${rival.name}`))
            + `<p class="an-sub an-latest" data-count="${rival.matches}"></p><details class="an-details" id="an-d-rival"><summary>Show as table</summary>${matchLog(rival.list)}</details>`, 'an-wide');

        const cols = ['#', pair ? 'Pair' : 'Opponent', 'Avg margin', 'Matches', 'W-T-L', 'Win %', 'Avg scored', 'Avg conceded', 'Scored', 'Conceded', 'Net'];
        const line = (x, i) => [i === null ? '–' : `<strong>${i + 1}</strong>`, `<button type="button" class="an-link" data-rival="${esc(x.key)}">${esc(x.name)}</button>`, `<strong>${avg(x.avgMargin)}</strong>`, x.matches, `${x.wins}-${x.ties}-${x.losses}`, pct(x.winPct), avg(x.avgScored), avg(x.avgConceded), pts(x.scored), pts(x.conceded), signed(x.net)];
        const full = more('rivals', enough, 15), rest = more('few', few, 10);
        const tables = (enough.length ? card(pair ? 'All opposing pairs' : 'All opponents', `${periodName()}. Order: lowest average margin, then most matches.`, table(cols, full.rows.map(line), 'leaderboard-table an-full') + full.button, 'an-wide') : '')
            + (few.length ? card('Not enough matches', `Fewer than ${min} matches against them, so not ranked. Most matches first.`, table(cols, rest.rows.map(x => line(x, null)), 'leaderboard-table an-full') + rest.button, 'an-wide') : '');
        return head + toggle + hero + charts + timeline + tables + how;
    }

    /* ---------- how it is calculated ---------- */
    function method() {
        const i = data.info, item = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`;
        const teamNames = [...i.teamNames];
        return `<div class="an-grid an-method">
            ${card('Performance', '', `<dl>${item('Average points scored', 'Points scored by the player’s team ÷ matches played. Both partners get the full team score.')}${item('Win percentage', 'Matches won ÷ matches played. A tie counts as a match played, but not as a win.')}${item('Net point difference', 'Points scored − points conceded.')}${item('Change between two months', 'The first month minus the second. For points conceded, a minus is an improvement.')}</dl>`)}
            ${card('Teammates', '', `<dl>${item('Matches together', 'Matches in which both were on the same side, whichever side that was.')}${item('Ranking', `Win percentage, then average points, then longest winning run. From ${A.MIN_PAIR_LATEST} matches together in the latest ${A.MAX_MATCHES}, ${A.MIN_TOGETHER_ALL} all-time or ${A.MIN_PAIR_MONTH} in a month; others are listed separately.`)}${item('Runs', 'A winning run ends with a loss or a tie. The current run is the latest results in a row: wins, losses or ties.')}${item('What it does not say', 'It describes results together. It does not show that a teammate caused them.')}</dl>`)}
            ${card('Opponents', '', `<dl>${item('Margin', 'The points between the two scores, whoever won. A tie is 0.')}${item('Closest rival', `The lowest average margin of everyone the player has faced; then the most matches. From ${A.MIN_PAIR_LATEST} matches in the latest ${A.MAX_MATCHES}, ${A.MIN_AGAINST_ALL} all-time or ${A.MIN_PAIR_MONTH} in a month.`)}${item('Individual or pair', 'Individual counts every match against that player. Pair counts only matches against exactly those two.')}</dl>`)}
            ${card('Which matches count', '', `<dl>${item(`Latest ${A.MAX_MATCHES} matches`, `The main view, also in Player stats. A player needs ${A.MIN_MATCHES} matches. A tournament saved only as a final table counts whole or not at all.`)}${item('All-time', `Every match, also from ${A.MIN_MATCHES} matches.`)}${item('Monthly', `A player needs ${A.MIN_TOURNAMENTS} tournaments in the month. All matches of that month count.`)}${item('Finished tournaments only', 'Results appear once a tournament is finished, as in Player stats. Deleted tournaments and corrected scores change every figure here.')}${item('Points', 'Points scored in matches, without rest points or court multipliers.')}${item('Month', `The date of the tournament. A match after midnight stays with its tournament. The current month follows ${esc(A.TIME_ZONE.split('/')[1])} time.`)}${item('Players', 'Recognised by name. Use Merge players in Player stats if someone appears under two names.')}</dl>`)}
            ${card('Data used now', '', `<dl>${item('Finished tournaments', `${i.tournaments}${i.from ? `, ${range(i.from, i.to)}` : ''}`)}${item('Matches with full details', i.matches)}${item('Final table only', `${plural(i.tablesOnly, 'tournament')} (recorded from paper, or older history removed). ${i.tablesOnly === 1 ? 'It counts' : 'They count'} in Performance, not in Teammates or Opponents.`)}${teamNames.length ? item('Not linked to players', `${esc(teamNames.slice(0, 8).join(', '))}${teamNames.length > 8 ? ` and ${teamNames.length - 8} more` : ''}. Teams need both names, such as “Ali & Omar”.`) : ''}${i.flagged ? item('Matches to check', `${games(i.flagged)} with a missing or unusual score. Unreadable ones are left out; nothing is changed.`) : ''}</dl>`, 'an-wide')}
        </div>`;
    }

    /* ---------- the page ---------- */
    function load() {
        const list = getSavedTournaments().filter(t => t.isFinished);
        const sign = list.map(t => t.id + '|' + t.updatedAt).join();
        if (data && sign === signature) return false;
        signature = sign;
        data = A.collect(list);
        return true;
    }
    // Which player: the one chosen, else the person logged in, else the last one on this device, else whoever played most.
    function choosePlayer(list) {
        if (list.some(p => p.key === ui.player)) return;
        const account = window.CloudSync && CloudSync.account ? CloudSync.account() : null;
        let last = ''; try { last = localStorage.getItem(PLAYER_STORE) || ''; } catch (e) {}
        const found = [account && A.key(account.name), last].find(k => k && list.some(p => p.key === k));
        ui.player = found || (list[0] ? list[0].key : '');
        ui.mate = ui.rival = '';
    }
    function chooseMonths() {
        const has = A.months(data, ui.player, ui.kind), d = A.defaultComparison(data, ui.player, ui.kind);
        if (!ui.monthPicked || !ui.month) ui.month = d.a;
        if (!ui.comparePicked || !ui.a) { ui.a = d.a; ui.b = d.b; }
        return has;
    }

    function status() {
        const api = window.CloudSync ? CloudSync.state.api : 'none';
        return data.results.length ? 'ready' : api === 'checking' || (CloudSync.state.busy && !CloudSync.state.lastSync) ? 'loading' : api === 'error' ? 'error' : 'empty';
    }
    function render() {
        const screen = $('analysis-screen');
        if (!screen || screen.classList.contains('hidden')) return;
        load();
        const state = shownState = status(), body = $('an-body');
        $('an-filters').hidden = $('an-tabs').hidden = state !== 'ready';
        if (state !== 'ready') {
            plots = {};
            body.innerHTML = state === 'loading' ? `<div class="an-skeleton" role="status" aria-label="Loading"><i></i><i></i><i></i><i></i><i class="tall"></i><i class="tall"></i></div>`
                : state === 'error' ? `<div class="an-empty"><p>The statistics could not be loaded.</p><button type="button" class="btn btn-secondary btn-sm" data-retry>Try again</button></div>`
                : empty('Your analysis will appear after your first completed match. Finish a tournament, or record a past one.');
            return;
        }
        const kinds = new Set(data.results.map(r => r.team));
        if (kinds.size < 2) ui.kind = 'all';
        $('an-kind-box').hidden = kinds.size < 2;
        $('an-kind').value = ui.kind;

        const list = A.players(data, {});
        choosePlayer(list);
        $('an-player').innerHTML = [...list].sort((a, b) => a.name.localeCompare(b.name)).map(p => `<option value="${esc(p.key)}"${p.key === ui.player ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
        const has = chooseMonths();
        $('an-month').innerHTML = monthOptions([...has, ui.month], ui.month);
        $('an-month-box').hidden = ui.period !== 'month';
        document.querySelectorAll('#an-period button').forEach(b => { const on = b.dataset.period === ui.period; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
        document.querySelectorAll('#an-tabs button').forEach(b => { const on = b.dataset.section === ui.section; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });

        // Keep the keyboard position and any opened table when the page is redrawn.
        const focus = document.activeElement && body.contains(document.activeElement) ? document.activeElement.id : '';
        const openTables = [...body.querySelectorAll('details[open]')].map(d => d.id);
        plots = {};
        body.innerHTML = !A.months(data, ui.player, ui.kind).length && !A.eligible(data, ui.player, { kind: ui.kind }).matches && ui.section !== 'method'
            ? empty(`${esc(me())} has no matches in ${ui.kind === 'team' ? 'team' : 'individual'} formats. Choose “All formats”.`)
            : { performance, teammates, opponents, method }[ui.section]();
        openTables.forEach(id => { if ($(id)) $(id).open = true; });
        drawPlots();
        if (focus && $(focus)) $(focus).focus({ preventScroll: true });
    }

    function pickPlayer(k) {
        ui.player = k; ui.mate = ui.rival = ''; ui.rows = {};
        try { localStorage.setItem(PLAYER_STORE, k); } catch (e) {}
    }
    const moved = () => window.dispatchEvent(new Event('padel:player-selected'));   // writes the web address
    function setSection(s) { ui.section = s; ui.rows = {}; render(); moved(); }

    /* ---------- tips: hover, tap and keyboard focus ---------- */
    let bubble = null;
    function showTip(el) {
        if (!bubble) { bubble = document.createElement('div'); bubble.id = 'an-tip'; bubble.setAttribute('aria-hidden', 'true'); document.body.appendChild(bubble); }
        bubble.textContent = '';
        el.dataset.tip.split('|').forEach((line, i) => { const p = document.createElement(i ? 'span' : 'strong'); p.textContent = line; bubble.appendChild(p); });
        const mark = el.querySelector('.dot,.m-win,.m-loss,.m-tie,path[class^=c-]') || el, r = mark.getBoundingClientRect(), b = bubble.getBoundingClientRect();
        const x = Math.max(8, Math.min(innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2)), above = r.top - b.height - 10;
        bubble.style.transform = `translate(${Math.round(x)}px,${Math.round(above > 8 ? above : r.bottom + 10)}px)`;
        bubble.classList.add('show');
    }
    const hideTip = () => { if (bubble) bubble.classList.remove('show'); };

    function init() {
        const screen = $('analysis-screen'), body = $('an-body');
        $('an-player').addEventListener('change', e => { pickPlayer(e.target.value); render(); moved(); });
        $('an-period').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { ui.period = b.dataset.period; ui.rows = {}; ui.mate = ui.rival = ''; render(); } });
        $('an-month').addEventListener('change', e => { ui.month = e.target.value; ui.monthPicked = true; ui.rows = {}; ui.mate = ui.rival = ''; render(); });
        $('an-kind').addEventListener('change', e => { ui.kind = e.target.value; ui.rows = {}; ui.mate = ui.rival = ''; render(); });
        $('an-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setSection(b.dataset.section); });
        body.addEventListener('change', e => {
            const v = e.target.value;
            if (e.target.id === 'an-a' || e.target.id === 'an-b') {
                // Two different months: choosing the other one swaps them.
                const [mine, other] = e.target.id === 'an-a' ? ['a', 'b'] : ['b', 'a'];
                if (v === ui[other]) ui[other] = ui[mine];
                ui[mine] = v; ui.comparePicked = true;
            } else if (e.target.id === 'an-mate') { ui.mate = v; delete ui.rows.log; }
            else if (e.target.id === 'an-rival') { ui.rival = v; delete ui.rows.log; }
            else return;
            render();
        });
        body.addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            const d = b.dataset;
            if (d.go) { setSection(d.go); $('an-tabs').scrollIntoView({ block: 'nearest' }); }
            else if (d.by) { ui.by = d.by; ui.rival = ''; ui.rows = {}; render(); }
            else if (d.more) { ui.rows[d.more] = Number(d.n); render(); }
            else if (d.mate || d.rival) {
                if (d.mate) ui.mate = d.mate; else ui.rival = d.rival;
                delete ui.rows.log;
                render();
                const sel = $(d.mate ? 'an-mate' : 'an-rival');
                sel.closest('.panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
                sel.focus({ preventScroll: true });
            } else if ('retry' in d) CloudSync.syncNow();
        });
        const over = e => { const t = e.target instanceof Element && e.target.closest('[data-tip]'); t ? showTip(t) : hideTip(); };
        body.addEventListener('pointerover', over);
        body.addEventListener('pointerleave', hideTip);
        body.addEventListener('focusin', over);
        body.addEventListener('focusout', hideTip);
        body.addEventListener('pointerdown', over);
        window.addEventListener('scroll', hideTip, { passive: true });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
        let width = 0;
        new ResizeObserver(() => { const w = body.clientWidth; if (w && Math.abs(w - width) > 1) { width = w; drawPlots(); } }).observe(body);
        // A sync that brings nothing new leaves the page as it is.
        window.addEventListener('padel:data-changed', () => { if (!screen.classList.contains('hidden') && (load() || status() !== shownState)) render(); });
    }
    init();

    // Web address: #/analysis/<player>/<section>
    const path = () => (ui.player ? '/' + encodeURIComponent(ui.player) + (ui.section !== 'performance' ? '/' + ui.section : '') : '');
    function open(player, section) {
        load();
        if (player && data.names.has(player) && player !== ui.player) { ui.player = player; ui.mate = ui.rival = ''; ui.rows = {}; }
        ui.section = SECTIONS.includes(section) ? section : 'performance';
        render();
    }
    return { render, open, path };
})();
