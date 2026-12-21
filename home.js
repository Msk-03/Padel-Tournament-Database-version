/* Home page and Rankings page (the photo-led look). Read-only views: they show what the engine and
   Player stats already hold, and send the user to the existing screens to do anything. */
window.Home = (() => {
    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const live = () => typeof participants !== 'undefined' && participants.length > 0 && !isTournamentFinished;
    const pct = n => Math.round(n) + '%';

    // The matches on court right now, read from the live screen so typed scores show too.
    function courts() {
        return [...document.querySelectorAll('#courts-container .court-block')].map(el => {
            const inputs = [...el.querySelectorAll('.score-input')];
            const team = side => {
                const box = el.querySelector(side);
                if (!box) return '';
                const spans = [...box.querySelectorAll('span')].map(s => s.textContent.trim()).filter(Boolean);
                return spans.length ? spans.join(' & ') : box.textContent.trim();
            };
            return inputs.length < 2 ? null : {
                label: `${el.querySelector('.court-id small').textContent} ${Number(el.querySelector('.court-id b').textContent)}`,
                t1: team('.team-left'), t2: team('.team-right'), s1: inputs[0].value, s2: inputs[1].value
            };
        }).filter(Boolean);
    }

    function teamLine(name, score, other) {
        const lead = score !== '' && other !== '' && Number(score) > Number(other);
        return `<div class="hc-team ${lead ? 'lead' : ''}"><span>${esc(name)}</span><b>${score === '' ? '–' : esc(score)}</b></div>`;
    }

    const card = (label, title, sub, go) =>
        `<button class="home-card" data-go="${go}"><small>${label}</small><strong>${esc(title)}</strong><span>${esc(sub)}</span></button>`;

    function render() {
        if ($('home-screen').classList.contains('hidden')) return;
        const on = live(), list = on ? courts() : [];
        const top = Players.ranking().list[0];
        const flow = on && document.getElementById('round-active-container').classList.contains('flow-on');
        const unit = on && isTeamFormat() ? 'teams' : 'players';
        const lastDone = getSavedTournaments().filter(t => t.isFinished)
            .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
        const where = on ? `${flow ? 'Court by court' : 'Round ' + currentRound} · ${totalCourts} ${totalCourts === 1 ? 'court' : 'courts'}` : '';

        $('home-screen').classList.toggle('is-live', on);
        $('homeLiveName').textContent = on ? tournamentName : '';
        $('homeLiveMeta').textContent = where;
        $('homeResume').hidden = !on;

        $('homeCourts').innerHTML = list.map(c => `<button class="home-court" data-go="live"><small>${esc(c.label)}</small>
            ${teamLine(c.t1, c.s1, c.s2)}${teamLine(c.t2, c.s2, c.s1)}</button>`).join('')
            + (on ? '<button class="btn btn-primary home-enter" data-go="live">Enter scores <svg><use href="#i-arrow"/></svg></button>' : '');

        const first = list[0];
        $('homeCards').innerHTML = [
            first ? card('LIVE NOW', first.label.charAt(0) + first.label.slice(1).toLowerCase(), `${first.t1}  ${first.s1 === '' ? 'vs' : first.s1 + ' – ' + first.s2}  ${first.t2}`, 'live')
                : card('LIVE NOW', on ? 'In progress' : 'No match on', on ? where : 'Start a tournament to see it here', on ? 'live' : 'setup'),
            top ? card('TOP PLAYER', top.name, `${pct(top.winPct)} win rate`, 'ranks')
                : card('TOP PLAYER', '–', 'Finish a tournament to start the ranking', 'ranks'),
            on ? card(flow ? 'PROGRESS' : 'NEXT ROUND', flow ? 'Court by court' : `Round ${currentRound + 1}`,
                    `${totalCourts} ${totalCourts === 1 ? 'court' : 'courts'}, ${participants.length} ${unit}`, 'live')
                : card('LAST CHAMPION', lastDone ? lastDone.winner || '–' : '–', lastDone ? lastDone.name : 'No finished tournament yet', 'vault')
        ].join('');
    }

    function renderRanks() {
        if ($('ranks-screen').classList.contains('hidden')) return;
        const { list, all, min } = Players.ranking();
        $('ranksSub').textContent = all ? `Win rate, all players (nobody has ${min}+ matches yet)` : `Win rate, ${min}+ matches`;
        if (!list.length) { $('ranksBody').innerHTML = '<p class="empty-state">No completed tournaments yet. The ranking starts when you finish one.</p>'; return; }
        const [lead, ...rest] = list;
        const gap = rest.length ? Math.round(lead.winPct) - Math.round(rest[0].winPct) : 0;
        const note = !rest.length ? `${lead.played} matches played`
            : gap > 0 ? `Leading by ${gap} ${gap === 1 ? 'point' : 'points'} of win rate` : 'Level on win rate, ahead on titles or difference';
        $('ranksBody').innerHTML = `<button class="rank-hero" data-player="${esc(lead.key)}">
                <em>NUMBER 1</em><span class="rank-hero-name"><strong>${esc(lead.name)}</strong><small>${note}</small></span><b>${pct(lead.winPct)}</b></button>
            <ol class="rank-list" start="2">${rest.map((r, i) => `<li><button class="rank-row" data-player="${esc(r.key)}">
                <span class="rank-n">${i + 2}</span>${Players.avatar(r, i < 2 ? 'rank-av strong' : 'rank-av')}
                <span class="rank-mid"><strong>${esc(r.name)}</strong><i><u style="width:${Math.round(r.winPct)}%"></u></i></span>
                <b>${pct(r.winPct)}</b></button></li>`).join('')}</ol>`;
    }

    return { render: () => { render(); renderRanks(); } };
})();
