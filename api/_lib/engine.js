// Draws a tournament on the server with the same engine as the app (app.js), so a tournament made from a
// sign-up list is exactly what "New tournament" would have made. The app's files are plain scripts that
// expect a browser: the few things they need from it are lent to them while they run.
import '../../safe.js';

let loaded = null;

async function withBrowser(run) {
  const had = 'window' in globalThis;
  if (!had) globalThis.window = globalThis;
  if (!globalThis.dispatchEvent) globalThis.dispatchEvent = () => true;
  try { return await run(); } finally { if (!had) delete globalThis.window; }
}

// cfg: { id, format, points, courts, name, date, names }. history: finished tournaments, for the skill
// ratings and the titles that settle ties. Returns the tournament as the app saves it.
export async function drawTournament(cfg, history) {
  return withBrowser(async () => {
    if (!loaded) loaded = (async () => {
      await import('../../rating.js');
      await import('../../analysis.js');
      await import('../../pairings.js');
      await import('../../app.js');
    })().catch(err => { loaded = null; throw err; });
    await loaded;
    // From here to the end nothing waits, so two requests can't mix.
    let list = history;
    globalThis.getSavedTournaments = () => list;
    globalThis.saveTournamentsToStorage = next => { list = next; };
    const problem = globalThis.startTournament(cfg);
    if (problem) return { problem };
    return { record: JSON.parse(JSON.stringify(list.find(t => t.id === cfg.id))) };
  });
}
