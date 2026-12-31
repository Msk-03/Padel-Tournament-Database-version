/* Padel Tournament Center – the engine: pairings, scoring, rest points, score corrections, saving and
   merging. It draws nothing. After every change it sends "padel:engine", and the pages (live.js,
   tournaments.js, home.js) draw themselves again.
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

    // Scores typed for the round on court, before it is finished: { "match key": [team 1, team 2] }.
    // They are saved with the tournament, so other devices and the Watch page see them.
    let draft = {};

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

    // Americano formats end by themselves after the full rotation; once reopened they keep going
    // (extra rounds seeded by standings) until you finish them by hand.
    let playingExtraRounds = false;
    // Score editing. Before each round is scored, the engine state is copied (roundSnapshots) so a past
    // round can be corrected: the tournament is replayed from that round with the same pairings.
    // Rounds up to editLockRound can no longer be edited (the tournament was saved and resumed more
    // than 15 minutes later, or finished). savedAt: when "Save & exit" was last pressed.
    let roundSnapshots = [];
    let editLockRound = 0;
    // Americano rounds are played in any order, so their locks are kept as a list of rounds.
    let lockedRounds = [];
    let savedAt = null;
    const EDIT_WINDOW_MS = 15 * 60 * 1000;

    function isTeamFormat(fmt = format) {
        return fmt === 'team-mexicano' || fmt === 'team-americano' || fmt === 'beat-the-box';
    }

    // Tells the pages that something changed. what: 'round' | 'score' | 'saved' | 'loaded' | 'finished' | 'closed'
    const announce = what => { if (!merging) window.dispatchEvent(new CustomEvent('padel:engine', { detail: what })); };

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
            totalRoundsPlayed: isAmericanoFormat() ? playedRounds().size : Math.max(lastPlayedRound(), currentRound - 1),
            winner: champions.join(', ') || "-",
            isFinished: isTournamentFinished,
            participants: participants,
            beatTheBoxPositions: beatTheBoxPositions,
            roundActiveMatches: roundActiveMatches,
            sittingOutThisRound: sittingOutThisRound,
            draft: Object.keys(draft).length ? { round: currentRound, scores: draft } : null,
            drafts: Object.keys(drafts).length ? drafts : null,
            matchHistory: matchHistoryLog,
            fullPrecomputedSchedule: fullPrecomputedSchedule,
            partnerCountMatrix: partnerCountMatrix,
            lastPartnerRound: lastPartnerRound,
            teamOpponentCount: teamOpponentCount,
            lastTeamOpponentRound: lastTeamOpponentRound,
            hybridState: hybridState,
            playingExtraRounds: playingExtraRounds,
            roundSnapshots: roundSnapshots,
            editLockRound: editLockRound,
            lockedRounds: lockedRounds,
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
        // Of the scores typed for rounds not finished yet, only the latest of each match matters.
        const all = [...(prev && prev._ops || []), ...opBuffer.splice(0)], latest = new Map(all.map((op, i) => [op.round + '|' + op.key, i]));
        const played = playedRounds(), waiting = n => (hasBracket() ? !played.has(n) : n === currentRound);
        const ops = all.filter((op, i) => op.t !== 'score' || (waiting(op.round) && latest.get(op.round + '|' + op.key) === i));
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

    /* ===================== The bracket (Americano formats) =====================
       Every round is drawn when the tournament is created, and they can be played in any order.
       currentRound is the round on the scoring page; `drafts` keeps the scores typed for the others. */
    let drafts = {};        // { round: { match: [score, score] } }
    const isAmericanoFormat = (fmt = format) => fmt === 'americano' || fmt === 'team-americano';
    const hasBracket = () => isAmericanoFormat() && !playingExtraRounds && fullPrecomputedSchedule.length > 0;
    const playedRounds = () => new Set(matchHistoryLog.map(r => r.round));
    // Numbers of the rounds still to be played.
    function openRounds() {
        if (!hasBracket()) return [];
        const played = playedRounds();
        return fullPrecomputedSchedule.filter(r => r.matches.length && !played.has(r.round)).map(r => r.round).sort((a, b) => a - b);
    }
    // Turns to another round, keeping the scores typed for the one left behind.
    function turnTo(round) {
        if (Object.keys(draft).length) drafts[currentRound] = draft; else delete drafts[currentRound];
        currentRound = round;
        draft = drafts[round] || {};
        delete drafts[round];
    }
    // The scorer picks a round. false if it can't be played (already played, or no such round).
    function chooseRound(round) {
        if (isTournamentFinished || !openRounds().includes(round)) return false;
        if (round === currentRound) return true;
        turnTo(round);
        generateRound();
        autoSaveCurrentTournament();
        return true;
    }
    // Rounds other than the one on the page that have scores typed but are not finished.
    const startedRounds = () => Object.keys(drafts).filter(n => Object.keys(drafts[n] || {}).length).map(Number).sort((a, b) => a - b);

    // Team Americano: enough rounds for every pair to meet every other once.
    const teamAmericanoRounds = n => (n % 2 === 0 ? n - 1 : n);

    function calculateTotalAmericanoRounds() {
        const count = participants.length;
        if (format === 'team-americano' || format === 'americano') {
            if (hasBracket()) return playedRounds().size + openRounds().length;
            return (count % 2 === 0) ? (count - 1) : count;
        }
        return 9999;
    }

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
                const sitting = [...teams].sort(() => Math.random() - 0.5).sort((a, b) =>
                    (rests[a.id] - rests[b.id]) || ((lastRest[a.id] === r - 1) - (lastRest[b.id] === r - 1))).slice(0, teams.length - active);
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
        const teams = [...participants];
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

    /* 2. Standard Americano: every player partners every other player once and meets nobody more than
       twice as an opponent (pairings.js). Teams are balanced by skill where that changes neither. */

    // Skill used to balance teams: the rating, or the average of the rated players when unrated.
    function strengthOf(id) {
        const p = participants.find(x => x.id === id);
        if (p && typeof p.rating === 'number') return p.rating;
        const rated = participants.filter(x => typeof x.rating === 'number');
        return rated.length ? rated.reduce((n, x) => n + x.rating, 0) / rated.length : 5;
    }
    function buildStandardAmericanoSchedule() {
        const byId = new Map(participants.map(p => [p.id, p]));
        fullPrecomputedSchedule = Pairings.draw(participants.map(p => p.id), totalCourts, strengthOf).map((round, r) => {
            const playing = new Set(round.flat());
            return {
                round: r + 1,
                matches: round.map((m, c) => ({ courtNum: c + 1, p1: byId.get(m[0]).name, p2: byId.get(m[1]).name, p3: byId.get(m[2]).name, p4: byId.get(m[3]).name, ids: [...m] })),
                byes: participants.filter(p => !playing.has(p.id))
            };
        });
    }

    // A tournament saved in the old court-by-court mode carries on in rounds.
    function convertCourtByCourt(t) {
        const left = t.flowQueue.filter(m => m.status !== 'done').sort((a, b) => (a.status !== 'playing') - (b.status !== 'playing'));
        const who = m => (m.ids && m.ids.length ? m.ids : [m.team1Id, m.team2Id]);
        let round = (t.matchHistory || []).reduce((n, r) => Math.max(n, r.round || 0), 0);
        fullPrecomputedSchedule = [];
        while (left.length) {
            const busy = new Set(), matches = [];
            for (let i = 0; i < left.length && matches.length < totalCourts;) {
                const m = left[i];
                if (who(m).some(id => busy.has(id))) { i++; continue; }
                who(m).forEach(id => busy.add(id));
                left.splice(i, 1);
                matches.push({ courtNum: matches.length + 1, p1: m.p1, p2: m.p2, p3: m.p3, p4: m.p4, ids: m.ids, team1Id: m.team1Id, team2Id: m.team2Id });
            }
            fullPrecomputedSchedule.push({ round: ++round, matches, byes: participants.filter(p => !busy.has(p.id)) });
        }
        currentRound = fullPrecomputedSchedule[0].round;
    }

    // Starts a tournament. cfg: { format, points, courts, name, date, names }.
    // Returns a sentence saying what is wrong, or '' when it has started.
    function startTournament(cfg) {
        const names = (cfg.names || []).map(cleanParticipantName).filter(Boolean);
        const isTeam = isTeamFormat(cfg.format), unit = isTeam ? 'pairs' : 'players';
        const minRequired = cfg.courts * (isTeam ? 2 : 4);
        if (names.length < minRequired) return `Pick at least ${minRequired} ${unit} for ${cfg.courts} ${cfg.courts === 1 ? 'court' : 'courts'}.`;
        if (cfg.format === 'hybrid' && names.length > cfg.courts * 4 + 3) return `${formatTitleName('hybrid')} takes at most ${cfg.courts * 4 + 3} players on ${cfg.courts} ${cfg.courts === 1 ? 'court' : 'courts'}.`;
        if (cfg.format === 'americano' && names.length > Pairings.MAX) return `${formatTitleName('americano')} takes at most ${Pairings.MAX} players.`;
        if (new Set(names.map(n => n.toLowerCase())).size !== names.length) return `Every ${isTeam ? 'pair' : 'player'} needs a different name.`;

        playingExtraRounds = false;
        roundSnapshots = []; editLockRound = 0; lockedRounds = []; savedAt = null;
        draft = {}; drafts = {};
        fullPrecomputedSchedule = [];
        format = cfg.format;
        maxPoints = cfg.points;
        totalCourts = cfg.courts;
        tournamentDate = cfg.date;
        tournamentName = cleanText(cfg.name || '').trim() || formatTitleName(format);
        isTournamentFinished = false;

        tournamentId = cfg.id || "tourney_" + Date.now();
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

        // Build exact schedules with zero repeats
        if (format === 'team-americano') {
            // The circle method is perfect while every pairing fits on court each round; with fewer
            // courts it would rest the same teams again and again, so use the balanced schedule.
            const n = participants.length;
            if (Math.floor(n / 2) <= totalCourts) buildTeamAmericanoSchedule();
            else buildBalancedTeamSchedule(teamAmericanoRounds(n));
        } else if (format === 'americano') {
            buildStandardAmericanoSchedule();
        }

        rememberActive(tournamentId);
        generateRound();
        autoSaveCurrentTournament();
        announce('loaded');
        return '';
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
    // One line about the round on court, when there is something to know. Plain words.
    function roundNote() {
        if (format === 'hybrid') {
            const st = hybridState || {};
            if (st.roundType === 'americano') return `Mixed courts and new partners for the first ${HYBRID_AMERICANO_ROUNDS} rounds.`;
            if (st.roundType === 'challenge') return `Challenge round: strong players partner weaker ones.${st.challengeRound > 0 ? ` ${st.lastGroupsChanged || 0} of ${totalCourts} groups have changed so far.` : ''}`;
            return 'Paired from the standings. Nobody has the same partner twice in a row.';
        }
        if (format === 'super-mexicano' && totalCourts > 1) return currentRound < SUPER_MEXICANO_FROM_ROUND
            ? `Every court counts the same until round ${SUPER_MEXICANO_FROM_ROUND}.` : 'Higher courts count more when the next round is paired.';
        if (format === 'beat-the-box') return 'Winners move up a box, losers move down.';
        if (isAmericanoFormat()) {
            if (playingExtraRounds) return 'Extra round, paired from the standings.';
            return '';   // the list of rounds says it
        }
        return '';
    }

    function generateRound(what = 'round') {
        if (isTournamentFinished) return;
        if (format === 'hybrid') { buildHybridRound(); announce(what); return; }

        const isTeam = isTeamFormat();

        // Americano formats: the round was drawn when the tournament was created.
        const open = openRounds();
        if (open.length) {
            if (!open.includes(currentRound)) turnTo(open.find(n => n > currentRound) || open[0]);
            const planned = fullPrecomputedSchedule.find(r => r.round === currentRound);
            roundActiveMatches = planned.matches;
            sittingOutThisRound = planned.byes || [];
            announce(what);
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

        announce('round');
    }

    /* ---------- scores of the round on court ---------- */
    const draftOf = m => draft[matchKey(m)] || null;
    // The first match on court without a score, or -1.
    const missingScore = () => roundActiveMatches.findIndex(m => !draftOf(m));
    let draftTimer = null;
    // Sets one side (team 1 or 2); the other side gets the rest of the points. null empties both.
    function setScore(index, team, value) {
        const m = roundActiveMatches[index];
        if (!m || isTournamentFinished) return;
        const key = matchKey(m), v = value === null ? null : Math.max(0, Math.min(maxPoints, Math.round(value)));
        const next = v === null ? null : team === 1 ? [v, maxPoints - v] : [maxPoints - v, v];
        if (sameList(next, draftOf(m))) return;
        if (next) draft[key] = next; else delete draft[key];
        opBuffer = opBuffer.filter(op => !(op.t === 'score' && op.key === key));
        logOp({ t: 'score', round: currentRound, key, score: next });
        clearTimeout(draftTimer);
        draftTimer = setTimeout(() => { draftTimer = null; autoSaveCurrentTournament(); }, 500);
        announce('score');
    }

    // Ends the tournament now, with the leader as champion. Nothing to win without a match.
    function manualFinishTournament() {
        if (!matchHistoryLog.length) return false;
        triggerTournamentFinish(false);
        return true;
    }

    function triggerTournamentFinish(isAutoCompleted = false) {
        if (!isAutoCompleted) logOp({ t: 'finish' });
        if (format === 'hybrid') { hybridSettlePending(); if (hybridState) hybridState.frozenPoints = null; }
        isTournamentFinished = true;
        draft = {}; drafts = {};
        lockPlayedRounds();
        autoSaveCurrentTournament();
        announce('finished');
    }

    function submitRound() {
        if (!roundActiveMatches.length || missingScore() >= 0) return false;
        applyRound(roundActiveMatches.map(m => draftOf(m).slice()));
        return true;
    }

    function applyRound(roundScores) {
        logOp({ t: 'round', round: currentRound, keys: roundKeys(), scores: roundScores });
        applyRoundScores(roundScores);
        draft = {};

        // Americano formats end by themselves when every round has been played.
        if (hasBracket() ? !openRounds().length : isAmericanoFormat() && !playingExtraRounds && currentRound >= calculateTotalAmericanoRounds()) {
            triggerTournamentFinish(true);
            return;
        }

        if (!hasBracket()) currentRound++;   // otherwise the next round not played yet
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
        roundSnapshots = roundSnapshots.filter(sn => (hasBracket() ? sn.currentRound !== currentRound : sn.currentRound < currentRound));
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
    const isLocked = round => round <= editLockRound || lockedRounds.includes(round);
    function canEditRound(round) {
        return !isTournamentFinished && !isLocked(round) && roundSnapshots.some(sn => sn.currentRound === round);
    }
    // Lock every round played so far (scores can no longer be edited) and drop their snapshots.
    function lockPlayedRounds() {
        if (hasBracket()) lockedRounds = [...new Set([...lockedRounds, ...playedRounds()])];
        else editLockRound = Math.max(editLockRound, lastPlayedRound());
        roundSnapshots = roundSnapshots.filter(sn => !isLocked(sn.currentRound));
    }

    // Correct the scores of a round already played. The tournament is replayed from that round with
    // the same pairings and rests, so totals, rest points, multipliers and boxes all follow the new
    // scores. The round on court now keeps its pairings.
    function editRoundScores(round, newScores) {
        if (!canEditRound(round)) return false;
        const idx = roundSnapshots.findIndex(sn => sn.currentRound === round);
        const replay = roundSnapshots.slice(idx).map(sn => JSON.parse(JSON.stringify(sn)));
        const logs = new Map(matchHistoryLog.map(r => [r.round, r]));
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

        const edited = logs.get(round);
        logOp({ t: 'edit', round, keys: edited.matches.map(m => m.team1 + '|' + m.team2), scores: newScores });
        autoSaveCurrentTournament();
        announce('round');
        return true;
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

    /* ---------- corrections by the master ----------
       Rounds that are locked, also those of finished tournaments, can't be replayed. There the totals follow
       the new scores directly; who met whom, rest points and multipliers stay as they were. */
    const roundOf = (t, round) => (t.matchHistory || []).findIndex(r => r.round === round);
    const logKeys = log => log.matches.map(m => m.team1 + '|' + m.team2);
    // t: a saved tournament, or what the engine holds. false = it doesn't fit; then nothing is changed.
    function correctRound(t, round, scores) {
        const at = roundOf(t, round), history = t.matchHistory || [], log = history[at], people = t.participants || t.players || [];
        if (!log || log.matches.length !== scores.length) return false;
        const team = isTeamFormat(t.format), names = side => (team ? [side] : String(side).split(' & '));
        if (log.matches.some(m => [...names(m.team1), ...names(m.team2)].some(n => !people.some(p => p.name === n)))) return false;
        const result = (a, b) => (a > b ? 'wins' : a < b ? 'losses' : 'ties');
        // The table as it is now, and as it was before each later round that can still be replayed.
        const tables = [{ people, boxes: t.beatTheBoxPositions, upTo: history.length }, ...(t.roundSnapshots || []).filter(sn => sn.historyLen > at).map(sn => ({ people: sn.participants, boxes: sn.beatTheBoxPositions, upTo: sn.historyLen }))];
        tables.forEach(x => x.people.forEach(p => { p.rawPoints = getRawPoints(p, history.slice(0, x.upTo)); }));
        log.matches.forEach((m, i) => {
            const [a, b] = scores[i], x = Number(m.mUsed) || 1, box = Number(m.court) || 1;
            if (a === m.score1 && b === m.score2) return;
            [[m.team1, m.score1, m.score2, a, b], [m.team2, m.score2, m.score1, b, a]].forEach(([side, won, lost, newWon, newLost]) => names(side).forEach(n => tables.forEach(({ people, boxes, upTo }) => {
                const p = people.find(y => y.name === n);
                if (!p) return;
                p[result(won, lost)]--; p[result(newWon, newLost)] = (p[result(newWon, newLost)] || 0) + 1;
                p.rawPoints += newWon - won; if (typeof p.rawPointsLost === 'number') p.rawPointsLost += newLost - lost;
                p.points = exactPts(p.points + (newWon - won) * x); p.pointsLost = exactPts(p.pointsLost + (newLost - lost) * x);
                // Beat the Box: the box after someone's last match depends on who won it.
                if (t.format !== 'beat-the-box' || history.slice(at + 1, upTo).some(r => r.matches.some(y => y.team1 === n || y.team2 === n))) return;
                p.currentBox = newWon > newLost ? Math.max(1, box - 1) : newWon < newLost ? Math.min(t.totalCourts || 1, box + 1) : box;
                if (boxes) boxes[p.id] = p.currentBox;
            })));
            Object.assign(m, { score1: a, score2: b, wScore1: exactPts(a * x), wScore2: exactPts(b * x) });
        });
        return true;
    }
    // Changes a saved tournament without opening it. change(t) returns the action to remember, or null.
    function changeSaved(id, change) {
        if (draftTimer && id === tournamentId) { clearTimeout(draftTimer); draftTimer = null; autoSaveCurrentTournament(); }
        const list = getSavedTournaments(), t = list.find(x => x.id === id), op = t && !t._slim && change(t);
        if (!op) return false;
        t.winner = winnerNames(t.participants || [], t.recorded ? 'recorded' : t.format).join(', ') || '-';
        t.updatedAt = new Date().toISOString();
        delete t._synced;
        if (window.CloudSync && CloudSync.hasKey()) t._ops = [...(t._ops || []), { ...op, uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7) }].slice(-200);
        saveTournamentsToStorage(list);
        reloadOpenTournament(id);
        if (window.CloudSync) CloudSync.queueSave();
        return true;
    }
    // keys: the matches the scores belong to.
    const correctScores = (id, round, keys, scores) => changeSaved(id, t => {
        const log = t.matchHistory[roundOf(t, round)];
        return log && sameList(logKeys(log), keys) && correctRound(t, round, scores) ? { t: 'correct', round, keys, scores } : null;
    });
    // The final table of a tournament that has no matches.
    const correctTable = (id, fields) => changeSaved(id, t => { Object.assign(t, fields); return { t: 'table', fields }; });

    // "Save and exit": from now on, scores already saved can be corrected for 15 minutes only.
    function exitTournament() {
        if (!tournamentId) return;
        savedAt = new Date().toISOString();
        autoSaveCurrentTournament();
        unloadTournament(tournamentId);
    }

    // Takes a tournament out of memory (it stays saved unless it was deleted).
    function unloadTournament(id) {
        if (!id || id !== tournamentId) return false;
        clearTimeout(draftTimer); draftTimer = null;
        rememberActive(null);
        tournamentId = '';
        participants = [];
        roundActiveMatches = [];
        sittingOutThisRound = [];
        matchHistoryLog = [];
        draft = {}; drafts = {};
        isTournamentFinished = false;
        announce('closed');
        return true;
    }

    // Called by sync when another device has deleted a tournament.
    window.discardTournament = id => {
        if (unloadTournament(id) && window.showToast) window.showToast('This tournament was deleted on another device.');
    };

    // Deletes a tournament from this device and, with master access, from the database.
    function deleteTournament(id) {
        if (id === activeTournamentId()) rememberActive(null);
        clearTimeout(draftTimer); draftTimer = null;
        saveTournamentsToStorage(getSavedTournaments().filter(t => t.id !== id));
        if (window.CloudSync) CloudSync.queueDelete(id);
        unloadTournament(id);
        announce('closed');
    }

    /* ---------- opening a saved tournament ---------- */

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
        roundSnapshots = Array.isArray(t.roundSnapshots) ? t.roundSnapshots : [];
        editLockRound = t.editLockRound || 0;
        lockedRounds = Array.isArray(t.lockedRounds) ? [...t.lockedRounds] : [];
        drafts = t.drafts && !isTournamentFinished ? JSON.parse(JSON.stringify(t.drafts)) : {};
        draft = t.draft && t.draft.round === currentRound && t.draft.scores && !isTournamentFinished ? { ...t.draft.scores } : {};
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

    // The round on court of the tournament just loaded: as saved, or drawn now.
    function showEngine(t) {
        if (isTournamentFinished) return announce('loaded');
        if (openRounds().length) return generateRound('loaded');
        if (t.roundActiveMatches && t.roundActiveMatches.length > 0) {
            roundActiveMatches = t.roundActiveMatches;
            sittingOutThisRound = t.sittingOutThisRound || [];
            announce('loaded');
        } else generateRound();
    }

    // Opens a saved tournament. restore: the page was reloaded while it was open (not a "Save and exit").
    // Resolves to '' or a sentence saying why it could not be opened.
    async function openTournament(id, { reopen = false, restore = false } = {}) {
        let t = getSavedTournaments().find(x => x.id === id);
        if (!t) return 'This tournament is not on this device.';
        if (id === tournamentId && participants.length && !reopen) return '';
        // Finished tournaments may be trimmed on this device to save space; fetch the full copy first.
        if (t._slim) {
            if (!window.CloudSync || !await CloudSync.loadFull(id)) return 'This tournament’s full data is in the online database. Connect to the internet to open it.';
            t = getSavedTournaments().find(x => x.id === id);
        }
        if (draftTimer) { clearTimeout(draftTimer); draftTimer = null; autoSaveCurrentTournament(); }
        opBuffer = [];
        loadEngine(t);
        // Scores stay editable if the tournament is opened within 15 minutes of being saved
        // (or of its last change, if it was never explicitly saved); otherwise they are locked.
        const lastSave = Date.parse(t.savedAt || t.updatedAt || 0) || 0;
        const lockOnResume = !restore && !t.isFinished && Date.now() - lastSave > EDIT_WINDOW_MS;
        savedAt = null;
        rememberActive(id);
        showEngine(t);
        if (lockOnResume) { lockPlayedRounds(); autoSaveCurrentTournament(); }
        if (reopen && isTournamentFinished) reopenTournament();
        return '';
    }

    /* ---------- changes from other devices ---------- */
    const roundKeys = () => roundActiveMatches.map(matchKey);
    const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    let merging = false;

    // The round of this action was already saved with the same scores.
    const samePlayed = op => { const log = matchHistoryLog.find(r => r.round === op.round); return !!log && sameList(log.matches.map(m => [m.score1, m.score2]), op.scores); };
    // Redo one action on the tournament in the engine. false = it no longer fits.
    function replayOp(op) {
        if (op.t === 'finish') { if (!isTournamentFinished) triggerTournamentFinish(false); return true; }
        if (op.t === 'reopen') { if (isTournamentFinished) reopenTournament(); return true; }
        if (op.t === 'edit') {
            const log = matchHistoryLog.find(r => r.round === op.round);
            if (!log || !sameList(log.matches.map(m => m.team1 + '|' + m.team2), op.keys)) return false;
            if (!canEditRound(op.round)) return false;
            return editRoundScores(op.round, op.scores);
        }
        if (op.t === 'correct') {
            const log = matchHistoryLog.find(r => r.round === op.round);
            return !!log && sameList(logKeys(log), op.keys) && correctRound({ format, totalCourts, participants, matchHistory: matchHistoryLog, roundSnapshots, beatTheBoxPositions }, op.round, op.scores);
        }
        if (isTournamentFinished) return false;
        if (op.t === 'late') return true;   // from versions before 2.1
        // Americano: turn to the round it was about, then back.
        if (hasBracket() && (op.t === 'score' || op.t === 'round') && op.round !== currentRound) {
            if (!openRounds().includes(op.round)) return op.t === 'score' || samePlayed(op);
            const was = currentRound;
            turnTo(op.round); generateRound();
            const fits = replayOp(op);
            if (!isTournamentFinished && openRounds().includes(was)) { turnTo(was); generateRound(); }
            return fits;
        }
        if (op.t === 'score') {
            if (op.round !== currentRound || !roundKeys().includes(op.key)) return op.round < currentRound;   // that round is over
            if (op.score) draft[op.key] = op.score; else delete draft[op.key];
            return true;
        }
        if (op.t === 'round') {
            const keys = roundKeys();
            // Americano courts carry no multiplier, so the same matches on other courts still fit.
            const sorted = list => [...list].sort();
            if (currentRound === op.round && (sameList(keys, op.keys) || (isAmericanoFormat() && sameList(sorted(keys), sorted(op.keys))))) {
                applyRound(keys.map(k => op.scores[op.keys.indexOf(k)]));
                return true;
            }
            return samePlayed(op);
        }
        return op.t !== 'court';
    }

    // Another device saved first: start from its copy and redo what was done here.
    function mergeTournament(local, remote) {
        const onScreen = tournamentId, onRound = currentRound;
        const ops = local._ops || [];
        const base = remote.updatedAt;
        let dropped = 0, record = remote;
        const tables = ops.filter(op => op.t === 'table');
        if (tables.length) {
            // A final table without matches: the last correction counts as a whole.
            record = { ...remote, ...tables[tables.length - 1].fields, updatedAt: new Date().toISOString(), _ops: tables.slice(-1) };
            record.winner = winnerNames(record.participants, record.recorded ? 'recorded' : record.format).join(', ') || '-';
        } else if (ops.length) {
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
        if (ops.length && !tables.length) { const active = activeTournamentId(); restoreScreen(onScreen, local.id, record, onRound); rememberActive(active); }
        return { record, dropped };
    }

    // After merging, put back whatever tournament was loaded before.
    function restoreScreen(id, mergedId, mergedRecord, round) {
        const t = id === mergedId ? mergedRecord : getSavedTournaments().find(x => x.id === id);
        if (t) { loadEngine(t); stayOn(round); showEngine(t); }
        else { tournamentId = ''; participants = []; roundActiveMatches = []; matchHistoryLog = []; draft = {}; drafts = {}; announce('closed'); }
    }

    // Two people can score different rounds: each stays on the round they had open, unless it was played.
    function stayOn(round) { if (!isTournamentFinished && round !== currentRound && openRounds().includes(round)) turnTo(round); }

    // The open tournament changed in storage (another device): take it over.
    function reloadOpenTournament(id) {
        if (id !== tournamentId) return;
        const t = getSavedTournaments().find(x => x.id === id);
        if (!t || t._slim) return;
        const round = currentRound;
        loadEngine(t);
        stayOn(round);
        showEngine(t);
    }
    window.mergeTournament = mergeTournament;
    window.startTournament = startTournament;   // the server draws tournaments with it too (api/_lib/engine.js)
    window.reloadOpenTournament = reloadOpenTournament;

    // Finished tournaments can be reopened: the champion is cleared and play continues with the
    // next round. Finishing again crowns the leader at that point.
    function reopenTournament() {
        if (!isTournamentFinished) return;
        isTournamentFinished = false;
        logOp({ t: 'reopen' });
        // Ended before every round was played: carry on with those. Otherwise extra rounds follow.
        if (isAmericanoFormat() && !openRounds().length) playingExtraRounds = true;
        if (hasBracket()) { generateRound(); autoSaveCurrentTournament(); return; }
        // Extra rounds after a court-by-court tournament are played round by round.
        const lastPlayed = matchHistoryLog.length ? Math.max(...matchHistoryLog.map(r => r.round || 0)) : Math.max(0, currentRound - 1);
        if (lastPlayed >= currentRound || !roundActiveMatches || roundActiveMatches.length === 0) {
            currentRound = lastPlayed + 1;
            roundActiveMatches = [];
            sittingOutThisRound = [];
        }
        if (roundActiveMatches.length > 0) announce('round'); else generateRound();
        autoSaveCurrentTournament();
    }
