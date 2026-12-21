/* App shell: navigation (sidebar + phone bottom bar), light/dark theme, page header,
   summary tiles, live/archive metrics, online-database dialog, PWA install. Engine lives in app.js. */
(() => {
  const $ = id => document.getElementById(id);
  const SCREENS = ['home-screen', 'ranks-screen', 'setup-screen', 'tournament-screen', 'vault-screen', 'archive-view-screen', 'players-screen', 'record-screen'];
  const NAV_OF = { 'home-screen': 'home', 'ranks-screen': 'ranks', 'setup-screen': 'setup', 'tournament-screen': 'live', 'vault-screen': 'vault', 'archive-view-screen': 'vault', 'players-screen': 'players', 'record-screen': 'record' };
  const TITLES = {
    'home-screen': ['Home', ''],
    'ranks-screen': ['Rankings', ''],
    'setup-screen': ['New tournament', 'Choose a format, courts and players'],
    'tournament-screen': ['Live tournament', 'Enter scores court by court, then submit the round'],
    'vault-screen': ['Tournaments', 'Resume, review or delete saved tournaments'],
    'archive-view-screen': ['Tournament details', 'Final standings and match log'],
    'players-screen': ['Player stats', 'Career records across every tournament'],
    'record-screen': ['Record a past tournament', 'Add an old tournament from its final table']
  };
  const icon = name => `<svg><use href="#i-${name}"/></svg>`;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let lastScreen = null;

  const current = () => SCREENS.find(id => !$(id).classList.contains('hidden')) || 'home-screen';
  const hasLive = () => typeof participants !== 'undefined' && participants.length > 0;
  const saved = () => { try { return getSavedTournaments(); } catch (e) { return []; } };
  function showScreen(id) { SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== id)); }

  /* ----- light / dark theme ----- */
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('padel_theme', t); } catch (e) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t === 'dark' ? '#0B1220' : '#F8FAFC';
  }
  document.querySelectorAll('[data-theme-set]').forEach(b => b.addEventListener('click', () => setTheme(b.dataset.themeSet)));
  $('themeBtnMobile').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

  /* ----- summary tiles ----- */
  function summary() {
    const list = saved();
    const done = list.filter(t => t.isFinished).length;
    const online = list.filter(t => t._synced).length;
    const live = hasLive() && !isTournamentFinished;
    const tiles = [
      ['Saved tournaments', list.length, online ? `${online} online` : 'on this device', 'archive', online],
      ['In progress', list.length - done, 'can be resumed', 'play'],
      ['Completed', done, done ? 'champions crowned' : 'none yet', 'trophy'],
      ['Live round', live ? currentRound : '–', live ? esc(tournamentName) : 'no live event', 'court', live]
    ];
    // Placeholders while the first download is still running on a device with nothing saved.
    const loading = !list.length && window.CloudSync && CloudSync.state.api === 'checking';
    $('summary').innerHTML = tiles.map(([l, v, n, ic, up]) =>
      `<div class="sum-tile"><span>${l}</span><strong${loading ? ' class="loading" aria-label="Loading"' : ''}>${loading ? '0' : v}</strong><small${up ? ' class="up"' : ''}>${n}</small><i class="sum-icon">${icon(ic)}</i></div>`).join('');
    $('navArchiveCount').textContent = list.length;
  }

  /* ----- live tournament + archive record metrics ----- */
  const metric = (v, l) => `<div class="metric"><b>${v}</b><small>${l}</small></div>`;
  function liveDetails() {
    if (!hasLive()) return;
    const unit = isTeamFormat() ? 'Teams' : 'Players';
    $('liveMetrics').innerHTML = metric(participants.length, unit) + metric(totalCourts, totalCourts === 1 ? 'Court' : 'Courts')
      + metric(isTournamentFinished ? 'Done' : currentRound, isTournamentFinished ? 'Finished' : 'Current round') + metric(maxPoints, 'Points per match');
    $('liveChip').textContent = isTournamentFinished ? '🏆 COMPLETED' : '● LIVE TOURNAMENT';
    const rt = $('round-title').textContent.trim();
    $('roundChip').textContent = isTournamentFinished ? 'Finished' : '● ' + (rt || 'Round ' + currentRound);
  }
  function viewDetails() {
    const id = typeof currentlyViewingArchiveId !== 'undefined' ? currentlyViewingArchiveId : null;
    const t = id && saved().find(x => x.id === id);
    if (!t) return;
    const rounds = t.totalRoundsPlayed !== undefined ? t.totalRoundsPlayed : (t.totalRounds || 0);
    const n = (t.participants || t.players || []).length;
    $('viewMetrics').innerHTML = metric(n, isTeamFormat(t.format) ? 'Teams' : 'Players') + metric(t.totalCourts || '–', 'Courts')
      + metric(t.recorded ? '–' : rounds, 'Rounds played') + metric(t.maxPoints || '–', 'Points per match');
    $('view-modal-resume-btn').hidden = $('view-resume-bottom').hidden = !!t.recorded;
    $('view-modal-resume-btn').textContent = t.isFinished ? 'Continue playing' : 'Resume';
    $('view-resume-bottom').querySelector('span').textContent = t.isFinished ? 'Continue playing' : 'Resume playing';
    $('viewChip').textContent = t.recorded ? 'RECORDED RESULT' : t.isFinished ? `🏆 ${t.winner || 'COMPLETED'}` : '● IN PROGRESS';
  }

  /* ----- New tournament: format summary card ----- */
  function formatCard() {
    const sel = $('tournament-type');
    $('formatCardTitle').textContent = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : '';
    $('formatCardText').textContent = $('format-bubble-text').textContent;
  }
  $('tournament-type').addEventListener('change', formatCard);
  ['tournament-type', 'court-count', 'participant-count', 'equal-games', 'court-flow'].forEach(id => $(id).addEventListener('change', updateEqualGamesInfo));
  // Court by court: the late-player list follows the names typed on the setup screen.
  let lateTimer = null;
  const lateRefresh = () => { clearTimeout(lateTimer); lateTimer = setTimeout(renderLatePicker, 150); };
  ['tournament-type', 'court-count', 'participant-count', 'court-flow'].forEach(id => $(id).addEventListener('change', lateRefresh));
  $('participant-grid').addEventListener('input', lateRefresh);
  $('participant-grid').addEventListener('focusout', lateRefresh);
  renderLatePicker();
  updateEqualGamesInfo();
  $('tipLink').addEventListener('click', e => {
    setMenu(false); showScreen('setup-screen'); sync();
    requestAnimationFrame(() => { $('formatCard').scrollIntoView({ behavior: 'smooth', block: 'center' }); toggleFormatBubble(e); });
  });

  /* ----- header + nav state ----- */
  function sync() {
    const cur = current(), nav = NAV_OF[cur], live = hasLive() && !isTournamentFinished;
    // Matches come first: the summary cards show only on the home and archive pages.
    $('summary').hidden = cur !== 'setup-screen' && cur !== 'vault-screen';
    document.body.dataset.screen = cur.replace('-screen', '');
    const tab = { home: 'home', live: 'matches', vault: 'matches', ranks: 'ranks', players: 'players' }[nav];
    document.querySelectorAll('.tabbar button[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === tab));
    const topOf = { setup: 'tournaments', live: 'tournaments', ranks: 'ranks', players: 'players', vault: 'vault' }[nav];
    document.querySelectorAll('.topnav button').forEach(b => b.classList.toggle('active', b.dataset.top === topOf));
    syncControls();
    document.querySelectorAll('.nav-item[data-nav]').forEach(b => {
      const on = b.dataset.nav === nav;
      b.classList.toggle('active', on);
      on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
      if (b.dataset.nav === 'live') b.classList.toggle('disabled', !hasLive());
    });
    $('liveDot').hidden = !live;
    const [t, s] = TITLES[cur];
    $('pageTitle').textContent = t;
    $('pageSub').textContent = s;
    $('headCta').hidden = cur === 'setup-screen';
    document.querySelector('.page-head').hidden = cur === 'home-screen' || cur === 'ranks-screen';
    Home.render();
    summary();
    if (cur === 'tournament-screen') liveDetails();
    if (cur === 'archive-view-screen') viewDetails();
    if (cur === 'setup-screen') formatCard();
    if (cur !== lastScreen) { lastScreen = cur; window.scrollTo({ top: 0 }); }
    writeRoute();
  }

  /* ----- hide controls that need a key ----- */
  function syncControls() {
    const viewOnly = !!window.CloudSync && CloudSync.state.api === 'up' && !CloudSync.canWrite();
    const rec = typeof tournamentId !== 'undefined' && saved().find(t => t.id === tournamentId);
    const blocked = !!window.CloudSync && !CloudSync.mayDeleteTournament(rec || null);
    const del = document.querySelector('#tournament-screen .btn-danger');
    if (del) del.hidden = viewOnly || blocked;
  }

  /* ----- a web address for each page, tournament and player ----- */
  let routing = true;   // true until the address the page was opened with has been applied
  function routeFor() {
    const cur = current();
    if (cur === 'archive-view-screen') return '#/archive/' + encodeURIComponent(currentlyViewingArchiveId || '');
    if (cur === 'players-screen') { const p = window.Players && Players.selected(); return '#/players' + (p ? '/' + encodeURIComponent(p) : ''); }
    return { 'home-screen': '#/home', 'ranks-screen': '#/rankings', 'setup-screen': '#/new', 'tournament-screen': '#/live/' + encodeURIComponent(typeof tournamentId !== 'undefined' ? tournamentId : ''), 'vault-screen': '#/archive', 'record-screen': '#/record' }[cur];
  }
  function writeRoute() {
    if (routing) return;
    const hash = routeFor();
    if (hash && hash !== location.hash) history.pushState(null, '', hash);
  }
  let waiting = null;   // a linked tournament that has not been downloaded yet
  function applyRoute(hash) {
    const [, page, arg] = (hash || '').split('/').map(x => { try { return decodeURIComponent(x); } catch (e) { return ''; } });
    routing = true;
    waiting = null;
    const rec = arg && saved().find(t => t.id === arg);
    if (page === 'live') {
      if (rec && !rec.recorded && (arg !== tournamentId || !hasLive())) { go('setup'); resumeTournamentById(arg, false, true); }
      else if (hasLive()) go('live');
      else { go('setup'); if (arg) waiting = hash; }
    } else if (page === 'archive' && arg) {
      if (rec) { go('vault'); viewTournamentDetails(arg); } else { go('vault'); waiting = hash; }
    } else if (page === 'archive') go('vault');
    else if (page === 'players') { go('players'); if (arg) Players.open(arg); }
    else if (page === 'record') go('record');
    else if (page === 'new') go('setup');
    else if (page === 'rankings') go('ranks');
    else if (page === 'home') go('home');
    sync();
    routing = false;
  }
  window.addEventListener('popstate', () => applyRoute(location.hash || '#/home'));
  window.addEventListener('padel:player-selected', writeRoute);

  /* ----- navigation (sidebar, phone bottom bar, header button) ----- */
  function go(n) {
    if (n === 'matches') return go(hasLive() ? 'live' : 'vault');
    if (n === 'home') showScreen('home-screen');
    else if (n === 'ranks') showScreen('ranks-screen');
    else if (n === 'setup') showScreen('setup-screen');
    else if (n === 'live') showScreen('tournament-screen');
    else if (n === 'players') { showScreen('players-screen'); Players.render(); }
    else if (n === 'record') { showScreen('record-screen'); Recorder.open(); }
    else { showScreen('vault-screen'); openVaultScreen(); }
    sync();
  }
  $('sidebar').addEventListener('click', e => {
    const b = e.target.closest('.nav-item[data-nav]');
    if (b && !b.classList.contains('disabled')) { go(b.dataset.nav); setMenu(false); }
  });

  $('tabbar').addEventListener('click', e => {
    const b = e.target.closest('button[data-nav]');
    if (b && !b.disabled) { go(b.dataset.nav); setMenu(false); }
  });
  // Top bar, home cards and rankings rows
  document.querySelector('.main').addEventListener('click', e => {
    const top = e.target.closest('[data-top]'), to = e.target.closest('[data-go]'), who = e.target.closest('[data-player]');
    if (top) go(top.dataset.top === 'tournaments' ? (hasLive() ? 'live' : 'setup') : top.dataset.top);
    else if (to) { go(to.dataset.go); if (to.dataset.go === 'live') switchTab('active'); }
    else if (who) { go('players'); Players.open(who.dataset.player); }
  });

  /* ----- the sidebar is a slide-in menu, opened from the menu button ----- */
  const sidebar = $('sidebar'), scrim = $('scrim'), menuBtn = $('menuBtn');
  const syncInert = () => sidebar.toggleAttribute('inert', !sidebar.classList.contains('open'));
  function setMenu(open) {
    if (open === sidebar.classList.contains('open')) return syncInert();
    sidebar.classList.toggle('open', open);
    scrim.hidden = !open;
    requestAnimationFrame(() => scrim.classList.toggle('show', open));
    document.body.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    syncInert();
    (open ? sidebar.querySelector('.nav-item.active') || sidebar.querySelector('.nav-item') : menuBtn).focus({ preventScroll: true });
  }
  menuBtn.addEventListener('click', () => setMenu(true));
  $('sideClose').addEventListener('click', () => setMenu(false));
  scrim.addEventListener('click', () => setMenu(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sidebar.classList.contains('open')) setMenu(false); });
  syncInert();
  $('headCta').addEventListener('click', () => go('setup'));

  /* ----- share a read-only standings page ----- */
  async function shareStandings(id, name) {
    if (!id) return;
    const url = new URL('view.html?t=' + encodeURIComponent(id), location.href).href;
    const rec = saved().find(t => t.id === id);
    const online = window.CloudSync && CloudSync.state.api === 'up';
    if (!online || !CloudSync.canWrite()) {
      if (!rec || !rec._synced) {
        alert(online
          ? 'This tournament is not in the online database yet. Enter the organiser key on this device (Online database) so the link can show it and update live.'
          : 'The standings link needs the online database, which is not reachable right now.');
        return;
      }
    }
    const text = `${name || 'Padel'} – live standings`;
    try {
      if (navigator.share) { await navigator.share({ title: text, text, url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); alert('Link copied:\n' + url + '\n\nAnyone with the link can see the standings (read only). It updates automatically.'); }
    catch (e) { prompt('Copy this link:', url); }
  }
  document.querySelectorAll('[data-share]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.share === 'live') { autoSaveCurrentTournament(); shareStandings(tournamentId, tournamentName); }
    else {
      const id = typeof currentlyViewingArchiveId !== 'undefined' ? currentlyViewingArchiveId : null;
      const t = id && saved().find(x => x.id === id);
      shareStandings(id, t && t.name);
    }
  }));

  /* ----- Excel backup (master key) ----- */
  $('backupBtn').addEventListener('click', () => Backup.download());
  function backupState() {
    const master = window.CloudSync && CloudSync.isMaster();
    $('backupBtn').disabled = !master;
    $('backupBtn').title = master ? 'Download everything as an Excel workbook' : 'Needs the master key';
  }

  /* ----- archive filter ----- */
  window.archiveFilter = 'all';
  $('archiveFilter').addEventListener('click', e => {
    const b = e.target.closest('button[data-filter]');
    if (!b) return;
    window.archiveFilter = b.dataset.filter;
    $('archiveFilter').querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
    renderSavedTournamentsList();
  });

  /* ----- keep shell in sync with the engine (no engine hooks needed) ----- */
  const mo = new MutationObserver(records => {
    const shown = records.filter(r => SCREENS.includes(r.target.id) && /\bhidden\b/.test(r.oldValue || '') && !r.target.classList.contains('hidden')).pop();
    if (shown && SCREENS.filter(id => !$(id).classList.contains('hidden')).length > 1) showScreen(shown.target.id);
    sync();
  });
  SCREENS.forEach(id => mo.observe($(id), { attributes: true, attributeFilter: ['class'], attributeOldValue: true }));
  [$('archive-count-badge'), $('round-title'), $('format-bubble-text'), $('tournament-completed-banner')]
    .forEach(el => mo.observe(el, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] }));

  /* ----- online database status + organiser key ----- */
  const dialog = $('syncDialog');
  function syncStatus() {
    if (!window.CloudSync) return;
    const st = CloudSync.status();
    $('syncLabel').textContent = st.label;
    $('syncDot').dataset.tone = $('syncDialogDot').dataset.tone = $('syncDotMobile').dataset.tone = st.tone;
    $('syncBtn').title = $('syncBtnMobile').title = 'Online database: ' + st.label;
    $('syncDetail').textContent = st.detail;
    $('syncBtn').classList.toggle('sync-off', CloudSync.state.api === 'none');
    $('syncForget').hidden = !CloudSync.hasKey();
  }
  const openSync = () => { setMenu(false); $('syncKey').value = ''; syncStatus(); dialog.showModal(); };
  $('syncBtn').addEventListener('click', openSync);
  $('syncBtnMobile').addEventListener('click', openSync);
  $('syncClose').addEventListener('click', () => dialog.close());
  $('syncNowBtn').addEventListener('click', () => CloudSync.syncNow());
  $('syncForget').addEventListener('click', async () => { await CloudSync.setKey(''); syncStatus(); });
  $('syncForm').addEventListener('submit', async e => {
    e.preventDefault();
    const key = $('syncKey').value.trim();
    if (!key) return $('syncKey').focus();
    $('syncSave').disabled = true;
    const ok = await CloudSync.setKey(key);
    $('syncSave').disabled = false;
    syncStatus();
    if (ok) dialog.close();
    else {
      if (CloudSync.state.api === 'up') { await CloudSync.setKey(''); $('syncDetail').textContent = 'That key was not accepted. Check it and try again.'; }
      $('syncKey').select();
    }
  });
  window.addEventListener('padel:data-changed', () => {
    syncStatus(); summary(); backupState(); syncControls(); Home.render();
    if (current() === 'vault-screen') renderSavedTournamentsList();
    if (waiting && CloudSync.state.lastSync) { const hash = waiting; waiting = null; if (location.hash === hash || current() === 'setup-screen' || current() === 'vault-screen') applyRoute(hash); }
  });

  /* ----- PWA install + service worker ----- */
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('installBtn').hidden = false; });
  $('installBtn').addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt(); await deferred.userChoice; deferred = null; $('installBtn').hidden = true;
  });
  window.addEventListener('appinstalled', () => { $('installBtn').hidden = true; });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(err => console.log('Service Worker registration failed:', err)));
  }

  /* ----- inline messages instead of pop-ups ----- */
  window.showFieldError = (anchor, message) => {
    if (!anchor) return;
    document.querySelectorAll('.field-error.auto').forEach(x => x.remove());
    const p = document.createElement('p');
    p.className = 'field-error auto';
    p.setAttribute('role', 'alert');
    p.textContent = message;
    anchor.after(p);
    p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  let toastTimer = null;
  window.showToast = message => {
    let t = $('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = message;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 7000);
  };

  /* ----- score boxes: whole numbers only, and say when a value is changed ----- */
  const note = (input, message) => window.showFieldError(input.closest('.score-box, .edit-scores'), message);
  // After a decimal point the box is emptied and the rest of that number is ignored, so "7.6" can
  // never turn into 7 or 76.
  let rejected = null, rejectTimer = null;
  const clearRejected = () => { rejected = null; clearTimeout(rejectTimer); };
  document.addEventListener('beforeinput', e => {
    const el = e.target;
    if (!el.classList || !el.classList.contains('score-input') || !e.data) return;
    if (el !== rejected && !/[^0-9]/.test(e.data)) return;
    e.preventDefault();
    if (el !== rejected) {
      el.value = '';
      el.dispatchEvent(new Event('input', { bubbles: true }));   // empties the other side too
      note(el, 'Whole numbers only. Type the score again.');
    }
    rejected = el;
    clearTimeout(rejectTimer);
    rejectTimer = setTimeout(clearRejected, 1200);
  }, true);
  document.addEventListener('focusout', clearRejected);
  document.addEventListener('input', e => {
    const el = e.target;
    if (!el.classList || !el.classList.contains('score-input')) return;
    document.querySelectorAll('.field-error.auto').forEach(x => x.remove());
    const v = el.value === '' ? null : Number(el.value), max = Number(el.max);
    if (v === null) return;
    if (!Number.isInteger(v)) { el.value = ''; note(el, 'Whole numbers only.'); }
    else if (v > max) { el.value = max; note(el, `The maximum is ${max} points, so ${v} was changed to ${max}.`); }
    else if (v < 0) { el.value = 0; note(el, 'Points can’t be below 0.'); }
  }, true);

  /* ----- touch screens: tapping a score box opens the score screen ----- */
  const touch = window.matchMedia('(pointer: coarse)');
  let pad = null;
  const closePad = () => { if (pad) { pad.remove(); pad = null; document.body.classList.remove('pad-open'); } };
  function openPad(first) {
    closePad();
    const box = first.closest('.score-box, .edit-scores');
    const ids = [...box.querySelectorAll('.score-input')].map(i => i.id);
    const inputs = () => ids.map(id => $(id));      // looked up each time: a live refresh redraws the courts
    const max = Number(first.max), block = first.closest('.court-block, .edit-row') || box.parentElement;
    const teams = [...block.querySelectorAll('.team-names')].map(el => [...el.querySelectorAll('span')].map(s => s.textContent.trim()).join(' & ') || el.textContent.trim());
    const names = [teams[0] || 'Team 1', teams[1] || 'Team 2'];
    const court = block.querySelector('.court-id b');
    const before = inputs().map(i => i.value);
    const submit = () => block.querySelector('.flow-submit');
    let side = Math.max(0, ids.indexOf(first.id));
    const set = (i, v) => { const el = inputs()[i]; if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } };

    pad = document.createElement('div');
    pad.className = 'score-pad';
    pad.setAttribute('role', 'dialog');
    pad.setAttribute('aria-label', 'Enter the score');
    pad.innerHTML = `<div class="sp-photo"><button type="button" data-cancel>← ${court ? 'Court ' + Number(court.textContent) : 'Back'}</button><h2>Enter the score</h2></div>
      <div class="sp-body">
        <div class="sp-board">${[0, 1].map(i => `<button type="button" data-side="${i}"><span></span><b></b></button>`).join('')}</div>
        <p class="sp-hint"></p>
        <div class="score-grid">${Array.from({ length: max + 1 }, (_, n) => `<button type="button" data-v="${n}">${n}</button>`).join('')}</div>
        <p class="sp-note"></p>
        <button type="button" class="btn btn-primary sp-save" data-close></button>
        <button type="button" class="sp-kb" data-kb>Use the keyboard</button>
      </div>`;
    const paint = () => {
      const v = inputs().map(i => (i ? i.value : ''));
      pad.querySelectorAll('[data-side]').forEach((b, i) => {
        b.classList.toggle('on', i === side);
        b.querySelector('span').textContent = names[i];
        b.querySelector('b').textContent = v[i] === '' ? '–' : v[i];
      });
      pad.querySelector('.sp-hint').textContent = 'Tap points for ' + names[side];
      pad.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', v[side] === b.dataset.v));
      const done = v[0] !== '' && v[1] !== '';
      pad.querySelector('.sp-note').textContent = done ? `The other team fills in: ${max} − ${v[side]} = ${v[1 - side]}` : 'The other team fills in by itself.';
      const save = pad.querySelector('.sp-save');
      save.disabled = !done;
      save.textContent = done ? `${submit() ? 'Save' : 'Set'} ${v[0]} – ${v[1]}` : 'Pick a score';
    };
    pad.addEventListener('pointerdown', e => e.preventDefault()); // keep the score box focused
    pad.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.v !== undefined) { set(side, b.dataset.v); paint(); }
      else if (b.dataset.side !== undefined) { side = Number(b.dataset.side); paint(); }
      else if (b.hasAttribute('data-kb')) {
        closePad();
        const el = inputs()[side];
        if (el) { el.dataset.keyboard = '1'; el.inputMode = 'numeric'; el.blur(); el.focus(); }
      } else if (b.hasAttribute('data-cancel')) { set(0, before[0]); set(1, before[1]); first.blur(); closePad(); }
      else {
        const send = submit();   // court by court saves the court; otherwise the round's button does
        first.blur(); closePad();
        if (send) send.click();
      }
    });
    document.body.appendChild(pad);
    document.body.classList.add('pad-open');
    paint();
  }
  document.addEventListener('pointerdown', e => {
    const el = e.target;
    if (touch.matches && el.classList && el.classList.contains('score-input') && !el.dataset.keyboard) el.inputMode = 'none';
  }, true);
  document.addEventListener('click', e => {
    const el = e.target;
    if (touch.matches && el.classList && el.classList.contains('score-input') && !el.dataset.keyboard) openPad(el);
  });
  new MutationObserver(() => closePad()).observe($('tournament-screen'), { attributes: true, attributeFilter: ['class'] });

  sync();
  syncStatus();
  backupState();

  /* ----- first load: reopen the tournament that was on screen, then the page in the address ----- */
  const start = location.hash;
  const open = () => {
    const id = activeTournamentId();
    const rec = id && saved().find(t => t.id === id);
    if (rec && !rec.recorded) resumeTournamentById(id, false, true);
    if (start) applyRoute(start);
    else { if (!(rec && !rec.recorded)) go('home'); routing = false; history.replaceState(null, '', routeFor()); }
  };
  // after the engine has set up the form (its DOMContentLoaded handlers)
  if (document.readyState === 'complete') open(); else window.addEventListener('load', open);
})();
