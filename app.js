/* Padel Tournament Center – engine (logic unchanged; colours come from the theme variables in style.css).
   Saving and loading lives in cloud.js (this device + online database). */

    // POINTS: exact values are stored and used for every calculation and for ranking
    // (e.g. 14.8, then + 0.5 = 15.3). Only the screen shows whole numbers, rounded to the
    // nearest (14.8 → 15, 15.3 → 15). exactPts keeps 4 decimal places so floating-point noise
    // like 22.999999999999996 never builds up.
    const exactPts = n => Math.round((Number(n) || 0) * 10000) / 10000;
    // Whole number for display, rounded to nearest (halves round away from zero: 6.5 → 7, -6.5 → -7).
    const showPts = n => { const v = exactPts(n); return Math.sign(v) * Math.round(Math.abs(v) + 1e-9) || 0; };
    const fmtPts = n => String(showPts(n));
    // Table cell: whole number, with the exact value on hover.
    const ptsCell = n => `<span title="Exact: ${exactPts(n)}">${fmtPts(n)}</span>`;
    // Difference shown as (shown won − shown lost) so the columns always add up on screen.
    const shownDiff = (won, lost) => showPts(won) - showPts(lost);

    let participants = [];
    let currentRound = 1;
    let maxPoints = 16;
    let totalCourts = 2;
    let format = 'super-mexicano';
    let tournamentName = "";
    let tournamentDate = "";
    let tournamentId = "";
    let isTournamentFinished = false;

    let beatTheBoxPositions = {};
    let roundActiveMatches = [];
    let matchHistoryLog = [];
    let sittingOutThisRound = [];

    let partnerCountMatrix = {};
    let lastPartnerRound = {};
    let teamOpponentCount = {};
    let lastTeamOpponentRound = {};
    let fullPrecomputedSchedule = [];
    let hybridState = null;   // Hybrid mode only: phase, last court groups, challenge progress, last partners

    let currentlyViewingArchiveId = null;

    // Start with clean blank participant rosters
    const defaultIndividualArray = [];
    const defaultTeamArray = [];

    function getOrdinalSuffix(day) {
        if (day > 3 && day < 21) return 'th';
        switch (day % 10) {
            case 1:  return "st";
            case 2:  return "nd";
            case 3:  return "rd";
            default: return "th";
        }
    }

    function formatDisplayDate(dateObj) {
        const day = dateObj.getDate();
        const suffix = getOrdinalSuffix(day);
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const month = months[dateObj.getMonth()];
        const year = dateObj.getFullYear();
        return `${day}${suffix} ${month} ${year}`;
    }

    function formatTitleName(fmtVal) {
        switch(fmtVal) {
            case 'super-mexicano': return 'Super Mexicano';
            case 'mexicano': return 'Mexicano';
            case 'americano': return 'Americano';
            case 'team-mexicano': return 'Team Mexicano';
            case 'team-americano': return 'Team Americano';
            case 'beat-the-box': return 'Beat the Box';
            case 'hybrid': return 'Hybrid';
            default: return 'Padel Tournament';
        }
    }

    function updateDefaultTournamentName() {
        const dateInput = document.getElementById('tournament-date').value;
        const fmt = document.getElementById('tournament-type').value;
        
        let d;
        if (dateInput) {
            const parts = dateInput.split('-');
            d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        } else {
            d = new Date();
        }
        
        const formattedDate = formatDisplayDate(d);
        const formatTitle = formatTitleName(fmt);
        const nameInput = document.getElementById('tournament-name');
        // Only replace the name if it is empty or still the one we generated; a typed name is kept.
        if (!nameInput.value.trim() || nameInput.value === lastAutoTournamentName) {
            lastAutoTournamentName = `${formatTitle} - ${formattedDate}`;
            nameInput.value = lastAutoTournamentName;
        }
    }
    let lastAutoTournamentName = '';
    // Americano formats end by themselves after the full rotation; once reopened they keep going
    // (extra rounds seeded by standings) until you finish them by hand.
    let playingExtraRounds = false;
    // Score editing. Before each round is scored, the engine state is copied (roundSnapshots) so a past
    // round can be corrected: the tournament is replayed from that round with the same pairings.
    // Rounds up to editLockRound can no longer be edited (the tournament was saved and resumed more
    // than 15 minutes later, or finished). savedAt: when "Save & exit" was last pressed.
    let roundSnapshots = [];
    let editLockRound = 0;
    let savedAt = null;
    let editingRound = null;
    const EDIT_WINDOW_MS = 15 * 60 * 1000;

    window.addEventListener('DOMContentLoaded', () => {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        document.getElementById('tournament-date').value = `${yyyy}-${mm}-${dd}`;
        
        updateDefaultTournamentName();
        updateArchiveCountBadge();
        onFormatChange();
    });

    function onDateChange() {
        updateDefaultTournamentName();
    }

    function isTeamFormat(fmt = format) {
        return fmt === 'team-mexicano' || fmt === 'team-americano' || fmt === 'beat-the-box';
    }

    function toggleFormatBubble(e) {
        if (e) e.stopPropagation();
        const bubble = document.getElementById('format-bubble');
        const partBubble = document.getElementById('participant-bubble');
        if (partBubble) partBubble.classList.add('hidden');
        bubble.classList.toggle('hidden');
    }

    function toggleParticipantBubble(e) {
        if (e) e.stopPropagation();
        const bubble = document.getElementById('participant-bubble');
        const fmtBubble = document.getElementById('format-bubble');
        if (fmtBubble) fmtBubble.classList.add('hidden');
        bubble.classList.toggle('hidden');
    }

    document.addEventListener('click', (e) => {
        const fmtBubble = document.getElementById('format-bubble');
        const fmtIcon = document.getElementById('info-icon');
        if (fmtBubble && !fmtBubble.classList.contains('hidden')) {
            if (!fmtBubble.contains(e.target) && e.target !== fmtIcon) {
                fmtBubble.classList.add('hidden');
            }
        }

        const partBubble = document.getElementById('participant-bubble');
        const partIcon = document.getElementById('participant-info-icon');
        if (partBubble && !partBubble.classList.contains('hidden')) {
            if (!partBubble.contains(e.target) && e.target !== partIcon) {
                partBubble.classList.add('hidden');
            }
        }
    });

    // The number of players the user picked. More courts may raise the count for a while; going back
    // to fewer courts restores the choice.
    let chosenCount = null;
    function populateParticipantCountDropdown(desiredCount = null) {
        if (desiredCount !== null) chosenCount = desiredCount;
        const fmt = document.getElementById('tournament-type').value;
        const courtCount = parseInt(document.getElementById('court-count').value) || 2;
        const countSelect = document.getElementById('participant-count');
        const isTeam = isTeamFormat(fmt);

        const minRequired = isTeam ? (courtCount * 2) : (courtCount * 4);
        // Hybrid: 4 or 5 players per court (the 5th rests in turn), so at most 5 per court.
        const maxRange = fmt === 'hybrid' ? courtCount * 4 + 3 : (isTeam ? 16 : 32);

        let currentVal = desiredCount !== null ? desiredCount : (chosenCount ?? NaN);
        if (isNaN(currentVal) || currentVal < minRequired) {
            currentVal = minRequired;
        }
        if (currentVal > maxRange) currentVal = maxRange;

        let optionsHtml = '';
        for (let i = minRequired; i <= maxRange; i++) {
            const unit = isTeam ? (i === 1 ? 'Team' : 'Teams') : (i === 1 ? 'Player' : 'Players');
            const selected = (i === currentVal) ? 'selected' : '';
            optionsHtml += `<option value="${i}" ${selected}>${i} ${unit}</option>`;
        }
        countSelect.innerHTML = optionsHtml;
        return currentVal;
    }

    function getCurrentInputNames() {
        const inputs = document.querySelectorAll('.pill-input');
        const list = [];
        inputs.forEach(inp => {
            const v = inp.value.trim();
            if (v.length > 0) list.push(v);
        });
        return list;
    }

    // Names typed on the setup screen, by box number. Kept when the format, courts or number of
    // players change, so boxes that disappear get their names back if they reappear.
    let typedParticipantNames = [];
    function stashTypedNames() {
        document.querySelectorAll('#participant-grid .pill-input').forEach((inp, i) => { typedParticipantNames[i] = inp.value; });
    }

    function renderParticipantGrid(count, preserveValues = true) {
        const grid = document.getElementById('participant-grid');
        const fmt = document.getElementById('tournament-type').value;
        const isTeam = isTeamFormat(fmt);
        if (preserveValues) stashTypedNames(); else typedParticipantNames = [];
        const esc = v => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

        let html = '';
        for (let i = 1; i <= count; i++) {
            let val = esc(typedParticipantNames[i - 1] || '');
            const placeholder = isTeam ? `Team ${i} (P1 & P2)` : `Player ${i}`;
            html += `
                <div class="participant-pill">
                    <span class="pill-badge">#${i}</span>
                    <input type="text" id="participant-pill-${i}" class="pill-input" value="${val}" placeholder="${placeholder}" onkeydown="handlePillKeydown(event, ${i})" onblur="this.value = titleCaseName(this.value)" autocapitalize="words">
                </div>
            `;
        }
        grid.innerHTML = html;
    }

    function handlePillKeydown(event, index) {
        if (event.key === 'Enter') {
            event.preventDefault();
            const countSelect = document.getElementById('participant-count');
            const total = parseInt(countSelect.value);
            
            if (index < total) {
                const nextInput = document.getElementById(`participant-pill-${index + 1}`);
                if (nextInput) {
                    nextInput.focus();
                    nextInput.select();
                }
            } else {
                const maxAllowed = isTeamFormat() ? 16 : 32;
                if (total < maxAllowed) {
                    const newCount = total + 1;
                    populateParticipantCountDropdown(newCount);
                    renderParticipantGrid(newCount, true);
                    const newlyAddedInput = document.getElementById(`participant-pill-${newCount}`);
                    if (newlyAddedInput) {
                        newlyAddedInput.focus();
                        newlyAddedInput.select();
                    }
                }
            }
        }
    }

    function onParticipantCountChange() {
        const count = parseInt(document.getElementById('participant-count').value);
        chosenCount = count;
        renderParticipantGrid(count, true);
    }

    // New tournament screen: "Equal games" option and what it means for the chosen numbers.
    function updateEqualGamesInfo() {
        const fmt = document.getElementById('tournament-type').value;
        const box = document.getElementById('equal-games-box');
        if (!box) return;
        const show = fmt === 'americano' || fmt === 'team-americano';
        box.hidden = !show;
        if (!show) return;
        const n = parseInt(document.getElementById('participant-count').value) || 0;
        const courts = parseInt(document.getElementById('court-count').value) || 1;
        const isTeam = fmt === 'team-americano', unit = isTeam ? 'team' : 'player';
        const eq = americanoPlan(n, courts, isTeam, true), norm = americanoPlan(n, courts, isTeam, false);
        const on = document.getElementById('equal-games').checked;
        // games per player/team in a normal rotation (some may play one less)
        const perRoundSlots = isTeam ? Math.min(courts, Math.floor(n / 2)) * 2 : Math.min(n - (n % 4), courts * 4);
        const slots = norm.rounds * perRoundSlots, lo = Math.floor(slots / n), hi = Math.ceil(slots / n);
        let text;
        if (on) {
            const rests = eq.rounds - eq.games;
            text = `${eq.rounds} rounds: every ${unit} plays ${eq.games} and rests ${rests}.`;
        } else {
            text = lo === hi ? `${norm.rounds} rounds: every ${unit} plays ${lo}.`
                : `${norm.rounds} rounds: some ${unit}s play ${lo}, others ${hi}. Resting ${unit}s get average points in the tournament table.`;
        }
        document.getElementById('equal-games-info').textContent = text;
    }

    function onFormatChange() {
        const fmt = document.getElementById('tournament-type').value;
        const courtCount = parseInt(document.getElementById('court-count').value) || 2;
        const pLabel = document.getElementById('participant-label');
        const pHint = document.getElementById('participant-bubble-text');
        const fDesc = document.getElementById('format-bubble-text');
        const countLabel = document.getElementById('count-label');

        updateDefaultTournamentName();

        if (fmt === 'team-mexicano' || fmt === 'team-americano') {
            pLabel.innerText = "Enter Teams";
            countLabel.innerText = "Number of Teams";
            pHint.innerText = `Requires at least ${courtCount * 2} teams (2 teams per court) for ${courtCount} court(s). Enter partners in each box (e.g. 'Partner 1 & Partner 2'). Press Enter to advance.`;
            fDesc.innerText = fmt === 'team-mexicano' 
                ? "Fixed Duos: Teams stay together all tournament. Matchups seeded by leaderboard standings."
                : "Fixed Duos: Teams stay together all tournament. Full schedule generated with zero repeat matches until everyone plays each other.";
        } else if (fmt === 'beat-the-box') {
            pLabel.innerText = "Enter Teams";
            countLabel.innerText = "Number of Teams";
            pHint.innerText = `Beat the Box (King of Court): Box 1 is Top Court. Winners move UP a box, Losers move DOWN. Min ${courtCount * 2} teams for ${courtCount} court(s). Press Enter to advance.`;
            fDesc.innerText = "King of the Court ladder: Court 1 is Box 1 (Top). Winners move UP, Losers move DOWN. Finish whenever your group decides!";
        } else {
            pLabel.innerText = "Enter Player Names";
            countLabel.innerText = "Number of Players";
            pHint.innerText = `Requires at least ${courtCount * 4} individual players (${courtCount} courts × 4 players). Press Enter to advance.`;
            if (fmt === 'hybrid') {
                pHint.innerText = `Hybrid: ${courtCount * 4}–${courtCount * 4 + 3} players for ${courtCount} court(s). Extra players rest in turn (nobody rests again until everyone has rested). Press Enter to advance.`;
            }
            fDesc.innerText = fmt === 'hybrid'
                ? "Hybrid: 2 Americano rounds to build the leaderboard, then Mexicano seeding with no multipliers. You never partner the same player twice in a row. If the same players stay together in a leaderboard group for 2 rounds, everyone plays a challenge round (strongest with weakest: 1&8 vs 2&7, 3&6 vs 4&5)."
                : fmt === 'super-mexicano'
                ? "Individual Super Mexicano: Rotating partners. Rounds 1-2 flat 1.0x; from round 3 higher courts score more (2 courts: 1.1/1.0, 3 courts: 1.2/1.1/1.0, 4 courts: 1.225/1.15/1.075/1.0 ...). One court = no multipliers."
                : (fmt === 'mexicano' 
                    ? "Individual Mexicano: Rotating partners. Seeded by rank with flat 1.0x scoring." 
                    : "Individual Americano: Rotating partners. Full rotation generated with zero partner repeats until everyone partners with each other.");
        }

        const count = populateParticipantCountDropdown();
        renderParticipantGrid(count, true);
    }

    function onCourtCountChange() {
        const fmt = document.getElementById('tournament-type').value;
        const courtCount = parseInt(document.getElementById('court-count').value) || 2;
        const pHint = document.getElementById('participant-bubble-text');
        
        if (isTeamFormat(fmt)) {
            pHint.innerText = `Requires at least ${courtCount * 2} teams (2 teams per court) for ${courtCount} court(s). Press Enter to advance.`;
        } else if (fmt === 'hybrid') {
            pHint.innerText = `Hybrid: ${courtCount * 4}–${courtCount * 4 + 3} players for ${courtCount} court(s). Extra players rest in turn (nobody rests again until everyone has rested). Press Enter to advance.`;
        } else {
            pHint.innerText = `Requires at least ${courtCount * 4} individual players (${courtCount} courts × 4 players). Press Enter to advance.`;
        }

        const count = populateParticipantCountDropdown();
        renderParticipantGrid(count, true);
    }

    function updateArchiveCountBadge() {
        const list = getSavedTournaments();
        const badge = document.getElementById('archive-count-badge');
        if (badge) badge.innerText = list.length;
    }

    function getWinnerObject() {
        if (!participants || participants.length === 0) return null;
        return rankStandings(participants, format)[0];
    }

    function buildRecord() {
        const winner = getWinnerObject();
        return {
            id: tournamentId,
            name: tournamentName,
            date: tournamentDate,
            format: format,
            maxPoints: maxPoints,
            totalCourts: totalCourts,
            currentRound: currentRound,
            totalRoundsPlayed: currentRound > 1 ? currentRound - 1 : 0,
            winner: winner ? winner.name : "-",
            isFinished: isTournamentFinished,
            participants: participants,
            beatTheBoxPositions: beatTheBoxPositions,
            roundActiveMatches: roundActiveMatches,
            sittingOutThisRound: sittingOutThisRound,
            matchHistory: matchHistoryLog,
            fullPrecomputedSchedule: fullPrecomputedSchedule,
            partnerCountMatrix: partnerCountMatrix,
            lastPartnerRound: lastPartnerRound,
            teamOpponentCount: teamOpponentCount,
            lastTeamOpponentRound: lastTeamOpponentRound,
            hybridState: hybridState,
            playingExtraRounds: playingExtraRounds,
            equalGames: equalGames,
            flowMode: flowMode,
            flowQueue: flowQueue,
            lateIds: lateIds,
            flowSeq: flowSeq,
            flowTargets: flowTargets,
            roundSnapshots: roundSnapshots,
            editLockRound: editLockRound,
            savedAt: savedAt,
            updatedAt: new Date().toISOString()
        };
    }

    // Actions taken since the last autosave. They are stored with the tournament until uploaded, so
    // they can be replayed if another device saved first.
    let opBuffer = [];
    const logOp = op => opBuffer.push({ ...op, uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7) });

    function autoSaveCurrentTournament() {
        if (!tournamentId || merging) return;
        const list = getSavedTournaments();
        const record = buildRecord();
        const existingIdx = list.findIndex(t => t.id === tournamentId);
        const prev = existingIdx >= 0 ? list[existingIdx] : null;
        if (prev && prev._base) record._base = prev._base;
        const ops = [...(prev && prev._ops || []), ...opBuffer.splice(0)];
        if (ops.length && window.CloudSync && CloudSync.hasKey()) record._ops = ops.slice(-200);
        if (existingIdx >= 0) {
            list[existingIdx] = record;
        } else {
            list.unshift(record);
        }

        saveTournamentsToStorage(list);
        if (window.CloudSync) CloudSync.queueSave();
    }

    function cleanParticipantName(str) {
        return titleCaseName(cleanText(str).replace(/^[#\d]+[\.\)\-\:\s]+\s*/, '').trim());
    }

    // Equal games (Americano formats): enough rounds that everyone plays, and rests, the same number of times.
    let equalGames = false;

    // Rounds for an Americano tournament. Normal: one full rotation (n−1, or n when odd).
    // Equal games: the fewest rounds (at least one rotation) after which everyone has played,
    // and rested, the same number of times.
    function americanoPlan(n, courts, isTeam, equal) {
        const base = n % 2 === 0 ? n - 1 : n;
        if (!equal) return { rounds: base };
        const active = isTeam ? Math.min(courts, Math.floor(n / 2)) * 2 : Math.min(n - (n % 4), courts * 4);
        const rests = n - active;
        if (rests === 0) return { rounds: base, games: base, rests: 0 };
        let r = base;
        while ((r * rests) % n !== 0) r++;
        return { rounds: r, games: r - (r * rests) / n, rests: (r * rests) / n };
    }

    function calculateTotalAmericanoRounds() {
        const count = participants.length;
        if (format === 'team-americano' || format === 'americano') {
            if (fullPrecomputedSchedule.length) return fullPrecomputedSchedule.length;
            return (count % 2 === 0) ? (count - 1) : count;
        }
        return 9999;
    }

    // Equal games: pick who rests this round at random, but only from those who still need rests,
    // and always including anyone who must rest in every remaining round, so that by the last round
    // everyone has rested exactly `target` times. Varying the choice lets the pairings mix more.
    function pickEqualRests(pool, k, rests, target, roundsLeftIncl) {
        const need = x => target - rests[x.id];
        const must = pool.filter(x => need(x) >= roundsLeftIncl);
        const open = pool.filter(x => need(x) > 0 && need(x) < roundsLeftIncl).sort(() => Math.random() - 0.5)
            .sort((a, b) => need(b) - need(a) + (Math.random() - 0.5) * 1.5);
        // Players ticked as late rest first (while they're not here), as long as they still have rests to take.
        const late = open.filter(x => scheduleRestFirst.has(x.id));
        return [...must, ...late, ...open.filter(x => !scheduleRestFirst.has(x.id))].slice(0, k);
    }
    // Ids of players/teams ticked as late on the setup screen: the schedule rests them in the first rounds.
    let scheduleRestFirst = new Set();

    /* Team Americano when there are more teams than courts can take: whoever has rested least rests
       next (so rests stay level), and the teams on court are paired to avoid repeat matchups. */
    function buildBalancedTeamSchedule(totalRounds) {
        const teams = [...participants];
        const active = Math.min(totalCourts, Math.floor(teams.length / 2)) * 2;
        const rests = Object.fromEntries(teams.map(t => [t.id, 0]));
        const lastRest = Object.fromEntries(teams.map(t => [t.id, -9]));
        const met = {};
        const key = (a, b) => [a.id, b.id].sort().join('|');
        fullPrecomputedSchedule = [];
        for (let r = 1; r <= totalRounds; r++) {
            let best = null, byes = null, bestCost = Infinity;
            for (let trial = 0; trial < 600 && bestCost > 0; trial++) {
                // who rests: fewest rests so far (ties broken at random, so different trials try different teams)
                let sitting;
                if (equalGames) {
                    sitting = pickEqualRests(teams, teams.length - active, rests, totalRounds * (teams.length - active) / teams.length, totalRounds - r + 1);
                } else {
                    const order = [...teams].sort(() => Math.random() - 0.5).sort((a, b) =>
                        (rests[a.id] - rests[b.id]) || (scheduleRestFirst.has(b.id) - scheduleRestFirst.has(a.id)) || ((lastRest[a.id] === r - 1) - (lastRest[b.id] === r - 1)));
                    sitting = order.slice(0, teams.length - active);
                }
                const out = new Set(sitting.map(t => t.id));
                const sh = teams.filter(t => !out.has(t.id)).sort(() => Math.random() - 0.5);
                const pairs = [];
                let cost = 0;
                for (let i = 0; i < sh.length; i += 2) { pairs.push([sh[i], sh[i + 1]]); cost += (met[key(sh[i], sh[i + 1])] || 0) ** 2; }
                if (cost < bestCost) { bestCost = cost; best = pairs; byes = sitting; }
            }
            best.forEach(([a, b]) => { met[key(a, b)] = (met[key(a, b)] || 0) + 1; });
            byes.forEach(t => { rests[t.id]++; lastRest[t.id] = r; });
            fullPrecomputedSchedule.push({
                round: r,
                matches: best.map((m, c) => ({ courtNum: c + 1, team1Id: m[0].id, team2Id: m[1].id, p1: m[0].name, p2: '', p3: m[1].name, p4: '' })),
                byes
            });
        }
    }

    /* 1. Team Americano: Deterministic Round-Robin Circle Method (ZERO repeat matchups) */
    function buildTeamAmericanoSchedule() {
        const teams = [...participants].sort((a, b) => scheduleRestFirst.has(b.id) - scheduleRestFirst.has(a.id));
        let n = teams.length;
        let tList = [...teams];
        if (n % 2 !== 0) {
            tList.push(null); // Dummy element for fair single byes
            n++;
        }

        const totalRounds = n - 1;
        let curr = [...tList];
        fullPrecomputedSchedule = [];

        for (let r = 0; r < totalRounds; r++) {
            let roundPairs = [];
            let roundByes = [];

            for (let i = 0; i < n / 2; i++) {
                let t1 = curr[i];
                let t2 = curr[n - 1 - i];
                if (!t1) { if (t2) roundByes.push(t2); }
                else if (!t2) { if (t1) roundByes.push(t1); }
                else { roundPairs.push([t1, t2]); }
            }

            let matches = [];
            for (let c = 0; c < totalCourts && c < roundPairs.length; c++) {
                matches.push({
                    courtNum: c + 1,
                    team1Id: roundPairs[c][0].id,
                    team2Id: roundPairs[c][1].id,
                    p1: roundPairs[c][0].name,
                    p2: "",
                    p3: roundPairs[c][1].name,
                    p4: ""
                });
            }

            let extraByes = [];
            for (let c = totalCourts; c < roundPairs.length; c++) {
                extraByes.push(roundPairs[c][0]);
                extraByes.push(roundPairs[c][1]);
            }

            fullPrecomputedSchedule.push({
                round: r + 1,
                matches: matches,
                byes: [...roundByes, ...extraByes]
            });

            // Circle rotation: keep index 0 fixed, rotate others
            curr = [curr[0], curr[curr.length - 1], ...curr.slice(1, curr.length - 1)];
        }
    }

    /* 2. Standard Americano: no player partners anyone twice. Each build is randomised, so build
       again (up to ~1.5 s) until a schedule with no repeated partner is found; keep the best one. */
    function scheduleRepeatCount() {
        const seen = {};
        let reps = 0;
        fullPrecomputedSchedule.forEach(r => r.matches.forEach(m => {
            [[0, 1], [2, 3]].forEach(([a, b]) => {
                const k = [m.ids[a], m.ids[b]].sort().join('-');
                if (seen[k]) reps++;
                seen[k] = 1;
            });
        }));
        return reps;
    }
    function buildStandardAmericanoSchedule() {
        let best = null, bestReps = Infinity;
        const t0 = Date.now();
        for (let attempt = 0; attempt < 2000 && bestReps > 0 && (attempt < 3 || Date.now() - t0 < 1500); attempt++) {
            buildStandardAmericanoScheduleOnce();
            const reps = scheduleRepeatCount();
            if (reps < bestReps) { bestReps = reps; best = fullPrecomputedSchedule; }
        }
        fullPrecomputedSchedule = best;
    }
    function buildStandardAmericanoScheduleOnce() {
        const N = participants.length;
        const activePerRound = Math.min(N - (N % 4), totalCourts * 4);
        const totalRounds = americanoPlan(N, totalCourts, false, equalGames).rounds;
        const pCounts = {};
        const byeCounts = {};
        const lastBye = {};

        participants.forEach(p => {
            byeCounts[p.id] = 0;
            lastBye[p.id] = -99;
        });

        fullPrecomputedSchedule = [];

        for (let r = 1; r <= totalRounds; r++) {
            const numByes = N - activePerRound;
            let sitting = [];
            if (numByes > 0) {
                let candidates = [...participants].sort((a, b) => {
                    // Equal games: whoever has rested least rests first, so rests stay level.
                    if (equalGames && byeCounts[a.id] !== byeCounts[b.id]) return byeCounts[a.id] - byeCounts[b.id];
                    // late players rest first, while they're not here
                    const lateFirst = byeCounts[a.id] === byeCounts[b.id] ? scheduleRestFirst.has(b.id) - scheduleRestFirst.has(a.id) : 0;
                    if (lateFirst) return lateFirst;
                    const aConsecutive = (lastBye[a.id] === r - 1) ? 1000 : 0;
                    const bConsecutive = (lastBye[b.id] === r - 1) ? 1000 : 0;
                    if (aConsecutive !== bConsecutive) return aConsecutive - bConsecutive;
                    return byeCounts[a.id] - byeCounts[b.id];
                });
                sitting = candidates.slice(0, numByes);
            }
            let bestMatches = null, bestSitting = sitting;
            let bestCost = Infinity;
            const equalTarget = totalRounds * numByes / N;
            // When one normal rotation is already equal, the normal rest order is used (it mixes partners best).
            const spread = equalGames && numByes > 0 && totalRounds !== (N % 2 === 0 ? N - 1 : N);

            for (let trial = 0; trial < (spread ? 600 : 300); trial++) {
                // Equal games: each trial may rest a different (still fair) set of players.
                const trialSitting = spread ? pickEqualRests(participants, numByes, byeCounts, equalTarget, totalRounds - r + 1) : sitting;
                const sittingIds = new Set(trialSitting.map(s => s.id));
                const active = participants.filter(p => !sittingIds.has(p.id));
                let shuffled = [...active].sort(() => Math.random() - 0.5);
                // Half the trials: build partner pairs greedily (each player takes the partner they have
                // played with least), which finds repeat-free rounds far more often.
                if (trial % 2 === 1) {
                    const pool = [...shuffled], ordered = [];
                    while (pool.length > 1) {
                        const a = pool.shift();
                        let bi = 0, bc = Infinity;
                        pool.forEach((x, i) => { const cnt = (pCounts[[a.id, x.id].sort().join('-')] || 0) + Math.random() * 0.1; if (cnt < bc) { bc = cnt; bi = i; } });
                        ordered.push(a, pool.splice(bi, 1)[0]);
                    }
                    shuffled = ordered.concat(pool);
                }
                let trialMatches = [];
                let cost = 0;

                for (let c = 0; c < activePerRound / 4; c++) {
                    let c4 = shuffled.slice(c * 4, (c + 1) * 4);
                    let opts = [
                        [c4[0], c4[1], c4[2], c4[3]],
                        [c4[0], c4[2], c4[1], c4[3]],
                        [c4[0], c4[3], c4[1], c4[2]]
                    ];

                    let bestOpt = null;
                    let bestOptCost = Infinity;

                    for (let opt of opts) {
                        let k1 = [opt[0].id, opt[1].id].sort().join('-');
                        let k2 = [opt[2].id, opt[3].id].sort().join('-');
                        let optCost = ((pCounts[k1] || 0) ** 2) * 8000 + ((pCounts[k2] || 0) ** 2) * 8000;
                        if (optCost < bestOptCost) {
                            bestOptCost = optCost;
                            bestOpt = opt;
                        }
                    }

                    trialMatches.push({
                        courtNum: c + 1,
                        p1: bestOpt[0].name,
                        p2: bestOpt[1].name,
                        p3: bestOpt[2].name,
                        p4: bestOpt[3].name,
                        ids: [bestOpt[0].id, bestOpt[1].id, bestOpt[2].id, bestOpt[3].id]
                    });
                    cost += bestOptCost;
                }

                if (cost < bestCost) {
                    bestCost = cost;
                    bestMatches = trialMatches;
                    bestSitting = trialSitting;
                    if (cost === 0) break;
                }
            }
            sitting = bestSitting;

            bestMatches.forEach(m => {
                let k1 = [m.ids[0], m.ids[1]].sort().join('-');
                let k2 = [m.ids[2], m.ids[3]].sort().join('-');
                pCounts[k1] = (pCounts[k1] || 0) + 1;
                pCounts[k2] = (pCounts[k2] || 0) + 1;
            });

            sitting.forEach(s => {
                byeCounts[s.id] = (byeCounts[s.id] || 0) + 1;
                lastBye[s.id] = r;
            });

            fullPrecomputedSchedule.push({
                round: r,
                matches: bestMatches,
                byes: sitting
            });
        }
    }


    /* ===================== Court by court (Americano formats) =====================
       The whole bracket is prepared at the start (no teammate twice; equal matches when "Equal games"
       is on) and followed match by match:
       - A free court takes the earliest bracket match whose players are all here and free.
       - If none fits (e.g. a late player, or players still on another court), a new match is made from
         the players who are free (resting): fresh teammates only, preferring those who have waited
         longest and avoiding players who just played together. The rest of the bracket is then
         rebuilt around it so every player still plays exactly their number of matches and no
         teammate repeats. If that isn't possible, the court waits.
       - Matches of late players are pushed back until they arrive; when every match left needs a
         late player, all courts pause.
       - Each busy court shows "Next on this court"; that match is reserved for it and is what it gets.
       Matches are numbered in the order they start and shown in Match history in rounds of one match
       per court. When a round is complete, those not in it have a rest counted (no rest points).
       Standings and history are rebuilt from the match list after every change. */
    let flowMode = false;
    let flowQueue = [];     // { id, status 'planned'|'playing'|'done', p1..p4, ids | team1Id/team2Id, pinCourt, court, no, round, slot, score1, score2, seq }
    let lateIds = [];       // participant ids not here yet
    let flowSeq = 0;
    let flowTargets = {};   // matches each participant plays (from the bracket)
    let flowUid = 0;

    const isAmericanoFormat = (fmt = format) => fmt === 'americano' || fmt === 'team-americano';
    const flowMatchIds = m => (m.ids && m.ids.length ? m.ids : [m.team1Id, m.team2Id]).filter(x => x !== undefined && x !== null);
    const nameOfId = id => { const p = participants.find(x => x.id === id); return p ? p.name : '?'; };
    const flowSide = () => (isTeamFormat() ? 2 : 4);
    const fpk = (a, b) => (a < b ? a + '-' + b : b + '-' + a);
    // Pairs that must never repeat: teammates (or, in Team Americano, the same two teams meeting).
    const flowHardPairs = ids => (ids.length === 4 ? [fpk(ids[0], ids[1]), fpk(ids[2], ids[3])] : [fpk(ids[0], ids[1])]);
    const flowOppPairs = ids => (ids.length === 4 ? [[0, 2], [0, 3], [1, 2], [1, 3]].map(([a, b]) => fpk(ids[a], ids[b])) : []);
    const flowPlanned = () => flowQueue.filter(m => m.status === 'planned');

    function flowEntry(ids) {
        const g = ids.map(nameOfId);
        const m = { id: 'f' + (++flowUid), status: 'planned', pinCourt: null, court: null, score1: null, score2: null, seq: null };
        if (ids.length === 4) Object.assign(m, { p1: g[0], p2: g[1], p3: g[2], p4: g[3], ids: [...ids] });
        else Object.assign(m, { p1: g[0], p2: '', p3: g[1], p4: '', team1Id: ids[0], team2Id: ids[1] });
        return m;
    }

    function buildFlowQueue() {
        flowQueue = []; flowUid = 0; flowSeq = 0; flowTargets = {};
        participants.forEach(p => { flowTargets[p.id] = 0; });
        fullPrecomputedSchedule.forEach(rnd => rnd.matches.forEach(m => {
            const ids = m.ids ? [...m.ids] : [m.team1Id, m.team2Id];
            ids.forEach(id => { flowTargets[id]++; });
            flowQueue.push(flowEntry(ids));
        }));
    }

    function busyIds(exceptCourt = null) {
        const busy = new Set();
        flowQueue.forEach(m => { if (m.status === 'playing' && m.court !== exceptCourt) flowMatchIds(m).forEach(id => busy.add(id)); });
        return busy;
    }
    const flowIdleCourts = () => [...Array(totalCourts)].map((_, i) => i + 1).filter(c => !flowQueue.some(m => m.status === 'playing' && m.court === c));
    const flowPinOf = c => flowQueue.find(m => m.status === 'planned' && m.pinCourt === c);
    const flowPinnedIds = (exceptCourt = null) => new Set(flowQueue.filter(m => m.status === 'planned' && m.pinCourt && m.pinCourt !== exceptCourt).flatMap(flowMatchIds));

    // Matches still owed per participant, counting everything that's fixed (played, on court, announced).
    function flowRemaining(extra = []) {
        const rem = { ...flowTargets };
        flowQueue.forEach(m => { if (m.status !== 'planned' || m.pinCourt) flowMatchIds(m).forEach(id => { rem[id]--; }); });
        extra.forEach(ids => ids.forEach(id => { rem[id]--; }));
        return rem;
    }
    function flowUsedPairs(extra = []) {
        const used = new Set(), opp = {};
        const add = ids => { flowHardPairs(ids).forEach(k => used.add(k)); flowOppPairs(ids).forEach(k => { opp[k] = (opp[k] || 0) + 1; }); };
        flowQueue.forEach(m => { if (m.status !== 'planned' || m.pinCourt) add(flowMatchIds(m)); });
        extra.forEach(add);
        return { used, opp };
    }

    // Rebuild everything not yet fixed so each participant plays exactly the matches they still owe,
    // with no teammate twice (Team Americano: no two teams meeting twice). Matches are made one at a
    // time, not in fixed rounds, so any four free players can be used. Those who owe the most go
    // first. Returns id lists, or null if it can't be completed.
    function flowReplan(extra = [], deadline = Infinity) {
        const side = flowSide();
        const rem0 = flowRemaining(extra);
        if (Object.values(rem0).some(v => v < 0)) return null;
        const { used: used0, opp: opp0 } = flowUsedPairs(extra);
        const late = new Set(lateIds);
        const all = Object.keys(rem0).map(Number);
        for (let attempt = 0; attempt < 200 && (attempt < 6 || Date.now() < deadline); attempt++) {
            const rem = { ...rem0 }, used = new Set(used0), opp = { ...opp0 }, out = [];
            let left = all.reduce((n, id) => n + rem[id], 0), ok = true;
            const rank = id => rem[id] * 10 - (late.has(id) ? 1 : 0) + Math.random() * (attempt % 3 ? 12 : 2);
            while (left > 0) {
                const order = all.filter(id => rem[id] > 0).map(id => [rank(id), id]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
                const meet = ids => flowOppPairs(ids).reduce((n, x) => n + (opp[x] || 0), 0);
                let match = null;
                for (let i = 0; i < order.length && !match; i++) {
                    const u = order[i];
                    for (const v of order) {
                        if (v === u || used.has(fpk(u, v))) continue;
                        if (side === 2) { match = [u, v]; break; }
                        // the opposing pair: the two who owe the most and haven't partnered, fewest repeat opponents
                        const rest = order.filter(x => x !== u && x !== v);
                        let best = null, bestCost = Infinity;
                        for (let a = 0; a < rest.length; a++) for (let b = a + 1; b < rest.length; b++) {
                            if (used.has(fpk(rest[a], rest[b]))) continue;
                            const cost = (a + b) * 2 + meet([u, v, rest[a], rest[b]]) * 3;
                            if (cost < bestCost) { bestCost = cost; best = [u, v, rest[a], rest[b]]; }
                        }
                        if (best) { match = best; break; }
                    }
                    break; // the player owing the most must be placeable, or this attempt has failed
                }
                if (!match) { ok = false; break; }
                match.forEach(id => { rem[id]--; });
                left -= side;
                flowHardPairs(match).forEach(x => used.add(x));
                flowOppPairs(match).forEach(x => { opp[x] = (opp[x] || 0) + 1; });
                out.push(match);
            }
            if (ok) return out;
        }
        return null;
    }
    function flowApplyPlan(lists) {
        flowQueue = flowQueue.filter(m => !(m.status === 'planned' && !m.pinCourt));
        lists.forEach(ids => flowQueue.push(flowEntry(ids)));
    }

    // Last match (started) of every participant, and whether a group would bring 3+ players straight
    // back together from the same match ("not continuously with each other").
    function flowLastMatches() {
        const last = {};
        flowQueue.filter(m => m.status !== 'planned').sort((a, b) => (a.no || 0) - (b.no || 0)).forEach(m => flowMatchIds(m).forEach(id => { last[id] = m; }));
        return last;
    }
    function flowFresh(ids, last) {
        if (ids.length !== 4) return true;
        const c = new Map();
        ids.forEach(id => { if (last[id]) c.set(last[id], (c.get(last[id]) || 0) + 1); });
        return ![...c.values()].some(v => v >= 3);
    }

    /* Next match for a court. exceptCourt: that court's match counts as finished. blocked: players
       promised to other courts. Returns { m } (a planned match), { ids, lists } (a new match from the
       free players and the rebuilt schedule), or null. */
    function flowPick(exceptCourt = null, blocked = new Set()) {
        const busy = busyIds(exceptCourt), late = new Set(lateIds);
        const free = id => !busy.has(id) && !late.has(id) && !blocked.has(id);
        const last0 = flowLastMatches();
        const usable = flowPlanned().filter(m => !m.pinCourt && flowMatchIds(m).every(free));
        const planned = usable.find(m => flowFresh(flowMatchIds(m), last0));
        if (planned) return { m: planned };
        // A new mix if possible; otherwise the same players with new partners rather than an empty court.
        return flowNewMatch(free, last0) || (usable.length ? { m: usable[0] } : null);
    }
    // Every valid match the free players could make, best first.
    function flowOptions(free, last0) {
        const side = flowSide();
        const rem = flowRemaining();
        const { used, opp } = flowUsedPairs();
        const started = flowQueue.filter(m => m.status !== 'planned').sort((a, b) => (a.no || 0) - (b.no || 0));
        const lastNo = {};
        started.forEach(m => flowMatchIds(m).forEach(id => { lastNo[id] = m.no || 0; }));
        const pool = participants.map(p => p.id).filter(id => free(id) && rem[id] > 0);
        if (pool.length < side) return [];
        const maxRem = Math.max(...pool.map(id => rem[id]));
        const splits = side === 4 ? [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]] : [[0, 1]];
        const options = [];
        const combos = (start, acc) => {
            if (acc.length === side) {
                // prefer players who weren't just on court together
                let together = 0;
                for (let i = 0; i < side; i++) for (let j = i + 1; j < side; j++) if (last0[acc[i]] && last0[acc[i]] === last0[acc[j]]) together++;
                const base = together * 500 + acc.reduce((n, id) => n + (maxRem - rem[id]) * 400 + (lastNo[id] || 0) * 3, 0);
                splits.forEach(s => {
                    const ids = s.map(i => acc[i]);
                    if (flowHardPairs(ids).some(x => used.has(x))) return;
                    options.push({ ids, cost: base + flowOppPairs(ids).reduce((n, x) => n + (opp[x] || 0), 0) * 40 + Math.random() });
                });
                return;
            }
            for (let i = start; i < pool.length; i++) { acc.push(pool[i]); combos(i + 1, acc); acc.pop(); }
        };
        combos(0, []);
        return options.sort((a, b) => a.cost - b.cost);
    }
    // A new match from the free players, with the schedule rebuilt. A choice that would leave the
    // schedule impossible to finish is skipped. Kept under half a second for phones.
    function flowNewMatch(free, last0) {
        const deadline = Date.now() + 400;
        for (const o of flowOptions(free, last0).slice(0, 60)) {
            if (Date.now() > deadline) break;
            const lists = flowReplan([o.ids], Math.min(deadline, Date.now() + 60));
            if (lists) return { ids: o.ids, lists };
        }
        return null;
    }
    // Several empty courts at once: choose their matches together, so the first choice doesn't leave
    // the others without one. Returns { picks, lists } for exactly k courts, or null.
    function flowNewSet(k, free, last0) {
        const options = flowOptions(free, last0), deadline = Date.now() + 500;
        let steps = 0, found = null;
        const search = (start, taken, chosen) => {
            if (chosen.length === k) {
                const lists = flowReplan(chosen, Math.min(deadline, Date.now() + 60));
                if (lists) found = { picks: chosen.slice(), lists };
                return;
            }
            for (let i = start; i < options.length && !found && ++steps < 50000 && Date.now() < deadline; i++) {
                const ids = options[i].ids;
                if (ids.some(id => taken.has(id))) continue;
                ids.forEach(id => taken.add(id)); chosen.push(ids);
                search(i + 1, taken, chosen);
                chosen.pop(); ids.forEach(id => taken.delete(id));
            }
        };
        search(0, new Set(), []);
        return found;
    }

    function flowStart(m, court) {
        const no = flowQueue.reduce((n, x) => Math.max(n, x.status !== 'planned' ? x.no || 0 : 0), 0) + 1;
        Object.assign(m, { status: 'playing', court, pinCourt: null, no, round: Math.ceil(no / totalCourts), slot: ((no - 1) % totalCourts) + 1 });
    }
    // Take a pick result and turn it into a queue entry (rebuilding the bracket for a new match).
    function flowTake(pick) {
        if (pick.m) return pick.m;
        flowApplyPlan(pick.lists);
        const m = flowEntry(pick.ids);
        flowQueue.push(m);
        return m;
    }

    // Free courts: bracket matches first (the set that keeps the most courts busy), then new matches.
    function flowFill() {
        let free = flowIdleCourts();
        if (!free.length) return;
        const busy = busyIds(), late = new Set(lateIds), pinned = flowPinnedIds();
        const last = flowLastMatches();
        const okAll = flowPlanned().filter(m => !m.pinCourt && flowMatchIds(m).every(id => !busy.has(id) && !late.has(id) && !pinned.has(id)));
        const ok = okAll.filter(m => flowFresh(flowMatchIds(m), last));
        let best = [], steps = 0;
        const search = (start, usedIds, chosen) => {
            if (chosen.length > best.length) best = chosen.slice();
            if (best.length === free.length || ++steps > 20000) return;
            for (let i = start; i < ok.length; i++) {
                if (chosen.length + (ok.length - i) <= best.length) return;
                const ids = flowMatchIds(ok[i]);
                if (ids.some(id => usedIds.has(id))) continue;
                ids.forEach(id => usedIds.add(id)); chosen.push(ok[i]);
                search(i + 1, usedIds, chosen);
                chosen.pop(); ids.forEach(id => usedIds.delete(id));
                if (best.length === free.length) return;
            }
        };
        search(0, new Set(), []);
        // The planned matches don't cover every empty court: choose new matches for all of them together.
        const open = id => !busy.has(id) && !late.has(id) && !pinned.has(id);
        const rem = flowRemaining();
        const waiting = participants.filter(p => open(p.id) && rem[p.id] > 0).length;
        for (let k = Math.min(free.length, Math.floor(waiting / flowSide())); k > best.length && k > 1; k--) {
            const set = flowNewSet(k, open, last);
            if (!set) continue;
            flowApplyPlan(set.lists);
            set.picks.forEach((ids, i) => { const m = flowEntry(ids); flowQueue.push(m); flowStart(m, free[i]); });
            return;
        }
        best.forEach((m, i) => flowStart(m, free[i]));
        free = free.slice(best.length);
        for (const c of free) {
            const pick = flowPick(null, flowPinnedIds());
            if (!pick) break;
            flowStart(flowTake(pick), c);
        }
        // Nothing on court at all: play the earliest possible bracket match rather than stall.
        if (!flowQueue.some(m => m.status === 'playing')) {
            const m = okAll[0];
            if (m) { flowStart(m, flowIdleCourts()[0]); flowFill(); }
        }
    }

    // "Next on this court": reserve a match for every busy court that doesn't have one yet.
    function flowPins() {
        const late = new Set(lateIds), idle = new Set(flowIdleCourts());
        flowQueue.forEach(m => {
            if (m.status === 'planned' && m.pinCourt && (idle.has(m.pinCourt) || flowMatchIds(m).some(id => late.has(id)))) m.pinCourt = null;
        });
        // While a court is empty, nobody is reserved: whoever frees up next is shared between the courts.
        if (idle.size) { flowQueue.forEach(m => { if (m.status === 'planned') m.pinCourt = null; }); return; }
        for (let c = 1; c <= totalCourts; c++) {
            if (flowPinOf(c)) continue;
            const pick = flowPick(c, flowPinnedIds(c));
            if (!pick) continue;
            // The same players swapping partners is decided when they finish: another court may be free by then.
            const here = new Set(flowMatchIds(flowQueue.find(m => m.status === 'playing' && m.court === c)));
            const ids = pick.m ? flowMatchIds(pick.m) : pick.ids;
            if (ids.some(id => !here.has(id))) flowTake(pick).pinCourt = c;
        }
    }

    // Rebuild standings and the match history from the match list, in the order the matches were played.
    function flowRecompute() {
        participants.forEach(p => {
            Object.assign(p, { points: 0, pointsLost: 0, rawPoints: 0, rawPointsLost: 0, roundsPlayed: 0, wins: 0, ties: 0, losses: 0, byeCount: 0, lastByeRound: -999 });
        });
        partnerCountMatrix = {};
        const isTeam = isTeamFormat();
        const logs = new Map();
        const logFor = r => { if (!logs.has(r)) logs.set(r, { round: r, matches: [], byesApplied: [], flow: true, complete: false }); return logs.get(r); };
        const started = flowQueue.filter(m => m.status !== 'planned');
        const left = new Map(), inRound = new Map();
        started.forEach(m => {
            left.set(m.round, (left.get(m.round) || 0) + 1);
            if (!inRound.has(m.round)) inRound.set(m.round, new Set());
            flowMatchIds(m).forEach(id => inRound.get(m.round).add(id));
        });
        const roundScores = new Map();
        started.filter(m => m.status === 'done').sort((a, b) => a.seq - b.seq).forEach(m => {
            const t1 = m.score1, t2 = m.score2;
            const o1 = t1 > t2 ? 'win' : t1 < t2 ? 'loss' : 'tie', o2 = t1 > t2 ? 'loss' : t1 < t2 ? 'win' : 'tie';
            if (isTeam) {
                updateParticipant(m.p1, t1, t2, o1, t1, t2);
                updateParticipant(m.p3, t2, t1, o2, t2, t1);
            } else {
                const kA = [m.p1, m.p2].sort().join(':::'), kB = [m.p3, m.p4].sort().join(':::');
                partnerCountMatrix[kA] = (partnerCountMatrix[kA] || 0) + 1;
                partnerCountMatrix[kB] = (partnerCountMatrix[kB] || 0) + 1;
                [m.p1, m.p2].forEach(n => updateParticipant(n, t1, t2, o1, t1, t2));
                [m.p3, m.p4].forEach(n => updateParticipant(n, t2, t1, o2, t2, t1));
            }
            const log = logFor(m.round);
            log.matches.push({
                court: m.slot, playedOn: m.court, seq: m.seq,
                team1: isTeam ? m.p1 : `${m.p1} & ${m.p2}`, team2: isTeam ? m.p3 : `${m.p3} & ${m.p4}`,
                score1: t1, score2: t2, wScore1: t1, wScore2: t2, mUsed: 1
            });
            if (!roundScores.has(m.round)) roundScores.set(m.round, []);
            roundScores.get(m.round).push([t1, t2]);
            left.set(m.round, left.get(m.round) - 1);
            // Round complete: count a rest for everyone who wasn't in it (Americano has no rest points).
            if (left.get(m.round) === 0) {
                participants.filter(p => !inRound.get(m.round).has(p.id)).forEach(p => {
                    p.byeCount++;
                    p.lastByeRound = m.round;
                });
            }
        });
        logs.forEach(l => { l.complete = left.get(l.round) === 0; l.matches.sort((a, b) => a.court - b.court); });
        matchHistoryLog = [...logs.values()].sort((a, b) => a.round - b.round);
        currentRound = matchHistoryLog.filter(l => l.complete).length + 1;
        roundActiveMatches = flowQueue.filter(m => m.status === 'playing').sort((a, b) => a.court - b.court)
            .map(m => ({ courtNum: m.court, p1: m.p1, p2: m.p2, p3: m.p3, p4: m.p4, ids: m.ids, team1Id: m.team1Id, team2Id: m.team2Id }));
        const onCourt = busyIds(), late = new Set(lateIds);
        sittingOutThisRound = participants.filter(p => !onCourt.has(p.id) && !late.has(p.id)).map(p => ({ id: p.id, name: p.name }));
    }

    function flowProgressText() {
        const played = flowQueue.filter(m => m.status === 'done').length;
        const unit = isTeamFormat() ? 'team' : 'player';
        const games = [...new Set(Object.values(flowTargets))];
        return `Court by court: ${played} of ${flowQueue.length} matches played; every ${unit} plays ${games.length === 1 ? games[0] : games.sort((a, b) => a - b).join(' or ')}. Each court submits its own score and gets its next match straight away.`;
    }

    function flowTeams(m) {
        const isTeam = isTeamFormat();
        return {
            t1: isTeam ? `<span><strong>${m.p1}</strong></span>` : `<span>${m.p1}</span><span>${m.p2}</span>`,
            t2: isTeam ? `<span><strong>${m.p3}</strong></span>` : `<span>${m.p3}</span><span>${m.p4}</span>`,
            short: isTeam ? `${m.p1} vs ${m.p3}` : `${m.p1} & ${m.p2} vs ${m.p3} & ${m.p4}`
        };
    }

    // Why a court has nothing to play.
    function flowIdleReason() {
        const planned = flowPlanned();
        if (!planned.length) return 'No more matches for this court – waiting for the other courts to finish.';
        const late = new Set(lateIds);
        const rem = flowRemaining();
        const lateOwing = lateIds.filter(id => rem[id] > 0).map(nameOfId);
        const busyCourts = [...new Set(flowQueue.filter(m => m.status === 'playing').map(m => m.court))].sort();
        if (!busyCourts.length) return `Paused – every match left needs ${lateOwing.join(', ') || 'a late player'} (not here yet). Tap “arrived” when they come.`;
        const parts = [];
        if (busyCourts.length) parts.push(`players on court ${busyCourts.join(' & ')}`);
        if (lateOwing.length) parts.push(`${lateOwing.join(', ')} (not here yet)`);
        return `Free – no new match can be made from the players who are free without repeating a teammate or giving someone an extra match. The matches left need ${parts.join(' or ')}.`;
    }

    function renderFlowLayout() {
        document.getElementById('round-active-container').classList.add('flow-on');
        document.getElementById('round-title').innerText = 'Courts';
        document.getElementById('multiplier-info').innerText = flowProgressText();
        const late = new Set(lateIds);
        let html = '';
        for (let c = 1; c <= totalCourts; c++) {
            const m = flowQueue.find(x => x.status === 'playing' && x.court === c);
            if (m) {
                const t = flowTeams(m), nx = flowPinOf(c);
                const nextLine = nx ? `<p class="flow-next"><span>Next on this court</span> ${flowTeams(nx).short}</p>`
                    : '<p class="flow-next"><span>Next on this court</span> decided when the other courts finish</p>';
                html += `<div class="court-block flow-court" data-court="${c}">
                    <div class="court-id"><small>COURT</small><b>${String(c).padStart(2, '0')}</b></div>
                    <div class="match-grid">
                        <div class="team-names team-left">${t.t1}</div>
                        <div class="score-box">
                            <input type="number" id="flow-${c}-t1" class="score-input" min="0" max="${maxPoints}" oninput="syncFlowScores(${c}, 1)" placeholder="0" aria-label="Court ${c} team 1 score">
                            <span class="vs-text">vs</span>
                            <input type="number" id="flow-${c}-t2" class="score-input" min="0" max="${maxPoints}" oninput="syncFlowScores(${c}, 2)" placeholder="0" aria-label="Court ${c} team 2 score">
                        </div>
                        <div class="team-names team-right">${t.t2}</div>
                    </div>
                    <span class="badge chip court-tag chip-grey">Match ${m.no}</span>
                    <div class="flow-foot">
                        ${nextLine}
                        <button class="btn btn-primary btn-sm flow-submit" onclick="submitCourt(${c})"><svg><use href="#i-check"/></svg>Submit court ${c}</button>
                    </div>
                </div>`;
            } else {
                html += `<div class="court-block flow-court flow-idle" data-court="${c}">
                    <div class="court-id"><small>COURT</small><b>${String(c).padStart(2, '0')}</b></div>
                    <p class="flow-why">${flowIdleReason()}</p>
                </div>`;
            }
        }
        const unit = isTeamFormat() ? 'Teams' : 'Players';
        html += `<div class="bye-list flow-people">
            ${sittingOutThisRound.length ? `<p><strong>Off court now:</strong> ${sittingOutThisRound.map(s => s.name).join(', ')}</p>` : ''}
            <p><strong>${unit} not here yet:</strong> ${lateIds.length ? lateIds.map(id => `<button class="late-chip is-late" onclick="setPlayerLate(${id}, false)" title="Mark as arrived">${nameOfId(id)} <span>✓ arrived</span></button>`).join(' ') : '<span class="flow-none">none</span>'}</p>
            <details class="flow-late-pick"><summary>Someone is late?</summary>
                <div class="late-pick-list">${participants.filter(p => !late.has(p.id)).map(p => `<button class="late-chip" onclick="setPlayerLate(${p.id}, true)">${p.name}</button>`).join(' ')}</div>
                <small>Their matches are pushed back until they arrive; the courts carry on with the players who are here.</small>
            </details>
        </div>`;
        document.getElementById('courts-container').innerHTML = html;
    }

    function syncFlowScores(court, team) {
        const a = document.getElementById(`flow-${court}-t1`), b = document.getElementById(`flow-${court}-t2`);
        const src = team === 1 ? a : b, other = team === 1 ? b : a;
        let v = parseInt(src.value);
        if (isNaN(v)) { other.value = ''; return; }
        v = Math.max(0, Math.min(maxPoints, v));
        src.value = v;
        other.value = maxPoints - v;
    }

    // Keep typed (not yet submitted) scores when the courts are redrawn.
    function flowTypedScores() {
        const out = {};
        for (let c = 1; c <= totalCourts; c++) {
            const a = document.getElementById(`flow-${c}-t1`), b = document.getElementById(`flow-${c}-t2`);
            const m = flowQueue.find(x => x.status === 'playing' && x.court === c);
            if (a && b && m && (a.value !== '' || b.value !== '')) out[m.id] = [a.value, b.value];
        }
        return out;
    }
    function flowRestoreTyped(typed) {
        for (let c = 1; c <= totalCourts; c++) {
            const m = flowQueue.find(x => x.status === 'playing' && x.court === c);
            if (m && typed[m.id]) {
                document.getElementById(`flow-${c}-t1`).value = typed[m.id][0];
                document.getElementById(`flow-${c}-t2`).value = typed[m.id][1];
            }
        }
    }

    function flowRefresh(save = true) {
        const typed = flowTypedScores();
        flowPins();
        flowRecompute();
        renderFlowLayout();
        flowRestoreTyped(typed);
        renderLeaderboard();
        appendHistoryView();
        if (save) autoSaveCurrentTournament();
    }

    function submitCourt(court) {
        const m = flowQueue.find(x => x.status === 'playing' && x.court === court);
        if (!m) return;
        const inA = document.getElementById(`flow-${court}-t1`), inB = document.getElementById(`flow-${court}-t2`);
        const a = parseInt(inA.value), b = parseInt(inB.value);
        if (isNaN(a) || isNaN(b)) { showFieldError(inA.closest('.court-block'), `Enter both scores for court ${court}.`); return; }
        const typed = flowTypedScores();
        delete typed[m.id];
        applyCourtResult(m, a, b);
        if (isTournamentFinished) return;
        renderFlowLayout();
        flowRestoreTyped(typed);
        renderLeaderboard();
        appendHistoryView();
        autoSaveCurrentTournament();
    }

    function applyCourtResult(m, a, b) {
        const court = m.court;
        logOp({ t: 'court', key: matchKey(m), court, s1: a, s2: b });
        let next = flowPinOf(court);   // the match announced for this court
        // Another court is waiting: drop the announcement and fill both together, mixing the players.
        if (next && flowIdleCourts().length) { flowQueue.forEach(x => { if (x.status === 'planned') x.pinCourt = null; }); next = null; }
        m.status = 'done';
        m.score1 = a; m.score2 = b;
        m.seq = ++flowSeq;
        m.doneAt = new Date().toISOString();
        if (next) flowStart(next, court);
        flowFill();
        if (!flowQueue.some(x => x.status !== 'done') && !playingExtraRounds) {
            flowRecompute();
            triggerTournamentFinish(true);
            return;
        }
        flowPins();
        flowRecompute();
    }

    // Mark a player (or team) late, or arrived. A match on court with a late player that hasn't been
    // scored goes back into the bracket (played later); the court takes another match.
    function setPlayerLate(id, late, ask = true) {
        const name = nameOfId(id);
        if (late) {
            const onCourt = flowQueue.find(m => m.status === 'playing' && flowMatchIds(m).includes(id));
            if (ask && onCourt && !confirm(`${name} is on court ${onCourt.court}. Move that match to later and start another one on court ${onCourt.court}?`)) return;
            if (!lateIds.includes(id)) lateIds.push(id);
            if (onCourt) Object.assign(onCourt, { status: 'planned', court: null, no: null, round: null, slot: null, pinCourt: null });
        } else {
            lateIds = lateIds.filter(x => x !== id);
        }
        logOp({ t: 'late', id, late });
        // Courts that are free now get first pick; "next on this court" is worked out again afterwards.
        flowQueue.forEach(m => { if (m.status === 'planned') m.pinCourt = null; });
        flowFill();
        flowRefresh();
    }

    // Edit a round's scores in court-by-court mode: update the matches and rebuild everything.
    function flowEditRound(round, newScores) {
        const log = matchHistoryLog.find(r => r.round === round);
        if (!log) return false;
        log.matches.forEach((lm, i) => {
            const m = flowQueue.find(x => x.round === round && x.slot === lm.court && x.status === 'done');
            if (m) { m.score1 = newScores[i][0]; m.score2 = newScores[i][1]; }
        });
        editingRound = null;
        logOp({ t: 'edit', round, keys: log.matches.map(m => m.team1 + '|' + m.team2), scores: newScores });
        flowRefresh();
        return true;
    }

    // Saved before v1.5 final: fill in what this version needs.
    function flowUpgradeLoaded() {
        flowQueue.forEach(m => { if (m.status === 'waiting') m.status = 'planned'; if (m.pinCourt === undefined) m.pinCourt = null; });
        if (!flowTargets || !Object.keys(flowTargets).length) {
            flowTargets = {};
            participants.forEach(p => { flowTargets[p.id] = 0; });
            flowQueue.forEach(m => flowMatchIds(m).forEach(id => { flowTargets[id] = (flowTargets[id] || 0) + 1; }));
        }
        flowUid = flowQueue.reduce((n, m) => Math.max(n, /^f\d+$/.test(m.id) ? +m.id.slice(1) : 0), 0);
        flowQueue.forEach(m => { if (!/^f\d+$/.test(m.id)) m.id = 'f' + (++flowUid); });
    }

    // Setup screen: list of players who will arrive late (shown when "Court by court" is ticked).
    function renderLatePicker() {
        const box = document.getElementById('late-pick-setup');
        if (!box) return;
        const on = document.getElementById('court-flow') && document.getElementById('court-flow').checked;
        box.hidden = !on;
        if (!on) return;
        const chosen = new Set([...box.querySelectorAll('input:checked')].map(i => i.value.toLowerCase()));
        const names = getCurrentInputNames().map(cleanParticipantName).filter(Boolean);
        const list = document.getElementById('late-pick-names');
        list.innerHTML = names.length
            ? names.map(n => `<label class="late-opt"><input type="checkbox" value="${n.replace(/"/g, '&quot;')}" ${chosen.has(n.toLowerCase()) ? 'checked' : ''}><span>${n}</span></label>`).join('')
            : '<small>Type the names first.</small>';
    }

    function startTournament() {
        playingExtraRounds = false;
        roundSnapshots = []; editLockRound = 0; savedAt = null; editingRound = null;
        flowMode = false;
        const rawNames = getCurrentInputNames();
        const names = rawNames
            .map(n => cleanParticipantName(n))
            .filter(n => n.length > 0);
        
        format = document.getElementById('tournament-type').value;
        maxPoints = parseInt(document.getElementById('match-points').value);
        totalCourts = parseInt(document.getElementById('court-count').value);
        tournamentName = cleanText(document.getElementById('tournament-name').value).trim() || (`${formatTitleName(format)} - ${formatDisplayDate(new Date())}`);
        tournamentDate = document.getElementById('tournament-date').value || new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
        isTournamentFinished = false;

        const isTeam = isTeamFormat(format);
        const minRequired = isTeam ? (totalCourts * 2) : (totalCourts * 4);

        if (names.length < minRequired) {
            const unit = isTeam ? "teams" : "players";
            showFieldError(document.getElementById('participant-grid'), `Enter at least ${minRequired} ${unit} for ${totalCourts} court(s).`);
            return;
        }
        if (format === 'hybrid' && names.length > totalCourts * 4 + 3) {
            showFieldError(document.getElementById('participant-grid'), `Hybrid allows up to 3 extra players: ${totalCourts * 4}–${totalCourts * 4 + 3} players for ${totalCourts} court(s).`);
            return;
        }
        if (new Set(names.map(n => n.toLowerCase())).size !== names.length) {
            showFieldError(document.getElementById('participant-grid'), "Every player or team needs a different name.");
            return;
        }

        tournamentId = "tourney_" + Date.now();
        opBuffer = [];
        participants = names.map((name, idx) => ({ 
            id: idx,
            name: name, 
            points: 0, 
            pointsLost: 0,
            rawPoints: 0,
            rawPointsLost: 0,
            roundsPlayed: 0, 
            wins: 0,
            ties: 0,
            losses: 0,
            byeCount: 0, 
            lastByeRound: -999,
            currentBox: 0
        }));
        
        partnerCountMatrix = {};
        lastPartnerRound = {};
        teamOpponentCount = {};
        lastTeamOpponentRound = {};
        matchHistoryLog = [];
        currentRound = 1;
        beatTheBoxPositions = {};
        hybridState = format === 'hybrid' ? newHybridState() : null;

        participants.sort(() => Math.random() - 0.5);

        if (format === 'beat-the-box') {
            participants.forEach((p, idx) => {
                const box = Math.floor(idx / 2) + 1;
                p.currentBox = Math.min(box, totalCourts + 1);
                beatTheBoxPositions[p.id] = p.currentBox;
            });
        }

        // Court by court: who is late (read now, so the schedule can rest them in the first rounds)
        const flowWanted = (format === 'americano' || format === 'team-americano') && !!(document.getElementById('court-flow') || {}).checked;
        const lateNamesAtStart = flowWanted ? new Set([...document.querySelectorAll('#late-pick-names input:checked')].map(i => i.value.toLowerCase())) : new Set();
        scheduleRestFirst = new Set(participants.filter(p => lateNamesAtStart.has(p.name.toLowerCase())).map(p => p.id));

        // Build exact schedules with zero repeats
        equalGames = (format === 'americano' || format === 'team-americano') && !!(document.getElementById('equal-games') || {}).checked;
        if (format === 'team-americano') {
            // The circle method is perfect while every pairing fits on court each round; with fewer
            // courts it would rest the same teams again and again, so use the balanced schedule.
            const n = participants.length;
            if (Math.floor(n / 2) <= totalCourts) buildTeamAmericanoSchedule();
            else buildBalancedTeamSchedule(americanoPlan(n, totalCourts, true, equalGames).rounds);
        } else if (format === 'americano') {
            buildStandardAmericanoSchedule();
        }

        // Court by court (Americano formats): matches go on courts one by one; late players wait.
        flowMode = flowWanted;
        lateIds = [];
        flowQueue = [];
        scheduleRestFirst = new Set();
        if (flowMode) {
            lateIds = participants.filter(p => lateNamesAtStart.has(p.name.toLowerCase())).map(p => p.id);
            // the late ticks are for this tournament only
            document.querySelectorAll('#late-pick-names input:checked').forEach(i => { i.checked = false; });
            buildFlowQueue();
            flowFill();
            flowPins();
        }

        launchTournamentScreen();
        if (flowMode) flowRefresh(false); else generateRound();
        autoSaveCurrentTournament();
    }

    function launchTournamentScreen() {
        rememberActive(tournamentId);
        document.getElementById('active-tourney-display-title').innerText = tournamentName;
        document.getElementById('active-tourney-display-format').innerText = format.toUpperCase().replace(/-/g, ' ');
        document.getElementById('active-tourney-display-date').innerText = tournamentDate;

        document.getElementById('th-name-label').innerText = isTeamFormat() ? "Team Name" : "Player";

        const finishActionBtn = document.getElementById('btn-finish-crown-action');
        if (finishActionBtn) {
            if ((format === 'americano' || format === 'team-americano') && !playingExtraRounds && !flowMode) {
                finishActionBtn.classList.add('hidden');
            } else {
                finishActionBtn.classList.remove('hidden');
            }
        }

        document.getElementById('round-active-container').classList.toggle('flow-on', !!flowMode && !isTournamentFinished);
        document.getElementById('setup-screen').classList.add('hidden');
        document.getElementById('vault-screen').classList.add('hidden');
        document.getElementById('archive-view-screen').classList.add('hidden');
        document.getElementById('tournament-screen').classList.remove('hidden');

        const podium = document.getElementById('leaderboard-champion-podium');
        if (isTournamentFinished) {
            displayTournamentFinishedState();
            switchTab('leaderboard');
        } else {
            if (podium) {
                podium.classList.add('hidden');
                podium.innerHTML = '';
            }
            document.getElementById('tournament-completed-banner').classList.add('hidden');
            document.getElementById('round-active-container').classList.remove('hidden');
            switchTab('active');
        }
    }

    function switchTab(tabId) {
        document.querySelectorAll('#tournament-screen .tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('#tournament-screen .tab-content').forEach(c => c.classList.add('hidden'));
        
        document.getElementById('tab-' + tabId).classList.add('active');
        document.getElementById('content-' + tabId).classList.remove('hidden');

        if (tabId === 'history') {
            appendHistoryView();
        }
        if (tabId === 'upcoming') renderUpcoming();
    }

    // Super Mexicano court multipliers by number of courts in use, listed Court 1 (top) first.
    // The bottom court is always 1.0x and each court above it earns a little more; from 5 courts
    // the top court is capped at 1.3x and the steps get smaller so the spread stays fair.
    // Used from round SUPER_MEXICANO_FROM_ROUND onwards; earlier rounds are flat 1.0x while
    // players are first sorted onto courts.
    const SUPER_MEXICANO_COURT_MULTIPLIERS = {
        1: [1.0],
        2: [1.1, 1.0],
        3: [1.2, 1.1, 1.0],
        4: [1.225, 1.15, 1.075, 1.0],
        5: [1.3, 1.225, 1.15, 1.075, 1.0],
        6: [1.3, 1.24, 1.18, 1.12, 1.06, 1.0],
        7: [1.3, 1.25, 1.2, 1.15, 1.1, 1.05, 1.0],
        8: [1.3, 1.257, 1.214, 1.171, 1.129, 1.086, 1.043, 1.0]
    };
    const SUPER_MEXICANO_FROM_ROUND = 3;

    function getCourtMultiplier(courtNum, roundNum = currentRound) {
        if (format !== 'super-mexicano' || roundNum < SUPER_MEXICANO_FROM_ROUND) return 1.0;
        const row = SUPER_MEXICANO_COURT_MULTIPLIERS[totalCourts] || [1.0];
        return row[courtNum - 1] ?? 1.0;
    }

    function multiplierSummary(roundNum = currentRound) {
        const parts = [];
        for (let c = 1; c <= totalCourts; c++) parts.push(`Court ${c} = ${getCourtMultiplier(c, roundNum)}x`);
        return parts.join(' | ');
    }

    // Hybrid "Actual pts": points from matches actually played (rest points never count). During a
    // challenge it stays frozen at its value from when the challenge started, so challenge pairing
    // can't be thrown off; it updates once the last challenge round is scored.
    function getActualPoints(p, state = hybridState, history = matchHistoryLog) {
        const frozen = state && state.phase === 'challenge' && state.frozenPoints;
        return frozen && frozen[p.id] !== undefined ? frozen[p.id] : getRawPoints(p, history);
    }

    // Third column of the standings tables: "Actual pts" for Hybrid, "Pts (1.0x)" for the other formats.
    function setThirdColumnHeader(fmt) {
        document.querySelectorAll('.th-raw').forEach(th => {
            if (fmt === 'hybrid') {
                th.textContent = 'Actual pts';
                th.title = 'Points from matches actually played (no rest points). Used to pair challenge rounds; frozen during a challenge and updated after its last round.';
            } else {
                th.textContent = 'Actual pts';
                th.title = 'Points scored in matches at 1.0x (no multipliers, no rest points).';
            }
        });
    }
    // Hybrid only: the "Actual pts" used to pair challenge rounds (frozen during a challenge).
    // Other formats hide this column – "Total pts" next to the average shows all points scored.
    function thirdColumnCell(p, fmt, history, state) {
        if (fmt === 'hybrid') return `<td class="raw-col hyb-col" title="Match points only (no rest points)">${fmtPts(getActualPoints(p, state, history))}</td>`;
        return `<td class="raw-col hyb-col"></td>`;
    }

    // Points scored in matches at 1.0x (no multipliers, no rest awards). Shown in the tables and
    // used only to work out rest averages; standings and the winner use the multiplied points.
    function getRawPoints(p, history = matchHistoryLog) {
        if (typeof p.rawPoints === 'number') return p.rawPoints;
        // Older saves: total points minus earlier rest awards.
        const restPts = (history || []).reduce((sum, r) =>
            sum + (r.byesApplied || []).filter(b => b.name === p.name).reduce((n, b) => n + (b.pts || 0), 0), 0);
        return Math.max(0, exactPts((p.points || 0) - restPts));
    }

    // Court a resting player/team would have been seeded on, from their current standing
    // (same order the round is seeded by: points, then difference, then wins).
    function getStandingCourt(participantId) {
        if (format === 'beat-the-box') {
            const p = participants.find(x => x.id === participantId);
            return Math.min(Math.max(1, (p && p.currentBox) || 1), totalCourts);
        }
        const ranked = [...participants].sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            const diffA = exactPts(a.points - a.pointsLost);
            const diffB = exactPts(b.points - b.pointsLost);
            if (diffB !== diffA) return diffB - diffA;
            return b.wins - a.wins;
        });
        const idx = ranked.findIndex(x => x.id === participantId);
        const perCourt = isTeamFormat() ? 2 : 4;
        return Math.min(Math.floor(Math.max(0, idx) / perCourt) + 1, totalCourts);
    }

    // Base score for this round: the 1.0x points scored by everyone who played it, divided by
    // the number of players who played. Each match adds both sides' scores for 2 × (side size)
    // players, so this is Σ(score1 + score2) / (2 × matches).
    function computeRoundBaseScore(scores) {
        if (!scores.length) return maxPoints / 2;
        const total = scores.reduce((n, [a, b]) => n + a + b, 0);
        return total / (2 * scores.length);
    }

    // Points a resting player/team receives, times the multiplier of the court their standing puts them on:
    //  - no matches played yet (e.g. resting in round 1): the round's base score above
    //  - otherwise: their own average 1.0x score per match
    // 1.0x scores are used so earlier multipliers and earlier rest awards don't inflate the average.
    // Pass roundBase = null to preview before the round's scores exist.
    function computeByeAward(p, roundBase = null) {
        const court = getStandingCourt(p.id);
        const mult = getCourtMultiplier(court);
        const played = p.roundsPlayed || 0;
        const own = played > 0 ? getRawPoints(p) / played : null;
        const fmtNum = showPts;
        const multTxt = mult !== 1 ? ` × ${mult} (Court ${court} standing)` : '';

        let raw, source;
        if (played >= 1) {
            raw = own;
            source = `avg ${fmtNum(own)} pts`;
        } else if (roundBase === null) {
            return { court, mult, base: null, awarded: null, conceded: null, note: 'round base score' + multTxt };
        } else {
            raw = roundBase;
            source = `round base ${fmtNum(raw)} pts`;
        }
        const awarded = exactPts(raw * mult);
        const conceded = exactPts(Math.max(0, maxPoints - raw) * mult);
        return { court, mult, base: fmtNum(raw), awarded, conceded, note: source + multTxt };
    }

    function varCourtColor(num) {
        const colors = [
            "var(--court1-color)", "var(--court2-color)", "var(--court3-color)", "var(--court4-color)",
            "var(--court5-color)", "var(--court6-color)", "var(--court7-color)", "var(--court8-color)"
        ];
        return colors[(num - 1) % colors.length] || "var(--court-other-color)";
    }

    function chooseBestPairingOnCourt(c4) {
        const options = [
            { p1: c4[0], p2: c4[3], p3: c4[1], p4: c4[2], optIdx: 0 },
            { p1: c4[0], p2: c4[2], p3: c4[1], p4: c4[3], optIdx: 1 },
            { p1: c4[0], p2: c4[1], p3: c4[2], p4: c4[3], optIdx: 2 }
        ];

        let scored = options.map(opt => {
            let kA = [opt.p1.name, opt.p2.name].sort().join(':::');
            let kB = [opt.p3.name, opt.p4.name].sort().join(':::');
            let penalty = ((partnerCountMatrix[kA] || 0) * 50) + ((partnerCountMatrix[kB] || 0) * 50);
            return { opt, penalty };
        });

        scored.sort((a, b) => a.penalty - b.penalty);
        return scored[0].opt;
    }

    /* ===================== HYBRID MODE =====================
       Rounds 1–2  AMERICANO MIX: random courts, new partners and (as far as possible) new
                   opponents in round 2. Builds the first leaderboard.
       Round 3+    NORMAL: rank by leaderboard; extra players (up to 3) rest by fair rotation
                   (nobody rests again until everyone else has rested; never twice in a row);
                   the rest are seeded onto courts by rank, 4 per court; on each court the most
                   balanced pairing in which nobody repeats their last partner (1&4 v 2&3,
                   1&3 v 2&4, 1&2 v 3&4).
       TRIGGER     The leaderboard is split into one group per court (extras in the lower groups:
                   10 players on 2 courts = 1–5 and 6–10). If a group keeps the same core players
                   (4 of a group of 4–5, 5 of a group of 6+) for 2 rounds in a row, the next round
                   is a CHALLENGE. Needs 2+ courts; also means 2+ normal rounds between challenges.
       ACTUAL PTS  Points from matches actually played (no rest points of any kind). Shown in the
                   Hybrid tables and used to rank players for challenge pairing.
       CHALLENGE   Pairing uses Actual pts, frozen when the challenge starts and updated only after
                   the last challenge round (round B with extra players). Top half partners
                   bottom half, strongest with weakest (1&8 v 2&7, 3&6 v 4&5); every player gets a
                   different partner and different opponents from the previous challenge round.
                   Length: at least 1 challenge round (2 with extra players, so everyone plays one);
                   after that it ends once EVERY leaderboard group has changed since the challenge
                   started (at least one player promoted into or demoted out of each court's group);
                   otherwise another one is played, up to HYBRID_MAX_CHALLENGE_ROUNDS (4).
                   Pairing never puts two strong players together, prefers strongest with weakest,
                   and avoids every teammate and opponent from earlier rounds of the same challenge.
                   Rest points: sitters in the first challenge round are paid later (the score they
                   make in the next challenge round); sitters in the second get the score they made
                   in the first. Then normal rounds resume with the full totals.
       No multipliers. Normal/Americano rest points use the usual formula. */

    const HYBRID_AMERICANO_ROUNDS = 2;
    const HYBRID_STABLE_ROUNDS_TO_TRIGGER = 2;
    const HYBRID_MAX_EXTRA_PLAYERS = 3;
    const HYBRID_MAX_CHALLENGE_ROUNDS = 4;     // safety limit (e.g. if every game is a draw, no group changes)
    const hybridChallengeLimit = () => HYBRID_MAX_CHALLENGE_ROUNDS;

    function newHybridState() {
        return {
            phase: 'normal',        // 'normal' or 'challenge': what round 3+ will be
            roundType: 'americano', // type of the round currently on court
            cores: null,            // per leaderboard group: ids still together since the baseline
            streaks: null,          // per group: rounds the core has stayed together
            snapshot: null,         // ranking by Actual pts (ids), frozen for challenge pairing
            groupsAtStart: null,    // leaderboard groups (ids) when the challenge started
            phasePartners: {},      // name -> partners in this challenge so far
            phaseOpponents: {},     // name -> opponents in this challenge so far
            challengeRound: 0,      // challenge rounds completed in this challenge phase
            challengePlayed: [],    // ids who have played a challenge match in this phase
            challengeScores: {},    // id -> [{ won, lost }] own 1.0x scores in this phase's challenge matches
            pendingRest: [],        // ids who sat the first challenge round, paid after the next one
            prevChallenge: null,    // { partners, opponents } of the most recent challenge round
            frozenPoints: null,     // id -> Actual pts (match points only) frozen at the start of a challenge
            lastPartner: {},        // name -> partner in their last match
            lastOpponents: {}       // name -> opponents in their last match
        };
    }

    function rankForSeeding(list = participants) {
        return [...list].sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            const diffA = exactPts(a.points - a.pointsLost);
            const diffB = exactPts(b.points - b.pointsLost);
            if (diffB !== diffA) return diffB - diffA;
            return b.wins - a.wins;
        });
    }

    // Ranking used for challenge pairing: Actual pts (match points only), then difference, then wins.
    function rankByActual() {
        const won = p => getRawPoints(p), lost = p => (typeof p.rawPointsLost === 'number' ? p.rawPointsLost : p.pointsLost);
        return [...participants].sort((a, b) =>
            (won(b) - won(a)) || (exactPts(won(b) - lost(b)) - exactPts(won(a) - lost(a))) || (b.wins - a.wins));
    }

    // Leaderboard groups for the challenge trigger: 4 per court, extras added from the bottom group up.
    function hybridGroupSizes(n, courts) {
        const sizes = Array(courts).fill(4);
        let extra = Math.max(0, n - courts * 4), c = courts - 1;
        while (extra > 0) { sizes[c]++; extra--; c = c === 0 ? courts - 1 : c - 1; }
        return sizes;
    }
    const hybridCoreNeeded = size => (size <= 5 ? 4 : size - 1);

    function hybridGroups(rankedIds) {
        const out = [];
        let i = 0;
        hybridGroupSizes(rankedIds.length, totalCourts).forEach(size => { out.push(rankedIds.slice(i, i + size)); i += size; });
        return out;
    }

    // Who rests first: fewest rests so far; did not rest last round; rested longest ago; lowest rank.
    // In a challenge phase, players who have already played a challenge match sit first.
    function hybridRestOrder(rankIdx, challenge) {
        const played = new Set((hybridState && hybridState.challengePlayed) || []);
        return (a, b) => {
            if (challenge) {
                const pA = played.has(a.id) ? 0 : 1, pB = played.has(b.id) ? 0 : 1;
                if (pA !== pB) return pA - pB;
            }
            if ((a.byeCount || 0) !== (b.byeCount || 0)) return (a.byeCount || 0) - (b.byeCount || 0);
            const lastA = a.lastByeRound === currentRound - 1 ? 1 : 0, lastB = b.lastByeRound === currentRound - 1 ? 1 : 0;
            if (lastA !== lastB) return lastA - lastB;
            if ((a.lastByeRound ?? -999) !== (b.lastByeRound ?? -999)) return (a.lastByeRound ?? -999) - (b.lastByeRound ?? -999);
            return rankIdx.get(b.id) - rankIdx.get(a.id);
        };
    }

    function pickResters(rankIdx, challenge) {
        const count = Math.max(0, participants.length - totalCourts * 4);
        return [...participants].sort(hybridRestOrder(rankIdx, challenge)).slice(0, count);
    }

    const hybridLastPartnerRepeats = pairs => {
        const last = hybridState.lastPartner || {};
        return pairs.reduce((n, [x, y]) => n + ((last[x.name] === y.name || last[y.name] === x.name) ? 1 : 0), 0);
    };
    const hybridPairUses = pairs => pairs.reduce((n, [x, y]) => n + (partnerCountMatrix[[x.name, y.name].sort().join(':::')] || 0), 0);

    // Four players in rank order → most balanced pairing without repeating anyone's last partner.
    function chooseHybridPairing(four) {
        const [a, b, c, d] = four;
        const options = [[[a, d], [b, c]], [[a, c], [b, d]], [[a, b], [c, d]]];
        let best = null;
        options.forEach((pairs, order) => {
            const score = hybridLastPartnerRepeats(pairs) * 1000 + hybridPairUses(pairs) * 10 + order;
            if (!best || score < best.score) best = { pairs, score };
        });
        return best.pairs;
    }

    // Small deterministic random generator so a round can be rebuilt identically when tested.
    function seededRandom(seed) {
        let s = seed % 2147483647; if (s <= 0) s += 2147483646;
        return () => (s = (s * 16807) % 2147483647) / 2147483647;
    }

    // Americano mix: try many shuffles, keep the one with no repeated partners, fewest repeated opponents,
    // and no court that lines up with a block of the standings (that would be Mexicano seeding).
    function hybridMixedMatches(active) {
        const rnd = seededRandom(currentRound * 7919 + active.length * 104729 + (tournamentId ? tournamentId.length : 0));
        const lastOpp = hybridState.lastOpponents || {};
        const byRank = rankForSeeding(active).map(p => p.id);
        const rankBlocks = new Set();
        if (matchHistoryLog.length) for (let c = 0; c + 4 <= byRank.length; c += 4) rankBlocks.add(byRank.slice(c, c + 4).sort((a, b) => a - b).join(','));
        let best = null;
        for (let attempt = 0; attempt < 3000; attempt++) {
            const order = active.slice();
            if (attempt > 0 || currentRound > 1) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
            const courts = [];
            for (let c = 0; c < totalCourts; c++) courts.push(order.slice(c * 4, c * 4 + 4));
            let score = 0;
            courts.forEach(([a, b, c, d]) => {
                score += hybridLastPartnerRepeats([[a, b], [c, d]]) * 1000 + hybridPairUses([[a, b], [c, d]]) * 50;
                if (rankBlocks.has([a.id, b.id, c.id, d.id].sort((x, y) => x - y).join(','))) score += 40;
                [[a, c], [a, d], [b, c], [b, d]].forEach(([x, y]) => { if ((lastOpp[x.name] || []).includes(y.name)) score += 10; });
            });
            if (!best || score < best.score) best = { courts, score };
            if (score === 0) break;
        }
        return best.courts.map(([a, b, c, d], i) => ({ courtNum: i + 1, p1: a.name, p2: b.name, p3: c.name, p4: d.name, mixed: true }));
    }

    // All orderings of 0..n-1 in lexicographic order (identity first). n ≤ 6 here (≤ 720).
    function permutations(n) {
        const out = [];
        (function rec(prefix, rest) {
            if (!rest.length) { out.push(prefix); return; }
            rest.forEach((x, i) => rec([...prefix, x], rest.filter((_, j) => j !== i)));
        })([], [...Array(n).keys()]);
        return out;
    }

    // All ways to split m pairs into courts (adjacent first: (0,1)(2,3) before (0,2)(1,3)).
    function courtSplits(m) {
        const out = [];
        (function rec(left, acc) {
            if (!left.length) { out.push(acc.slice()); return; }
            const [first, ...rest] = left;
            rest.forEach((other, i) => rec(rest.filter((_, j) => j !== i), [...acc, [first, other]]));
        })([...Array(m).keys()], []);
        return out;
    }

    // Challenge pairing on the frozen standings. Scores every strong+weak option and keeps the best:
    // repeats of last partner / previous challenge partner or opponents cost most, then imbalance.
    function chooseChallengeMatches(active) {
        const n = active.length, half = n / 2, ideal = n + 1;
        const rankOf = new Map(active.map((p, i) => [p.id, i + 1]));
        const strong = active.slice(0, half);
        const weakAsc = active.slice(half).reverse();      // weakest first
        const prev = hybridState.prevChallenge || { partners: {}, opponents: {} };
        const inPhase = hybridState.challengeRound > 0;
        const phaseP = inPhase ? (hybridState.phasePartners || {}) : {};
        const phaseO = inPhase ? (hybridState.phaseOpponents || {}) : {};
        const last = hybridState.lastPartner || {};
        const splits = courtSplits(half);
        const perms = [];
        if (half <= 6) perms.push(...permutations(half));
        else {
            perms.push([...Array(half).keys()]);
            const rnd = seededRandom(currentRound * 31337 + n);
            for (let k = 0; k < 4000; k++) { const p = [...Array(half).keys()]; for (let i = half - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } perms.push(p); }
        }
        let best = null;
        for (const perm of perms) {
            const pairs = strong.map((s, i) => [s, weakAsc[perm[i]]]);
            let pairScore = 0;
            pairs.forEach(([x, y]) => {
                if (last[x.name] === y.name) pairScore += 1000;
                if (prev.partners[x.name] === y.name) pairScore += 300;
                if ((phaseP[x.name] || []).includes(y.name)) pairScore += 300;   // teammate earlier in this challenge
                pairScore += Math.abs(rankOf.get(x.id) + rankOf.get(y.id) - ideal);
            });
            if (best && pairScore >= best.score) continue;
            for (const split of splits) {
                let score = pairScore;
                split.forEach(([i, j]) => {
                    const A = pairs[i], B = pairs[j];
                    A.forEach(x => B.forEach(y => {
                        if ((prev.opponents[x.name] || []).includes(y.name)) score += 100;
                        score += 60 * (phaseO[x.name] || []).filter(n => n === y.name).length;   // opponent earlier in this challenge
                    }));
                    score += Math.abs((rankOf.get(A[0].id) + rankOf.get(A[1].id)) - (rankOf.get(B[0].id) + rankOf.get(B[1].id)));
                });
                if (!best || score < best.score) best = { score, pairs, split };
            }
        }
        const courts = best.split.map(([i, j]) => [best.pairs[i], best.pairs[j]])
            .sort((c1, c2) => Math.min(...c1.flat().map(p => rankOf.get(p.id))) - Math.min(...c2.flat().map(p => rankOf.get(p.id))));
        return courts.map(([A, B], c) => {
            const [hiA, loA] = rankOf.get(A[0].id) < rankOf.get(A[1].id) ? A : [A[1], A[0]];
            const [hiB, loB] = rankOf.get(B[0].id) < rankOf.get(B[1].id) ? B : [B[1], B[0]];
            const first = rankOf.get(hiA.id) < rankOf.get(hiB.id);
            const [X, Y] = first ? [[hiA, loA], [hiB, loB]] : [[hiB, loB], [hiA, loA]];
            return { courtNum: c + 1, p1: X[0].name, p2: X[1].name, p3: Y[0].name, p4: Y[1].name, challenge: true };
        });
    }

    function buildHybridRound() {
        if (!hybridState) hybridState = newHybridState();
        const st = hybridState;
        const ranked = rankForSeeding();
        const rankIdx = new Map(ranked.map((p, i) => [p.id, i]));
        roundActiveMatches = [];
        sittingOutThisRound = [];

        if (currentRound <= HYBRID_AMERICANO_ROUNDS) {
            st.roundType = 'americano';
            // Pure Americano: the standings play no part. Rest ties are broken at random, not by rank.
            const rnd = seededRandom(currentRound * 4813 + participants.length * 7 + (tournamentId ? tournamentId.length * 131 : 0));
            const shuffled = participants.slice();
            for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
            const randomIdx = new Map(shuffled.map((p, i) => [p.id, i]));
            sittingOutThisRound = pickResters(randomIdx, false);
            const out = new Set(sittingOutThisRound.map(p => p.id));
            roundActiveMatches = hybridMixedMatches(participants.filter(p => !out.has(p.id)));
            return;
        }

        if (st.phase === 'challenge') {
            st.roundType = 'challenge';
            const frozen = new Map((st.snapshot || ranked.map(p => p.id)).map((id, i) => [id, i]));
            sittingOutThisRound = pickResters(frozen, true);
            const out = new Set(sittingOutThisRound.map(p => p.id));
            const active = participants.filter(p => !out.has(p.id)).sort((a, b) => frozen.get(a.id) - frozen.get(b.id));
            roundActiveMatches = chooseChallengeMatches(active);
            return;
        }

        st.roundType = 'normal';
        sittingOutThisRound = pickResters(rankIdx, false);
        const out = new Set(sittingOutThisRound.map(p => p.id));
        const active = ranked.filter(p => !out.has(p.id));
        for (let c = 0; c < totalCourts; c++) {
            const [A, B] = chooseHybridPairing(active.slice(c * 4, c * 4 + 4));
            roundActiveMatches.push({ courtNum: c + 1, p1: A[0].name, p2: A[1].name, p3: B[0].name, p4: B[1].name });
        }
    }

    // Rest award for someone sitting a challenge round (returns null for "paid after the next challenge round").
    function hybridChallengeRestAward(p) {
        const own = (hybridState.challengeScores || {})[p.id] || [];
        if (!own.length) return null;
        const won = own.reduce((n, s) => n + s.won, 0) / own.length;
        const lost = own.reduce((n, s) => n + s.lost, 0) / own.length;
        return { awarded: exactPts(won), conceded: exactPts(lost), note: `own challenge score ${showPts(won)} pts` };
    }

    // Pay anyone still waiting (e.g. the tournament ends between the two challenge rounds):
    // they get the average score of the last challenge round.
    function hybridSettlePending(log) {
        const st = hybridState;
        if (!st || !st.pendingRest.length) return;
        const last = [...matchHistoryLog].reverse().find(r => r.type === 'challenge');
        const avg = last && last.matches.length ? last.matches.reduce((n, m) => n + m.score1 + m.score2, 0) / (2 * last.matches.length) : maxPoints / 2;
        st.pendingRest.forEach(id => {
            const p = participants.find(x => x.id === id);
            if (!p) return;
            p.points = exactPts(p.points + avg);
            p.pointsLost = exactPts(p.pointsLost + Math.max(0, maxPoints - avg));
            (log || (last && last.byesApplied) || []).push({ name: p.name, pts: exactPts(avg), calculation: 'challenge round average (no second challenge round played)' });
        });
        st.pendingRest = [];
    }

    // After a round is scored: remember partners/opponents, pay deferred challenge rests, move between phases.
    function hybridAfterRound() {
        const st = hybridState;
        if (!st) return;
        const log = matchHistoryLog[matchHistoryLog.length - 1];
        const roundPartners = {}, roundOpponents = {};
        const ownScores = {};   // id -> { won, lost } at 1.0x
        roundActiveMatches.forEach((m, i) => {
            const lm = log.matches[i];
            const sides = [[m.p1, m.p2, lm.score1, lm.score2], [m.p3, m.p4, lm.score2, lm.score1]];
            sides.forEach(([x, y, won, lost], s) => {
                const opp = s === 0 ? [m.p3, m.p4] : [m.p1, m.p2];
                [[x, y], [y, x]].forEach(([me, mate]) => {
                    st.lastPartner[me] = mate; roundPartners[me] = mate;
                    st.lastOpponents[me] = opp; roundOpponents[me] = opp;
                    const p = participants.find(q => q.name === me);
                    if (p) ownScores[p.id] = { won, lost };
                });
            });
        });

        if (st.roundType === 'challenge') {
            st.prevChallenge = { partners: roundPartners, opponents: roundOpponents };
            Object.entries(roundPartners).forEach(([me, mate]) => { (st.phasePartners[me] = st.phasePartners[me] || []).push(mate); });
            Object.entries(roundOpponents).forEach(([me, opp]) => { st.phaseOpponents[me] = [...(st.phaseOpponents[me] || []), ...opp]; });
            Object.entries(ownScores).forEach(([id, sc]) => { (st.challengeScores[id] = st.challengeScores[id] || []).push(sc); });
            st.challengePlayed = [...new Set([...st.challengePlayed, ...Object.keys(ownScores).map(Number)])];
            // Pay last challenge round's sitters with the score they just made.
            st.pendingRest = st.pendingRest.filter(id => {
                const sc = ownScores[id];
                if (!sc) return true;
                const p = participants.find(x => x.id === id);
                p.points = exactPts(p.points + sc.won);
                p.pointsLost = exactPts(p.pointsLost + sc.lost);
                log.byesApplied.push({ name: p.name, pts: sc.won, calculation: `rest in the previous challenge round, paid with own challenge score ${sc.won} pts` });
                return false;
            });
            // Sitters of this round who have no challenge score yet are paid after the next one.
            sittingOutThisRound.forEach(s => { if (!st.challengeScores[s.id] && !st.pendingRest.includes(s.id)) st.pendingRest.push(s.id); });
            st.challengeRound++;
            const everyonePlayed = participants.every(p => st.challengePlayed.includes(p.id));
            const minRounds = participants.length > totalCourts * 4 ? 2 : 1;
            const changed = hybridGroupsChanged();
            st.lastGroupsChanged = changed;
            const doneEarly = st.challengeRound >= minRounds && everyonePlayed && changed === totalCourts;
            if (doneEarly || st.challengeRound >= hybridChallengeLimit()) {
                hybridSettlePending(log.byesApplied);
                st.phase = 'normal';
                st.frozenPoints = null;              // Actual pts now include both challenge rounds' match points
                hybridResetTrigger();                // fresh baseline from the full totals
            }
            return;
        }

        if (st.roundType === 'americano') {
            if (currentRound >= HYBRID_AMERICANO_ROUNDS) hybridResetTrigger();
            return;
        }

        // Normal round: has any leaderboard group kept its core players?
        const groups = hybridGroups(rankForSeeding().map(p => p.id));
        if (!st.cores || st.cores.length !== groups.length) { hybridResetTrigger(); return; }
        let trigger = false;
        groups.forEach((g, i) => {
            const core = st.cores[i].filter(id => g.includes(id));
            if (core.length >= hybridCoreNeeded(g.length)) {
                st.cores[i] = core;
                st.streaks[i]++;
                if (st.streaks[i] >= HYBRID_STABLE_ROUNDS_TO_TRIGGER) trigger = true;
            } else {
                st.cores[i] = g.slice();
                st.streaks[i] = 0;
            }
        });
        if (trigger && totalCourts > 1) {
            st.phase = 'challenge';
            st.snapshot = rankByActual().map(p => p.id);
            st.groupsAtStart = hybridGroups(rankForSeeding().map(p => p.id));
            st.phasePartners = {};
            st.phaseOpponents = {};
            st.frozenPoints = Object.fromEntries(participants.map(p => [p.id, getRawPoints(p)]));
            st.challengeRound = 0;
            st.challengePlayed = [];
            st.challengeScores = {};
            st.pendingRest = [];
        }
    }

    // How many leaderboard groups have changed since the challenge started: a group has changed when at
    // least one of its players was promoted or demoted (someone left it and someone else came in).
    function hybridGroupsChanged() {
        const start = hybridState.groupsAtStart;
        if (!start) return 0;
        const now = hybridGroups(rankForSeeding().map(p => p.id));
        return now.filter((g, i) => !start[i] || g.some(id => !start[i].includes(id))).length;
    }

    function hybridResetTrigger() {
        const groups = hybridGroups(rankForSeeding().map(p => p.id));
        hybridState.cores = groups.map(g => g.slice());
        hybridState.streaks = groups.map(() => 0);
    }

    // One-line description of the current round shown above the courts.
    function roundInfoText(americanoInfoExtra = "") {
        let infoStr = "";
        if (format === 'hybrid') {
            const st = hybridState || {};
            if (st.roundType === 'americano') {
                return `Americano mix (round ${currentRound} of ${HYBRID_AMERICANO_ROUNDS}): mixed courts and new partners to build the first leaderboard. No multipliers.`;
            }
            if (st.roundType === 'challenge') {
                const progress = st.challengeRound > 0 ? ` So far ${st.lastGroupsChanged || 0} of ${totalCourts} groups have changed.` : '';
                return `Challenge round ${(st.challengeRound || 0) + 1}: strong players partner weak ones (strongest with weakest first), ranked by Actual pts frozen at the start of the challenge, with new teammates and opponents. Challenges continue until every court's leaderboard group has had at least one promotion or demotion.${progress}`;
            }
            return "Hybrid: courts seeded by rank, no multipliers, and nobody partners the same player twice in a row.";
        }
        if (format === 'super-mexicano' && totalCourts < 2) {
            infoStr = "Single court: no multipliers, every match counts 1.0x.";
        } else if (format === 'super-mexicano') {
            if (currentRound < SUPER_MEXICANO_FROM_ROUND) infoStr = "Round " + currentRound + ": Flat 1.0x baseline evaluation on all courts.";
            else infoStr = "Round " + currentRound + ": " + multiplierSummary();
        } else if (format === 'mexicano') {
            infoStr = "Standard Mexicano: Individual rank-seeded courts with dynamic partner shuffle.";
        } else if (format === 'americano') {
            infoStr = "Standard Americano: Social random partner rotation across all courts." + americanoInfoExtra;
        } else if (format === 'team-mexicano') {
            infoStr = "Team Mexicano: Fixed partner duos seeded onto courts strictly by team leaderboard rank.";
        } else if (format === 'team-americano') {
            infoStr = "Team Americano: Fixed partner duos matched up with balanced opponent rotation." + americanoInfoExtra;
        } else if (format === 'beat-the-box') {
            infoStr = "Beat the Box: Box 1 is the Top Court. Match winners move UP (towards Box 1), losers move DOWN!";
        }
        return infoStr;
    }

    function generateRound() {
        if (isTournamentFinished) return;

        const maxAmericanoRounds = calculateTotalAmericanoRounds();
        let americanoInfoExtra = "";
        if (format === 'americano' || format === 'team-americano') {
            americanoInfoExtra = currentRound > maxAmericanoRounds ? ' (extra round, seeded by standings)' : ` (Round ${currentRound} of ${maxAmericanoRounds})`;
        }

        document.getElementById('round-title').innerText = 'Round ' + currentRound;

        // Hybrid: build the round first so the info line can say whether it is a challenge round.
        if (format === 'hybrid') {
            buildHybridRound();
            document.getElementById('multiplier-info').innerText = roundInfoText();
            renderRoundLayout();
            renderLeaderboard();
            appendHistoryView();
            return;
        }

        document.getElementById('multiplier-info').innerText = roundInfoText(americanoInfoExtra);

        const isTeam = isTeamFormat();


        // Load precomputed pairings for Americano formats (guaranteeing zero repeats)
        if ((format === 'team-americano' || format === 'americano') && fullPrecomputedSchedule.length >= currentRound) {
            const planned = fullPrecomputedSchedule[currentRound - 1];
            roundActiveMatches = planned.matches;
            sittingOutThisRound = planned.byes || [];
            renderRoundLayout();
            renderLeaderboard();
            appendHistoryView();
            return;
        }

        const activeUnitsNeeded = isTeam ? (totalCourts * 2) : (totalCourts * 4);
        const sittingCount = participants.length - activeUnitsNeeded;

        if (sittingCount <= 0) {
            sittingOutThisRound = [];
        } else {
            let eligibleToSit = participants.filter(p => p.lastByeRound !== currentRound - 1);
            if (eligibleToSit.length < sittingCount) {
                eligibleToSit = [...participants];
            }

            eligibleToSit.sort((a, b) => {
                if (a.byeCount !== b.byeCount) return a.byeCount - b.byeCount;
                if (a.roundsPlayed !== b.roundsPlayed) return b.roundsPlayed - a.roundsPlayed;
                if (a.lastByeRound !== b.lastByeRound) return a.lastByeRound - b.lastByeRound;
                return Math.random() - 0.5;
            });

            sittingOutThisRound = eligibleToSit.slice(0, sittingCount);
        }

        const sittingIds = new Set(sittingOutThisRound.map(p => p.id));
        let active = participants.filter(p => !sittingIds.has(p.id));

        roundActiveMatches = [];

        if (format === 'beat-the-box') {
            active.sort((a, b) => (a.currentBox || 1) - (b.currentBox || 1));
            
            for (let i = 0; i < totalCourts; i++) {
                const startIdx = i * 2;
                const t1 = active[startIdx];
                const t2 = active[startIdx + 1];

                roundActiveMatches.push({
                    courtNum: i + 1,
                    boxNum: i + 1,
                    team1Id: t1 ? t1.id : null,
                    team2Id: t2 ? t2.id : null,
                    p1: t1 ? t1.name : "Bye",
                    p2: "",
                    p3: t2 ? t2.name : "Bye",
                    p4: ""
                });
            }
        } else if (format === 'team-mexicano' || format === 'team-americano') {
            active.sort((a, b) => {
                if (b.points !== a.points) return b.points - a.points;
                const diffA = exactPts(a.points - a.pointsLost);
                const diffB = exactPts(b.points - b.pointsLost);
                if (diffB !== diffA) return diffB - diffA;
                return b.wins - a.wins;
            });

            for (let i = 0; i < totalCourts; i++) {
                const startIdx = i * 2;
                const t1 = active[startIdx];
                const t2 = active[startIdx + 1];

                roundActiveMatches.push({
                    courtNum: i + 1,
                    team1Id: t1.id,
                    team2Id: t2.id,
                    p1: t1.name,
                    p2: "",
                    p3: t2.name,
                    p4: ""
                });
            }
        } else {
            active.sort((a, b) => {
                if (b.points !== a.points) return b.points - a.points;
                const diffA = exactPts(a.points - a.pointsLost);
                const diffB = exactPts(b.points - b.pointsLost);
                if (diffB !== diffA) return diffB - diffA;
                return b.wins - a.wins;
            });

            for (let i = 0; i < totalCourts; i++) {
                const startIdx = i * 4;
                const c4 = active.slice(startIdx, startIdx + 4);
                const best = chooseBestPairingOnCourt(c4);

                roundActiveMatches.push({
                    courtNum: i + 1,
                    p1: best.p1.name,
                    p2: best.p2.name,
                    p3: best.p3.name,
                    p4: best.p4.name
                });
            }
        }

        renderRoundLayout();
        renderLeaderboard();
        appendHistoryView();
    }

    function renderRoundLayout() {
        const container = document.getElementById('courts-container');
        let html = '';
        const isTeam = isTeamFormat();

        roundActiveMatches.forEach((match, idx) => {
            let label = "1.0x Multiplier";
            let color = varCourtColor(match.courtNum);
            
            if (format === 'super-mexicano') {
                label = getCourtMultiplier(match.courtNum) + 'x Multiplier';
            } else if (format === 'beat-the-box') {
                label = match.courtNum === 1 ? '👑 Top Box 1' : `Box ${match.courtNum}`;
            } else if (format === 'hybrid') {
                label = match.challenge ? '⚡ Challenge' : (match.mixed ? 'Americano mix' : 'No multiplier');
            }

            const team1Display = isTeam ? `<span><strong>${match.p1}</strong></span>` : `<span>${match.p1}</span><span>${match.p2}</span>`;
            const team2Display = isTeam ? `<span><strong>${match.p3}</strong></span>` : `<span>${match.p3}</span><span>${match.p4}</span>`;

            const chip = (format === 'hybrid' && match.challenge) || (format === 'beat-the-box' && match.courtNum === 1) ? 'chip-lime'
                : (format === 'super-mexicano' && getCourtMultiplier(match.courtNum) > 1) ? 'chip-green' : 'chip-grey';
            html += `<div class="court-block">
                <div class="court-id"><small>${format === 'beat-the-box' ? 'BOX' : 'COURT'}</small><b>${String(match.courtNum).padStart(2, '0')}</b></div>
                <div class="match-grid">
                    <div class="team-names team-left">${team1Display}</div>
                    <div class="score-box">
                        <input type="number" id="score-${idx}-t1" class="score-input" min="0" max="${maxPoints}" oninput="syncScores(${idx}, 1)" placeholder="0">
                        <span class="vs-text">vs</span>
                        <input type="number" id="score-${idx}-t2" class="score-input" min="0" max="${maxPoints}" oninput="syncScores(${idx}, 2)" placeholder="0">
                    </div>
                    <div class="team-names team-right">${team2Display}</div>
                </div>
                <span class="badge chip court-tag ${chip}">${label}</span>
            </div>`;
        });

        if (sittingOutThisRound.length > 0) {
            const unit = isTeam ? "Team(s)" : "Player(s)";
            const restLines = sittingOutThisRound.map(s => {
                const p = participants.find(x => x.id === s.id) || s;
                if (isAmericanoFormat()) return p.name;
                const a = (format === 'hybrid' && hybridState && hybridState.roundType === 'challenge')
                    ? (hybridChallengeRestAward(p) || { awarded: null, note: 'paid after the next challenge round: own challenge score' })
                    : computeByeAward(p);
                return `${p.name} <small style="color:var(--text-muted)">(${a.awarded === null ? '' : '+' + fmtPts(a.awarded) + ': '}${a.note})</small>`;
            }).join(', ');
            html += `<div class="bye-list">
                <strong>Resting This Round (${unit} on Bye):</strong> ${restLines}<br>
                <small style="color:var(--text-muted)">Guaranteed to play next round. ${isAmericanoFormat() ? 'No rest points: only points scored count, and the highest average wins.' : `Rest points (1.0x scores): your average points per match so far; no matches yet = half of the match points.${format === 'super-mexicano' ? ' Then times the multiplier of the court their current standing puts them on.' : ''}`}</small>
            </div>`;
        }

        container.innerHTML = html;
    }

    function syncScores(matchIdx, teamNum) {
        const t1Input = document.getElementById('score-' + matchIdx + '-t1');
        const t2Input = document.getElementById('score-' + matchIdx + '-t2');
        
        let t1Val = parseInt(t1Input.value);
        let t2Val = parseInt(t2Input.value);

        if (teamNum === 1) {
            if (isNaN(t1Val)) { t2Input.value = ''; return; }
            if (t1Val > maxPoints) { t1Val = maxPoints; t1Input.value = maxPoints; }
            if (t1Val < 0) { t1Val = 0; t1Input.value = 0; }
            t2Input.value = maxPoints - t1Val;
        } else {
            if (isNaN(t2Val)) { t1Input.value = ''; return; }
            if (t2Val > maxPoints) { t2Val = maxPoints; t2Input.value = maxPoints; }
            if (t2Val < 0) { t2Val = 0; t2Input.value = 0; }
            t1Input.value = maxPoints - t2Val;
        }
    }

    function manualFinishTournament() {
        if (confirm("End this tournament and crown the champion based on current standings?")) {
            triggerTournamentFinish(false);
        }
    }

    function triggerTournamentFinish(isAutoCompleted = false) {
        if (!isAutoCompleted) logOp({ t: 'finish' });
        if (format === 'hybrid') { hybridSettlePending(); if (hybridState) hybridState.frozenPoints = null; }
        isTournamentFinished = true;
        lockPlayedRounds();
        autoSaveCurrentTournament();
        renderLeaderboard();
        displayTournamentFinishedState();
        switchTab('leaderboard');
        if (!merging) triggerVictoryCelebration();
    }

    function displayTournamentFinishedState() {
        document.getElementById('tournament-completed-banner').classList.remove('hidden');
        document.getElementById('round-active-container').classList.add('hidden');
        
        const winner = getWinnerObject();
        const podium = document.getElementById('leaderboard-champion-podium');
        if (winner && podium) {
            podium.classList.remove('hidden');
            const diff = shownDiff(actualPts(winner), actualLost(winner));
            const diffSign = diff > 0 ? '+' : '';
            podium.innerHTML = `
                <div class="champion-banner">
                    <h3>🏆 TOURNAMENT CHAMPION 🏆</h3>
                    <div class="champ-name">${winner.name}</div>
                    <div class="champ-stats">${showPts(avgActual(winner))} avg pts per match &nbsp;|&nbsp; Win ${Math.round(winRate(winner) * 100)}% &nbsp;|&nbsp; Diff: ${diffSign}${diff} &nbsp;|&nbsp; ${winner.wins}W - ${winner.ties}T - ${winner.losses}L</div>
                    ${podiumHtml(rankStandings(participants, format))}
                    <button class="btn btn-sm btn-lime" data-share-podium onclick="document.querySelector('[data-share=live]').click()"><svg><use href="#i-share"/></svg>Share podium</button>
                    <button class="btn btn-sm btn-glass" onclick="reopenTournament()"><svg><use href="#i-refresh"/></svg>Reopen &amp; keep playing</button>
                </div>
            `;
        }
    }

    // Top three on steps: second, first, third.
    function podiumHtml(ranked) {
        const step = (p, n) => p ? `<div class="pod pod-${n}"><span class="pod-name">${p.name}</span><span class="pod-avg">${showPts(avgActual(p))} avg</span><b>${n}</b></div>` : '';
        return `<div class="podium">${step(ranked[1], 2)}${step(ranked[0], 1)}${step(ranked[2], 3)}</div>`;
    }

    function triggerVictoryCelebration() {
        const canvas = document.getElementById('confetti-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        const pieces = [];
        const numPieces = 150;
        const colors = ['#f59e0b', '#1f9d55', '#3b82f6', '#ec4899', '#8b5cf6', '#ffffff'];

        for (let i = 0; i < numPieces; i++) {
            pieces.push({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height - canvas.height,
                size: Math.random() * 8 + 4,
                color: colors[Math.floor(Math.random() * colors.length)],
                speedY: Math.random() * 3 + 2,
                speedX: Math.random() * 2 - 1,
                rotation: Math.random() * 360,
                rotationSpeed: Math.random() * 4 - 2
            });
        }

        const startTime = Date.now();
        function drawConfetti() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            pieces.forEach(p => {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate((p.rotation * Math.PI) / 180);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
                ctx.restore();

                p.y += p.speedY;
                p.x += p.speedX;
                p.rotation += p.rotationSpeed;
            });

            if (Date.now() - startTime < 4500) {
                requestAnimationFrame(drawConfetti);
            } else {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
            }
        }
        drawConfetti();
    }

    function submitRound() {
        const roundScores = roundActiveMatches.map((m, i) => [
            parseInt(document.getElementById('score-' + i + '-t1').value),
            parseInt(document.getElementById('score-' + i + '-t2').value)
        ]);
        const missing = roundScores.findIndex(([a, b]) => isNaN(a) || isNaN(b));
        if (missing >= 0) {
            showFieldError(document.getElementById('score-' + missing + '-t1').closest('.court-block'), 'Enter the scores for every court.');
            return;
        }
        applyRound(roundScores);
    }

    function applyRound(roundScores) {
        logOp({ t: 'round', round: currentRound, keys: roundKeys(), scores: roundScores });
        applyRoundScores(roundScores);

        // Check if Americano formats have completed their full round-robin
        const maxAmericanoRounds = calculateTotalAmericanoRounds();
        if ((format === 'americano' || format === 'team-americano') && currentRound >= maxAmericanoRounds && !playingExtraRounds) {
            triggerTournamentFinish(true);
            return;
        }

        currentRound++;
        generateRound();
        autoSaveCurrentTournament();
    }

    // Engine state needed to replay the tournament from a given round.
    function snapshotState() {
        return JSON.parse(JSON.stringify({
            currentRound, historyLen: matchHistoryLog.length, participants, hybridState, beatTheBoxPositions,
            partnerCountMatrix, lastPartnerRound, teamOpponentCount, lastTeamOpponentRound,
            roundActiveMatches, sittingOutThisRound
        }));
    }

    // Scores the round on court (scores: [[team1, team2], ...] in court order) and logs it.
    function applyRoundScores(roundScores) {
        roundSnapshots = roundSnapshots.filter(sn => sn.currentRound < currentRound);
        roundSnapshots.push(snapshotState());
        let roundLogItem = { round: currentRound, matches: [], byesApplied: [] };
        const isTeam = isTeamFormat();

        // Rest awards use standings as they were when this round was drawn, so work them out first.
        const roundBase = computeRoundBaseScore(roundScores);
        const hybridChallenge = format === 'hybrid' && hybridState && hybridState.roundType === 'challenge';
        const byeAwards = sittingOutThisRound.map(s => {
            const original = participants.find(x => x.id === s.id);
            if (!original) return { original, award: null };
            if (hybridChallenge) {
                const a = hybridChallengeRestAward(original);
                return { original, award: a || { awarded: 0, conceded: 0, note: 'paid after the next challenge round (own challenge score)', deferred: true } };
            }
            return { original, award: computeByeAward(original, roundBase) };
        });

        roundActiveMatches.forEach((match, i) => {
            const [t1, t2] = roundScores[i];

            const mult = getCourtMultiplier(match.courtNum);

            const weightedT1 = exactPts(t1 * mult);
            const weightedT2 = exactPts(t2 * mult);

            let t1Outcome = 'tie';
            let t2Outcome = 'tie';
            if (t1 > t2) { t1Outcome = 'win'; t2Outcome = 'loss'; }
            else if (t2 > t1) { t1Outcome = 'loss'; t2Outcome = 'win'; }

            if (isTeam) {
                updateParticipant(match.p1, weightedT1, weightedT2, t1Outcome, t1, t2);
                updateParticipant(match.p3, weightedT2, weightedT1, t2Outcome, t2, t1);

                if (format === 'beat-the-box') {
                    const team1Obj = participants.find(x => x.id === match.team1Id);
                    const team2Obj = participants.find(x => x.id === match.team2Id);
                    const currentBox = match.boxNum || match.courtNum;

                    if (team1Obj && team2Obj) {
                        if (t1 > t2) {
                            team1Obj.currentBox = Math.max(1, currentBox - 1);
                            team2Obj.currentBox = Math.min(totalCourts, currentBox + 1);
                        } else if (t2 > t1) {
                            team2Obj.currentBox = Math.max(1, currentBox - 1);
                            team1Obj.currentBox = Math.min(totalCourts, currentBox + 1);
                        } else {
                            team1Obj.currentBox = currentBox;
                            team2Obj.currentBox = currentBox;
                        }
                        beatTheBoxPositions[team1Obj.id] = team1Obj.currentBox;
                        beatTheBoxPositions[team2Obj.id] = team2Obj.currentBox;
                    }
                }

                roundLogItem.matches.push({
                    court: match.courtNum,
                    team1: match.p1,
                    team2: match.p3,
                    score1: t1,
                    score2: t2,
                    wScore1: weightedT1,
                    wScore2: weightedT2,
                    mUsed: mult
                });
            } else {
                let kA = [match.p1, match.p2].sort().join(':::');
                let kB = [match.p3, match.p4].sort().join(':::');
                partnerCountMatrix[kA] = (partnerCountMatrix[kA] || 0) + 1;
                partnerCountMatrix[kB] = (partnerCountMatrix[kB] || 0) + 1;

                updateParticipant(match.p1, weightedT1, weightedT2, t1Outcome, t1, t2);
                updateParticipant(match.p2, weightedT1, weightedT2, t1Outcome, t1, t2);
                updateParticipant(match.p3, weightedT2, weightedT1, t2Outcome, t2, t1);
                updateParticipant(match.p4, weightedT2, weightedT1, t2Outcome, t2, t1);

                roundLogItem.matches.push({
                    court: match.courtNum,
                    team1: match.p1 + " & " + match.p2,
                    team2: match.p3 + " & " + match.p4,
                    score1: t1,
                    score2: t2,
                    wScore1: weightedT1,
                    wScore2: weightedT2,
                    mUsed: mult
                });
            }
        });

        byeAwards.forEach(({ original, award }) => {
            if (!original) return;
            original.byeCount++;
            original.lastByeRound = currentRound;
            if (isAmericanoFormat()) return;   // only points actually scored count
            original.points = exactPts(original.points + award.awarded);
            original.pointsLost = exactPts(original.pointsLost + award.conceded);

            roundLogItem.byesApplied.push({
                name: original.name, pts: award.awarded, calculation: award.note,
                base: award.base, court: award.court, mult: award.mult
            });
        });

        if (format === 'hybrid' && hybridState) {
            roundLogItem.type = hybridState.roundType;
        }
        matchHistoryLog.push(roundLogItem);
        if (format === 'hybrid') hybridAfterRound();
    }

    // Hybrid: make the challenge state match the type a round was actually played as (used when
    // replaying after a score edit, where the edited score could otherwise flip a challenge decision).
    function hybridConform(type) {
        const st = hybridState;
        if (!st || !type) return;
        if (type === 'challenge' && st.phase !== 'challenge') {
            st.phase = 'challenge';
            st.snapshot = rankByActual().map(p => p.id);
            st.groupsAtStart = hybridGroups(rankForSeeding().map(p => p.id));
            st.phasePartners = {}; st.phaseOpponents = {};
            st.frozenPoints = Object.fromEntries(participants.map(p => [p.id, getRawPoints(p)]));
            st.challengeRound = 0; st.challengePlayed = []; st.challengeScores = {}; st.pendingRest = [];
        } else if (type !== 'challenge' && st.phase === 'challenge') {
            hybridSettlePending();
            st.phase = 'normal';
            st.frozenPoints = null;
            hybridResetTrigger();
        }
        st.roundType = type;
    }

    const lastPlayedRound = () => matchHistoryLog.reduce((n, r) => Math.max(n, r.round || 0), 0);
    function canEditRound(round) {
        if (flowMode) return !isTournamentFinished && round > editLockRound && matchHistoryLog.some(r => r.round === round);
        return !isTournamentFinished && round > editLockRound && roundSnapshots.some(sn => sn.currentRound === round);
    }
    // Lock every round played so far (scores can no longer be edited) and drop their snapshots.
    function lockPlayedRounds() {
        editLockRound = Math.max(editLockRound, lastPlayedRound());
        roundSnapshots = roundSnapshots.filter(sn => sn.currentRound > editLockRound);
        editingRound = null;
    }

    // Correct the scores of a round already played. The tournament is replayed from that round with
    // the same pairings and rests, so totals, rest points, multipliers and boxes all follow the new
    // scores. The round on court now keeps its pairings.
    function editRoundScores(round, newScores) {
        if (!canEditRound(round)) { alert('The scores of this round are locked.'); return false; }
        if (flowMode) return flowEditRound(round, newScores);
        const idx = roundSnapshots.findIndex(sn => sn.currentRound === round);
        const replay = roundSnapshots.slice(idx).map(sn => JSON.parse(JSON.stringify(sn)));
        const logs = new Map(matchHistoryLog.map(r => [r.round, r]));
        const typed = roundActiveMatches.map((m, i) => ['t1', 't2'].map(t => { const el = document.getElementById(`score-${i}-${t}`); return el ? el.value : ''; }));
        const keep = { currentRound, roundActiveMatches, sittingOutThisRound, type: hybridState ? hybridState.roundType : null };

        const base = replay[0];
        participants = base.participants;
        hybridState = base.hybridState;
        beatTheBoxPositions = base.beatTheBoxPositions || {};
        partnerCountMatrix = base.partnerCountMatrix || {};
        lastPartnerRound = base.lastPartnerRound || {};
        teamOpponentCount = base.teamOpponentCount || {};
        lastTeamOpponentRound = base.lastTeamOpponentRound || {};
        matchHistoryLog = matchHistoryLog.slice(0, base.historyLen);
        roundSnapshots = roundSnapshots.slice(0, idx);

        replay.forEach(sn => {
            currentRound = sn.currentRound;
            roundActiveMatches = sn.roundActiveMatches;
            sittingOutThisRound = sn.sittingOutThisRound || [];
            if (format === 'hybrid') hybridConform(sn.hybridState && sn.hybridState.roundType);
            const log = logs.get(sn.currentRound);
            applyRoundScores(sn.currentRound === round ? newScores : log.matches.map(m => [m.score1, m.score2]));
        });

        currentRound = keep.currentRound;
        roundActiveMatches = keep.roundActiveMatches;
        sittingOutThisRound = keep.sittingOutThisRound;
        if (format === 'hybrid') hybridConform(keep.type);

        editingRound = null;
        const edited = logs.get(round);
        logOp({ t: 'edit', round, keys: edited.matches.map(m => m.team1 + '|' + m.team2), scores: newScores });
        document.getElementById('round-title').innerText = 'Round ' + currentRound;
        document.getElementById('multiplier-info').innerText = roundInfoText();
        renderRoundLayout();
        typed.forEach(([a, b], i) => {
            const e1 = document.getElementById(`score-${i}-t1`), e2 = document.getElementById(`score-${i}-t2`);
            if (e1) e1.value = a; if (e2) e2.value = b;
        });
        renderLeaderboard();
        appendHistoryView();
        autoSaveCurrentTournament();
        return true;
    }

    // Match history editor (one round at a time).
    function startEditRound(round) { if (canEditRound(round)) { editingRound = round; appendHistoryView(); } }
    function cancelEditRound() { editingRound = null; appendHistoryView(); }
    function syncEditScores(round, i, team) {
        const a = document.getElementById(`edit-${round}-${i}-t1`), b = document.getElementById(`edit-${round}-${i}-t2`);
        const src = team === 1 ? a : b, other = team === 1 ? b : a;
        let v = parseInt(src.value);
        if (isNaN(v)) { other.value = ''; return; }
        v = Math.max(0, Math.min(maxPoints, v));
        src.value = v;
        other.value = maxPoints - v;
    }
    function saveEditRound(round) {
        const log = matchHistoryLog.find(r => r.round === round);
        if (!log) return;
        const scores = log.matches.map((m, i) => [
            parseInt(document.getElementById(`edit-${round}-${i}-t1`).value),
            parseInt(document.getElementById(`edit-${round}-${i}-t2`).value)
        ]);
        if (scores.some(([a, b]) => isNaN(a) || isNaN(b))) { showFieldError(document.getElementById(`edit-${round}-0-t1`).closest('.history-item'), 'Enter both scores for every court.'); return; }
        if (scores.every(([a, b], i) => a === log.matches[i].score1 && b === log.matches[i].score2)) { cancelEditRound(); return; }
        const later = lastPlayedRound() > round ? ` Rounds ${round + 1}–${lastPlayedRound()} keep their pairings; points, rest awards and standings are recalculated.` : '';
        if (!confirm(`Save the corrected scores for round ${round}?${later}`)) return;
        editRoundScores(round, scores);
    }

    function updateParticipant(name, ptsWon, ptsLost, outcome, rawWon = ptsWon, rawLost = ptsLost) {
        let p = participants.find(x => x.name === name);
        if (p) {
            p.points = exactPts(p.points + ptsWon);
            p.pointsLost = exactPts(p.pointsLost + ptsLost);
            p.rawPoints = (p.rawPoints || 0) + rawWon;   // unmultiplied match points, used for rest averages
            p.rawPointsLost = (p.rawPointsLost || 0) + rawLost;
            p.roundsPlayed++;
            if (outcome === 'win') p.wins++;
            else if (outcome === 'loss') p.losses++;
            else if (outcome === 'tie') p.ties++;
        }
    }

    function renderLeaderboard() {
        setThirdColumnHeader(format);
        let displayList = rankStandings(participants, format);

        const tbody = document.getElementById('leaderboard-body');
        tbody.closest('table').classList.toggle('is-hybrid', format === 'hybrid');
        tbody.closest('table').classList.toggle('no-rest', isAmericanoFormat());
        tbody.innerHTML = displayList.map((p, idx) => {
            const diff = shownDiff(actualPts(p), actualLost(p));
            const diffSign = diff > 0 ? '+' : '';
            const boxBadge = format === 'beat-the-box' ? `<span class="badge" style="background:var(--c-box); margin-left:6px;">Box ${p.currentBox || '-'}</span>` : '';
            
            const isCrown = isTournamentFinished && idx === 0;
            const rankBadge = isCrown ? '👑 #1' : `#${idx + 1}`;
            const rowStyle = isCrown ? 'background: var(--gold-row);' : '';

            return `
                <tr style="${rowStyle}">
                    <td><strong>${rankBadge}</strong></td>
                    <td><strong>${p.name}</strong>${boxBadge}</td>
                    <td class="avg-col">${showPts(avgActual(p))}</td>
                    <td class="tot-col">${ptsCell(actualPts(p))}</td>
                    <td>${Math.round(winRate(p) * 100)}%</td>
                    ${thirdColumnCell(p, format, matchHistoryLog, hybridState)}
                    <td style="color:var(--c-loss);">${ptsCell(actualLost(p))}</td>
                    <td style="font-weight:600; color:${diff >= 0 ? 'var(--c-pos)' : 'var(--c-loss)'};">${diffSign}${diff}</td>
                    <td>${p.roundsPlayed}</td>
                    <td style="color:var(--c-win); font-weight:600;">${p.wins}</td>
                    <td style="color:var(--c-tie); font-weight:600;">${p.ties}</td>
                    <td style="color:var(--c-loss); font-weight:600;">${p.losses}</td>
                    <td style="color:var(--text-muted); font-weight:600;">${p.byeCount}</td>
                    <td class="mm-col">${ptsCell(p.points)}</td>
                </tr>
            `;
        }).join('');
    }

    function appendHistoryView() {
        const histContainer = document.getElementById('history-container');
        if (!matchHistoryLog || matchHistoryLog.length === 0) {
            histContainer.innerHTML = '<p style="color:var(--text-muted); text-align:center; font-style:italic;">No matches played yet.</p>';
        } else {
            let html = '';
            const anyLocked = matchHistoryLog.some(r => !canEditRound(r.round));
            if (!isTournamentFinished && anyLocked) {
                html += `<p class="edit-note">🔒 ${editLockRound ? `Scores up to round ${editLockRound} are locked because the tournament was saved and resumed more than 15 minutes later.` : 'Some scores are locked.'} Later rounds can still be corrected.</p>`;
            }
            [...matchHistoryLog].reverse().forEach(r => {
                const editable = canEditRound(r.round);
                const tag = editable ? `<button class="edit-round-btn" onclick="startEditRound(${r.round})">✎ Edit scores</button>` : (isTournamentFinished ? '' : '<span class="edit-lock">🔒 Locked</span>');
                html += `<div class="history-item${editingRound === r.round ? ' editing' : ''}">
                    <div class="history-round-title"><span>Round ${r.round} Results${r.flow && !r.complete ? ' · in progress' : ''}${r.type === 'challenge' ? ' · ⚡ Challenge round' : r.type === 'americano' ? ' · Americano mix' : ''}</span>${editingRound === r.round ? '' : tag}</div>`;

                if (editingRound === r.round) {
                    html += r.matches.map((m, i) => `
                        <div class="edit-line">
                            <span class="edit-court">Court ${m.playedOn || m.court}</span>
                            <span class="edit-team">${m.team1}</span>
                            <span class="edit-scores">
                                <input type="number" class="score-input" id="edit-${r.round}-${i}-t1" min="0" max="${maxPoints}" value="${m.score1}" oninput="syncEditScores(${r.round}, ${i}, 1)" aria-label="Court ${m.playedOn || m.court} team 1 score">
                                <input type="number" class="score-input" id="edit-${r.round}-${i}-t2" min="0" max="${maxPoints}" value="${m.score2}" oninput="syncEditScores(${r.round}, ${i}, 2)" aria-label="Court ${m.playedOn || m.court} team 2 score">
                            </span>
                            <span class="edit-team edit-team-right">${m.team2}</span>
                        </div>`).join('') + `
                        <div class="edit-actions">
                            <button class="btn btn-secondary btn-sm" onclick="cancelEditRound()">Cancel</button>
                            <button class="btn btn-primary btn-sm" onclick="saveEditRound(${r.round})">Save scores</button>
                        </div></div>`;
                    return;
                }

                r.matches.forEach(m => {
                    html += `<div style="margin-bottom: 8px; border-bottom: 1px solid var(--line); padding-bottom: 4px;">
                        <div class="history-court-line">
                            <strong>Court ${m.playedOn || m.court}:</strong>
                            <span>${m.team1} <strong>(${m.score1})</strong> vs <strong>(${m.score2})</strong> ${m.team2}</span>
                        </div>
                        <div class="history-points-breakdown">
                            Multiplier ${m.mUsed}x: Team 1 = +${fmtPts(m.wScore1)} | Team 2 = +${fmtPts(m.wScore2)}
                        </div>
                    </div>`;
                });

                if (!isAmericanoFormat() && r.byesApplied && r.byesApplied.length > 0) {
                    html += `<div style="margin-top: 5px; font-size: 13px; color: var(--text-muted)">
                        <strong>Rests Awarded:</strong> ${r.byesApplied.map(b => b.name + ' (+' + fmtPts(b.pts) + ' via ' + b.calculation + ')').join(', ')}
                    </div>`;
                }
                
                html += '</div>';
            });
            histContainer.innerHTML = html;
        }

        renderUpcoming();
    }

    // "Upcoming" tab: matches still to be played.
    function renderUpcoming() {
        const list = document.getElementById('upcoming-schedule-list');
        const intro = document.getElementById('upcoming-intro');
        if (!list || !intro) return;
        const isTeam = isTeamFormat();
        const vs = '<span style="color:var(--text-muted); font-size:12px;">vs</span>';
        const teams = m => isTeam ? [m.p1, m.p3] : [`${m.p1} & ${m.p2}`, `${m.p3} & ${m.p4}`];
        const line = (label, m, note = '') => {
            const [a, b] = teams(m);
            return `<div class="upc-row"><span class="upc-lbl">${label}</span><span class="upc-match">${a} ${vs} ${b}${note ? `<em class="upc-note">${note}</em>` : ''}</span></div>`;
        };
        const box = (title, body, highlight = false, badge = '') => `<div class="history-item"${highlight ? ' style="border:1px solid var(--accent);"' : ''}>
            <div class="history-round-title" style="display:flex; justify-content:space-between; gap:8px;"><span>${title}</span>${badge ? `<span class="badge" style="background:var(--accent);">${badge}</span>` : ''}</div>${body}</div>`;

        if (isTournamentFinished) {
            intro.textContent = 'The tournament is finished – no matches left.';
            list.innerHTML = '';
            return;
        }

        if (flowMode) {
            const playing = flowQueue.filter(m => m.status === 'playing').sort((a, b) => a.court - b.court);
            const pins = flowQueue.filter(m => m.status === 'planned' && m.pinCourt).sort((a, b) => a.pinCourt - b.pinCourt);
            const rest = flowQueue.filter(m => m.status === 'planned' && !m.pinCourt);
            const late = new Set(lateIds);
            const lateNote = m => { const n = flowMatchIds(m).filter(id => late.has(id)).map(nameOfId); return n.length ? `waits for ${n.join(', ')} (late)` : ''; };
            intro.textContent = `${flowQueue.filter(m => m.status === 'done').length} of ${flowQueue.length} matches played. The order below is the bracket; it can change when someone is late.`;
            let html = '';
            if (playing.length) html += box('On court now', playing.map(m => line(`Court ${m.court}`, m)).join(''), true, 'Playing');
            if (pins.length) html += box('Next on each court', pins.map(m => line(`Court ${m.pinCourt}`, m, lateNote(m))).join(''));
            if (rest.length) html += box(`Still to play (${rest.length})`, rest.map((m, i) => line(`${i + 1}.`, m, lateNote(m))).join(''));
            list.innerHTML = html || '<p class="helper-text">No matches left.</p>';
            return;
        }

        if ((format === 'americano' || format === 'team-americano') && fullPrecomputedSchedule && fullPrecomputedSchedule.length) {
            const future = fullPrecomputedSchedule.filter(r => r.round >= currentRound);
            intro.textContent = future.length ? `${future.length} round${future.length > 1 ? 's' : ''} left, including the one on court now.` : 'No rounds left.';
            list.innerHTML = future.map(rnd => {
                const byes = (rnd.byes || []).map(b => (b ? b.name : '')).filter(Boolean).join(', ');
                return box(`Round ${rnd.round}`, rnd.matches.map(m => line(`Court ${m.courtNum}`, m)).join('') +
                    (byes ? `<div style="margin-top:4px; font-size:12px; color:var(--text-muted)"><em>Resting: ${byes}</em></div>` : ''),
                    rnd.round === currentRound, rnd.round === currentRound ? 'On court now' : '');
            }).join('');
            return;
        }

        intro.textContent = 'In this format the next round is drawn from the standings after each round, so only the round on court is known.';
        list.innerHTML = roundActiveMatches && roundActiveMatches.length
            ? box(`Round ${currentRound}`, roundActiveMatches.map(m => line(`Court ${m.courtNum}`, m)).join('') +
                (sittingOutThisRound && sittingOutThisRound.length ? `<div style="margin-top:4px; font-size:12px; color:var(--text-muted)"><em>Resting: ${sittingOutThisRound.map(x => x.name).join(', ')}</em></div>` : ''), true, 'On court now')
            : '';
    }

    function finishAndSaveTournament() {
        savedAt = new Date().toISOString();
        editingRound = null;
        autoSaveCurrentTournament();
        rememberActive(null);
        document.getElementById('tournament-screen').classList.add('hidden');
        document.getElementById('setup-screen').classList.remove('hidden');
        updateArchiveCountBadge();
    }

    function resetTournament() {
        if (!tournamentId) return;
        const rec = getSavedTournaments().find(t => t.id === tournamentId);
        if (window.CloudSync && !CloudSync.mayDeleteTournament(rec)) { alert(CloudSync.MASTER_ONLY + '\n\nUse "Save & exit" to leave the tournament.'); return; }
        const everywhere = window.CloudSync && CloudSync.hasKey();
        if (!confirm(`Delete "${tournamentName}"? All its rounds and scores will be removed${everywhere ? ', also from the online database and player stats' : ''}. This cannot be undone.\n\nTo keep it, press Cancel and use "Save & exit" instead.`)) return;
        const id = tournamentId;
        rememberActive(null);
        saveTournamentsToStorage(getSavedTournaments().filter(t => t.id !== id));
        if (window.CloudSync) CloudSync.queueDelete(id);
        tournamentId = '';
        participants = [];
        roundActiveMatches = [];
        sittingOutThisRound = [];
        matchHistoryLog = [];
        isTournamentFinished = false;
        document.getElementById('tournament-screen').classList.add('hidden');
        document.getElementById('setup-screen').classList.remove('hidden');
        updateArchiveCountBadge();
    }

    // ---------------- ARCHIVE VAULT & RESUME LOGIC ----------------
    function openVaultScreen() {
        document.getElementById('setup-screen').classList.add('hidden');
        document.getElementById('archive-view-screen').classList.add('hidden');
        document.getElementById('vault-screen').classList.remove('hidden');
        renderSavedTournamentsList();
    }

    function closeVaultScreen() {
        document.getElementById('vault-screen').classList.add('hidden');
        document.getElementById('setup-screen').classList.remove('hidden');
        updateArchiveCountBadge();
    }

    function renderSavedTournamentsList() {
        const all = getSavedTournaments();
        const container = document.getElementById('saved-tournaments-list');
        const filter = window.archiveFilter || 'all';
        const list = all.filter(t => filter === 'all' || (filter === 'done' ? t.isFinished : !t.isFinished));
        const label = document.getElementById('archiveCountLabel');
        if (label) label.textContent = list.length === all.length ? `${all.length} saved` : `${list.length} of ${all.length}`;

        if (list.length === 0) {
            container.innerHTML = `<p class="empty-state">${all.length === 0
                ? 'No tournaments saved yet. Run a tournament and it will automatically be stored here.'
                : 'No tournaments match this filter.'}</p>`;
            return;
        }

        const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
        container.innerHTML = list.map(t => {
            const roundsPlayed = t.totalRoundsPlayed !== undefined ? t.totalRoundsPlayed : (t.totalRounds || 0);
            const currentRnd = t.currentRound || (roundsPlayed + 1);
            const unit = isTeamFormat(t.format) ? "teams" : "players";
            const count = t.participants ? t.participants.length : (t.players ? t.players.length : 0);
            const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t.date || '');
            const day = m ? m[3] : '--', mon = m ? MONTHS[parseInt(m[2], 10) - 1] : '';
            const isLive = !t.isFinished && !t.recorded && t.id === tournamentId && participants.length > 0;
            const statusBadge = t.recorded ? `<span class="chip chip-grey">Recorded</span>`
                : t.isFinished ? `<span class="chip chip-green">Completed</span>`
                : isLive ? `<span class="chip chip-lime">● Live · Rd ${currentRnd}</span>`
                : `<span class="badge-status">In progress · Rd ${currentRnd}</span>`;
            const fmtName = t.format.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
            return `
                <div class="archive-card${isLive ? ' is-live' : ''}">
                    <div class="date-block"><b>${day}</b><small>${mon}</small></div>
                    <div class="archive-info">
                        <h4>${t.name}</h4>
                        <div class="archive-meta">${fmtName} · ${t.maxPoints || 16} pts · ${t.date}</div>
                        <div class="archive-chips">${statusBadge}${(() => { const top = (t.participants || []).length && matchesPlayed(rankStandings(t.participants, t.format)[0]) ? rankStandings(t.participants, t.format)[0].name : ''; return top ? `<span class="badge-winner">${t.isFinished ? '🏆 ' : 'Leader: '}${top}</span>` : ''; })()}${t._synced ? '<span class="badge-cloud" title="Saved in the online database">☁ Saved online</span>' : ''}</div>
                    </div>
                    <div class="archive-foot"><span>${count} ${unit} · ${t.totalCourts} ${t.totalCourts == 1 ? 'court' : 'courts'}</span><span>${t.recorded ? 'Final table only' : roundsPlayed + (roundsPlayed === 1 ? ' round played' : ' rounds played')}</span></div>
                    <div class="archive-actions">
                        ${t.recorded ? '' : `<button class="action-btn btn-resume-sm" onclick="resumeTournamentById('${t.id}', true)">${t.isFinished ? 'Continue playing' : 'Resume'}</button>`}
                        <button class="action-btn btn-view-sm" onclick="viewTournamentDetails('${t.id}')">View</button>
                        ${!window.CloudSync || CloudSync.mayDeleteTournament(t) ? `<button class="action-btn btn-delete-sm" onclick="deleteTournamentRecord('${t.id}')">Delete</button>` : ''}
                    </div>
                </div>
            `;
        }).join('');
    }

    const ACTIVE_KEY = 'padel_active_id';
    const activeTournamentId = () => { try { return localStorage.getItem(ACTIVE_KEY); } catch (e) { return null; } };
    function rememberActive(id) { try { id ? localStorage.setItem(ACTIVE_KEY, id) : localStorage.removeItem(ACTIVE_KEY); } catch (e) {} }

    // Put a saved tournament into the engine (nothing is drawn).
    function loadEngine(t) {
        tournamentId = t.id;
        tournamentName = t.name;
        tournamentDate = t.date;
        format = t.format || 'super-mexicano';
        maxPoints = t.maxPoints || 16;
        totalCourts = t.totalCourts || 2;
        currentRound = t.currentRound || ((t.totalRoundsPlayed || 0) + 1);
        isTournamentFinished = !!t.isFinished;
        participants = t.participants || t.players || [];
        beatTheBoxPositions = t.beatTheBoxPositions || {};
        matchHistoryLog = t.matchHistory || [];
        fullPrecomputedSchedule = t.fullPrecomputedSchedule || [];
        partnerCountMatrix = t.partnerCountMatrix || {};
        lastPartnerRound = t.lastPartnerRound || {};
        teamOpponentCount = t.teamOpponentCount || {};
        lastTeamOpponentRound = t.lastTeamOpponentRound || {};
        hybridState = format === 'hybrid' ? { ...newHybridState(), ...(t.hybridState || {}) } : null;
        playingExtraRounds = !!t.playingExtraRounds;
        equalGames = !!t.equalGames;
        flowMode = !!t.flowMode && Array.isArray(t.flowQueue) && t.flowQueue.length > 0;
        flowQueue = flowMode ? t.flowQueue : [];
        lateIds = Array.isArray(t.lateIds) ? t.lateIds : [];
        flowSeq = t.flowSeq || 0;
        flowTargets = t.flowTargets || {};
        if (flowMode) flowUpgradeLoaded();
        roundSnapshots = Array.isArray(t.roundSnapshots) ? t.roundSnapshots : [];
        editLockRound = t.editLockRound || 0;
        editingRound = null;
        // Tournaments saved before raw scores were tracked: rebuild them as points minus earlier rest awards.
        participants.forEach(p => { p.rawPoints = getRawPoints(p, matchHistoryLog); });
        if (isAmericanoFormat()) participants.forEach(p => {
            p.points = p.rawPoints;
            if (typeof p.rawPointsLost === 'number') p.pointsLost = p.rawPointsLost;
        });
    }

    // Draw the tournament that is in the engine.
    function showEngine(t) {
        launchTournamentScreen();

        if (isTournamentFinished) {
            renderLeaderboard();
            displayTournamentFinishedState();
            switchTab('leaderboard');
        } else if (flowMode) {
            flowFill();
            flowRefresh(false);
        } else {
            if (t.roundActiveMatches && t.roundActiveMatches.length > 0) {
                roundActiveMatches = t.roundActiveMatches;
                sittingOutThisRound = t.sittingOutThisRound || [];
                document.getElementById('round-title').innerText = 'Round ' + currentRound;
                document.getElementById('multiplier-info').innerText = roundInfoText();
                renderRoundLayout();
                renderLeaderboard();
            } else {
                generateRound();
            }
        }
    }

    // restore: the page was reloaded while this tournament was on screen (not a Save & exit).
    function resumeTournamentById(id, reopen = false, restore = false) {
        const list = getSavedTournaments();
        const t = list.find(x => x.id === id);
        if (!t) return;

        // Finished tournaments may be trimmed on this device to save space; fetch the full copy first.
        if (t._slim) {
            if (!window.CloudSync) return;
            CloudSync.loadFull(id).then(ok => ok
                ? resumeTournamentById(id, reopen, restore)
                : alert("This tournament's full data is in the online database. Connect to the internet to reopen it."));
            return;
        }

        opBuffer = [];
        loadEngine(t);
        // Scores stay editable if the tournament is resumed within 15 minutes of being saved
        // (or of its last change, if it was never explicitly saved); otherwise they are locked.
        const lastSave = Date.parse(t.savedAt || t.updatedAt || 0) || 0;
        const lockOnResume = !restore && !t.isFinished && Date.now() - lastSave > EDIT_WINDOW_MS;
        savedAt = null;

        showEngine(t);

        if (lockOnResume) { lockPlayedRounds(); autoSaveCurrentTournament(); }
        appendHistoryView();
        if (reopen && isTournamentFinished) reopenTournament();
    }

    /* ---------- changes from other devices ---------- */
    const matchKey = m => [[m.p1, m.p2], [m.p3, m.p4]].map(side => side.filter(Boolean).sort().join('&')).sort().join('|');
    const roundKeys = () => roundActiveMatches.map(matchKey);
    const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    let merging = false;

    // Redo one action on the tournament in the engine. false = it no longer fits.
    function replayOp(op) {
        if (op.t === 'finish') { if (!isTournamentFinished) triggerTournamentFinish(false); return true; }
        if (op.t === 'reopen') { if (isTournamentFinished) reopenTournament(false); return true; }
        if (op.t === 'edit') {
            const log = matchHistoryLog.find(r => r.round === op.round);
            if (!log || !sameList(log.matches.map(m => m.team1 + '|' + m.team2), op.keys)) return false;
            if (!canEditRound(op.round)) return false;
            return editRoundScores(op.round, op.scores);
        }
        if (isTournamentFinished) return false;
        if (op.t === 'late') { if (flowMode) setPlayerLate(op.id, op.late, false); return true; }
        if (op.t === 'round') {
            if (!flowMode && currentRound === op.round && sameList(roundKeys(), op.keys)) { applyRound(op.scores); return true; }
            const log = matchHistoryLog.find(r => r.round === op.round);
            return !!log && sameList(log.matches.map(m => [m.score1, m.score2]), op.scores);
        }
        if (op.t === 'court') {
            if (!flowMode) return false;
            const same = flowQueue.filter(m => matchKey(m) === op.key);
            if (same.some(m => m.status === 'done' && m.score1 === op.s1 && m.score2 === op.s2)) return true;
            let m = same.find(x => x.status === 'playing') || same.find(x => x.status === 'planned');
            if (!m) return false;
            if (m.status === 'planned') {
                // It was played here: put it on its court; whatever was waiting there goes back.
                const other = flowQueue.find(x => x.status === 'playing' && x.court === op.court);
                if (other) Object.assign(other, { status: 'planned', court: null, no: null, round: null, slot: null, pinCourt: null });
                if (flowMatchIds(m).some(id => busyIds().has(id))) return false;
                flowStart(m, op.court);
            }
            applyCourtResult(m, op.s1, op.s2);
            return true;
        }
        return true;
    }

    // Another device saved first: start from its copy and redo what was done here.
    function mergeTournament(local, remote) {
        const onScreen = tournamentId;
        const ops = local._ops || [];
        const base = remote.updatedAt;
        let dropped = 0, record = remote;
        if (ops.length) {
            merging = true;
            const active = activeTournamentId();
            const kept = [];
            opBuffer = [];
            loadEngine(remote);
            showEngine(remote);
            ops.forEach(op => {
                if (replayOp(op)) kept.push(op); else dropped++;
                opBuffer = [];
            });
            record = buildRecord();
            record._ops = kept;
            merging = false;
            rememberActive(active);
        }
        record._base = base;
        record._synced = !(record._ops && record._ops.length);
        if (ops.length) { const active = activeTournamentId(); restoreScreen(onScreen, local.id, record); rememberActive(active); }
        return { record, dropped };
    }

    // After merging, put back whatever tournament was loaded before.
    function restoreScreen(id, mergedId, mergedRecord) {
        const t = id === mergedId ? mergedRecord : getSavedTournaments().find(x => x.id === id);
        const screen = currentScreenId();
        if (t) { loadEngine(t); showEngine(t); }
        else { tournamentId = ''; participants = []; roundActiveMatches = []; matchHistoryLog = []; flowQueue = []; flowMode = false; }
        showOnly(screen);
    }

    const SCREEN_IDS = ['setup-screen', 'tournament-screen', 'vault-screen', 'archive-view-screen', 'players-screen', 'record-screen', 'live-video-screen'];
    const currentScreenId = () => SCREEN_IDS.find(x => !document.getElementById(x).classList.contains('hidden')) || 'setup-screen';
    const showOnly = id => SCREEN_IDS.forEach(x => document.getElementById(x).classList.toggle('hidden', x !== id));

    // The open tournament changed in storage (another device): redraw it, keeping typed scores.
    function reloadOpenTournament(id) {
        if (id !== tournamentId || currentScreenId() !== 'tournament-screen') return;
        const t = getSavedTournaments().find(x => x.id === id);
        if (!t || t._slim) return;
        const blocks = () => [...document.querySelectorAll('#courts-container .court-block')].map(el => ({
            key: [...el.querySelectorAll('.team-names')].map(n => n.textContent.trim()).join('|'),
            inputs: [...el.querySelectorAll('.score-input')]
        }));
        const typed = new Map(blocks().filter(b => b.inputs.some(i => i.value !== '')).map(b => [b.key, b.inputs.map(i => i.value)]));
        const tab = document.querySelector('#tournament-screen .tab-btn.active');
        const y = window.scrollY, was = isTournamentFinished;
        loadEngine(t);
        showEngine(t);
        appendHistoryView();
        if (tab && was === isTournamentFinished) switchTab(tab.id.replace('tab-', ''));
        blocks().forEach(b => { const v = typed.get(b.key); if (v) b.inputs.forEach((i, n) => { i.value = v[n]; }); });
        window.scrollTo(0, y);
    }
    window.mergeTournament = mergeTournament;
    window.reloadOpenTournament = reloadOpenTournament;

    // Finished tournaments can be reopened: the champion is cleared and play continues with the
    // next round. Finishing again crowns the leader at that point.
    function reopenTournament(ask = true) {
        if (!isTournamentFinished) return;
        if (ask !== false && !confirm("Reopen this tournament and keep playing? Scores so far are kept, and the champion is decided again when you finish.")) return;
        isTournamentFinished = false;
        logOp({ t: 'reopen' });
        if (format === 'americano' || format === 'team-americano') playingExtraRounds = true;
        // Extra rounds after a court-by-court tournament are played round by round.
        if (flowMode) { flowMode = false; roundActiveMatches = []; sittingOutThisRound = []; document.getElementById('round-active-container').classList.remove('flow-on'); }
        const lastPlayed = matchHistoryLog.length ? Math.max(...matchHistoryLog.map(r => r.round || 0)) : Math.max(0, currentRound - 1);
        if (lastPlayed >= currentRound || !roundActiveMatches || roundActiveMatches.length === 0) {
            currentRound = lastPlayed + 1;
            roundActiveMatches = [];
            sittingOutThisRound = [];
        }
        launchTournamentScreen();
        if (roundActiveMatches.length > 0) {
            document.getElementById('round-title').innerText = 'Round ' + currentRound;
            document.getElementById('multiplier-info').innerText = roundInfoText();
            renderRoundLayout();
            renderLeaderboard();
        } else {
            generateRound();
        }
        appendHistoryView();
        autoSaveCurrentTournament();
    }

    function deleteTournamentRecord(id) {
        const rec = getSavedTournaments().find(t => t.id === id);
        if (window.CloudSync && !CloudSync.mayDeleteTournament(rec)) { alert(CloudSync.MASTER_ONLY); return; }
        const everywhere = window.CloudSync && CloudSync.hasKey();
        const msg = everywhere
            ? "Permanently delete this tournament? It will also be removed from the online database and its results from player stats."
            : "Are you sure you want to permanently delete this tournament from your archives?";
        if (!confirm(msg)) return;
        let list = getSavedTournaments();
        list = list.filter(t => t.id !== id);
        if (id === activeTournamentId()) rememberActive(null);
        saveTournamentsToStorage(list);
        if (window.CloudSync) CloudSync.queueDelete(id);
        renderSavedTournamentsList();
    }

    function viewTournamentDetails(id) {
        const list = getSavedTournaments();
        const t = list.find(x => x.id === id);
        if (t) setThirdColumnHeader(t.format);
        if (!t) return;

        currentlyViewingArchiveId = id;
        document.getElementById('vault-screen').classList.add('hidden');
        document.getElementById('archive-view-screen').classList.remove('hidden');

        document.getElementById('view-archive-title').innerText = t.name;
        const roundsPlayed = t.totalRoundsPlayed !== undefined ? t.totalRoundsPlayed : (t.totalRounds || 0);
        document.getElementById('view-archive-meta').innerText = `${t.date} · ${t.format.toUpperCase().replace(/-/g, ' ')} · ${roundsPlayed} rounds`;

        let displayList = rankStandings(t.participants || t.players || [], t.format);

        document.getElementById('view-archive-leaderboard').closest('table').classList.toggle('is-hybrid', t.format === 'hybrid');
        document.getElementById('view-archive-leaderboard').closest('table').classList.toggle('no-rest', isAmericanoFormat(t.format));
        document.getElementById('view-archive-leaderboard').innerHTML = displayList.map((p, idx) => {
            const diff = shownDiff(actualPts(p), actualLost(p));
            const diffSign = diff > 0 ? '+' : '';
            const boxBadge = t.format === 'beat-the-box' ? `<span class="badge" style="background:var(--c-box); margin-left:6px;">Box ${p.currentBox || '-'}</span>` : '';
            const isWinner = t.isFinished && idx === 0;
            return `
                <tr style="${isWinner ? 'background: var(--gold-row);' : ''}">
                    <td><strong>${isWinner ? '👑 #1' : `#${idx + 1}`}</strong></td>
                    <td><strong>${p.name}</strong>${boxBadge}</td>
                    <td class="avg-col">${showPts(avgActual(p))}</td>
                    <td class="tot-col">${ptsCell(actualPts(p))}</td>
                    <td>${Math.round(winRate(p) * 100)}%</td>
                    ${thirdColumnCell(p, t.format, t.matchHistory, t.hybridState)}
                    <td style="color:var(--c-loss);">${ptsCell(actualLost(p))}</td>
                    <td style="font-weight:600; color:${diff >= 0 ? 'var(--c-pos)' : 'var(--c-loss)'};">${diffSign}${diff}</td>
                    <td>${p.roundsPlayed}</td>
                    <td style="color:var(--c-win); font-weight:600;">${p.wins || 0}</td>
                    <td style="color:var(--c-tie); font-weight:600;">${p.ties || 0}</td>
                    <td style="color:var(--c-loss); font-weight:600;">${p.losses || 0}</td>
                    <td style="color:var(--text-muted); font-weight:600;">${p.byeCount || 0}</td>
                    <td class="mm-col">${ptsCell(p.points)}</td>
                </tr>
            `;
        }).join('');

        const histContainer = document.getElementById('view-archive-history');
        if (!t.matchHistory || t.matchHistory.length === 0) {
            histContainer.innerHTML = t.historyPurgedAt
                ? '<p class="helper-text" style="text-align:center;">The match-by-match history was removed after 60 days to keep the database small. Final scores and standings are kept.</p>'
                : '<p style="color:var(--text-muted); text-align:center;">No match logs recorded.</p>';
            return;
        }

        let html = '';
        [...t.matchHistory].reverse().forEach(r => {
            html += `<div class="history-item">
                <div class="history-round-title">Round ${r.round} Results${r.type === 'challenge' ? ' · ⚡ Challenge round' : r.type === 'americano' ? ' · Americano mix' : ''}</div>`;
            
            r.matches.forEach(m => {
                html += `<div style="margin-bottom: 8px; border-bottom: 1px solid var(--line); padding-bottom: 4px;">
                    <div class="history-court-line">
                        <strong>Court ${m.playedOn || m.court}:</strong>
                        <span>${m.team1} <strong>(${m.score1})</strong> vs <strong>(${m.score2})</strong> ${m.team2}</span>
                    </div>
                    <div class="history-points-breakdown">
                        Multiplier ${m.mUsed}x: Team 1 = +${fmtPts(m.wScore1)} | Team 2 = +${fmtPts(m.wScore2)}
                    </div>
                </div>`;
            });

            if (!isAmericanoFormat(t.format) && r.byesApplied && r.byesApplied.length > 0) {
                html += `<div style="margin-top: 5px; font-size: 13px; color: var(--text-muted)">
                    <strong>Rests Awarded:</strong> ${r.byesApplied.map(b => b.name + ' (+' + fmtPts(b.pts) + ' via ' + b.calculation + ')').join(', ')}
                </div>`;
            }
            
            html += '</div>';
        });
        histContainer.innerHTML = html;
    }

    function resumeFromViewModal() {
        if (!currentlyViewingArchiveId) return;
        resumeTournamentById(currentlyViewingArchiveId, true);
    }

    function closeArchiveViewer() {
        currentlyViewingArchiveId = null;
        document.getElementById('archive-view-screen').classList.add('hidden');
        document.getElementById('vault-screen').classList.remove('hidden');
    }
