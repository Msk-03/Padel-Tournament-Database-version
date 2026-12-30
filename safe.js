/* Cleans tournament data before it is shown or stored. Names and other text are placed into the
   page, so characters that could be read as HTML are removed, and values that must be numbers are
   forced to numbers. Used by the app, the shared standings page and the API. */
(function (g) {
    const NUMERIC = new Set(['round', 'court', 'courtNum', 'playedOn', 'pinCourt', 'slot', 'no', 'seq', 'team1Id', 'team2Id', 'score1', 'score2',
        'wScore1', 'wScore2', 'mUsed', 'pts', 'base', 'mult', 'points', 'pointsLost', 'rawPoints', 'rawPointsLost', 'roundsPlayed', 'wins',
        'ties', 'losses', 'byeCount', 'lastByeRound', 'currentBox', 'boxNum', 'maxPoints', 'totalCourts', 'currentRound',
        'totalRoundsPlayed', 'totalRounds', 'editLockRound', 'flowSeq', 'rating', 'titles', 'g']);
    const cleanText = s => String(s).replace(/[<>]/g, '').replace(/"/g, '\u201D');
    function walk(v, key, depth) {
        if (typeof v === 'string') {
            if (NUMERIC.has(key) || (key === 'id' && depth > 1 && !/^f\d+$/.test(v))) return Number(v) || 0;
            return cleanText(v);
        }
        if (Array.isArray(v)) {
            const numbers = key === 'ids' || key === 'lateIds' || key === 'lockedRounds';
            for (let i = 0; i < v.length; i++) v[i] = numbers ? Number(v[i]) || 0 : walk(v[i], key, depth);
            return v;
        }
        if (v && typeof v === 'object') {
            for (const k of Object.keys(v)) {
                const safeKey = cleanText(k), val = walk(v[k], safeKey, depth + 1);
                if (safeKey !== k) delete v[k];
                v[safeKey] = val;
            }
        }
        return v;
    }
    function cleanRecord(rec) {
        if (!rec || typeof rec !== 'object') return rec;
        walk(rec, '', 0);
        if (rec.id !== undefined && !/^[A-Za-z0-9_-]{1,80}$/.test(rec.id)) rec.id = String(rec.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) || 'invalid';
        if (rec.date && !/^\d{4}-\d{2}-\d{2}$/.test(rec.date)) rec.date = '';
        if (rec.format && !/^[a-z-]+$/.test(rec.format)) rec.format = 'americano';
        return rec;
    }
    g.cleanText = cleanText;
    g.cleanRecord = cleanRecord;
})(globalThis);
