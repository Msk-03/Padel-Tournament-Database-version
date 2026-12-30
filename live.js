/* Live round: scores are entered on the court itself. The engine (app.js) keeps the scores; this file
   draws the round and passes on what is pressed. Side 1 is the near side of the court, side 2 the far side. */
window.LivePage = (() => {
    const K = Kit, { icon, esc, key } = K;
    const root = document.getElementById('live-screen');
    const phone = matchMedia('(max-width: 759px)');
    let court = 0;          // the court shown on a phone
    let drawn = '';         // which round is on screen

    const side = (m, n) => K.list((n === 1 ? [m.p1, m.p2] : [m.p3, m.p4]).filter(Boolean).map(K.pair));
    const label = m => (format === 'beat-the-box' ? `Box ${m.courtNum}` : `Court ${m.courtNum}`);
    const extra = m => {
        if (format === 'beat-the-box') return m.courtNum === 1 ? 'top box' : '';
        const x = format === 'super-mexicano' ? getCourtMultiplier(m.courtNum) : 1;
        return x > 1 ? `counts ${x} times` : '';
    };
    const missing = () => roundActiveMatches.map((m, i) => (draftOf(m) ? -1 : i)).filter(i => i >= 0);
    const lastRound = () => openRounds().length === 1;
    const finishText = () => (lastRound() ? 'Finish tournament' : `Finish round ${currentRound}`);
    function hint() {
        const left = missing(), n = roundActiveMatches.length;
        if (!left.length) return n === 1 ? 'The score is in' : `All ${n} scores are in`;
        const names = left.map(i => roundActiveMatches[i].courtNum), what = format === 'beat-the-box' ? ['Box', 'Boxes'] : ['Court', 'Courts'];
        return left.length === 1 ? `${what[0]} ${names[0]} still needs a score` : `${what[1]} ${K.list(names)} still need a score`;
    }
    const chip = m => (draftOf(m) ? `<span class="chip2">${icon('check', 16, 3)}Score in</span>` : '<span class="chip2 todo">Needs a score</span>');

    function keys(m, i, n) {
        const d = draftOf(m), v = d ? d[n - 1] : '', who = esc(side(m, n));
        return `<div class="stepr ${n === 1 ? 'near' : 'far'}"><button type="button" class="key" data-step="-1" data-i="${i}" data-n="${n}" aria-label="One point less for ${who}">${icon('minus', 22, 3)}</button>
            <input class="sc" id="score-${i}-t${n}" data-i="${i}" data-n="${n}" type="text" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="–" value="${v}" aria-label="Points for ${who}, ${label(m)}">
            <button type="button" class="key" data-step="1" data-i="${i}" data-n="${n}" aria-label="One point more for ${who}">${icon('plus', 22, 3)}</button></div>`;
    }
    const courtHtml = (m, i) => `<section class="lc${i === court ? ' now' : ''}" data-court="${i}" aria-label="${label(m)}">
        <div class="lch"><h2>${label(m)}${extra(m) ? `<small>${extra(m)}</small>` : ''}</h2>${chip(m)}</div>
        <div class="team"><i class="far"></i><b>${esc(side(m, 2))}</b></div>
        <div class="board">${Art.img('play')}${keys(m, i, 2)}${keys(m, i, 1)}</div>
        <div class="team"><i class="near"></i><b>${esc(side(m, 1))}</b></div></section>`;

    function standings() {
        const order = rankStandings(participants, format), at = Rating.places(order, format), team = isTeamFormat(), most = roundActiveMatches.length < 3 && !phone.matches ? (hasBracket() ? 5 : 7) : 9;
        return `<div class="sh" style="margin:0;height:36px"><h2>Standings now</h2>${order.length > most ? `<a class="link" href="#/results/${encodeURIComponent(tournamentId)}">See all ${order.length}</a>` : ''}</div>
            <div class="col" style="margin-top:12px">${order.slice(0, most).map((p, i) => `<${team ? 'div' : `a href="#/players/${encodeURIComponent(key(p.name))}"`} class="sr"><b class="rk">${matchesPlayed(p) ? at[i] : '–'}</b>${K.av(p.name, 34, team ? 'team' : 'player')}<b class="grow">${esc(K.pair(p.name))}</b><span class="n">${matchesPlayed(p) ? K.average2(avgActual(p)) : '–'}</span></${team ? 'div' : 'a'}>`).join('')}</div>`;
    }
    function sitting() {
        const out = sittingOutThisRound.filter(p => p && p.name);
        return out.length ? `<div><b>Sitting out this round</b><div class="sit" style="margin-top:8px">${out.map(p => `<span>${K.av(p.name, 28, isTeamFormat() ? 'team' : 'player')}<span>${esc(K.pair(p.name))}</span></span>`).join('')}</div></div>`
            : '<div><b>Everyone is playing this round</b></div>';
    }
    const may = () => CloudSync.mayDeleteTournament(getSavedTournaments().find(t => t.id === tournamentId) || null);
    function menu() {
        return `<div class="menu"><button type="button" class="round" data-menu aria-haspopup="true" aria-expanded="false" aria-label="More">${icon('ellipsis')}</button>
            <div class="pop" hidden><button type="button" data-do="share">${icon('share-2')}Share the standings</button>
            <button type="button" data-do="exit">${icon('log-out')}Save and exit</button>
            ${`<button type="button" class="warn" data-do="delete"${may() ? '' : ' hidden'}>${icon('trash-2')}Delete tournament</button>`}</div></div>`;
    }

    // Americano formats: every round is ready from the start. Tap one to play it next.
    function bracket() {
        if (!hasBracket()) return '';
        const open = openRounds(), done = playedRounds(), begun = startedRounds(), all = [...done, ...open].sort((a, b) => a - b);
        const one = n => {
            const here = n === currentRound, was = done.has(n), some = begun.includes(n);
            return `<button type="button" class="key r${here ? ' on' : was ? ' past' : ''}" data-pick="${n}"${here ? ' aria-current="true"' : ''} aria-label="Round ${n}${here ? ', on this page' : was ? ', played. See the scores' : some ? ', scores started' : ', not played yet'}">${was ? icon('check', 15, 3) : ''}${n}${some ? '<i></i>' : ''}</button>`;
        };
        return `<section class="pick-round" aria-label="Rounds"><h2>Rounds</h2><div class="picks-r">${all.map(one).join('')}</div><p class="hint">${done.size} of ${all.length} played, any order</p></section>`;
    }
    const endButton = cls => (matchHistoryLog.length ? `<button type="button" class="btn sec sm ${cls}" data-do="end">${icon('trophy', 20)}<span>End tournament</span></button>` : '');

    function render() {
        if (root.hidden) return;
        const t = getSavedTournaments().find(x => x.id === tournamentId);
        if (!tournamentId || !participants.length) { App.go('#/home', true); return; }
        const n = roundActiveMatches.length, id = encodeURIComponent(tournamentId), name = K.title(t || { name: tournamentName, date: tournamentDate, format });
        court = Math.max(0, Math.min(court, n - 1));
        drawn = signature();
        const note = roundNote();
        root.innerHTML = `<div class="live-head only-wide"><div class="hrow wrap" style="gap:4px 20px;align-items:baseline"><h1 class="h1">Round ${currentRound}</h1><p class="lead">${esc(name)}</p></div>
                <div class="hrow g14"><div class="seg"><button type="button" class="on" aria-current="page">Scores</button><a href="#/results/${id}">Standings</a><a href="#/results/${id}/rounds">${hasBracket() ? 'All rounds' : 'Past rounds'}</a></div>${endButton('')}${menu()}</div></div>
            ${note ? `<p class="hint only-wide" style="display:block;margin-top:14px">${esc(note)}</p>` : ''}
            ${bracket()}
            <div class="live${n < 3 ? ' beside' : ''}"><div>
                <div class="ctabs only-phone" role="tablist" aria-label="Courts">${n > 1 ? roundActiveMatches.map((m, i) => tab(m, i)).join('') : ''}</div>
                    <div class="lcs n${n}${n > 3 ? ' many' : ''}${roundActiveMatches.some(extra) ? ' x' : ''}">${roundActiveMatches.map(courtHtml).join('')}</div>
                    <div class="live-go only-phone"><button type="button" class="btn pri lg" data-main></button><p class="hint">Set one side and the other fills in to ${maxPoints}</p></div>
            </div><aside class="live-side">${standings()}
                <div class="only-phone" style="margin-top:20px;gap:12px;flex-wrap:wrap"><a class="btn sec sm grow" href="#/results/${id}">Full standings</a>${menu()}${endButton('wide')}</div>${note ? `<p class="hint only-phone" style="margin-top:18px">${esc(note)}</p>` : ''}</aside>
                <div class="bar"><div class="col g14 grow">${sitting()}</div>
                    <div class="hrow g24 only-wide"><span class="hint" data-hint role="status"></span><button type="button" class="btn pri lg" data-finish></button></div></div></div>`;
        patch();
        // On a phone the rounds are one line that slides: bring this one into view.
        const row = root.querySelector('.picks-r'), on = row && row.querySelector('.on');
        if (on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    }
    const tab = (m, i) => `<button type="button" class="key ct${i === court ? ' on' : ''}" role="tab" aria-selected="${i === court}" data-tab="${i}">${label(m)}${draftOf(m) ? icon('check', 16, 3) : ''}</button>`;
    const signature = () => JSON.stringify([tournamentId, currentRound, roundActiveMatches.map(m => [matchKey(m), m.courtNum]), [...playedRounds()], startedRounds(), sittingOutThisRound.map(p => p && p.name), participants.map(p => [p.roundsPlayed, p.rawPoints])]);

    // Scores changed: update what is on screen, without disturbing the box being typed in.
    function patch() {
        roundActiveMatches.forEach((m, i) => {
            const d = draftOf(m), box = root.querySelector(`.lc[data-court="${i}"]`);
            if (!box) return;
            [1, 2].forEach(n => { const el = document.getElementById(`score-${i}-t${n}`), v = d ? String(d[n - 1]) : ''; if (el !== document.activeElement && el.value !== v) el.value = v; });
            const c = box.querySelector('.chip2');
            if (c.classList.contains('todo') === !!d) c.outerHTML = chip(m);
        });
        const left = missing(), fin = root.querySelector('[data-finish]'), h = root.querySelector('[data-hint]'), main = root.querySelector('[data-main]');
        fin.textContent = finishText(); fin.disabled = !roundActiveMatches.length || left.length > 0;
        h.textContent = roundActiveMatches.length ? hint() : '';
        if (main) {
            const next = left.find(i => i !== court);
            main.textContent = next !== undefined ? `Go to ${label(roundActiveMatches[next]).toLowerCase()}` : finishText();
            main.disabled = next === undefined && left.length > 0;
            main.dataset.main = next !== undefined ? next : '';
            root.querySelectorAll('[data-tab]').forEach((b, i) => { b.outerHTML = tab(roundActiveMatches[i], i); });
            root.querySelectorAll('.lc').forEach((b, i) => b.classList.toggle('now', i === court));
        }
    }
    const show = i => { court = i; patch(); };

    async function finish() {
        const round = currentRound, id = tournamentId;
        if (!submitRound()) return;
        closePad();
        court = 0;
        if (isTournamentFinished) return App.finished(id);
        render();
        scrollTo({ top: 0, behavior: 'smooth' });
        K.toast(`Round ${round} is saved. Round ${currentRound} is ready.`);
    }
    // A round from the list: play it, or look at it when it was played already.
    function pick(n) {
        if (n === currentRound) return;
        if (playedRounds().has(n)) return App.go(`#/results/${encodeURIComponent(tournamentId)}/round-${n}`);
        closePad();
        court = 0;
        if (!chooseRound(n)) return;
        const b = root.querySelector('.key.r.on');
        if (b) b.focus({ preventScroll: true });
    }

    /* ---------- the menu ---------- */
    async function act(what) {
        const id = tournamentId, name = tournamentName;
        if (what === 'share') return App.share(id);
        if (what === 'exit') { exitTournament(); App.go('#/home'); return K.toast('Saved. Open it again from Home or Tournaments.'); }
        if (what === 'end') {
            const lead = K.leaders({ participants, format }).map(K.pair), typed = [...startedRounds(), ...(Object.keys(draft).length ? [currentRound] : [])].sort((a, b) => a - b), left = openRounds().length;
            if (!await K.ask({ title: 'End the tournament now?', text: `${K.list(lead)} ${lead.length > 1 ? 'share first place' : 'wins'} with the standings as they are.${left ? ` ${left === 1 ? 'One round is' : `${left} rounds are`} not played.` : ''}${typed.length ? `\n\nThe scores typed for ${typed.length > 1 ? 'rounds' : 'round'} ${K.list(typed)} are not counted. Finish ${typed.length > 1 ? 'those rounds' : 'the round'} first if they should be.` : ''}`, yes: 'End tournament' })) return;
            if (id === tournamentId && manualFinishTournament()) App.finished(id);
        }
        if (what === 'delete') App.remove(id, name);
    }
    root.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b || b.disabled) return;
        const d = b.dataset;
        if ('menu' in d) { const p = b.nextElementSibling, open = p.hidden; p.hidden = !open; b.setAttribute('aria-expanded', open); if (open) { p.querySelector('[data-do=delete]').hidden = !may(); p.querySelector('button').focus(); const r = p.getBoundingClientRect(); if (r.bottom > innerHeight - 90) p.scrollIntoView({ block: 'center' }); } return; }
        if (d.do) { closeMenus(); return act(d.do); }
        if (d.tab) return show(+d.tab);
        if ('finish' in d) return finish();
        if ('main' in d) return d.main !== '' ? show(+d.main) : finish();
        if (d.pick) return pick(+d.pick);
        if (d.step && e.detail === 0) stepBy(b);   // from the keyboard; presses are handled below
    });
    const closeMenus = () => root.querySelectorAll('.pop').forEach(p => { p.hidden = true; p.previousElementSibling.setAttribute('aria-expanded', 'false'); });
    document.addEventListener('click', e => { if (!e.target.closest('.menu')) closeMenus(); });
    root.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus(); });

    /* ---------- score keys: press, or hold to run ---------- */
    function stepBy(b) {
        const i = +b.dataset.i, n = +b.dataset.n, d = draftOf(roundActiveMatches[i]);
        const v = d ? d[n - 1] + +b.dataset.step : maxPoints / 2;   // the first press starts from level
        if (document.activeElement && document.activeElement.classList.contains('sc')) document.activeElement.blur();
        setScore(i, n, v);
    }
    let hold = null;
    const stop = () => { clearTimeout(hold); clearInterval(hold); hold = null; };
    root.addEventListener('pointerdown', e => {
        const b = e.target.closest('[data-step]');
        if (!b || e.button) return;
        stop();
        hold = setTimeout(() => { hold = setInterval(() => { b.held = true; stepBy(b); }, 90); }, 420);
    });
    root.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (!b || e.detail === 0) return; stop(); if (b.held) b.held = false; else stepBy(b); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(x => root.addEventListener(x, stop, true));

    /* ---------- typing a score: whole numbers only ---------- */
    let rejected = null, rejectTimer = null;   // after "7." the rest of that number is ignored, so 7.6 never becomes 76
    root.addEventListener('beforeinput', e => {
        const el = e.target;
        if (!el.classList.contains('sc') || !e.data) return;
        if (el !== rejected && !/[^0-9]/.test(e.data)) return;
        e.preventDefault();
        if (el !== rejected) { el.value = ''; setScore(+el.dataset.i, +el.dataset.n, null); K.toast('Whole numbers only. Type the score again.'); }
        rejected = el;
        clearTimeout(rejectTimer);
        rejectTimer = setTimeout(() => { rejected = null; }, 1200);
    });
    root.addEventListener('input', e => {
        const el = e.target;
        if (!el.classList.contains('sc')) return;
        const v = el.value.trim();
        if (v === '') return setScore(+el.dataset.i, +el.dataset.n, null);
        const num = parseInt(v, 10);
        if (num > maxPoints) { el.value = maxPoints; K.toast(`A match is played to ${maxPoints}, so ${num} was changed to ${maxPoints}.`); }
        setScore(+el.dataset.i, +el.dataset.n, Math.min(num, maxPoints));
    });
    root.addEventListener('focusin', e => { if (e.target.classList.contains('sc')) e.target.select(); });
    root.addEventListener('focusout', e => { if (e.target.classList.contains('sc')) { rejected = null; setTimeout(() => { if (!root.hidden && roundActiveMatches.length) patch(); }); } });
    root.addEventListener('keydown', e => {
        if (!e.target.classList.contains('sc')) return;
        const i = +e.target.dataset.i, n = +e.target.dataset.n, d = draftOf(roundActiveMatches[i]);
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setScore(i, n, d ? d[n - 1] + (e.key === 'ArrowUp' ? 1 : -1) : maxPoints / 2); e.target.value = draftOf(roundActiveMatches[i])[n - 1]; }
        if (e.key === 'Enter') { const next = missing().find(x => x !== i); if (next !== undefined) { if (phone.matches) show(next); const el = document.getElementById(`score-${next}-t2`); el.focus(); } else { e.target.blur(); const f = root.querySelector('[data-finish]'); if (!f.disabled) f.focus(); } }
    });

    /* ---------- touch screens: tap the number and pick one ---------- */
    const touch = matchMedia('(pointer: coarse)');
    let pad = null;
    function closePad() { if (pad) { pad.remove(); pad = null; document.body.classList.remove('pad-open'); } }
    function openPad(input) {
        closePad();
        const i = +input.dataset.i, n = +input.dataset.n, m = roundActiveMatches[i];
        pad = document.createElement('div');
        pad.className = 'score-pad';
        pad.innerHTML = `<div class="score-pad-head"><span>${esc(side(m, n))}</span><span><button type="button" data-kb>Keyboard</button><button type="button" data-done>Done</button></span></div>
            <div class="score-grid">${Array.from({ length: maxPoints + 1 }, (_, v) => `<button type="button" data-v="${v}" aria-pressed="${input.value === String(v)}">${v}</button>`).join('')}</div>`;
        pad.addEventListener('pointerdown', e => e.preventDefault());   // keep the score box focused
        pad.addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.v !== undefined) { input.blur(); setScore(i, n, +b.dataset.v); closePad(); }
            else if ('kb' in b.dataset) { closePad(); input.dataset.keyboard = '1'; input.inputMode = 'numeric'; input.blur(); input.focus(); }
            else { input.blur(); closePad(); }
        });
        document.body.appendChild(pad);
        document.body.classList.add('pad-open');
        input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    document.addEventListener('pointerdown', e => {
        const el = e.target, box = el.classList && el.classList.contains('sc');
        if (pad && !pad.contains(el) && !box) closePad();
        if (touch.matches && box && !el.dataset.keyboard) el.inputMode = 'none';
    }, true);
    root.addEventListener('click', e => { if (touch.matches && e.target.classList.contains('sc') && !e.target.dataset.keyboard) openPad(e.target); });

    window.addEventListener('padel:engine', e => {
        if (root.hidden) return;
        if (e.detail === 'score' || (tournamentId && drawn === signature())) return patch();
        if (e.detail === 'finished') return;       // the results page takes over
        if (e.detail === 'closed') return App.go('#/home', true);
        if (isTournamentFinished) return App.go(`#/results/${encodeURIComponent(tournamentId)}`, true);
        render();
    });

    return { render, closePad, title: () => `Round ${currentRound}` };
})();
