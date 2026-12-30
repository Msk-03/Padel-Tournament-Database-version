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

    // New tournament screen (Americano formats): how long it will take, and the late-player list.
    function updateEqualGamesInfo() {
        const fmt = document.getElementById('tournament-type').value;
        const box = document.getElementById('equal-games-box');
        if (!box) return;
        const show = fmt === 'americano' || fmt === 'team-americano';
        box.hidden = !show;
        if (!show) return;
        const n = parseInt(document.getElementById('participant-count').value) || 0;
        const courts = parseInt(document.getElementById('court-count').value) || 1;
        const perRound = Math.max(1, Math.min(courts, Math.floor(n / (fmt === 'americano' ? 4 : 2))));
        document.getElementById('equal-games-info').textContent = fmt === 'americano'
            ? `Everyone partners everyone once: ${americanoMatchCount(n)} matches, about ${Math.ceil(americanoMatchCount(n) / perRound)} rounds.`
                + (n % 4 > 1 ? ' One pair can’t be matched, so two players play one match fewer.' : '')
            : `${americanoPlan(n, courts, true, false).rounds} rounds. The highest average wins.`;
        renderLatePicker();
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

    // Champions' names; more than one when first place is shared.
    function winnerNames(list, fmt) {
        return Rating.winners(rankStandings(list, fmt), fmt).map(p => p.name);
    }

    function buildRecord() {
        const champions = winnerNames(participants || [], format);
        return {
            id: tournamentId,
            name: tournamentName,
            date: tournamentDate,
            format: format,
            maxPoints: maxPoints,
            totalCourts: totalCourts,
            currentRound: currentRound,
            totalRoundsPlayed: currentRound > 1 ? currentRound - 1 : 0,
            winner: champions.join(', ') || "-",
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
            lateIds: lateIds,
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
    /* Americano: every player partners every other player exactly once, then the tournament ends.
       (With 6, 7, 10, 11 … players the number of pairs is odd, so one pair can't be used and two
       players play one match fewer.) The schedule is first built for a good mix of opponents. Teams
       are then balanced by skill rating, only with changes that don't make that mix any worse. */

    // Skill used to balance teams: the rating, or the average of the rated players when unrated.
    function strengthOf(id) {
        const p = participants.find(x => x.id === id);
        if (p && typeof p.rating === 'number') return p.rating;
        const rated = participants.filter(x => typeof x.rating === 'number');
        return rated.length ? rated.reduce((n, x) => n + x.rating, 0) / rated.length : 5;
    }
    const teamGap = ids => (ids.length === 4 ? Math.abs(strengthOf(ids[0]) + strengthOf(ids[1]) - strengthOf(ids[2]) - strengthOf(ids[3])) : 0);
    const americanoMatchCount = n => Math.floor(n * (n - 1) / 4);

    // Cheapest way to group items into twos; with an odd number, one is left over.
    function cheapestGrouping(count, cost, skipCost) {
        const memo = new Map();
        const solve = (mask, canSkip) => {
            if (!mask) return { total: 0 };
            const id = mask * 2 + (canSkip ? 1 : 0);
            if (memo.has(id)) return memo.get(id);
            let i = 0;
            while (!(mask & (1 << i))) i++;
            const rest = mask & ~(1 << i);
            let best = null;
            if (canSkip) best = { total: skipCost(i) + solve(rest, false).total, i, j: -1, next: rest, skip: false };
            for (let j = i + 1; j < count; j++) {
                if (!(rest & (1 << j))) continue;
                const sub = solve(rest & ~(1 << j), canSkip);
                const total = cost(i, j) + sub.total;
                if (!best || total < best.total) best = { total, i, j, next: rest & ~(1 << j), skip: canSkip };
            }
            if (!best) best = { total: Infinity };
            memo.set(id, best);
            return best;
        };
        const groups = [];
        let left = -1, step = solve((1 << count) - 1, count % 2 === 1);
        const total = step.total;
        while (step.i !== undefined) {
            if (step.j < 0) left = step.i; else groups.push([step.i, step.j]);
            step = solve(step.next, step.skip);
        }
        return { groups, left, total };
    }

    // One complete rotation as a list of blocks (matches that can be played at the same time).
    function rotationAttempt(ids) {
        const order = [...ids].sort(() => Math.random() - 0.5);
        if (order.length % 2) order.push(null);
        const n = order.length, fixed = order[n - 1];
        const opp = new Map();
        const faced = (a, b) => opp.get(fpk(a, b)) || 0;
        // Facing someone twice is normal in a full rotation; a third time is strongly avoided.
        const oppCost = c => (c === 0 ? 0 : c === 1 ? 3 : 30 * (c - 1));
        const matchCost = (x, y) => x.reduce((t, a) => t + y.reduce((u, b) => u + oppCost(faced(a, b)), 0), 0) + Math.random();
        const blocks = [], spare = [], spareCount = new Map();
        const add = (x, y) => { x.forEach(a => y.forEach(b => opp.set(fpk(a, b), faced(a, b) + 1))); return [...x, ...y]; };
        const rounds = [...Array(n - 1).keys()].sort(() => Math.random() - 0.5);
        for (const r of rounds) {
            const pairs = [[order[r], fixed]];
            for (let k = 1; k < n / 2; k++) pairs.push([order[(r + k) % (n - 1)], order[(r - k + n - 1) % (n - 1)]]);
            const real = pairs.filter(p => p[0] !== null && p[1] !== null);
            const costs = real.map(x => real.map(y => (x === y ? 0 : matchCost(x, y))));
            const g = cheapestGrouping(real.length, (i, j) => costs[i][j],
                i => 1000 * real[i].reduce((t, id) => t + (spareCount.get(id) || 0), 0) + Math.random());
            blocks.push(g.groups.map(([i, j]) => add(real[i], real[j])));
            if (g.left >= 0) { spare.push(real[g.left]); real[g.left].forEach(id => spareCount.set(id, (spareCount.get(id) || 0) + 1)); }
        }
        // Pairs left over from each round make up the remaining matches.
        const want = Math.floor(spare.length / 2);
        let extra = null;
        for (let t = 0; t < 200 && !extra; t++) {
            const pool = [...spare].sort(() => Math.random() - 0.5), got = [];
            while (pool.length > 1) {
                const x = pool.shift();
                let best = -1, bc = Infinity;
                pool.forEach((y, i) => { if (!y.some(id => x.includes(id))) { const c = matchCost(x, y); if (c < bc) { bc = c; best = i; } } });
                if (best >= 0) got.push([x, pool.splice(best, 1)[0], bc]);
            }
            if (got.length === want) extra = got;
        }
        if (!extra) return null;
        extra.forEach(([x, y]) => blocks.push([add(x, y)]));
        return { blocks };
    }

    // How uneven the opponent mix is (lower is better): spread of the times two players meet, the
    // pairs who never meet, and the most any two meet.
    function opponentMix(blocks) {
        const count = new Map();
        blocks.forEach(b => b.forEach(m => opponentPairs(m).forEach(k => count.set(k, (count.get(k) || 0) + 1))));
        const n = participants.length, values = [...count.values()];
        const never = n * (n - 1) / 2 - values.length;
        return { spread: values.reduce((t, c) => t + (c - 2) ** 2, 0) + never * 4, never, max: Math.max(0, ...values) };
    }

    /* Make the teams in each match closer in skill without worsening the opponent mix. Two kinds of
       change, neither of which touches who partners whom how often: two players swap places in the
       whole schedule (the mix stays identical), or two matches in a block trade a pair (kept only if
       the mix is no worse than before balancing). */
    function balanceRotation(blocks) {
        const strength = new Map(participants.map(p => [p.id, strengthOf(p.id)]));
        const gap2 = m => (strength.get(m[0]) + strength.get(m[1]) - strength.get(m[2]) - strength.get(m[3])) ** 2;
        const matches = blocks.flat();
        let total = matches.reduce((t, m) => t + gap2(m), 0);
        if (total < 1e-9) return;
        const base = opponentMix(blocks);
        const count = new Map();
        const bump = (m, d) => opponentPairs(m).forEach(k => count.set(k, (count.get(k) || 0) + d));
        matches.forEach(m => bump(m, 1));
        const n = participants.length, ids = participants.map(p => p.id);
        const multi = blocks.filter(b => b.length > 1);
        let spread = base.spread, never = base.never;
        const t0 = Date.now();
        for (let step = 0; step < 200000 && (step % 256 || Date.now() - t0 < 500); step++) {
            if (step % 2 || !multi.length) {
                const a = ids[Math.floor(Math.random() * n)], b = ids[Math.floor(Math.random() * n)];
                if (a === b) continue;
                const swap = x => (x === a ? b : x === b ? a : x);
                let next = 0;
                for (const m of matches) next += gap2(m.map(swap));
                if (next < total - 1e-9) {
                    total = next;
                    matches.forEach(m => m.forEach((x, i) => { m[i] = swap(x); }));
                    count.clear(); matches.forEach(m => bump(m, 1));
                }
                continue;
            }
            const block = multi[Math.floor(Math.random() * multi.length)];
            const i = Math.floor(Math.random() * block.length), j = (i + 1 + Math.floor(Math.random() * (block.length - 1))) % block.length;
            const x = block[i], y = block[j], flip = Math.random() < 0.5;
            const u = [x[0], x[1], ...(flip ? [y[0], y[1]] : [y[2], y[3]])], v = [x[2], x[3], ...(flip ? [y[2], y[3]] : [y[0], y[1]])];
            const gain = gap2(x) + gap2(y) - gap2(u) - gap2(v);
            if (gain <= 1e-9) continue;
            // the effect of the trade on the opponent mix
            const delta = new Map();
            const note = (m, d) => opponentPairs(m).forEach(k => delta.set(k, (delta.get(k) || 0) + d));
            note(x, -1); note(y, -1); note(u, 1); note(v, 1);
            let s2 = spread, nv = never, tooMany = false;
            delta.forEach((d, k) => {
                if (!d) return;
                const c = count.get(k) || 0, e = c + d;
                const cost = q => (q === 0 ? 8 : (q - 2) ** 2); // never meeting: (0-2)² + 4
                s2 += cost(e) - cost(c);
                nv += (e === 0) - (c === 0);
                if (e > base.max) tooMany = true;
            });
            if (tooMany || s2 > base.spread || nv > base.never) continue;
            bump(x, -1); bump(y, -1); bump(u, 1); bump(v, 1);
            x.splice(0, 4, ...u); y.splice(0, 4, ...v);
            spread = s2; never = nv; total -= gain;
        }
    }

    // Put the matches into rounds of at most `courts` matches, in as few rounds as found.
    function packRounds(blocks, courts) {
        const chunked = [];
        blocks.forEach(b => { for (let i = 0; i < b.length; i += courts) chunked.push(b.slice(i, i + courts)); });
        const all = blocks.flat();
        const ideal = Math.ceil(all.length / courts);
        let best = chunked.filter(b => b.length);
        const t0 = Date.now();
        for (let attempt = 0; attempt < 5000 && best.length > ideal && Date.now() - t0 < 700; attempt++) {
            const pool = [...all], rem = new Map(), last = new Map(), rounds = [];
            pool.forEach(m => m.forEach(id => rem.set(id, (rem.get(id) || 0) + 1)));
            while (pool.length) {
                const scored = pool.map(m => [m.reduce((t, id) => t + rem.get(id) * 10 + (rounds.length - (last.has(id) ? last.get(id) : -1)) * 3
                    - (scheduleRestFirst.has(id) ? 8 : 0), 0) + Math.random() * (attempt % 5) * 12, m]).sort((a, b) => b[0] - a[0]);
                const used = new Set(), round = [];
                for (const [, m] of scored) {
                    if (round.length === courts || m.some(id => used.has(id))) continue;
                    round.push(m); m.forEach(id => used.add(id));
                }
                round.forEach(m => { pool.splice(pool.indexOf(m), 1); m.forEach(id => { rem.set(id, rem.get(id) - 1); last.set(id, rounds.length); }); });
                rounds.push(round);
            }
            if (rounds.length < best.length) best = rounds;
        }
        return best;
    }

    function buildStandardAmericanoSchedule() {
        const ids = participants.map(p => p.id);
        const courts = Math.min(totalCourts, Math.floor(ids.length / 4));
        let best = null, bestScore = Infinity;
        const t0 = Date.now();
        for (let attempt = 0; attempt < 400 && (!best || Date.now() - t0 < 600); attempt++) {
            const plan = rotationAttempt(ids);
            if (!plan) continue;
            const mix = opponentMix(plan.blocks), score = mix.spread + mix.max * 10;
            if (score < bestScore) { bestScore = score; best = plan; }
        }
        balanceRotation(best.blocks);
        const byId = new Map(participants.map(p => [p.id, p]));
        fullPrecomputedSchedule = packRounds(best.blocks, courts).map((round, r) => {
            const playing = new Set(round.flat());
            return {
                round: r + 1,
                matches: round.map((m, c) => ({ courtNum: c + 1, p1: byId.get(m[0]).name, p2: byId.get(m[1]).name, p3: byId.get(m[2]).name, p4: byId.get(m[3]).name, ids: [...m] })),
                byes: participants.filter(p => !playing.has(p.id))
            };
        });
    }


    /* ===================== Late players (Americano formats) =====================
       Matches are only reordered, never changed, so partners never repeat. Each match remembers the
       round it was drawn for (g). A match with a late player is held back and the other courts play.
       Held matches are played after the rest, or sooner where a court is empty and its players are
       free. Every "late" or "arrived" tap rearranges the round on court at once. */
    let lateIds = [];       // participant ids not here yet

    const isAmericanoFormat = (fmt = format) => fmt === 'americano' || fmt === 'team-americano';
    const matchIds = m => (m.ids && m.ids.length ? m.ids : [m.team1Id, m.team2Id]).filter(x => x !== undefined && x !== null);
    const nameOfId = id => { const p = participants.find(x => x.id === id); return p ? p.name : '?'; };
    const fpk = (a, b) => (a < b ? a + '-' + b : b + '-' + a);
    const opponentPairs = ids => (ids.length === 4 ? [[0, 2], [0, 3], [1, 2], [1, 3]].map(([a, b]) => fpk(ids[a], ids[b])) : []);
    const needsLate = m => matchIds(m).some(id => lateIds.includes(id));
    const hasSchedule = () => isAmericanoFormat() && !playingExtraRounds && fullPrecomputedSchedule.length >= currentRound;

    // Rearrange everything not yet scored, from the round on court onwards.
    function planRounds() {
        if (!hasSchedule()) return;
        const start = currentRound - 1;
        const ahead = fullPrecomputedSchedule.slice(start);
        ahead.forEach((r, i) => r.matches.forEach(m => { if (m.g === undefined) m.g = currentRound + i; }));
        // nothing late or moved: the schedule stands as drawn
        if (!lateIds.length && ahead.every((r, i) => r.matches.every(m => m.g === currentRound + i))) return;

        const onCourt = [];   // stays as it is: at most one match per court, nobody twice
        const seated = new Set();
        for (const m of ahead[0].matches) {
            if (needsLate(m) || onCourt.length >= totalCourts || matchIds(m).some(id => seated.has(id))) continue;
            onCourt.push(m);
            matchIds(m).forEach(id => seated.add(id));
        }
        const order = (a, b) => (a.g < currentRound) - (b.g < currentRound) || a.g - b.g;
        let pool = ahead.flatMap(r => r.matches).filter(m => !onCourt.includes(m)).sort(order);
        const rounds = [];

        // Add matches from `from` to a round while there is a free court and nobody plays twice.
        const fill = (round, from) => {
            const busy = new Set(round.flatMap(matchIds));
            for (const m of from) {
                if (round.length >= totalCourts) break;
                if (round.includes(m) || matchIds(m).some(id => busy.has(id))) continue;
                round.push(m);
                matchIds(m).forEach(id => busy.add(id));
            }
        };
        const take = round => { pool = pool.filter(m => !round.includes(m)); rounds.push(round); };

        // The round on court keeps its matches; empty courts are filled at once.
        const current = [...onCourt];
        fill(current, pool.filter(m => !needsLate(m)));
        take(current);
        // Later rounds: everything that can be played without the late players, then the rest.
        for (const waiting of [false, true]) {
            for (;;) {
                const open = pool.filter(m => needsLate(m) === waiting);
                if (!open.length) break;
                const round = [];
                fill(round, open);
                take(round);
            }
        }

        // Matches stay on their court; the others take the free court numbers.
        const used = new Set(onCourt.map(m => m.courtNum));
        let c = 1;
        current.filter(m => !onCourt.includes(m)).forEach(m => { while (used.has(c)) c++; m.courtNum = c; used.add(c); });
        current.sort((a, b) => a.courtNum - b.courtNum);
        rounds.slice(1).forEach(r => r.forEach((m, i) => { m.courtNum = i + 1; }));

        fullPrecomputedSchedule = fullPrecomputedSchedule.slice(0, start).concat(rounds.map((matches, i) => {
            const playing = new Set(matches.flatMap(matchIds));
            return { round: currentRound + i, matches, byes: participants.filter(p => !playing.has(p.id) && !lateIds.includes(p.id)) };
        }));
    }

    const typedByMatch = () => new Map(roundActiveMatches.map((m, i) => [matchKey(m), ['t1', 't2'].map(t => (document.getElementById(`score-${i}-${t}`) || {}).value || '')]));

    // Mark a player (or team) late, or arrived. The round on court is rearranged immediately.
    function setPlayerLate(id, late, ask = true) {
        if (isTournamentFinished || !hasSchedule() || late === lateIds.includes(id)) return;
        const typed = typedByMatch();
        const match = late && roundActiveMatches.find(m => matchIds(m).includes(id));
        if (ask && match && (typed.get(matchKey(match)) || []).some(v => v !== '')
            && !confirm(`${nameOfId(id)} is on court ${match.courtNum} and a score is typed there. Move that match to later?`)) return;
        lateIds = late ? [...lateIds, id] : lateIds.filter(x => x !== id);
        logOp({ t: 'late', id, late });
        planRounds();
        generateRound();
        roundActiveMatches.forEach((m, i) => (typed.get(matchKey(m)) || []).forEach((v, t) => {
            const el = document.getElementById(`score-${i}-t${t + 1}`);
            if (el) el.value = v;
        }));
        document.getElementById('btn-finish-crown-action').classList.toggle('hidden', !lateIds.length);
        if (!document.getElementById('content-upcoming').classList.contains('hidden')) renderUpcoming();
        autoSaveCurrentTournament();
    }

    // A round played on another copy, before this one's courts were rearranged: those matches were
    // played, so put them in the round on court. false if any of them has already been scored.
    function seatPlayed(keys) {
        const start = currentRound - 1;
        const pending = fullPrecomputedSchedule.slice(start).flatMap(r => r.matches);
        const played = keys.map(k => pending.find(m => matchKey(m) === k));
        if (!played.length || played.some(m => !m)) return false;
        const displaced = fullPrecomputedSchedule[start].matches.filter(m => !played.includes(m));
        const later = fullPrecomputedSchedule.slice(start + 1).map(r => ({ ...r, matches: r.matches.filter(m => !played.includes(m)) }));
        if (displaced.length) later.unshift({ round: 0, matches: displaced, byes: [] });
        const playing = new Set(played.flatMap(matchIds));
        const now = { round: currentRound, matches: played, byes: participants.filter(p => !playing.has(p.id) && !lateIds.includes(p.id)) };
        played.forEach((m, i) => { m.courtNum = i + 1; });
        fullPrecomputedSchedule = fullPrecomputedSchedule.slice(0, start)
            .concat([now], later.filter(r => r.matches.length).map((r, i) => ({ ...r, round: currentRound + 1 + i })));
        roundActiveMatches = now.matches;
        sittingOutThisRound = now.byes;
        return true;
    }

    // Under the courts: who isn't here yet, and marking someone late.
    function latePanel() {
        if (!hasSchedule()) return '';
        const unit = isTeamFormat() ? 'Teams' : 'Players';
        const chips = participants.filter(p => !lateIds.includes(p.id)).map(p => `<button class="late-chip" onclick="setPlayerLate(${p.id}, true)">${p.name}</button>`).join(' ');
        return `<div class="bye-list late-panel">
            ${lateIds.length ? `<p><strong>${unit} not here yet:</strong> ${lateIds.map(id => `<button class="late-chip is-late" onclick="setPlayerLate(${id}, false)" title="Mark as arrived">${nameOfId(id)} <span>✓ arrived</span></button>`).join(' ')}</p>` : ''}
            <details class="late-mark"><summary>Someone is late?</summary>
                <div class="late-pick-list">${chips}</div>
                <small>Their matches are held back until they arrive; the courts carry on with the players who are here.</small>
            </details>
        </div>`;
    }

    // A tournament saved in the old court-by-court mode carries on in rounds.
    function convertCourtByCourt(t) {
        const left = t.flowQueue.filter(m => m.status !== 'done').sort((a, b) => (a.status !== 'playing') - (b.status !== 'playing'));
        const last = (t.matchHistory || []).reduce((n, r) => Math.max(n, r.round || 0), 0);
        const rounds = Array.from({ length: last }, (_, i) => ({ round: i + 1, matches: [], byes: [] }));
        rounds.push({ round: last + 1, byes: [], matches: left.map((m, i) => ({
            courtNum: (i % totalCourts) + 1, p1: m.p1, p2: m.p2, p3: m.p3, p4: m.p4, ids: m.ids, team1Id: m.team1Id, team2Id: m.team2Id,
            g: last + 1 + Math.floor(i / totalCourts)
        })) });
        fullPrecomputedSchedule = rounds;
        currentRound = last + 1;
        planRounds();
    }

    // Setup screen: list of players who will arrive late (Americano formats).
    function renderLatePicker() {
        const box = document.getElementById('late-pick-setup');
        if (!box) return;
        const on = isAmericanoFormat(document.getElementById('tournament-type').value);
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
        lateIds = [];
        fullPrecomputedSchedule = [];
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
        
        // Titles won so far settle ties on average and win %; fixed for the whole tournament.
        const won = Rating.titles(getSavedTournaments(), isTeam);
        participants.forEach(p => { const n = won.get(Rating.key(p.name)); if (n) p.titles = n; });

        // Skill ratings are fixed for the whole tournament (individual formats).
        if (!isTeam) {
            const ratings = Rating.compute(getSavedTournaments());
            participants.forEach(p => { const r = ratings.get(Rating.key(p.name)); if (r && r.rating !== null) p.rating = r.rating; });
        }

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

        // Who is late (read now, so the schedule can rest them in the first rounds)
        const lateNamesAtStart = isAmericanoFormat(format) ? new Set([...document.querySelectorAll('#late-pick-names input:checked')].map(i => i.value.toLowerCase())) : new Set();
        scheduleRestFirst = new Set(participants.filter(p => lateNamesAtStart.has(p.name.toLowerCase())).map(p => p.id));

        // Build exact schedules with zero repeats
        equalGames = false; // the highest average wins, so match counts need not be level
        if (format === 'team-americano') {
            // The circle method is perfect while every pairing fits on court each round; with fewer
            // courts it would rest the same teams again and again, so use the balanced schedule.
            const n = participants.length;
            if (Math.floor(n / 2) <= totalCourts) buildTeamAmericanoSchedule();
            else buildBalancedTeamSchedule(americanoPlan(n, totalCourts, true, equalGames).rounds);
        } else if (format === 'americano') {
            buildStandardAmericanoSchedule();
        }

        // Remember the round each match was drawn for, then hold back the late players' matches.
        fullPrecomputedSchedule.forEach(r => r.matches.forEach(m => { m.g = r.round; }));
        lateIds = participants.filter(p => lateNamesAtStart.has(p.name.toLowerCase())).map(p => p.id);
        // the late ticks are for this tournament only
        document.querySelectorAll('#late-pick-names input:checked').forEach(i => { i.checked = false; });
        scheduleRestFirst = new Set();
        planRounds();
        if (lateIds.length && fullPrecomputedSchedule.length) fullPrecomputedSchedule[0].matches.forEach((m, i) => { m.courtNum = i + 1; });

        launchTournamentScreen();
        generateRound();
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
            if (isAmericanoFormat() && !playingExtraRounds && !lateIds.length) {
                finishActionBtn.classList.add('hidden');
            } else {
                finishActionBtn.classList.remove('hidden');
            }
        }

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

        planRounds();
        const maxAmericanoRounds = calculateTotalAmericanoRounds();
        let americanoInfoExtra = "";
        if (format === 'americano' || format === 'team-americano') {
            americanoInfoExtra = currentRound > maxAmericanoRounds ? ' (extra round, seeded by standings)'
                : lateIds.length ? ' (the number of rounds depends on when late players arrive)' : ` (Round ${currentRound} of ${maxAmericanoRounds})`;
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
        planRounds();
        if (isAmericanoFormat() && fullPrecomputedSchedule.length >= currentRound) {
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

        if (!roundActiveMatches.length && lateIds.length) {
            html += `<div class="bye-list"><strong>Every match left needs ${lateIds.map(nameOfId).join(', ')}.</strong> Tap “arrived” when they come, or finish the tournament.</div>`;
        }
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
                <small style="color:var(--text-muted)">${isAmericanoFormat() ? '' : 'Guaranteed to play next round. '}${isAmericanoFormat() ? 'No rest points: only points scored count, and the highest average wins.' : `Rest points (1.0x scores): your average points per match so far; no matches yet = half of the match points.${format === 'super-mexicano' ? ' Then times the multiplier of the court their current standing puts them on.' : ''}`}</small>
            </div>`;
        }

        container.innerHTML = html + latePanel();
        const submit = document.querySelector('#round-active-container .btn-submit');
        if (submit) submit.disabled = !roundActiveMatches.length;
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
        
        const ranked = rankStandings(participants, format);
        const champions = Rating.winners(ranked, format);
        const winner = champions[0];
        const podium = document.getElementById('leaderboard-champion-podium');
        if (winner && podium) {
            podium.classList.remove('hidden');
            const diff = shownDiff(actualPts(winner), actualLost(winner));
            const diffSign = diff > 0 ? '+' : '';
            const shared = champions.length > 1;
            const stats = shared
                ? `${Rating.average(avgActual(winner))} avg pts per match each`
                : `${Rating.average(avgActual(winner))} avg pts per match &nbsp;|&nbsp; Win ${Math.round(winRate(winner) * 100)}% &nbsp;|&nbsp; Diff: ${diffSign}${diff} &nbsp;|&nbsp; ${winner.wins}W - ${winner.ties}T - ${winner.losses}L`;
            podium.innerHTML = `
                <div class="champion-banner">
                    <h3>🏆 ${shared ? 'SHARED CHAMPIONS' : 'TOURNAMENT CHAMPION'} 🏆</h3>
                    ${champions.map(c => `<div class="champ-name">${c.name}</div>`).join('')}
                    <div class="champ-stats">${stats}</div>
                    ${podiumHtml(ranked)}
                    <button class="btn btn-sm btn-lime" data-share-podium onclick="document.querySelector('[data-share=live]').click()"><svg><use href="#i-share"/></svg>Share podium</button>
                    <button class="btn btn-sm btn-glass" onclick="reopenTournament()"><svg><use href="#i-refresh"/></svg>Reopen &amp; keep playing</button>
                </div>
            `;
        }
    }

    // Positions one to three on steps: second, first, third. With shared positions the step shows
    // the position, and everyone in the top three positions gets one.
    function podiumHtml(ranked) {
        const at = Rating.places(ranked, format);
        const top = ranked.map((p, i) => ({ p, n: at[i] })).filter(e => e.n <= 3);
        const order = top.length === 3 ? [top[1], top[0], top[2]] : top;
        const step = ({ p, n }) => `<div class="pod pod-${n}"><span class="pod-name">${p.name}</span><span class="pod-avg">${Rating.average(avgActual(p))} avg</span><b>${n}</b></div>`;
        return `<div class="podium">${order.map(step).join('')}</div>`;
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
        if (!roundScores.length) return;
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

        const best = Rating.streaks(matchHistoryLog, participants.map(p => p.name), isTeamFormat());
        const at = Rating.places(displayList, format);
        const tbody = document.getElementById('leaderboard-body');
        tbody.closest('table').classList.toggle('is-hybrid', format === 'hybrid');
        tbody.closest('table').classList.toggle('no-rest', isAmericanoFormat());
        tbody.innerHTML = displayList.map((p, idx) => {
            const diff = shownDiff(actualPts(p), actualLost(p));
            const diffSign = diff > 0 ? '+' : '';
            const boxBadge = format === 'beat-the-box' ? `<span class="badge" style="background:var(--c-box); margin-left:6px;">Box ${p.currentBox || '-'}</span>` : '';
            
            const isCrown = isTournamentFinished && at[idx] === 1;
            const rankBadge = isCrown ? '👑 #1' : `#${at[idx]}`;
            const rowStyle = isCrown ? 'background: var(--gold-row);' : '';

            return `
                <tr style="${rowStyle}">
                    <td><strong>${rankBadge}</strong></td>
                    <td><strong>${p.name}</strong>${Rating.badges(p.rating, best.get(p.name))}${boxBadge}</td>
                    <td class="avg-col">${Rating.average(avgActual(p))}</td>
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

        if ((format === 'americano' || format === 'team-americano') && fullPrecomputedSchedule && fullPrecomputedSchedule.length) {
            const future = fullPrecomputedSchedule.filter(r => r.round >= currentRound);
            intro.textContent = future.length ? `${future.length} round${future.length > 1 ? 's' : ''} left, including the one on court now.` : 'No rounds left.';
            list.innerHTML = future.map(rnd => {
                const byes = (rnd.byes || []).map(b => (b ? b.name : '')).filter(Boolean).join(', ');
                return box(`Round ${rnd.round}`, rnd.matches.map(m => line(`Court ${m.courtNum}`, m, needsLate(m) ? `waits for ${matchIds(m).filter(id => lateIds.includes(id)).map(nameOfId).join(', ')} (late)` : '')).join('') +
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

    // Drops a deleted tournament from the screen and memory, so nothing can save it again.
    function unloadTournament(id) {
        if (!id || id !== tournamentId) return false;
        const showing = !document.getElementById('tournament-screen').classList.contains('hidden');
        rememberActive(null);
        tournamentId = '';
        participants = [];
        roundActiveMatches = [];
        sittingOutThisRound = [];
        matchHistoryLog = [];
        isTournamentFinished = false;
        document.getElementById('tournament-screen').classList.add('hidden');
        return showing;
    }

    // Called by sync when another device has deleted a tournament.
    window.discardTournament = id => {
        if (!unloadTournament(id)) return;
        document.getElementById('setup-screen').classList.remove('hidden');
        if (window.showToast) window.showToast('This tournament was deleted on another device.');
    };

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
        unloadTournament(id);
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
                        <div class="archive-chips">${statusBadge}${(() => { const first = winnerNames(t.participants || [], t.format); const top = first.length && matchesPlayed(rankStandings(t.participants, t.format)[0]) ? first.join(', ') : ''; return top ? `<span class="badge-winner">${t.isFinished ? '🏆 ' : 'Leader: '}${top}</span>` : ''; })()}${t._synced ? '<span class="badge-cloud" title="Saved in the online database">☁ Saved online</span>' : ''}</div>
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
        lateIds = Array.isArray(t.lateIds) ? t.lateIds : [];
        roundSnapshots = Array.isArray(t.roundSnapshots) ? t.roundSnapshots : [];
        editLockRound = t.editLockRound || 0;
        editingRound = null;
        // Tournaments saved before raw scores were tracked: rebuild them as points minus earlier rest awards.
        participants.forEach(p => { p.rawPoints = getRawPoints(p, matchHistoryLog); });
        if (isAmericanoFormat()) participants.forEach(p => {
            p.points = p.rawPoints;
            if (typeof p.rawPointsLost === 'number') p.pointsLost = p.rawPointsLost;
        });
        if (t.flowMode && !t.isFinished && Array.isArray(t.flowQueue) && t.flowQueue.length) {
            roundSnapshots = [];
            t.roundActiveMatches = [];
            convertCourtByCourt(t);
        }
    }

    // Draw the tournament that is in the engine.
    function showEngine(t) {
        launchTournamentScreen();

        if (isTournamentFinished) {
            renderLeaderboard();
            displayTournamentFinishedState();
            switchTab('leaderboard');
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
        if (op.t === 'late') { setPlayerLate(op.id, op.late, false); return true; }
        if (op.t === 'round') {
            const keys = roundKeys();
            // Americano courts carry no multiplier, so the same matches on other courts still fit.
            const sorted = list => [...list].sort();
            if (currentRound === op.round && (sameList(keys, op.keys) || (isAmericanoFormat() && sameList(sorted(keys), sorted(op.keys))))) {
                applyRound(keys.map(k => op.scores[op.keys.indexOf(k)]));
                return true;
            }
            if (currentRound === op.round && hasSchedule() && seatPlayed(op.keys)) { applyRound(op.scores); return true; }
            const log = matchHistoryLog.find(r => r.round === op.round);
            return !!log && sameList(log.matches.map(m => [m.score1, m.score2]), op.scores);
        }
        return op.t !== 'court';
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
        else { tournamentId = ''; participants = []; roundActiveMatches = []; matchHistoryLog = []; lateIds = []; }
        showOnly(screen);
    }

    const SCREEN_IDS = ['setup-screen', 'tournament-screen', 'vault-screen', 'archive-view-screen', 'players-screen', 'analysis-screen', 'record-screen', 'live-video-screen'];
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
        unloadTournament(id);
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

        const best = Rating.streaks(t.matchHistory, displayList.map(p => p.name), isTeamFormat(t.format));
        const at = Rating.places(displayList, t.format);
        document.getElementById('view-archive-leaderboard').closest('table').classList.toggle('is-hybrid', t.format === 'hybrid');
        document.getElementById('view-archive-leaderboard').closest('table').classList.toggle('no-rest', isAmericanoFormat(t.format));
        document.getElementById('view-archive-leaderboard').innerHTML = displayList.map((p, idx) => {
            const diff = shownDiff(actualPts(p), actualLost(p));
            const diffSign = diff > 0 ? '+' : '';
            const boxBadge = t.format === 'beat-the-box' ? `<span class="badge" style="background:var(--c-box); margin-left:6px;">Box ${p.currentBox || '-'}</span>` : '';
            const isWinner = t.isFinished && at[idx] === 1;
            return `
                <tr style="${isWinner ? 'background: var(--gold-row);' : ''}">
                    <td><strong>${isWinner ? '👑 #1' : `#${at[idx]}`}</strong></td>
                    <td><strong>${p.name}</strong>${Rating.badges(p.rating, best.get(p.name))}${boxBadge}</td>
                    <td class="avg-col">${Rating.average(avgActual(p))}</td>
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
