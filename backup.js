/* Excel backup (master key): every tournament as a tidy, presentation-ready workbook.
   Sheets: Overview · Player stats and Team stats (latest matches, then all time) · Tournaments · Final standings · Matches. */
window.Backup = (() => {
    const TEAM_FORMATS = ['team-mexicano', 'team-americano', 'beat-the-box'];
    const fmtName = f => String(f || '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const r1 = n => Math.round((Number(n) || 0) * 10) / 10;
    const r2 = n => Number(Rating.average(n));
    const whole = n => Math.round(Number(n) || 0);
    const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
    const SIDE = { left: 'Left', right: 'Right', both: 'Both' };
    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

    function ranked(t) {
        return rankStandings(t.participants || t.players || [], t.format);
    }
    const status = t => t.recorded ? 'Recorded' : t.isFinished ? 'Completed' : 'In progress';

    // span: 'latest' (each player's latest matches) or 'all' (every match)
    function careerSheet(kind, name, span) {
        const rows = Players.careerRows(kind, span), latest = span === 'latest';
        return {
            name: latest ? name : `${name} all time`, title: `${name} – ${latest ? `latest ${Analysis.MAX_MATCHES} matches` : 'all time'}`,
            subtitle: `Completed tournaments, from ${Analysis.MIN_MATCHES} matches.${latest ? ` Figures use the latest ${Analysis.MAX_MATCHES};` : ' Every match counts;'} titles, podiums and best finish are career totals, shared first places included. Ranked by average points per match, then win %, then difference. Every match counts as one to ${Analysis.SCALE} points.`,
            columns: [
                { header: 'Rank', width: 7, type: 'int' }, { header: kind === 'team' ? 'Team' : 'Player', width: 26 },
                ...(kind === 'team' ? [] : [{ header: 'Nickname', width: 16 }, { header: 'Side', width: 8 }]),
                { header: 'Events', width: 9, type: 'int' }, { header: 'Matches', width: 10, type: 'int' }, { header: 'Matches counted', width: 10, type: 'int' },
                { header: 'Won', width: 8, type: 'int' }, { header: 'Tied', width: 8, type: 'int' }, { header: 'Lost', width: 8, type: 'int' },
                { header: 'Win %', width: 9, type: 'pct' }, { header: 'Titles', width: 8, type: 'int' }, { header: 'Podiums', width: 10, type: 'int' },
                { header: `Pts won (to ${Analysis.SCALE})`, width: 12, type: 'int' }, { header: `Pts lost (to ${Analysis.SCALE})`, width: 12, type: 'int' }, { header: 'Diff', width: 9, type: 'int' },
                { header: 'Avg pts / match', width: 14, type: 'num2' }, { header: 'Best finish', width: 11 }, { header: 'Last played', width: 13, type: 'date' }
            ],
            rows: rows.map(r => [
                r.rank, r.name,
                ...(kind === 'team' ? [] : [r.profile && r.profile.nickname || '', r.profile && SIDE[r.profile.side] || '']),
                r.tournaments, r.played, ...(r.ranked
                    ? [r.counted, r.wins, r.ties, r.losses, Math.round(r.winPct * 10) / 1000, r.titles, r.podiums, whole(r.points), whole(r.lost), r.diff, r2(r.avg)]
                    : ['', '', '', '', '', r.titles, r.podiums, '', '', '', '']), r.best ? ordinal(r.best) : '', r.lastDate || ''
            ])
        };
    }

    function build() {
        const list = getSavedTournaments().slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        const hasTeams = list.some(t => TEAM_FORMATS.includes(t.format));
        const hasPlayers = list.some(t => !TEAM_FORMATS.includes(t.format));
        const generated = new Date().toLocaleString(undefined, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

        const tournaments = {
            name: 'Tournaments', title: 'Tournaments', subtitle: `${list.length} tournaments, newest first.`,
            columns: [
                { header: 'Date', width: 13, type: 'date' }, { header: 'Tournament', width: 32 }, { header: 'Format', width: 17 },
                { header: 'Status', width: 13 }, { header: 'Courts', width: 8, type: 'int' }, { header: 'Players / teams', width: 10, type: 'int' },
                { header: 'Rounds played', width: 10, type: 'int' }, { header: 'Points per match', width: 10, type: 'int' }, { header: 'Winner', width: 24 },
                { header: 'Saved online', width: 10 }, { header: 'Match history', width: 14 }
            ],
            rows: list.map(t => [
                t.date || '', t.name, fmtName(t.format), status(t), t.totalCourts || '', (t.participants || t.players || []).length,
                t.totalRoundsPlayed !== undefined ? t.totalRoundsPlayed : (t.totalRounds || 0), t.maxPoints || '',
                t.isFinished ? Rating.winners(ranked(t), t.format).map(p => p.name).join(', ') : '', t._synced ? 'Yes' : 'No',
                t.historyPurgedAt ? 'Removed (60 days)' : t.recorded ? 'Final table only' : 'Kept'
            ])
        };

        const standingsRows = [];
        list.forEach(t => { const table = ranked(t), at = Rating.places(table, t.format); table.forEach((p, i) => standingsRows.push([
            t.date || '', t.name, fmtName(t.format), at[i], p.name, r2(avgActual(p)), Math.round(winRate(p) * 1000) / 1000,
            whole(actualPts(p)), /americano/.test(t.format) ? '' : whole(p.points), whole(actualLost(p)), whole(actualPts(p)) - whole(actualLost(p)),
            matchesPlayed(p), p.wins || 0, p.ties || 0, p.losses || 0, p.byeCount || 0
        ])); });
        const standings = {
            name: 'Final standings', title: 'Final standings', subtitle: 'Every tournament’s table, ordered by average actual points per match, then win %, then titles won before it.',
            columns: [
                { header: 'Date', width: 13, type: 'date' }, { header: 'Tournament', width: 30 }, { header: 'Format', width: 16 },
                { header: 'Rank', width: 7, type: 'int' }, { header: 'Player / team', width: 26 }, { header: 'Avg pts / match', width: 11, type: 'num2' },
                { header: 'Win %', width: 8, type: 'pct' }, { header: 'Total pts', width: 10, type: 'int' }, { header: 'Matchmaking pts', width: 12, type: 'int' },
                { header: 'Points lost', width: 10, type: 'int' }, { header: 'Diff', width: 8, type: 'int' }, { header: 'Played', width: 8, type: 'int' },
                { header: 'Won', width: 7, type: 'int' }, { header: 'Tied', width: 7, type: 'int' }, { header: 'Lost', width: 7, type: 'int' }, { header: 'Rests', width: 7, type: 'int' }
            ],
            rows: standingsRows
        };

        const matchRows = [];
        list.forEach(t => (t.matchHistory || []).forEach(r => (r.matches || []).forEach(m => matchRows.push([
            t.date || '', t.name, r.round, r.type === 'challenge' ? 'Challenge' : r.type === 'americano' ? 'Americano mix' : '',
            m.court, m.team1, m.score1, m.score2, m.team2, Number(m.mUsed) || 1, r1(m.wScore1), r1(m.wScore2)
        ]))));
        const matches = {
            name: 'Matches', title: 'Match results', subtitle: `${matchRows.length} matches. Tournaments older than 60 days may have had their match history removed to save space.`,
            columns: [
                { header: 'Date', width: 13, type: 'date' }, { header: 'Tournament', width: 28 }, { header: 'Round', width: 8, type: 'int' },
                { header: 'Round type', width: 14 }, { header: 'Court', width: 7, type: 'int' }, { header: 'Team 1', width: 26 },
                { header: 'Score 1', width: 8, type: 'int' }, { header: 'Score 2', width: 8, type: 'int' }, { header: 'Team 2', width: 26 },
                { header: 'Multiplier', width: 10, type: 'num1' }, { header: 'Points 1', width: 9, type: 'num1' }, { header: 'Points 2', width: 9, type: 'num1' }
            ],
            rows: matchRows
        };

        const finished = list.filter(t => t.isFinished);
        const dates = list.map(t => t.date).filter(Boolean).sort();
        const playerSheet = hasPlayers ? careerSheet('player', 'Player stats', 'latest') : null, playersAll = hasPlayers ? careerSheet('player', 'Player stats', 'all') : null;
        const teamSheet = hasTeams ? careerSheet('team', 'Team stats', 'latest') : null, teamsAll = hasTeams ? careerSheet('team', 'Team stats', 'all') : null;
        const leader = playerSheet && playerSheet.rows.find(r => r[0] === 1);
        const overview = {
            name: 'Overview', title: 'PadelCenter backup', subtitle: `Generated ${generated}`, autoFilter: false, freezeHeader: false, zebra: true,
            columns: [{ header: 'Summary', width: 34 }, { header: 'Value', width: 30, type: 'int' }],
            rows: [
                ['Tournaments', list.length], ['Completed', finished.length], ['In progress', list.filter(t => !t.isFinished).length],
                ['Recorded from paper', list.filter(t => t.recorded).length],
                ['Players', playerSheet ? playerSheet.rows.length : 0], ['Teams', teamSheet ? teamSheet.rows.length : 0],
                ['Matches in this file', matchRows.length],
                ['First tournament', dates[0] || '–'], ['Latest tournament', dates[dates.length - 1] || '–'],
                ['Top ranked player', leader ? String(leader[1]) : '–'],
                ['Most titles', (() => { const rows = playerSheet ? Players.careerRows('player').filter(r => r.titles).sort((a, b) => b.titles - a.titles) : [], top = rows.filter(r => r.titles === rows[0].titles); return rows.length ? `${top.map(r => r.name).join(', ')} – ${rows[0].titles}` : '–'; })()]
            ]
        };
        return XlsxWriter.build([overview, playerSheet, playersAll, teamSheet, teamsAll, tournaments, standings, matches].filter(Boolean));
    }

    async function download() {
        if (!window.CloudSync || !CloudSync.isMaster()) { Kit.tell('Only the master can do this', 'Log in as the master, or use the master key.'); return false; }
        try { if (CloudSync.state.api === 'up') await CloudSync.syncNow(); } catch (e) {}
        const blob = build();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `PadelCenter-backup-${today()}.xlsx`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }

    return { build, download };
})();
