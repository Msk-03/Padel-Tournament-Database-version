/* A table as a picture, ready to send to a chat: the standings of one tournament, or the leaderboard of
   the Players page. Drawn on a canvas in the colours of the page (day or night), so it needs no internet.
   Picture.tournament(id) and Picture.leaderboard(...) open the dialog with the picture and its buttons. */
window.Picture = (() => {
    const K = Kit, { icon, esc } = K;
    const TITLE = '"Barlow Condensed", Rubik, sans-serif', TEXT = 'Rubik, system-ui, sans-serif';
    const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const image = src => new Promise(done => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; });

    /* ---------- what is in the picture ----------
       spec: { title, lines: [text], badge, podium: [{ n, name, value }], head: [first column, ...others],
               rows: [{ place, name, raw, kind, cells: [text] }], widths: [px] }. Partners are written on two lines.
       Without widths every column is as wide as it needs, and the picture grows with them. */
    function ofTournament(t) {
        const order = rankStandings(K.people(t), t.format), at = Rating.places(order, t.format), team = K.isTeam(t.format), cols = Board.columns(t, order);
        const played = p => matchesPlayed(p), n = K.rounds(t), any = order.some(played);
        return {
            title: K.title(t),
            lines: [`${K.format(t.format).name}, ${K.day(t.date)}`, `${K.size(t)}, ${K.plural(t.totalCourts || 1, 'court')}, to ${t.maxPoints || 16} points`],
            badge: t.isFinished ? 'Final standings' : n ? `After ${K.plural(n, 'round')}` : 'Not started',
            podium: any ? order.map((p, i) => ({ n: at[i], name: K.pair(p.name), value: K.average2(avgActual(p)) })).filter(e => e.n <= 3).slice(0, 5) : [],
            head: [team ? 'Pair' : 'Player', ...cols.map(c => c[2] || c[0])],
            rows: order.map((p, i) => ({ place: played(p) ? at[i] : '–', name: K.pair(p.name), raw: p.name, kind: team ? 'team' : 'player',
                cells: cols.map(c => (played(p) || c[0] === 'Rests' || c[0] === 'Skill' || c[0] === 'Box' ? c[1](p) : '–')) }))
        };
    }

    /* ---------- drawing ---------- */
    async function draw(spec) {
        const many = spec.rows.length > 16, P = 56, gap = 32;
        let W = many && spec.widths ? 1960 : 1080;
        const names = spec.rows.map(r => r.name).join(' ') + spec.title;
        if (document.fonts && document.fonts.load) await Promise.all([`italic 800 40px ${TITLE}`, `400 30px ${TEXT}`, `600 30px ${TEXT}`].map(f => document.fonts.load(f, names + ' 0123456789').catch(() => {})));
        const photos = new Map();
        await Promise.all(spec.rows.map(async r => { const src = window.CloudSync && CloudSync.getPhoto ? CloudSync.getPhoto(r.kind, r.raw) : (window.viewPhotos || {})[`${r.kind}:${K.key(r.raw)}`]; if (src) photos.set(r, await image(src)); }));

        const c = document.createElement('canvas'), x = c.getContext('2d');
        const font = (size, weight = 400, family = TEXT) => { x.font = `${family === TITLE ? 'italic ' : ''}${weight} ${size}px ${family}`; };
        // The largest size, down to `min`, at which the text fits; what is still too long gets an ellipsis.
        const fit = (text, room, size, weight, family, min = size * .6) => { for (; size > min; size -= 1) { font(size, weight, family); if (x.measureText(text).width <= room) break; } font(size, weight, family); let s = String(text); while (s.length > 2 && x.measureText(s).width > room) s = `${s.replace(/…$/, '').slice(0, -1).trimEnd()}…`; return s; };
        // One size for a group of texts, so that names in a table don't differ: the largest at which all fit.
        const common = (texts, room, size, weight, min) => { font(size, weight); const widest = Math.max(1, ...texts.map(t => x.measureText(t).width)); return Math.max(min, Math.min(size, Math.floor(size * room / widest))); };
        const write = (text, px, py, colour, align = 'left') => { x.fillStyle = colour; x.textAlign = align; x.fillText(text, px, py); };
        const round = (px, py, w, h, r, colour) => { x.fillStyle = colour; x.beginPath(); x.roundRect ? x.roundRect(px, py, w, h, r) : x.rect(px, py, w, h); x.fill(); };

        // Heights first, because the canvas can't grow while drawing.
        const cols = many && spec.widths ? 2 : 1, per = Math.ceil(spec.rows.length / cols), two = spec.rows.some(r => / and /.test(r.name)), rowH = two ? 90 : per <= 10 ? 76 : 68, disc = two ? 56 : rowH - 24, tall = spec.head.some(h => h.includes('\n')), headH = tall ? 82 : 58, tableH = headH + per * rowH + 14;
        // Every column as wide as its name and its values; the picture is made wider when they need it.
        const wide = (texts, size, weight) => { font(size, weight); return Math.max(0, ...texts.map(t => x.measureText(t).width)); };
        const widths = spec.widths || spec.head.slice(1).map((h, i) => Math.ceil(Math.max(wide(h.split('\n'), 23, 400), wide(spec.rows.map(r => r.cells[i]), i === (spec.strong || 0) ? 32 : 29, i === (spec.strong || 0) ? 700 : 400)) + (i ? 32 : 26)));
        const taken = widths.reduce((a, b) => a + b, 0) + 30 + 88 + disc + 16;
        if (!spec.widths) W = Math.max(W, Math.ceil(taken + Math.min(340, wide(spec.rows.flatMap(r => r.name.split(' and ')), 31, 600) + 6)) + 2 * P);
        const inner = W - 2 * P;
        const podW = many ? 0 : spec.rows.length > 11 ? 620 : 760, podH = podW * 460 / 690, pod = spec.podium.length && podW ? podH + 48 : 0;
        // A long name goes on two lines, split where they are most equal.
        const titleLines = (() => {
            font(76, 800, TITLE);
            const w = spec.title.split(' '), width = t => x.measureText(t).width;
            if (width(spec.title) <= inner || w.length < 2) return [spec.title];
            return w.slice(1).map((_, i) => [w.slice(0, i + 1).join(' '), w.slice(i + 1).join(' ')]).sort((a, b) => Math.max(...a.map(width)) - Math.max(...b.map(width)))[0];
        })();
        font(100, 800, TITLE);
        const titleSize = Math.max(50, Math.min(titleLines.length > 1 ? 84 : 104, Math.floor(100 * inner / Math.max(...titleLines.map(t => x.measureText(t).width)))));
        const more = (titleLines.length - 1) * Math.round(titleSize * 1.02);
        const top = 372 + more, H = Math.round(top + pod + tableH + 104);
        c.width = W; c.height = H;
        x.textBaseline = 'alphabetic';

        const ink = css('--ink'), muted = css('--muted'), pri = css('--pri'), night = Art.mode() === 'night';
        x.fillStyle = css('--bg'); x.fillRect(0, 0, W, H);
        const glow = x.createRadialGradient(W * .84, 60, 0, W * .84, 60, 760);
        glow.addColorStop(0, night ? 'rgba(31,216,255,.20)' : 'rgba(255,244,207,.95)'); glow.addColorStop(1, night ? 'rgba(31,216,255,0)' : 'rgba(255,244,207,0)');
        x.fillStyle = glow; x.fillRect(0, 0, W, H);

        // The mark, the name of the app and what kind of table it is.
        x.save(); x.translate(P, 46); x.scale(1.65, 1.65); round(2, 2, 30, 30, 8, pri); x.strokeStyle = css('--slab'); x.lineWidth = 2.4; x.lineCap = 'round'; x.stroke(new Path2D('M11 8v18M23 8v18M11 17h12M8 8h18M8 26h18')); x.restore();
        font(34, 600); write('PadelCenter', P + 74, 86, ink);
        font(27, 600); const bw = x.measureText(spec.badge).width + 44; round(W - P - bw, 50, bw, 52, 26, css('--third')); write(spec.badge, W - P - bw / 2, 85, css('--on-third'), 'center');

        titleLines.forEach((l, i) => { const t = fit(l, inner, titleSize, 800, TITLE, titleSize), ty = 222 - (titleLines.length > 1 ? 10 : 0) + i * Math.round(titleSize * 1.02); write(t, P + 3.5, ty + 3.5, css('--acc')); write(t, P, ty, ink); });
        spec.lines.forEach((l, i) => { const s = fit(l, inner, 31, 400, TEXT); write(s, P, 282 + more + i * 43, muted); });

        if (pod) {
            const key = `podium:${spec.podium.map(e => e.n).join(',')}`, art = await image(Art.src(key)), { heads } = Art.get(key), left = (W - podW) / 2, y = top + 62, k = podW / 690;
            if (art) x.drawImage(art, left, y, podW, podH);
            const at = spec.podium.map((e, i) => heads[i][0]).sort((a, b) => a - b), room = Math.min(260, ...at.slice(1).map((v, i) => (v - at[i]) * k - 12));
            // A pair, or a long name, goes on two lines when it doesn't fit on one.
            font(31, 600);
            const split = n => { if (x.measureText(n).width <= room) return [n]; const and = n.split(' and '); if (and.length === 2) return [`${and[0]} and`, and[1]]; const w = n.split(' '); return w.length > 1 ? [w[0], w.slice(1).join(' ')] : [n]; };
            const labels = spec.podium.map(e => split(e.name)), size = common(labels.flat(), room, 31, 600, 19);
            spec.podium.forEach((e, i) => {
                const px = left + heads[i][0] * k, py = y + heads[i][1] * k - 14;
                font(27, 400); write(e.value, px, py, muted, 'center');
                labels[i].forEach((l, j) => { const s = fit(l, room, size, 600, TEXT, size); write(s, px, py - 34 - (labels[i].length - 1 - j) * (size + 3), ink, 'center'); });
            });
        }

        const nameRoom = (inner - gap * (cols - 1)) / cols - taken - (spec.widths ? 12 : 0), nameSize = common(spec.rows.flatMap(r => r.name.split(' and ')), nameRoom, 31, 600, 22);
        const y0 = top + pod, colW = (inner - gap * (cols - 1)) / cols;
        for (let col = 0; col < cols; col++) {
            const X = P + col * (colW + gap), rows = spec.rows.slice(col * per, (col + 1) * per);
            if (!rows.length) continue;
            const h = headH + rows.length * rowH + 14;
            round(X, y0 + 6, colW, h, 30, css('--edge')); round(X, y0, colW, h, 30, css('--slab'));
            const right = [];
            let edge = X + colW - 30;
            for (let i = widths.length - 1; i >= 0; i--) { right[i] = edge; edge -= widths[i]; }
            const line = tall ? 64 : 40;
            font(tall ? 23 : 24, 400); write(spec.head[0], X + 88, y0 + line, muted); spec.head.slice(1).forEach((h, i) => h.split('\n').reverse().forEach((t, j) => write(t, right[i], y0 + line - j * 27, muted, 'right')));
            rows.forEach((r, i) => {
                const y = y0 + headH + i * rowH, mid = y + rowH / 2, d = disc;
                x.fillStyle = css('--track'); x.fillRect(X + 26, y, colW - 52, 1.5);
                font(29, 700); write(r.place, X + 48, mid + 10, r.place === 1 ? pri : muted, 'center');
                // The circle: a photo, or the two letters in the player's colour.
                const cx = X + 88 + d / 2, photo = photos.get(r), hue = K.hue(r.raw);
                x.save(); x.beginPath(); x.arc(cx, mid, d / 2, 0, 7); x.fillStyle = photo ? css('--key') : `hsl(${hue} ${night ? '46% 22%' : '52% 85%'})`; x.fill();
                if (photo) { x.clip(); const s = Math.max(d / photo.width, d / photo.height), w = photo.width * s, ph = photo.height * s; x.drawImage(photo, cx - w / 2, mid - d / 2 - (ph - d) * .12, w, ph); }
                x.restore();
                x.strokeStyle = photo ? css('--edge') : `hsl(${hue} ${night ? '46% 38%' : '38% 70%'})`; x.lineWidth = 2; x.beginPath(); x.arc(cx, mid, d / 2 - 1, 0, 7); x.stroke();
                if (!photo) { const text = K.badge(r.raw); font(d * .38 * [1, 1, 1, .84, .68, .56][Math.min(5, text.length)], 700); write(text, cx, mid + d * .135, `hsl(${hue} ${night ? '88% 84%' : '62% 24%'})`, 'center'); }
                const lines = r.name.split(' and '), step = nameSize + 6;
                lines.forEach((l, j) => { const s = fit(l, nameRoom, nameSize, 600, TEXT, nameSize); write(s, X + 88 + d + 16, mid + 11 + (j - (lines.length - 1) / 2) * step, ink); });
                r.cells.forEach((v, j) => { const main = j === (spec.strong || 0); font(main ? 32 : 29, main ? 700 : 400); write(v, right[j], mid + 11, ink, 'right'); });
            });
        }
        font(25, 400); write(location.host || 'PadelCenter', P, H - 34, muted);
        if (spec.note) { const s = fit(spec.note, inner - x.measureText(location.host).width - 40, 25, 400, TEXT); write(s, W - P, H - 34, muted, 'right'); }
        return new Promise((done, fail) => c.toBlob(b => (b ? done(b) : fail(new Error('No picture'))), 'image/png'));
    }

    /* ---------- the dialog ---------- */
    // Phones have their own share menu (WhatsApp is in it). Safari sends either a picture or a text, so
    // there the picture goes alone; elsewhere the text and the link go with it.
    const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const touch = () => matchMedia('(pointer: coarse)').matches;
    // spec: what to draw. file: its name. text: the words that go with it. link(): the address, '' after telling why there is none.
    async function open(spec, file, text, link) {
        const d = document.createElement('dialog');
        d.className = 'dlg share';
        d.setAttribute('aria-labelledby', 'share-title');
        d.innerHTML = `<h2 class="tt" id="share-title">Share the table</h2><button type="button" class="round dlg-x" data-close aria-label="Close">${icon('x')}</button>
            <div class="share-pic" role="status"><span class="hint">Drawing the picture…</span></div>
            <div class="dlg-foot"></div>`;
        const pic = d.querySelector('.share-pic'), foot = d.querySelector('.dlg-foot');
        let blob = null, url = '';
        d.addEventListener('close', () => { if (url) URL.revokeObjectURL(url); d.remove(); });
        const buttons = () => {
            const f = blob && new File([blob], file, { type: 'image/png' }), send = f && touch() && navigator.canShare && navigator.canShare({ files: [f] }), copy = blob && !send && window.ClipboardItem && navigator.clipboard && navigator.clipboard.write;
            const b = (act, i, t, main) => `<button type="button" class="btn ${main ? 'pri' : 'sec'}" data-act="${act}">${icon(i)}<span>${t}</span></button>`;
            foot.innerHTML = `${send ? b('send', 'share-2', 'Send the picture', true) : ''}${copy ? b('copy', 'copy', 'Copy the picture', true) : ''}${blob ? b('save', 'download', send || copy ? 'Save' : 'Save the picture', !send && !copy) : ''}${link ? b('link', 'link', send ? 'Send link' : 'Copy link', !blob) : ''}`;
            const first = foot.querySelector('.pri'); if (first && document.activeElement && d.contains(document.activeElement)) first.focus();
        };
        d.addEventListener('click', async e => {
            const b = e.target.closest('[data-act]');
            if (!b) return;
            const act = b.dataset.act;
            if (act === 'send') {
                const f = new File([blob], file, { type: 'image/png' }), where = link && !apple() ? link(true) : '';
                try { await navigator.share(apple() ? { files: [f] } : { files: [f], text: where ? `${text}\n${where}` : text }); d.close(); }
                catch (err) { if (!err || err.name !== 'AbortError') K.toast('The picture could not be sent from here. Save it and send it from your photos.'); }
            }
            if (act === 'copy') {
                try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); d.close(); K.toast('Picture copied. Paste it into the chat.'); }
                catch (err) { K.toast('The picture could not be copied. Save it instead.'); }
            }
            if (act === 'save') {
                const a = document.createElement('a');
                a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
                K.toast('The picture is in your downloads.');
            }
            if (act === 'link') {
                const where = link();
                if (!where) return;
                if (navigator.share && touch()) { try { await navigator.share({ title: text, text, url: where }); d.close(); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
                try { await navigator.clipboard.writeText(where); d.close(); K.toast('Link copied. Anyone with it can follow the standings.'); }
                catch (err) { K.tell('Copy this link', where); }
            }
        });
        document.body.appendChild(d);
        d.showModal();
        buttons();
        try {
            blob = await draw(spec);
            url = URL.createObjectURL(blob);
            pic.innerHTML = `<img src="${url}" alt="${esc(`${spec.title}. ${spec.rows.map(r => `${r.place}. ${r.name}, ${r.cells[0]}`).slice(0, 10).join('; ')}`)}">`;
        } catch (err) { pic.innerHTML = '<span class="hint">The picture could not be drawn on this device.</span>'; }
        if (d.open) buttons();
    }
    const fileName = title => `${String(title).normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'PadelCenter'}.png`;

    return { draw, ofTournament, open, fileName };
})();
