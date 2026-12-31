/* Small things every page uses: icons, names, dates, formats in plain words, player circles,
   questions and messages. */
(() => {
    /* ---------- icons (Lucide, ISC licence), drawn once and reused ---------- */
    const ICONS = {
        'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
        'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
        'calendar': '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/>',
        'camera': '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
        'check': '<path d="M20 6 9 17l-5-5"/>',
        'chevron-down': '<path d="m6 9 6 6 6-6"/>',
        'chevron-left': '<path d="m15 18-6-6 6-6"/>',
        'chevron-right': '<path d="m9 18 6-6-6-6"/>',
        'chevron-up': '<path d="m18 15-6-6-6 6"/>',
        'circle-help': '<circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5"/><path d="M12 17h.01"/>',
        'clock': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
        'cloud': '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9"/>',
        'cloud-off': '<path d="M10.94 5.274A7 7 0 0 1 15.71 10h1.79a4.5 4.5 0 0 1 4.222 6.057"/><path d="M18.796 18.81A4.5 4.5 0 0 1 17.5 19H9A7 7 0 0 1 5.79 5.78"/><path d="m2 2 20 20"/>',
        'copy': '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
        'crown': '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
        'database': '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
        'download': '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
        'ellipsis': '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
        'file-spreadsheet': '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M8 13h2"/><path d="M14 13h2"/><path d="M8 17h2"/><path d="M14 17h2"/>',
        'flag': '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
        'history': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
        'house': '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
        'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
        'key-round': '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>',
        'layers': '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>',
        'link': '<path d="m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13"/><path d="m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11"/><path d="m9 15 6-6"/>',
        'lock': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
        'lock-open': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
        'log-out': '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
        'merge': '<path d="m8 6 4-4 4 4"/><path d="M12 2v10.3a4 4 0 0 1-1.172 2.872L4 22"/><path d="m20 22-5-5"/>',
        'minus': '<path d="M5 12h14"/>',
        'moon': '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
        'pencil': '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
        'play': '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
        'plus': '<path d="M5 12h14"/><path d="M12 5v14"/>',
        'refresh-cw': '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
        'rotate-cw': '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
        'search': '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
        'settings': '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
        'share-2': '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
        'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
        'trash-2': '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
        'trending-up': '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>',
        'triangle-alert': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
        'trophy': '<path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2"/><path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2"/><path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3"/>',
        'tv': '<path d="m17 2-5 5-5-5"/><rect width="20" height="15" x="2" y="7" rx="2"/>',
        'undo-2': '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>',
        'user': '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
        'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
        'users': '<path d="M14 22v-1a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v1"/><path d="M22 16v-1a3 3 0 0 0-3-3h-4"/><circle cx="16" cy="5" r="3"/><circle cx="8" cy="11" r="3"/>',
        'video': '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
        'wand-sparkles': '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/>',
        'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
    };
    const sprite = document.createElement('div');
    sprite.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    sprite.setAttribute('aria-hidden', 'true');
    sprite.innerHTML = `<svg>${Object.entries(ICONS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('')}</svg>`;
    const addSprite = () => document.body.prepend(sprite);
    if (document.body) addSprite(); else document.addEventListener('DOMContentLoaded', addSprite);
    const icon = (name, size = 22, width = 2.2, cls = '') => `<svg class="ic ${cls}" width="${size}" height="${size}" stroke-width="${width}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

    /* ---------- text ---------- */
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const key = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
    const list = names => (names.length < 2 ? names[0] || '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
    // Partners are saved as "Ali & Omar" and shown as "Ali and Omar".
    const pair = name => String(name ?? '').replace(/\s*&\s*/g, ' and ');
    const whole = n => { const v = Math.round((Number(n) || 0) * 10000) / 10000; return Math.sign(v) * Math.round(Math.abs(v) + 1e-9) || 0; };
    const signed = n => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0');
    const average = n => Rating.average(n);
    const average2 = average;   // always two decimals, so columns line up
    function initials(name) {
        const p = String(name).replace(/&/g, ' ').trim().split(/\s+/).filter(Boolean);
        return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : (p[0] || '')[1] || '')).toUpperCase();
    }

    /* ---------- dates: "2026-11-27" is a calendar day, the same in every time zone ---------- */
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const parts = date => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date || ''); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
    const thisYear = () => new Date().getFullYear();
    // "27 November 2026", "November 2026". In titles and sentences dayShort leaves this year out.
    const day = date => { const p = parts(date); return p ? `${p.d} ${MONTHS[p.m - 1]} ${p.y}` : 'no date'; };
    const weekday = date => { const p = parts(date); return p ? `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(p.y, p.m - 1, p.d).getDay()]} ${p.d} ${MONTHS[p.m - 1]}${p.y === thisYear() ? '' : ' ' + p.y}` : 'no date'; };
    const dayShort = date => { const p = parts(date); return p ? `${p.d} ${MONTHS[p.m - 1]}${p.y === thisYear() ? '' : ' ' + p.y}` : 'no date'; };
    const month = ym => { const p = parts(ym + '-01'); return p ? `${MONTHS[p.m - 1]} ${p.y}` : 'No date'; };
    // The oldest date that can be chosen: five years ago today.
    const earliest = () => { const t = new Date(); return today(new Date(t.getFullYear() - 5, t.getMonth(), t.getDate())); };
    const shortMonth = date => { const p = parts(date); return p ? MONTHS[p.m - 1].slice(0, 3) : ''; };
    // "today", "yesterday" or "on 22 December"
    function when(date) {
        const t = new Date(), y = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1);
        return date === today(t) ? 'today' : date === today(y) ? 'yesterday' : `on ${dayShort(date)}`;
    }

    /* ---------- the formats ---------- */
    const times = n => String(n);
    const FORMATS = {
        'americano': { name: 'Standard Americano', short: 'Americano', who: 'mix', bullets: () => [['users', 'You partner everyone once'], ['refresh-cw', 'You meet nobody more than twice as an opponent'], ['layers', 'Every round is ready at the start, play them in any order']] },
        'mexicano': { name: 'Mexicano', short: 'Mexicano', who: 'steps', bullets: () => [['refresh-cw', 'You get a new partner every round'], ['trending-up', 'Each round is paired from the standings'], ['layers', 'Every court counts the same']] },
        'super-mexicano': { name: 'Super Mexicano', short: 'Super Mexicano', who: 'super', bullets: c => [['refresh-cw', 'You get a new partner every round'], ['layers', 'Rounds 1 and 2: every court counts the same'], ['trending-up', c > 1 ? `From round 3: the top of ${c} courts counts ${times(topCourt(c))} times when the next round is paired` : 'With one court, every match counts the same']] },
        'hybrid': { name: 'Hybrid', short: 'Hybrid', who: 'hybrid', bullets: () => [['refresh-cw', 'Two Americano rounds to start'], ['trending-up', 'Then Mexicano, paired from the standings'], ['flag', 'Challenge rounds when the groups stop changing']] },
        'team-americano': { name: 'Team Americano', short: 'Team Americano', who: 'mix', team: true, bullets: () => [['users', 'You keep the same partner all night'], ['refresh-cw', 'You play the other pairs in turn'], ['layers', 'Every round is ready at the start, play them in any order']] },
        'team-mexicano': { name: 'Team Mexicano', short: 'Team Mexicano', who: 'steps', team: true, bullets: () => [['users', 'You keep the same partner all night'], ['trending-up', 'Each round is paired from the standings'], ['layers', 'Every court counts the same']] },
        'beat-the-box': { name: 'Beat the Box', short: 'Beat the Box', who: 'ladder', team: true, bullets: () => [['users', 'You keep the same partner all night'], ['trending-up', 'Win to move up a box'], ['chevron-down', 'Lose to move down a box']] }
    };
    // What the first court is worth in Super Mexicano (the numbers are in app.js).
    const topCourt = c => (typeof SUPER_MEXICANO_COURT_MULTIPLIERS !== 'undefined' && SUPER_MEXICANO_COURT_MULTIPLIERS[c] ? SUPER_MEXICANO_COURT_MULTIPLIERS[c][0] : 1);
    // The five ways to be matched, in plain words, and the format each one is with either choice of partner.
    const WAYS = [
        { id: 'mix', art: 'mix', title: 'Everyone mixes', padel: 'Americano', text: 'Americano. Play with and against as many people as you can.', solo: 'americano', team: 'team-americano' },
        { id: 'steps', art: 'steps', title: 'Winners meet winners', padel: 'Mexicano', text: 'Mexicano. Each round is paired from the standings.', solo: 'mexicano', team: 'team-mexicano' },
        { id: 'super', art: 'super', title: 'Top courts score more', padel: 'Super Mexicano', text: 'Super Mexicano. Extra points on higher courts from round 3.', solo: 'super-mexicano' },
        { id: 'ladder', art: 'ladder', title: 'Climb the ladder', padel: 'Beat the Box', text: 'Beat the Box. Win to move up a box, lose to move down.', team: 'beat-the-box' },
        { id: 'hybrid', art: 'hybrid', title: 'A bit of both', padel: 'Hybrid', text: 'Hybrid. Two Americano rounds, then Mexicano.', solo: 'hybrid' }
    ];
    const format = f => FORMATS[f] || { name: 'Tournament', short: 'Tournament', who: 'mix', bullets: () => [] };
    const isTeam = f => !!format(f).team;

    /* ---------- a tournament in words ---------- */
    const people = t => t.participants || t.players || [];
    // Rounds played. Americano rounds can be played in any order, so those are counted, not read off the last number.
    const rounds = t => {
        const log = (t.matchHistory || []).map(r => r.round || 0);
        if (/americano/.test(t.format) && log.length) return new Set(log).size;
        return t.totalRoundsPlayed !== undefined ? Math.max(t.totalRoundsPlayed, ...log) : t.totalRounds || 0;
    };
    // Made ahead of time (from a sign-up list): its day has not come and nobody has played.
    const planned = t => !t.isFinished && !(t.matchHistory || []).length && !t.draft && !t.drafts && String(t.date || '') > today();
    const size = t => plural(people(t).length, isTeam(t.format) ? 'pair' : 'player');
    // Names the app made itself ("Americano - 29th Dec 2026") say nothing the date and format don't.
    const AUTO = /^(standard |super |team )?(americano|mexicano|beat the box|hybrid)( \([^)]*\))?\s*[-–,]\s*(\d{4}-\d\d-\d\d|\d{1,2}(st|nd|rd|th)?\s+[a-z]{3,9}(\s+\d{4})?)$/i;
    const isAuto = t => !String(t.name || '').trim() || AUTO.test(String(t.name).trim());
    const title = t => (isAuto(t) ? `${format(t.format).short}, ${dayShort(t.date)}` : t.name);
    const listName = (t, short) => (isAuto(t) ? (short ? format(t.format).short : format(t.format).name) : t.name);
    // Two tournaments of the same day with the same name: "game 1" and "game 2", in the order they were added.
    const game = t => facts().games.get(t.id) || '';
    // First place: one or more names; nobody before the first match.
    function leaders(t) {
        const order = rankStandings(people(t), t.format);
        return order.length && matchesPlayed(order[0]) ? Rating.winners(order, t.format).map(p => p.name) : [];
    }

    /* ---------- player circles ---------- */
    // Worked out from all saved tournaments, and kept only while one page is being drawn.
    let known = null, extra = [];
    // Pages without the saved tournaments (the link, the TV view) get the names from the server.
    const setNames = list => { extra = list || []; known = null; };
    // The letters in the circle: two, and more for as long as someone else has the same ones.
    // Hani HAN, Haris HAR, Hasan HASA, Hassan HASS; Ziyad K ZK, Ziyad D ZD.
    const letters = (name, more) => { const p = String(name).trim().split(/\s+/); return (p.length > 1 ? [...p[0]].slice(0, 1 + more).join('') + [...p[p.length - 1]][0] : [...p[0]].slice(0, 2 + more).join('')).toUpperCase(); };
    function badges(names) {
        const list = [...names].map(([k, name]) => ({ k, name, more: 0 }));
        for (let turn = 0; turn < 4; turn++) {
            const same = new Map();
            list.forEach(x => { const b = letters(x.name, x.more); same.set(b, [...(same.get(b) || []), x]); });
            const twice = [...same.values()].filter(g => g.length > 1);
            if (!twice.length) break;
            twice.forEach(g => g.forEach(x => { x.more++; }));
        }
        return new Map(list.map(x => [x.k, letters(x.name, x.more)]));
    }
    function facts() {
        if (known) return known;
        setTimeout(() => { known = null; });
        const all = typeof getSavedTournaments === 'function' ? getSavedTournaments() : [], names = new Map(), days = new Map(), games = new Map();
        const age = t => Number(String(t.id).replace(/\D/g, '')) || 0, add = n => { const k = key(n); if (k && !names.has(k)) names.set(k, n); };
        all.sort((a, b) => age(a) - age(b)).forEach(t => {
            people(t).forEach(p => { if (p && p.name) String(p.name).split('&').forEach(add); });
            const same = `${t.date}|${key(isAuto(t) ? format(t.format).short : t.name)}`;
            days.set(same, [...(days.get(same) || []), t.id]);
        });
        extra.forEach(add);
        days.forEach(ids => { if (ids.length > 1) ids.forEach((id, i) => games.set(id, `game ${i + 1}`)); });
        return known = { badges: badges(names), games };
    }
    const badge = name => (/&/.test(name) ? initials(name) : facts().badges.get(key(name)) || initials(name));
    // One fixed colour for each player, worked out from the name alone, so it is the same on every page and
    // device. The start number was chosen so that the names in this group are far apart.
    function hue(name) {
        let h = 267470;
        for (const c of key(name)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
        return (((h ^ (h >>> 15)) >>> 0) % 24) * 15;
    }
    const FONT = { 28: 10, 32: 12, 34: 12, 36: 13, 38: 14, 40: 14, 42: 15, 44: 16, 48: 17, 96: 34 };
    function av(name, px = 40, kind = 'player') {
        const photo = window.CloudSync && CloudSync.getPhoto ? CloudSync.getPhoto(kind, name) : (window.viewPhotos || {})[`${kind}:${key(name)}`], text = badge(name);
        return `<span class="av${photo ? ' has-photo' : ' hue'}" style="${photo ? '' : `--h:${hue(name)};`}width:${px}px;height:${px}px;font-size:${Math.round((FONT[px] || px * .36) * [1, 1, 1, .84, .68, .56][Math.min(5, text.length)])}px" aria-hidden="true">${photo ? `<img src="${esc(photo)}" alt="">` : esc(text)}</span>`;
    }
    const cup = name => `<span class="win">${Art.img('cup', 'width:30px;height:26px')}<span>${esc(pair(name))}</span></span>`;

    // Before the tournaments have arrived for the first time: grey rows instead of "nothing here yet".
    const loading = () => { const s = window.CloudSync && CloudSync.state; return !!s && typeof getSavedTournaments === 'function' && !getSavedTournaments().length && (s.api === 'checking' || (s.api === 'up' && !s.lastSync)); };
    const placeholders = n => `<div class="col g14 list" role="status"><span class="sr-only">Loading…</span>${'<div class="k row wait-row" aria-hidden="true"><i class="sk c"></i><span class="grow"><i class="sk" style="width:46%"></i><i class="sk" style="width:26%"></i></span><i class="sk" style="width:58px"></i></div>'.repeat(n)}</div>`;

    // Draws a page only when it changed, so nothing flickers, and typing and open menus stay as they are.
    const drawn = new WeakMap();
    function draw(root, html) {
        if (drawn.get(root) === html && root.firstChild) return;
        drawn.set(root, html);
        root.innerHTML = html;
    }

    /* ---------- messages ---------- */
    let toastTimer = null;
    function toast(message) {
        let t = document.getElementById('toast');
        if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
        const open = [...document.querySelectorAll('dialog[open]')].pop();   // stay in front of an open dialog
        (open || document.body).appendChild(t);
        t.textContent = message;
        t.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => t.classList.remove('show'), 6000);
    }
    // A question with one or two answers. Resolves to true for the first one.
    function ask({ title, text = '', yes = 'OK', no = 'Cancel', danger = false }) {
        return new Promise(done => {
            const d = document.createElement('dialog');
            d.className = 'dlg ask';
            d.setAttribute('aria-labelledby', 'ask-title');
            d.innerHTML = `<h2 class="tt" id="ask-title">${esc(title)}</h2>${text ? `<p class="hint">${esc(text)}</p>` : ''}
                <div class="dlg-foot">${no ? `<button type="button" class="btn sec" value="no">${esc(no)}</button>` : ''}<button type="button" class="btn ${danger ? 'bad' : 'pri'}" value="yes">${esc(yes)}</button></div>`;
            let answer = false;
            d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { answer = b.value === 'yes'; d.close(); } });
            d.addEventListener('close', () => { d.remove(); done(answer); });
            document.body.appendChild(d);
            d.showModal();
            const first = d.querySelector(danger ? '[value=no]' : '[value=yes]');
            if (first) first.focus();
        });
    }
    const tell = (title, text) => ask({ title, text, no: '' });

    window.Kit = { icon, esc, key, plural, list, pair, whole, signed, average, average2, badge, setNames, MONTHS, weekday, today, earliest, day, dayShort, month, shortMonth, when, parts, FORMATS, WAYS, format, isTeam, topCourt, people, rounds, planned, size, isAuto, title, listName, game, hue, loading, placeholders, leaders, av, cup, draw, toast, ask, tell };
    window.showToast = toast;
})();
