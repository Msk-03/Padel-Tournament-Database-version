/* The 3D pieces: courts, podium, trophy shelf and the players' table. Each is a small scene seen
   through a camera and drawn as an SVG picture, in the day or night colours, from real numbers:
   any number of courts, shared places, titles or players. The format pictures, the cup and the ball
   never change, so they are files in assets/art/.
   Units: 1 = one metre on court. x to the right, y away from the viewer, z up. */
(() => {
    const TAU = Math.PI * 2, rad = d => d * Math.PI / 180;
    const f1 = n => String(Math.round(n * 10) / 10);

    /* ---------- colours ---------- */
    const THEMES = {
        day: {
            pri: '#AE3F22', acc: '#17A398', third: '#5B3A9E', near: '#FFA285', numeral: '#FFFAEF',
            top: ['#FFFAEF', '#F3E9D5'], topLine: '#FFFAEF', floor: ['#b95a41', '#96361d'], line: '#fff',
            post: ['#3B2A15', '#3B2A15', '#3B2A15'], glass: ['#FFFFFF', .28, '#fff', .75], net: ['#3B2A15', .5], netTop: '#fff',
            shadow: '#3B2A15', shade: .34, disc: ['#d7c6a5', '#e7dcc8', '#baa988'], discFloor: ['#b8563d', '#a53c20'],
            ball: ['#F1FF9C', '#D9F24B', '#93A818'], cupBase: ['#372714', '#7e7265', '#43331e', '#2f2211', '#281d0e'], cupTop: '#2B3A63', lift: .32,
            side: [[169, '#e4d7bd'], [180, '#e6dac1'], [191, '#e7dcc4'], [213, '#e8dec8'], [237, '#e8ddc6'], [259, '#e6d9c1'], [270, '#e4d7bc'], [283, '#e2d4b7'], [303, '#ddcdac'], [327, '#c4b597'], [349, '#a99c82']]
        },
        night: {
            pri: '#1FD8FF', acc: '#DBFF2E', third: '#FF4D9D', near: '#1FD8FF', numeral: '#05080A',
            top: ['#24324D', '#1b263a'], topLine: '#3E5278', floor: ['#0B3360', '#071B38'], line: '#9aedff', glow: '#1FD8FF', netGlow: '#DBFF2E',
            post: ['#8c98b0', '#5B6C8E', '#7c89a5'], glass: ['#B5ECFF', .1, '#B5ECFF', .5], net: ['#DBFF2E', .13], netTop: '#ebff8c',
            shadow: '#05080A', shade: .6, disc: ['#282f3e', '#3b424f', '#0e1523'], discFloor: ['#0B3360', '#071B38'],
            ball: ['#FFF6B0', '#F5E63A', '#A08A10'], cupBase: ['#2b3240', '#6d7686', '#3a4150', '#222936', '#161d29'], cupTop: '#55625C', lift: .5,
            side: [[169, '#242b3a'], [180, '#282f3d'], [191, '#2b3240'], [213, '#2e3543'], [237, '#2d3442'], [259, '#272f3d'], [270, '#232a39'], [283, '#1e2635'], [303, '#131b2a'], [327, '#101828'], [349, '#101828']]
        }
    };
    // Coloured boxes: lighter (above 1) or darker with the direction the side faces.
    const SIDE = [[169, .95], [180, .99], [191, 1.012], [213, 1.036], [237, 1.026], [259, .983], [270, .948], [283, .908], [303, .822], [327, .73], [349, .64]];
    const parse = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
    const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
    const white = (c, t) => hex(parse(c).map(v => v + (255 - v) * t)), dark = (c, t) => hex(parse(c).map(v => v * (1 - t)));
    function byAngle(table, angle, mix) {
        const a = Math.max(table[0][0], Math.min(table[table.length - 1][0], ((angle % 360) + 360) % 360));
        let i = 0;
        while (i < table.length - 2 && table[i + 1][0] < a) i++;
        const [a0, v0] = table[i], [a1, v1] = table[i + 1];
        return mix(v0, v1, (a - a0) / (a1 - a0));
    }

    /* ---------- a scene: a camera, and the drawing collected so far ---------- */
    function scene(mode, [yaw, pitch, F, cx, cy, X, Y, D]) {
        const t = THEMES[mode] || THEMES.day, defs = [], out = [];
        const cs = Math.cos(yaw), sn = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
        const s = { t, mode, defs, out, sp, cp, view: { s: 1, x: 0, y: 0 }, ids: 0 };
        // → [screen x, screen y, pixels per metre there]
        s.at = (x, y, z = 0) => {
            const dx = x - X, dy = y - Y, rx = cs * dx - sn * dy, ry = sn * dx + cs * dy, d = D + ry * cp - z * sp, v = s.view;
            return [v.x + v.s * (cx + F * rx / d), v.y + v.s * (cy - F * (ry * sp + z * cp) / d), v.s * F / d];
        };
        s.pts = list => list.map(p => { const [a, b] = s.at(...p); return f1(a) + ' ' + f1(b); });
        s.poly = list => 'M' + s.pts(list).join('L') + 'Z';
        s.line = (a, b) => 'M' + s.pts([a, b]).join('L');
        const id = () => 'g' + (++s.ids);
        const stops = list => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('');
        s.linear = (x1, y1, x2, y2, list) => { const i = id(); defs.push(`<linearGradient id="${i}" gradientUnits="userSpaceOnUse" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}">${stops(list)}</linearGradient>`); return `url(#${i})`; };
        s.radial = (x, y, r, list) => { const i = id(); defs.push(`<radialGradient id="${i}" gradientUnits="userSpaceOnUse" cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}">${stops(list)}</radialGradient>`); return `url(#${i})`; };
        s.add = x => out.push(x);
        s.glow = (d, color, opacity, width, blur, fill) => out.push(`<path d="${d}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${f1(width)}" stroke-linejoin="round" stroke-linecap="round" fill="${fill ? color : 'none'}" fill-opacity="${opacity}" style="filter:blur(${f1(blur)}px)"/>`);
        s.svg = (w, h) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" xmlns="http://www.w3.org/2000/svg"><defs>${defs.join('')}</defs>${out.join('')}</svg>`;
        return s;
    }

    /* ---------- pieces ---------- */
    // Corner points of a rounded block, seen from above.
    function ring(x, y, hx, hy, r, z) {
        const p = [];
        for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) {
            for (let i = 0; i < 5; i++) { const a = rad(a0 + 22.5 * i); p.push([x + sx * (hx - r) + r * Math.cos(a), y + sy * (hy - r) + r * Math.sin(a), z]); }
        }
        return p;
    }
    // A rounded block. color: null for the plain card colour. glow: [stroke, blur] in metres (night only).
    function blockShade(s, b) {
        const { x, y, hx, hy, r, z0 } = b, k = s.at(x, y, z0)[2];
        if (s.mode === 'day') {
            const m = b.shift || [.8, .6];
            s.add(`<path d="${s.poly(ring(x + m[0], y + m[1], hx, hy, r, z0))}" fill="${s.t.shadow}" fill-opacity=".13" stroke="${s.t.shadow}" stroke-opacity=".05" stroke-width="${f1(.3 * k)}" stroke-linejoin="round"/>`);
        } else s.glow(s.poly(ring(x, y, hx, hy, r, z0)), s.t.glow, .42, b.glow[0] * k, b.glow[1] * k, true);
    }
    function block(s, b) {
        const { x, y, hx, hy, r, z0, z1, color } = b, top = ring(x, y, hx, hy, r, z1), low = ring(x, y, hx, hy, r, z0), n = top.length;
        const faces = [];
        for (let i = 0; i < n; i++) {
            const a = top[i], c = top[(i + 1) % n], [ax, ay] = s.at(...a), [bx, by] = s.at(...c), [dx, dy] = s.at(...low[(i + 1) % n]), [lx, ly] = s.at(...low[i]);
            if ((bx - ax) * (dy - ay) - (by - ay) * (dx - ax) <= 0) continue;   // faces away
            const angle = Math.atan2(c[1] - a[1], c[0] - a[0]) * 180 / Math.PI - 90;
            const main = color ? byAngle(SIDE, angle, (p, q, t) => p + (q - p) * t) : byAngle(s.t.side, angle, (p, q, t) => hex(parse(p).map((v, j) => v + (parse(q)[j] - v) * t)));
            const face = color ? (main > 1 ? white(color, main - 1) : dark(color, 1 - main)) : main;
            faces.push([a[1] + c[1], `<path d="${s.poly([low[i], low[(i + 1) % n], c, a])}" fill="${s.linear(ax, ay, lx, ly, [[0, white(face, .12)], [1, dark(face, .1)]])}" stroke="${face}" stroke-width=".7"/>`]);
        }
        faces.sort((p, q) => q[0] - p[0]).forEach(p => s.add(p[1]));
        const [x1, y1] = s.at(x - hx, y - hy, z1), [x2, y2] = s.at(x + hx, y + hy, z1);
        const cols = color ? [white(color, .1), dark(color, .03)] : s.t.top;
        s.add(`<path d="${s.poly(top)}" fill="${s.linear(x1, y1, x2, y2, [[0, cols[0]], [1, cols[1]]])}" stroke="${color ? white(color, s.t.lift) : s.t.topLine}" stroke-width="${b.edge ? f1(b.edge * s.at(x, y, z1)[2]) : 1}" stroke-linejoin="round"/>`);
    }
    // The soft shadow under something standing at (x, y): to the back right by day, small by night.
    function shade(s, x, y, z, size = 1, alpha = s.t.shade) {
        const night = s.mode === 'night', [a, b, k] = s.at(x + (night ? .8 : 1.15) * size, y + (night ? .5 : .63) * size, z), r = (night ? 1.512 : 1.68) * k * size;
        const g = s.radial(0, 0, r, [[0, s.t.shadow, alpha], [.45, s.t.shadow, Math.round(alpha * 60) / 100], [1, s.t.shadow, 0]]);
        s.add(`<g transform="translate(${f1(a)} ${f1(b)}) ${night ? `scale(1 ${(s.sp * .995).toFixed(2)})` : `rotate(-9) scale(1.25 ${(s.sp * .895).toFixed(2)})`}"><circle r="${f1(r)}" fill="${g}"/></g>`);
    }
    function pawn(s, x, y, z, color, size = 1) {
        const [cx, by, k0] = s.at(x, y, z), k = k0 * size, up = h => f1(by - h * s.cp * k), l = o => f1(cx + o * k), c = color;
        const rb = .7527 * k, body = s.linear(cx - rb, 0, cx + rb, 0, [[0, dark(c, .06)], [.24, white(c, .36)], [.45, white(c, .03)], [.78, dark(c, .2)], [1, dark(c, .32)]]);
        const neck = s.linear(cx - .464 * k, 0, cx + .464 * k, 0, [[0, white(c, .12)], [.3, white(c, .45)], [1, dark(c, .28)]]);
        const hy = by - 2.09 * s.cp * k, head = s.radial(cx - .17 * k, hy - .203 * k, .778 * k, [[0, white(c, .5)], [.28, white(c, .12)], [.62, dark(c, .06)], [1, dark(c, .36)]]);
        s.add(`<path d="M${l(-.7527)} ${up(.176)}C${l(-.7527)} ${up(.514)} ${l(-.432)} ${up(.642)} ${l(-.376)} ${up(1.575)}L${l(.376)} ${up(1.575)}C${l(.432)} ${up(.642)} ${l(.7527)} ${up(.514)} ${l(.7527)} ${up(.176)}V${f1(by)}A${f1(rb)} ${f1(rb * s.sp)} 0 0 1 ${l(-.7527)} ${f1(by)}Z" fill="${body}"/>`
            + `<ellipse cx="${f1(cx)}" cy="${up(1.607)}" rx="${f1(.464 * k)}" ry="${f1(.464 * k * s.sp * .748)}" fill="${neck}"/><circle cx="${f1(cx)}" cy="${f1(hy)}" r="${f1(.5375 * k)}" fill="${head}"/>`
            + `<ellipse cx="${l(-.183)}" cy="${f1(hy - .226 * k)}" rx="${f1(.108 * k)}" ry="${f1(.075 * k)}" fill="#fff" fill-opacity=".75"/>`);
        return [cx, hy - .5375 * k];   // the top of the head
    }
    // The white seam of a ball of radius r.
    const seam = (cx, cy, r) => `<path d="M${f1(cx - .98 * r)} ${f1(cy + .2 * r)}C${f1(cx - .5 * r)} ${f1(cy - .45 * r)} ${f1(cx + .45 * r)} ${f1(cy - .35 * r)} ${f1(cx + .42 * r)} ${f1(cy + .9 * r)}M${f1(cx + .2 * r)} ${f1(cy - .98 * r)}C${f1(cx + .1 * r)} ${f1(cy - .45 * r)} ${f1(cx + .6 * r)} ${f1(cy - .1 * r)} ${f1(cx + .99 * r)} ${f1(cy - .12 * r)}" fill="none" stroke="#fff" stroke-width="${f1(.11 * r)}" stroke-linecap="round"/>`;
    function ball(s, x, y, z, size = .46) {
        const [gx, gy, k] = s.at(x, y, 0), [cx, cy] = s.at(x, y, z), r = size * k, night = s.mode === 'night';
        const g = s.radial(0, 0, r, [[0, s.t.shadow, .5], [.45, s.t.shadow, .3], [1, s.t.shadow, 0]]);
        s.add(`<g transform="translate(${f1(gx)} ${f1(gy)}) scale(1.25 ${(s.sp * .9).toFixed(2)})"><circle r="${f1(r)}" fill="${g}"/></g>`);
        if (night) s.add(`<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * 2.1)}" fill="${s.radial(cx, cy, r * 2.1, [[0, '#FFE94A', .6], [.4, '#FFE94A', .28], [1, '#FFE94A', 0]])}"/>`);
        s.add(`<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${s.radial(cx - .35 * r, cy - .4 * r, r * 1.5, [[0, s.t.ball[0]], [.45, s.t.ball[1]], [1, s.t.ball[2]]])}"/>${seam(cx, cy, r)}`);
    }
    function cup(s, x, y, z, size = 1) {
        const [cx, by, k0] = s.at(x, y, z), k = k0 * size, X = o => f1(cx + o * k), U = h => f1(by - h * s.cp * k), e = (r, m = 1) => `${f1(r * k)} ${f1(r * k * s.sp * m)}`;
        shade(s, x, y, z, .67 * size, s.mode === 'night' ? .55 : .3);
        const base = s.linear(cx - .448 * k, 0, cx + .448 * k, 0, s.t.cupBase.map((c, i) => [[0, .22, .42, .78, 1][i], c]));
        const gold = s.linear(cx - .605 * k, 0, cx + .605 * k, 0, [[0, '#E09A12'], [.24, '#FFE79A'], [.45, '#FFC22E'], [.8, '#E8A015'], [1, '#B87908']]);
        const half = [[.303, .266], [.243, .363], [.091, .509], [.0845, .678], [.243, .823], [.485, 1.114], [.57, 1.452], [.605, 1.672]];
        // up the left side, across the rim, and down the right side
        const side = (list, m) => list.slice(1).map((p, i) => { const q = list[i], stepX = i % 2 ? q[0] : q[0]; return `Q${X(m * stepX)} ${U((q[1] + p[1]) / 2 + (p[1] - q[1]) * .1)} ${X(m * p[0])} ${U(p[1])}`; }).join('');
        const down = half.slice().reverse();
        s.add(`<path d="M${X(-.448)} ${U(0)}L${X(-.448)} ${U(.243)}A${e(.448)} 0 0 1 ${X(.448)} ${U(.243)}L${X(.448)} ${U(0)}A${e(.448)} 0 0 1 ${X(-.448)} ${U(0)}Z" fill="${base}"/>`
            + `<ellipse cx="${f1(cx)}" cy="${U(.243)}" rx="${f1(.448 * k)}" ry="${f1(.448 * k * s.sp)}" fill="${s.t.cupTop}"/>`
            + [[-.629, '#F2B01E'], [.629, '#CF8C0F']].map(([o, c]) => `<ellipse cx="${X(o)}" cy="${U(1.306)}" rx="${f1(.243 * k)}" ry="${f1(.2845 * s.cp * k)}" fill="none" stroke="${c}" stroke-width="${f1(.115 * k)}"/>`).join('')
            + `<path d="M${X(-.303)} ${U(.266)}${side(half, -1)}A${e(.605)} 0 0 1 ${X(.605)} ${U(1.672)}${side(down, 1)}A${e(.303)} 0 0 1 ${X(-.303)} ${U(.266)}Z" fill="${gold}"/>`
            + `<ellipse cx="${f1(cx)}" cy="${U(1.672)}" rx="${f1(.605 * k)}" ry="${f1(.605 * k * s.sp)}" fill="#FFDD7A"/><ellipse cx="${f1(cx)}" cy="${U(1.645)}" rx="${f1(.52 * k)}" ry="${f1(.52 * k * s.sp * .97)}" fill="#C88409"/>`);
    }

    /* ---------- a padel court, 10 by 20 metres, its centre at (ox, oy) ---------- */
    const SLAB = { hx: 5.8, hy: 10.8, r: .8, z0: -.9, z1: 0, glow: [.615, .66] };
    const PLAYERS = [[2.4, 7.05], [-2.3, 4.85], [2.5, -4.48], [-2.4, -6.18]];   // far right, far left, near right, near left
    function court(s, ox, oy, o) {
        const p = (x, y, z = 0) => [ox + x, oy + y, z], k = (x, y, z = 0) => s.at(...p(x, y, z))[2], t = s.t, mid = k(0, 0);
        block(s, { x: ox, y: oy, ...SLAB });
        const floor = [p(-5, -10), p(5, -10), p(5, 10), p(-5, 10)], [x1, y1] = s.at(...floor[0]), [x2, y2] = s.at(...floor[2]);
        const fill = s.linear(x1, y1, x2, y2, [[0, t.floor[0]], [1, t.floor[1]]]);
        if (s.mode === 'day') {
            s.add(`<path d="${s.poly(floor)}" fill="${fill}" stroke="#fff" stroke-width="${f1(.154 * mid)}"/>`);
            [[[-5, -6.93], [5, -6.93], [5, -6.79], [-5, -6.79]], [[-5, 6.93], [5, 6.93], [5, 7.07], [-5, 7.07]], [[-.07, -6.86], [.07, -6.86], [.07, 7], [-.07, 7]]]
                .forEach(q => s.add(`<path d="${s.poly(q.map(c => p(...c)))}" fill="#fff"/>`));
        } else {
            s.add(`<path d="${s.poly(floor)}" fill="${fill}"/>`);
            const lines = 'M' + s.pts([...floor, floor[0]]).join('L') + s.line(p(-5, -6.86), p(5, -6.86)) + s.line(p(-5, 7), p(5, 7)) + s.line(p(0, -6.86), p(0, 7));
            s.glow(lines, t.glow, .75, .565 * mid, .47 * mid); s.glow(lines, t.glow, .9, .225 * mid, .136 * mid);
            s.add(`<path d="${lines}" stroke="${t.line}" stroke-width="${f1(.148 * mid)}" stroke-linejoin="round" stroke-linecap="round" fill="none"/>`);
        }
        const pane = q => s.add(`<path d="${s.poly(q.map(c => p(...c)))}" fill="${t.glass[0]}" fill-opacity="${t.glass[1]}" stroke="${t.glass[2]}" stroke-opacity="${t.glass[3]}" stroke-width="1"/>`);
        const post = (x, y, h, w, c) => s.add(`<path d="${s.line(p(x, y), p(x, y, h))}" stroke="${c}" stroke-width="${f1(w * k(x, y))}" stroke-linecap="round" fill="none"/>`);
        const end = y => {
            for (let i = 0; i < 5; i++) pane([[-5 + 2 * i, y, 0], [-3 + 2 * i, y, 0], [-3 + 2 * i, y, 3], [-5 + 2 * i, y, 3]]);
            for (let i = 0; i <= 5; i++) post(-5 + 2 * i, y, 3, i % 5 ? .07 : .16, t.post[i % 5 ? 1 : 0]);
        };
        const side = (x, y) => { const m = Math.sign(y);
            pane([[x, y, 0], [x, y - 2 * m, 0], [x, y - 2 * m, 3], [x, y, 3]]); pane([[x, y - 2 * m, 0], [x, y - 4 * m, 0], [x, y - 4 * m, 2], [x, y - 2 * m, 2]]);
            post(x, y - 2 * m, 3, .08, t.post[1]); post(x, y - 4 * m, 2, .12, t.post[2]);
        };
        end(10); side(-5, 10); side(5, 10);
        const who = o.players || PLAYERS;
        if (!o.empty) [who[3], who[2], who[1], who[0]].forEach(q => shade(s, ox + q[0], oy + q[1], 0));
        if (!o.empty) { pawn(s, ox + who[0][0], oy + who[0][1], 0, t.acc); pawn(s, ox + who[1][0], oy + who[1][1], 0, t.acc); }
        const back = o.ball && o.ball[1] > 0;
        if (back) ball(s, ox + o.ball[0], oy + o.ball[1], o.ball[2], o.ball[3]);
        // the net
        s.add(`<path d="${s.poly([p(-5, 0), p(5, 0), p(5, 0, .95), p(-5, 0, .95)])}" fill="${t.net[0]}" fill-opacity="${t.net[1]}"/>`);
        const tape = s.line(p(-5, 0, .95), p(5, 0, .95));
        if (s.mode === 'night') s.glow(tape, t.netGlow, .85, .42 * mid, .34 * mid);
        s.add(`<path d="${tape}" stroke="${t.netTop}" stroke-width="${f1(.158 * mid)}" stroke-linecap="round" fill="none"/>`);
        post(-5, 0, 1.05, .197, t.post[0]); post(5, 0, 1.05, .197, t.post[0]);
        if (o.ball && !back) ball(s, ox + o.ball[0], oy + o.ball[1], o.ball[2], o.ball[3]);
        if (!o.empty) { pawn(s, ox + who[2][0], oy + who[2][1], 0, t.near); pawn(s, ox + who[3][0], oy + who[3][1], 0, t.near); }
        side(-5, -10); side(5, -10);
        if (o.front !== false) end(-10);
    }

    /* ---------- scenes ---------- */
    const CAM = {
        courts: [rad(27.262), rad(35.521), 1851.839, 470.314, 301.637, 13.371, -1.252, 89.399],
        play: [0, rad(46.788), 1370.376, 176.909, 253.644, 0, -1.532, 57.043],
        watch: [0, rad(24.071), 1186.531, 463.982, 259.828, 0, .223, 33.121],
        podium: [.1448, .2983, 1379.07, 345, 230, .9312, 6.386, 31.286],
        shelf: [rad(9.1), rad(20.46), 1356.618, 370, 246.5, .692, 4.317, 33.112],
        table: [0, .585, 1033.555, 250, 232.6, 0, 0, 33.893]
    };
    // Where the courts stand: one row up to three, then two rows.
    function places(n) {
        if (n <= 3) return Array.from({ length: n }, (_, i) => [14 * i, 0]);
        const front = Math.ceil(n / 2);
        return Array.from({ length: n }, (_, i) => (i < front ? [14 * i, 0] : [14 * (i - front) + (n % 2 ? 7 : 0), 27]));
    }
    // Fits what is drawn into the box, never larger than `max`.
    function fit(s, spots, box, max) {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        spots.forEach(([ox, oy]) => [[-5.8, -10.8, -.9], [5.8, -10.8, -.9], [5.8, 10.8, -.9], [-5.8, 10.8, -.9], [-5, 10, 3], [5, 10, 3], [5, -10, 3], [-5, -10, 3]].forEach(c => {
            const [a, b] = s.at(ox + c[0], oy + c[1], c[2]);
            x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b);
        }));
        const k = Math.min(box.w / (x1 - x0), box.h / (y1 - y0), max);
        s.view = { s: k, x: box.x + (box.w - k * (x1 - x0)) / 2 - k * x0, y: box.y + (box.h - k * (y1 - y0)) / 2 - k * y0 };
    }
    const HERO = { x: 13.659, y: 59.605, w: 917.076, h: 504.814 };   // where three courts stand in the 940 × 600 picture
    const RALLY = { from: [-2.4, -5.2, 1.6], over: [0, .5, 6.93], to: [2.4, 6.2, 1.6] };
    const BALLS = [[1.51, 1.78, 2.41], [-.49, -2.02, 2.89], [1.91, 3.38, 2.0]];
    // All the courts in play. balls: false when moving balls are laid over the picture.
    function courts(mode, n, { w = 940, h = 600, balls = true, box = HERO, max = 1.3 } = {}) {
        const s = scene(mode, CAM.courts), spots = places(Math.max(1, Math.min(8, n)));
        fit(s, spots, box, max);
        const order = spots.map((p, i) => [p, i]).sort((a, b) => (b[0][1] - a[0][1]) || (b[0][0] - a[0][0]));
        order.forEach(([p]) => blockShade(s, { x: p[0], y: p[1], ...SLAB }));
        order.forEach(([p, i]) => court(s, p[0], p[1], { ball: balls ? BALLS[i % 3] : null }));
        // For the labels and the moving balls: positions in the picture.
        const info = spots.map(([ox, oy]) => {
            const q = (x, y, z = 0) => s.at(ox + x, oy + y, z).slice(0, 2).map(f1).join(' ');
            const { from: a, over: b, to: c } = RALLY;
            return {
                back: s.at(ox - 5, oy + 10, 3), front: s.at(ox + 5, oy - 10, 0), centre: s.at(ox, oy, 0), scale: s.view.s,
                shadow: `M${q(a[0], a[1])}L${q(c[0], c[1])}`, ball: `M${q(...a)}Q${q(...b)} ${q(...c)}`
            };
        });
        return { svg: s.svg(w, h), info };
    }
    // One court from the front, for entering scores.
    function play(mode) {
        const s = scene(mode, CAM.play);
        blockShade(s, { x: 0, y: 0, ...SLAB });
        court(s, 0, 0, { front: false, players: [[3.1, 7.9], [-3.1, 7.9], [3.1, -7.9], [-3.1, -7.9]] });
        return { svg: s.svg(354, 484) };
    }
    function watch(mode) {
        const s = scene(mode, CAM.watch);
        blockShade(s, { x: 0, y: 0, ...SLAB });
        court(s, 0, 0, { front: false, players: [[2.5, 7.05], [-2.5, 5.05], [2.5, -4.55], [-2.4, -6.35]], ball: [1.04, 1.54, 2.55, .36] });
        return { svg: s.svg(928, 522) };
    }

    const GLYPH = { 1: [[0.064, -0.613], [0.04, -0.601], [0.028, -0.563], [0.027, 0.199], [-0.19, 0.03], [-0.227, 0.017], [-0.251, 0.042], [-0.384, 0.21], [-0.384, 0.236], [0.04, 0.586], [0.064, 0.599], [0.367, 0.599], [0.391, 0.575], [0.391, -0.587], [0.367, -0.611]], 2: [[-0.331, -0.444], [-0.357, -0.435], [-0.366, -0.409], [-0.366, -0.297], [-0.348, -0.262], [-0.261, -0.175], [-0.079, -0.034], [0.035, 0.071], [0.061, 0.106], [0.069, 0.148], [0.061, 0.201], [0, 0.218], [-0.061, 0.193], [-0.105, 0.115], [-0.13, 0.106], [-0.332, 0.106], [-0.349, 0.132], [-0.322, 0.254], [-0.252, 0.341], [-0.139, 0.411], [-0, 0.429], [0.183, 0.394], [0.305, 0.306], [0.349, 0.158], [0.315, 0.045], [-0.008, -0.227], [0.35, -0.226], [0.367, -0.252], [0.367, -0.419], [0.341, -0.445]], 3: [[0.006, -0.337], [-0.126, -0.317], [-0.218, -0.271], [-0.264, -0.212], [-0.284, -0.154], [-0.265, -0.133], [-0.092, -0.133], [-0.06, -0.165], [-0.014, -0.179], [0.04, -0.178], [0.078, -0.139], [0.079, -0.087], [0.038, -0.06], [-0.099, -0.06], [-0.126, -0.04], [-0.126, 0.033], [-0.112, 0.058], [0.033, 0.163], [-0.231, 0.163], [-0.245, 0.184], [-0.244, 0.303], [-0.225, 0.322], [0.243, 0.321], [0.257, 0.301], [0.256, 0.191], [0.112, 0.064], [0.204, 0.03], [0.27, -0.029], [0.296, -0.125], [0.256, -0.237], [0.15, -0.31]] };
    const GLYPH_H = { 1: 2.517, 2: 1.704, 3: 1.161 };
    // places: the place of the first, second, third … entry, for example [1, 2, 3] or [1, 1, 3].
    // Players who are level share a step. Returns where each name goes (above the head).
    function podium(mode, list, { w = 690, h = 460 } = {}) {
        const s = scene(mode, CAM.podium), t = s.t, n = Math.min(5, list.length), tied = list.filter(p => p === 1).length > 1;
        const H = { 1: tied ? 2.13 : 2.517, 2: 1.704, 3: 1.161 }, colour = { 1: t.pri, 2: t.acc, 3: t.third };
        // the best in the middle, the next to the left, then right, and so on
        const slot = n === 3 && tied && list[2] !== 1 ? [-1, 0, 1] : [0, -1, 1, -2, 2];
        const boxes = list.slice(0, n).map((p, i) => ({ i, p, x: (slot[i] + (n === 2 ? .5 : n === 4 ? .5 : 0)) * 3.135, y: 0, hx: 1.5, hy: 1.354, r: .213, z0: 0, z1: H[p], color: p === 1 ? t.pri : null, edge: .055, glow: [.224, .24] }));
        if (n > 3) { const k = 3 / n * 1.05; s.view = { s: k, x: 345 * (1 - k), y: 300 * (1 - k) }; }
        const shades = [...boxes].sort((a, b) => b.x - a.x);
        shades.forEach(b => blockShade(s, { ...b, shift: [1, .75] }));
        const heads = [];
        [...boxes].sort((a, b) => b.x - a.x).sort((a, b) => (a.x > 0 ? 0 : 1) - (b.x > 0 ? 0 : 1)).forEach(b => {
            block(s, b);
        });
        boxes.forEach(b => {
            const k = b.z1 / GLYPH_H[b.p];
            s.add(`<path d="${s.poly(GLYPH[b.p].map(([x, z]) => [b.x + x * k, b.y - b.hy, b.z1 / 2 + z * k]))}" fill="${b.p === 1 ? t.numeral : colour[b.p]}"/>`);
        });
        shades.forEach(b => { shade(s, b.x, b.y + .08, b.z1, .818); heads[b.i] = pawn(s, b.x, b.y + .08, b.z1, colour[b.p], .818); });
        return { svg: s.svg(w, h), heads };
    }

    // A player and one cup for each title.
    function shelf(mode, n) {
        const s = scene(mode, CAM.shelf), top = .421, b = { x: 0, y: 0, hx: 6, hy: 1.895, r: .316, z0: 0, z1: top, edge: .057, glow: [.268, .29], shift: [.42, .3] };
        blockShade(s, b); block(s, b);
        shade(s, -4.11, 0, top, 1.45);
        pawn(s, -4.11, 0, top, s.t.pri, 1.45);
        const rows = n <= 3 ? 1 : n <= 12 ? 2 : 3, cols = Math.ceil(n / rows), step = Math.min(2.05, 7.4 / Math.max(1, cols - (rows > 1 ? .4 : 0))), size = Math.min(1, step / 2.05 * (rows === 3 ? .86 : 1));
        const depth = rows === 1 ? [0] : rows === 2 ? [.78, -.79] : [1.15, 0, -1.15];
        let left = n;
        depth.forEach((y, r) => {
            const m = r === rows - 1 ? left : Math.min(cols, Math.ceil(left / (rows - r)));
            left -= m;
            for (let i = 0; i < m; i++) cup(s, 1.66 + (i - (m - 1) / 2) * step, y, top, size);
        });
        return { svg: s.svg(740, 493) };
    }

    // Everyone who is playing, around one table. pairs: partners stand together in one colour.
    function table(mode, n, pairs = false) {
        const s = scene(mode, CAM.table), t = s.t, [cx, cy, k] = s.at(0, 0, 0), R = 6.175 * k, q = .5444, y0 = cy + 1.1, y1 = y0 + 13.9, r2 = 5.516 * k;
        if (s.mode === 'day') s.add(`<ellipse cx="${f1(cx + 13.2)}" cy="${f1(y0 + 19.5)}" rx="${f1(R * 1.05)}" ry="${f1(R * q * 1.06)}" fill="${t.shadow}" fill-opacity=".12"/>`);
        else s.glow(`M${f1(cx - R)} ${f1(y1)}A${f1(R)} ${f1(R * q)} 0 0 0 ${f1(cx + R)} ${f1(y1)}A${f1(R)} ${f1(R * q)} 0 0 0 ${f1(cx - R)} ${f1(y1)}Z`, t.glow, .42, 11.3, 14.1, true);
        s.add(`<path d="M${f1(cx - R)} ${f1(y0)}V${f1(y1)}A${f1(R)} ${f1(R * q)} 0 0 0 ${f1(cx + R)} ${f1(y1)}V${f1(y0)}Z" fill="${s.linear(cx - R, 0, cx + R, 0, [[0, t.disc[0]], [.3, t.disc[1]], [1, t.disc[2]]])}"/>`
            + `<ellipse cx="${f1(cx)}" cy="${f1(y0)}" rx="${f1(R)}" ry="${f1(R * q)}" fill="${s.linear(cx - R, y0 - R * q, cx + R, y0 + R * q, [[0, t.top[0]], [1, t.top[1]]])}"${s.mode === 'night' ? ` stroke="${t.topLine}" stroke-width="3.8"` : ''}/>`
            + `<ellipse cx="${f1(cx)}" cy="${f1(y0 - .6)}" rx="${f1(r2)}" ry="${f1(r2 * q)}" fill="${s.linear(cx - r2, y0 - r2 * q, cx + r2, y0 + r2 * q, [[0, t.discFloor[0]], [1, t.discFloor[1]]])}"${s.mode === 'night' ? ` stroke="${t.glow}" stroke-width="3.4"` : ''}/>`);
        if (s.mode === 'night') s.glow(`M${f1(cx - r2)} ${f1(y0 - .6)}A${f1(r2)} ${f1(r2 * q)} 0 0 0 ${f1(cx + r2)} ${f1(y0 - .6)}A${f1(r2)} ${f1(r2 * q)} 0 0 0 ${f1(cx - r2)} ${f1(y0 - .6)}`, t.glow, .8, 5.9, 6.7);
        const all = [], people = Math.min(40, pairs ? n * 2 : n), outer = people <= 14 ? people : Math.ceil(people * .64), inner = people - outer;
        const put = (m, r, off, from) => { for (let i = 0; i < m; i++) { const j = pairs ? Math.floor(i / 2) : i, a = pairs ? off + 360 * (j + ((i % 2) - .5) * .56) / (m / 2) : off + 360 * i / m; all.push({ x: r * Math.cos(rad(a)), y: r * Math.sin(rad(a)), c: (j + from) % 2 ? t.acc : t.near }); } };
        const even = v => (pairs && v % 2 ? v + 1 : v), o = even(outer), i2 = people - o;
        const size = people <= 10 ? 1 : people <= 14 ? .86 : people <= 20 ? .72 : .58;
        if (o) put(o, people <= 10 ? 3.87 : 4.3, -98, 0);
        if (i2 > 0) put(i2, 2.2, -80, 1);
        if (i2 <= 0) all.push({ ball: true, x: 0, y: 0 });
        all.sort((a, b) => b.y - a.y).forEach(p => {
            if (p.ball) return bigBall(s, 0, 0, 1.01);
            shade(s, p.x, p.y, 0, size); pawn(s, p.x, p.y, 0, p.c, size);
        });
        return { svg: s.svg(500, 442) };
    }
    function bigBall(s, x, y, size) {
        const [gx, gy, k] = s.at(x, y, 0), r = size * k, cx = gx, cy = gy - 24.5, m = v => f1(v);
        shade(s, x - .6, y - .3, 0, .59);
        if (s.mode === 'night') s.add(`<circle cx="${m(cx)}" cy="${m(cy)}" r="${m(r * 2.1)}" fill="${s.radial(cx, cy, r * 2.1, [[0, '#FFE94A', .55], [.45, '#FFE94A', .25], [1, '#FFE94A', 0]])}"/>`);
        s.add(`<circle cx="${m(cx)}" cy="${m(cy)}" r="${m(r)}" fill="${s.radial(cx - .35 * r, cy - .4 * r, r * 1.5, [[0, s.t.ball[0]], [.45, s.t.ball[1]], [1, s.t.ball[2]]])}"/>`
            + seam(cx, cy, r));
    }

    /* ---------- pictures on the page ---------- */
    // <img data-art="podium:1,2,3"> is drawn in the colours of the page, and again when they change.
    const FILES = new Set(['mix', 'steps', 'super', 'ladder', 'hybrid', 'rotate', 'pair', 'cup', 'ball']);
    const cache = new Map();
    function make(mode, key) {
        const [name, arg = ''] = key.split(':'), n = parseInt(arg) || 0;
        switch (name) {
            case 'courts': return courts(mode, n, { balls: !arg.endsWith('m') });
            case 'pair-courts': return courts(mode, n, { w: 500, h: 442, box: { x: 17, y: 36, w: 477, h: 378 }, max: .82 });
            case 'play': return play(mode);
            case 'watch': return watch(mode);
            case 'podium': return podium(mode, arg.split(',').map(Number));
            case 'shelf': return shelf(mode, n);
            case 'table': return table(mode, n, arg.endsWith('p'));
        }
        return { svg: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' };
    }
    const mode = () => (document.documentElement.dataset.theme === 'dark' ? 'night' : 'day');
    function get(key, m = mode()) {
        const id = m + '/' + key;
        if (!cache.has(id)) {
            if (cache.size > 90) { const [k, v] = cache.entries().next().value; if (v.url) URL.revokeObjectURL(v.url); cache.delete(k); }
            cache.set(id, make(m, key));
        }
        return cache.get(id);
    }
    function src(key, m = mode()) {
        if (FILES.has(key)) return `assets/art/${m}-${key}.svg`;
        const a = get(key, m);
        return a.url || (a.url = URL.createObjectURL(new Blob([a.svg], { type: 'image/svg+xml' })));
    }
    function paint(root = document) {
        const m = mode();
        root.querySelectorAll('img[data-art]').forEach(i => { const u = src(i.dataset.art, m); if (i.getAttribute('src') !== u) i.src = u; });
    }
    // An <img> tag for a piece. It is only a picture: whatever it shows is also written beside it.
    const img = (key, style = '', cls = '') => `<img class="render ${cls}" data-art="${key}" src="${src(key)}" alt=""${style ? ` style="${style}"` : ''}>`;
    new MutationObserver(() => paint()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    window.Art = { get, src, img, paint, mode, make };
})();
