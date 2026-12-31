/* Add a past result: the details and the final table of a tournament that was played without the app.
   It is saved like any other tournament, so it shows under Tournaments, goes to the online database
   (on devices where an organiser is logged in) and counts for the players. There are no matches for it.
   The same form corrects the table of one that was added before, or whose matches are no longer kept
   (#/record/<id>, for the master). */
window.Recorder = (() => {
    const K = Kit, { icon, esc } = K;
    const $ = id => document.getElementById(id);
    const root = $('record-screen');
    const num = v => { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
    const whole = v => Math.floor(num(v));
    const POINTS = [8, 16, 20, 24, 32];
    let rows = [], touched = false;   // rows: { name, won, lost, w, t, l, lostManual, was }; touched: the name was typed
    // The tournament being corrected (null: a new one); flawed: its table did not add up to begin with;
    // kept: a new result that was half typed when a correction was opened.
    let old = null, flawed = false, kept = null;
    const FIELDS = ['date', 'format', 'name', 'points', 'courts', 'count'];
    const maxPts = () => parseInt($('rec-points').value) || 16;
    const isTeam = () => K.isTeam($('rec-format').value);
    const unit = () => (isTeam() ? 'pair' : 'player');

    // Points lost are worked out from points won: every match is played to the max points, so
    // lost = matches played (won + tied + lost) × max points − points won. Typing a value in
    // "Points lost" yourself switches this off for that row (e.g. for matches that stopped early).
    function autoLost(r) {
        if (r.lostManual) return;
        const played = whole(r.w) + whole(r.t) + whole(r.l);
        r.lost = r.won === '' || !played ? '' : String(K.whole(Math.max(0, played * maxPts() - num(r.won))));
    }
    const diffOf = r => (r.won === '' || r.lost === '' ? '–' : K.signed(K.whole(num(r.won) - num(r.lost))));

    function countRange() {
        const courts = parseInt($('rec-courts').value) || 1, per = isTeam() ? 2 : 4;
        const min = courts * per, max = $('rec-format').value === 'hybrid' ? courts * 4 + 3 : isTeam() ? 16 : 32, n = old ? (old.participants || []).length : 0;
        return n ? [Math.min(min, n), Math.max(max, n)] : [min, max];
    }
    function fillCount(keep) {
        const [min, max] = countRange();
        let n = keep ? parseInt($('rec-count').value) : rows.length || Math.max(min, isTeam() ? 4 : 8);
        n = Math.max(min, Math.min(max, n || min));
        $('rec-count').innerHTML = Array.from({ length: max - min + 1 }, (_, i) => min + i).map(x => `<option value="${x}"${x === n ? ' selected' : ''}>${K.plural(x, unit())}</option>`).join('');
        $('rec-count-label').textContent = isTeam() ? 'Pairs' : 'Players';
        resize(n);
    }
    function resize(n) {
        while (rows.length < n) rows.push({ name: '', won: '', lost: '', w: '', t: '', l: '', lostManual: false });
        rows.length = n;
        table();
    }
    function table() {
        const team = isTeam(), box = (r, i, f, label, extra = '') => `<td data-l="${label.replace('Matches ', '').replace(/^./, c => c.toUpperCase())}"><input class="in${f === 'lost' && !r.lostManual ? ' rec-auto' : ''}" data-f="${f}" type="number" min="0" step="${f === 'won' || f === 'lost' ? 'any' : 1}" inputmode="${f === 'won' || f === 'lost' ? 'decimal' : 'numeric'}" value="${esc(r[f])}" aria-label="${label}, row ${i + 1}"${extra}></td>`;
        $('rec-table').innerHTML = `<thead><tr><th><span class="sr-only">Row</span></th><th>${team ? 'Pair' : 'Player'}</th><th>Won</th><th>Tied</th><th>Lost</th><th>Points won <small>without rest points</small></th><th>Points lost</th><th>Difference</th></tr></thead><tbody id="rec-body">${rows.map((r, i) => `
            <tr data-i="${i}"><td class="rec-n">${i + 1}</td><td><input type="text" class="in rec-name" data-f="name" value="${esc(r.name)}" placeholder="${team ? 'Ali & Omar' : 'Name'}" autocomplete="off" role="combobox" aria-expanded="false" aria-label="Name, row ${i + 1}"></td>
            ${box(r, i, 'w', 'Matches won')}${box(r, i, 't', 'Matches tied')}${box(r, i, 'l', 'Matches lost')}${box(r, i, 'won', 'Points won')}${box(r, i, 'lost', 'Points lost', ' title="Worked out from the matches and the points won. Type to change it."')}<td class="rec-diff">${diffOf(r)}</td></tr>`).join('')}</tbody>`;
        preview();
    }

    // The same order as every tournament table: average points a match, won, titles, difference.
    function standings(earlier = Rating.titles(getSavedTournaments(), isTeam(), $('rec-date').value || undefined)) {
        return rows.map(r => ({ titles: earlier.get(Rating.key(r.name)) || 0, name: titleCaseName(r.name), points: num(r.won), pointsLost: num(r.lost), rawPoints: num(r.won), rawPointsLost: num(r.lost), wins: whole(r.w), ties: whole(r.t), losses: whole(r.l), roundsPlayed: whole(r.w) + whole(r.t) + whole(r.l) }))
            .filter(r => r.name).sort(standingsComparator('recorded'));
    }
    // Everything that would make the table impossible, as sentences.
    // `typing`: the row being typed in, whose difference is judged when it is left.
    function checks(typing = -1) {
        const hard = basics();
        return [...hard, ...numbers(typing, hard.length)];
    }
    // Names and date: these always have to be right.
    function basics() {
        const problems = [], names = rows.map(r => titleCaseName(r.name).toLowerCase()).filter(Boolean), dup = names.find((n, i) => names.indexOf(n) !== i), date = $('rec-date').value;
        if (dup) problems.push(`Two rows are called “${titleCaseName(dup)}”. Every name must be different.`);
        if (date && date > K.today()) problems.push('The date is in the future. This page is for tournaments already played.');
        if (date && date < K.earliest() && !(old && old.date === date)) problems.push(`The date can be ${K.day(K.earliest())} at the earliest.`);
        return problems;
    }
    function numbers(typing, others) {
        const problems = [];
        // The two sides of a match share the max points, so won + lost is at most matches × max points.
        rows.forEach((r, i) => {
            const who = titleCaseName(r.name) || `Row ${i + 1}`, played = whole(r.w) + whole(r.t) + whole(r.l), limit = played * maxPts(), count = K.plural(played, 'match', 'matches');
            if (played > 200) problems.push(`${who}: ${count} in one tournament is not possible.`);
            else if (r.won !== '' && num(r.won) > limit) problems.push(`${who}: ${count} to ${maxPts()} points give at most ${limit} points won.`);
            else if (r.lost !== '' && num(r.lost) > limit) problems.push(`${who}: ${count} to ${maxPts()} points give at most ${limit} points lost.`);
            else if (num(r.won) + num(r.lost) > limit) problems.push(`${who}: points won and lost add up to more than ${limit} (${count} to ${maxPts()} points).`);
            else if (i !== typing && played && r.won !== '' && r.lost !== '') {
                // The difference has to fit the wins, ties and losses. A match won is won by 2 points or more
                // (by 1 or more if it stopped early), and by the full score at most.
                const w = whole(r.w), l = whole(r.l), max = maxPts(), least = r.lostManual ? 1 : 2, diff = num(r.won) - num(r.lost), low = w * least - l * max, high = w * max - l * least;
                if (num(r.won) % 1 || num(r.lost) % 1) problems.push(`${who}: points are whole numbers.`);
                else if (diff < low || diff > high) problems.push(`${who}: a difference of ${K.signed(diff)} isn’t possible with ${w} won, ${whole(r.t)} tied and ${l} lost. ${low === high ? `It has to be ${K.signed(low)}` : `It has to be between ${K.signed(low)} and ${K.signed(high)}`}.`);
            }
        });
        if (!problems.length && !others && typing < 0 && filled()) problems.push(...sums());
        return problems;
    }
    const filled = () => rows.every(r => r.name.trim() && whole(r.w) + whole(r.t) + whole(r.l) > 0 && r.won !== '' && r.lost !== '');
    // The whole table: every win is someone's loss, and every point won is a point someone else lost.
    function sums() {
        const out = [], sum = f => rows.reduce((n, r) => n + num(r[f]), 0), side = isTeam() ? 1 : 2, w = sum('w'), t = sum('t'), l = sum('l'), won = sum('won'), lost = sum('lost'), sides = isTeam() ? 'one pair wins and one loses' : 'two players win and two lose';
        if (w !== l) out.push(`The table has ${K.plural(w, 'win')} and ${K.plural(l, 'loss', 'losses')}. They must be equal, because in every match ${sides}.`);
        else if (w % side || t % (2 * side)) out.push(`The wins, ties and losses don’t make whole matches: every match has ${isTeam() ? 'two pairs' : 'four players'}.`);
        if (won !== lost) {
            const auto = !rows.some(r => r.lostManual), should = (w + t + l) * maxPts() / 2;
            out.push(auto ? `The points won add up to ${won}, but ${(w + t + l) / (2 * side)} matches to ${maxPts()} points make ${should}. ${won > should ? 'Leave out rest points, and check each row.' : 'Check each row.'}` : `The points won add up to ${won} and the points lost to ${lost}. They must be equal, because every point won is lost by someone else.`);
        }
        return out;
    }
    const problemList = p => (p.length ? `<div class="field-error" role="alert">${p.map(x => `<div>${esc(x)}</div>`).join('')}</div>` : '');
    function preview(typing) {
        const list = standings(), problems = checks(typing), played = list.some(p => p.roundsPlayed);
        if (problems.length) { $('rec-preview').innerHTML = problemList(problems); return; }
        if (!played) { $('rec-preview').innerHTML = '<p class="hint">The standings appear here as you fill in the table.</p>'; return; }
        const at = Rating.places(list, 'recorded'), won = Rating.winners(list, 'recorded').map(p => K.pair(p.name)), kind = isTeam() ? 'team' : 'player';
        $('rec-preview').innerHTML = `<h3>${esc(K.list(won))} ${won.length > 1 ? 'share first place' : 'wins'}</h3><div class="col">${list.map((p, i) => `<div class="sr"><b class="rk">${p.roundsPlayed ? at[i] : '–'}</b>${K.av(p.name, 34, kind)}<b class="grow">${esc(K.pair(p.name))}</b><span class="n">${p.roundsPlayed ? K.average2(avgActual(p)) : '–'}</span></div>`).join('')}</div>`;
    }

    async function save() {
        const name = cleanText($('rec-name').value).trim(), date = $('rec-date').value, format = $('rec-format').value, problems = [];
        if (!name) problems.push('Give the tournament a name.');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) problems.push('Choose the date it was played.');
        rows.forEach(r => { r.name = titleCaseName(r.name); });
        if (rows.some(r => !r.name)) problems.push(`Fill in every ${unit()} name, or lower the number of ${unit()}s.`);
        if (rows.some(r => whole(r.w) + whole(r.t) + whole(r.l) === 0)) problems.push(`Fill in won, tied and lost for every ${unit()}: at least one match each.`);
        if (rows.some(r => r.won === '')) problems.push(`Fill in the points won for every ${unit()} (0 if none).`);
        const sure = old && flawed && !problems.length && !basics().length ? checks() : [];
        if (!sure.length) problems.push(...checks());
        const same = getSavedTournaments().find(t => t !== old && t.id !== (old || {}).id && t.recorded && t.date === date && t.format === format && String(t.name).trim().toLowerCase() === name.toLowerCase());
        if (same) problems.push(`“${name}” on ${K.day(date)} has already been added.`);
        $('rec-error').innerHTML = problemList([...new Set(problems)]);
        if (problems.length) { $('rec-error').scrollIntoView({ block: 'center' }); return; }
        // The table didn't add up when it was opened either: one mistake can be corrected without solving all.
        if (sure.length && !await K.ask({ title: 'Save it like this?', text: `The table still doesn’t add up. ${sure[0]}`, yes: 'Save the table', no: 'Go back' })) return;

        // Titles won before this tournament, for its tie-break.
        const earlier = Rating.titles(getSavedTournaments(), isTeam(), date), list = standings(earlier);
        const participants = rows.map((r, i) => {
            const w = whole(r.w), t = whole(r.t), l = whole(r.l);
            const now = { id: i, name: r.name, titles: earlier.get(Rating.key(r.name)) || 0, points: num(r.won), pointsLost: num(r.lost), rawPoints: num(r.won), rawPointsLost: num(r.lost), roundsPlayed: w + t + l, wins: w, ties: t, losses: l, byeCount: 0, lastByeRound: -999, currentBox: 0 };
            if (!r.was) return now;
            // Played in the app: rest points, boxes and titles won before stay as they were.
            const p = r.was, whole4 = n => Math.round(n * 10000) / 10000;
            return { ...now, ...p, ...(old.recorded ? { titles: old.date === date && p.name === r.name ? p.titles || 0 : now.titles } : {}), id: p.id === undefined ? i : p.id, name: r.name, wins: w, ties: t, losses: l, roundsPlayed: w + t + l, rawPoints: num(r.won), rawPointsLost: num(r.lost),
                points: whole4((p.points || 0) + num(r.won) - actualPts(p)), pointsLost: whole4((p.pointsLost || 0) + num(r.lost) - actualLost(p)) };
        });
        if (old) return correct({ name, date, maxPoints: maxPts(), totalCourts: parseInt($('rec-courts').value) || 1, participants });
        const rounds = Math.max(0, ...participants.map(p => p.roundsPlayed));
        const record = {
            id: 'tourney_' + Date.now(), name, date, format, maxPoints: maxPts(), totalCourts: parseInt($('rec-courts').value) || 1,
            currentRound: rounds + 1, totalRoundsPlayed: rounds, winner: Rating.winners(list, 'recorded').map(p => p.name).join(', ') || '-',
            isFinished: true, recorded: true, participants, matchHistory: [], updatedAt: new Date().toISOString()
        };
        const saved = getSavedTournaments();
        saved.unshift(record);
        saveTournamentsToStorage(saved);
        CloudSync.queueSave();
        rows = []; touched = false; root.innerHTML = '';
        App.go(`#/results/${encodeURIComponent(record.id)}`, true);
        K.toast(CloudSync.canWrite() ? 'Added. It counts for the players now.' : 'Added on this device. Log in to save it for everyone.');
    }
    async function correct(fields) {
        const id = old.id, used = new Set();
        // Someone added to the table gets a number of their own.
        fields.participants.forEach(p => { while (used.has(p.id)) p.id = Math.max(...used, fields.participants.length) + 1; used.add(p.id); });
        if (old.recorded) { const n = Math.max(0, ...fields.participants.map(p => p.roundsPlayed)); Object.assign(fields, { totalRoundsPlayed: n, currentRound: n + 1 }); }
        if (old._slim && !await CloudSync.loadFull(id)) return K.tell('This can’t be saved now', 'The full tournament is in the online database. Connect to the internet and try again.');
        if (!correctTable(id, fields)) return K.tell('This can’t be saved now', 'The tournament isn’t here any more.');
        reset();
        App.go(`#/results/${encodeURIComponent(id)}`, true);
        K.toast('The table is corrected.');
    }
    const reset = () => { rows = []; touched = false; old = null; flawed = false; root.innerHTML = ''; };
    const defaultName = () => { if (!touched) { const d = $('rec-date').value, p = K.parts(d); $('rec-name').value = p ? `${K.format($('rec-format').value).short}, ${p.d} ${K.MONTHS[p.m - 1]}` : ''; } };

    function draw() {
        const option = f => `<option value="${f}">${K.format(f).name}</option>`, all = Object.keys(K.FORMATS), points = old && !POINTS.includes(old.maxPoints || 16) ? [...POINTS, old.maxPoints].sort((a, b) => a - b) : POINTS;
        root.innerHTML = `<a class="back only-wide" href="${old ? `#/results/${encodeURIComponent(old.id)}` : '#/tournaments'}">${icon('chevron-left', 20, 2.6)}<span>${old ? 'The results' : 'Tournaments'}</span></a><h1 class="h1 long" style="margin:0">${old ? 'Correct the table' : 'Add a past result'}</h1><p class="lead">${old ? 'Change what is wrong. The winner, the titles and every player’s averages follow.' : 'For a tournament you played without the app. Copy the final table and it counts for every player.'}</p>
            <div class="form"><h3>The tournament</h3><div class="grid2">
                <div><label class="lb" for="rec-date">Date</label><input class="in" type="date" id="rec-date" min="${K.earliest()}" max="${K.today()}"></div>
                <div><label class="lb" for="rec-format">Format</label><select class="in" id="rec-format"${old ? ' disabled' : ''}><optgroup label="New partner every round">${all.filter(f => !K.isTeam(f)).map(option).join('')}</optgroup><optgroup label="Same partner all night">${all.filter(K.isTeam).map(option).join('')}</optgroup></select></div>
                <div><label class="lb" for="rec-name">Name</label><input class="in" type="text" id="rec-name" maxlength="80" autocomplete="off"></div>
                <div><label class="lb" for="rec-points">Points in each match</label><select class="in" id="rec-points">${points.map(p => `<option${p === 16 ? ' selected' : ''}>${p}</option>`).join('')}</select></div>
                <div><label class="lb" for="rec-courts">Courts</label><select class="in" id="rec-courts">${Array.from({ length: 8 }, (_, i) => `<option value="${i + 1}">${K.plural(i + 1, 'court')}</option>`).join('')}</select></div>
                <div><label class="lb" for="rec-count" id="rec-count-label">Players</label><select class="in" id="rec-count"></select></div></div>
            <h3>The final table</h3><p class="hint" style="margin-bottom:10px">Enter the points won in matches, without rest points. Points lost fills in by itself; type over it if a match stopped early.</p><div class="rec"><table id="rec-table"></table></div>
            <div id="rec-preview" style="margin-top:14px;max-width:520px"></div><div id="rec-error"></div>
            <div class="hrow g14 wrap" style="margin-top:28px"><button type="button" class="btn pri lg" id="rec-save">${old ? 'Save the table' : 'Add the result'}</button>${old ? `<a class="btn sec lg" href="#/results/${encodeURIComponent(old.id)}">Cancel</a>` : ''}</div></div>`;
        $('rec-date').max = K.today(); $('rec-date').min = old && old.date < K.earliest() ? old.date : K.earliest();
        $('rec-format').value = old ? old.format : 'americano';
        if (!old) return fillCount(false);
        $('rec-date').value = old.date || ''; $('rec-name').value = old.name || ''; $('rec-points').value = old.maxPoints || 16; $('rec-courts').value = Math.min(8, old.totalCourts || 1);
        fillCount(false);
        flawed = checks().length > 0;
    }
    // The table of `t` in the form, in the order of the standings.
    function load(t) {
        old = t; touched = true;
        rows = rankStandings(K.people(t), t.format).map(p => {
            const r = { name: p.name, won: String(actualPts(p)), lost: String(actualLost(p)), w: String(p.wins || 0), t: String(p.ties || 0), l: String(p.losses || 0), lostManual: false, was: p };
            r.lostManual = Math.abs(num(r.won) + num(r.lost) - matchesPlayed(p) * (t.maxPoints || 16)) > 1e-9;
            return r;
        });
        draw();
    }
    function open(id = '') {
        const t = id ? getSavedTournaments().find(x => x.id === id) : null;
        if (id && (!t || !t.isFinished || !(t.recorded || t.historyPurgedAt) || !CloudSync.mayCorrect(t))) return App.go(`#/results/${encodeURIComponent(id)}`, true);
        if (id) {
            if (old && old.id === id && $('rec-table')) return;
            if (!old && $('rec-table')) kept = { rows, touched, values: FIELDS.map(f => $('rec-' + f).value) };
            return load(t);
        }
        // What was typed stays while you look at another page.
        if (old) reset();
        if (kept) { const k = kept; kept = null; draw(); rows = k.rows; touched = k.touched; FIELDS.slice(0, -1).forEach((f, i) => { $('rec-' + f).value = k.values[i]; }); fillCount(false); }
        if (!$('rec-table')) draw();
        $('rec-date').max = K.today(); $('rec-date').min = K.earliest();
    }

    root.addEventListener('change', e => {
        const id = e.target.id;
        if (id === 'rec-format') { fillCount(true); defaultName(); }
        if (id === 'rec-courts') fillCount(true);
        if (id === 'rec-count') resize(parseInt(e.target.value));
        if (id === 'rec-date') { defaultName(); preview(); }
        if (id === 'rec-points') { rows.forEach(autoLost); table(); }
    });
    root.addEventListener('input', e => {
        $('rec-error').innerHTML = '';
        if (e.target.id === 'rec-name') { touched = e.target.value.trim() !== ''; return; }
        const input = e.target.closest('#rec-body .in');
        if (!input) return;
        const tr = input.closest('tr'), r = rows[+tr.dataset.i], f = input.dataset.f;
        r[f] = input.value;
        if (f === 'lost') { r.lostManual = input.value !== ''; input.classList.toggle('rec-auto', !r.lostManual); if (!r.lostManual) autoLost(r); }
        else if (f !== 'name') autoLost(r);
        const lost = tr.querySelector('[data-f=lost]');
        if (f !== 'lost' && lost.value !== r.lost) lost.value = r.lost;
        tr.querySelector('.rec-diff').textContent = diffOf(r);
        preview(+tr.dataset.i);
    });
    root.addEventListener('focusout', e => {
        if (e.target.matches('#rec-body .in:not(.rec-name)')) return preview();
        if (!e.target.classList.contains('rec-name')) return;
        e.target.value = titleCaseName(e.target.value);
        rows[+e.target.closest('tr').dataset.i].name = e.target.value;
        preview();
    });
    // Enter moves to the same column on the next row.
    root.addEventListener('keydown', e => {
        const input = e.key === 'Enter' && e.target.closest('#rec-body .in');
        if (!input) return;
        e.preventDefault();
        const next = $('rec-body').querySelector(`tr[data-i="${+input.closest('tr').dataset.i + 1}"] [data-f="${input.dataset.f}"]`);
        if (next) next.focus();
    });
    root.addEventListener('click', e => { if (e.target.closest('#rec-save')) save(); });

    return { open, title: () => (old ? 'Correct the table' : 'Add a past result'), back: () => App.go(old ? `#/results/${encodeURIComponent(old.id)}` : '#/tournaments') };
})();
