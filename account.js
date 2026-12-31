/* The account menu: log in, set a password, log out; the tools; the online database and the keys.
   For the master, also the accounts of players (in the "edit" dialog of a player). */
window.Account = (() => {
    const $ = id => document.getElementById(id);
    const K = Kit, { esc, icon, key: lower } = K;
    const ROLE = { master: 'Master', organiser: 'Organiser' };
    const dialog = $('accountDialog');
    let accounts = null, loading = false, changing = false, drafts = {}, message = {};
    let stuck = false;   // pressed "Can't log in?": then the key box shows without a login too
    let codes = {};   // one-time codes made just now, by name: shown once, gone when the dialog closes

    const isMaster = () => CloudSync.isMaster() && CloudSync.state.api === 'up';
    const me = () => CloudSync.account();

    /* ---------- the dialog ---------- */
    const view = () => { const a = me(); return !a ? 'login' : a.mustChange || changing ? 'password' : 'in'; };
    function render() {
        const a = me(), v = view(), st = CloudSync.status(), s = CloudSync.state, keyed = !a && CloudSync.hasStoredKey(), online = s.api !== 'none';
        ['accountLogin', 'accountPassword', 'accountIn'].forEach(id => { $(id).hidden = id !== { login: 'accountLogin', password: 'accountPassword', in: 'accountIn' }[v]; });
        if (keyed || !online) $('accountLogin').hidden = true;
        $('accountTitle').textContent = keyed ? 'Using a key' : v === 'login' ? (online ? 'Log in' : 'This device') : v === 'password' ? 'Set your password' : a.name;
        $('accountPasswordWhy').textContent = a && a.mustChange ? 'The code was for this first time only. Choose your own password before you can make changes.' : 'Choose a new password.';
        $('accountPasswordBack').textContent = a && a.mustChange ? 'Log out' : 'Back';
        if (v === 'in') $('accountRole').textContent = a.role === 'master' ? 'Master. You can run, add and delete tournaments, and manage accounts.' : 'Organiser. You can run tournaments and add past results. Deleting needs the master.';

        const may = CloudSync.canWrite();
        // Always there, usable by organisers.
        $('toolStream').disabled = !may;
        $('toolStream').querySelector('small').textContent = may ? 'Show or change the live video' : 'For organisers: log in to change the live video';
        $('toolBackup').hidden = $('toolMerge').hidden = !CloudSync.isMaster();
        $('toolSection').hidden = !online;
        renderList();

        $('syncDot').dataset.tone = st.tone;
        $('syncDetail').textContent = st.detail;
        // Sync and keys are for organisers. Someone without a login sees them only after "Can't log in?",
        // and the state of the database only when something is wrong with it.
        const inside = !!a || keyed, trouble = st.tone === 'bad' || st.tone === 'warn';
        $('syncNowBtn').hidden = !online || !inside;
        $('syncNowBtn').disabled = !!s.busy;
        $('keyBox').hidden = !online || !!a || !(keyed || stuck);
        $('accountHelp').hidden = stuck;
        $('syncState').hidden = $('syncState').previousElementSibling.hidden = online && !inside && !trouble;
        $('syncSection').hidden = $('syncState').hidden && $('keyBox').hidden && $('installBtn').hidden;
        $('syncForget').hidden = !CloudSync.hasStoredKey();

        const label = a ? `Account: ${a.name}` : keyed ? 'Account: using a key' : 'Log in';
        $('accountBtn').title = label;
        $('accountBtn').setAttribute('aria-label', st.tone === 'bad' || st.tone === 'warn' ? `${label}. ${st.label}` : label);
        $('accountBtn').classList.toggle('signed', !!a || keyed);
        const dot = $('accountDot');
        dot.hidden = !(st.tone === 'bad' || st.tone === 'warn' || a || keyed);
        dot.dataset.tone = st.tone === 'bad' || st.tone === 'warn' ? 'warn' : 'good';
    }
    const codeBox = name => { const k = lower(name); return codes[k] ? `<div class="code" role="status"><b>${esc(codes[k])}</b><button type="button" class="btn sec sm" data-acc-copy="${esc(name)}">${icon('copy', 18)}<span>Copy the message</span></button><p class="hint">Send it to ${esc(name)}. It is for the first login, works for 7 days, and is shown only now.</p></div>` : ''; };
    function renderList() {
        const box = $('accountList');
        box.hidden = !isMaster();
        if (box.hidden) return;
        if (!accounts) { box.innerHTML = '<h3>Accounts</h3><p class="hint">Loading…</p>'; if (dialog.open) load(); return; }
        // Someone without a page (never played, or merged into another name) is removed from here.
        const known = new Set(getSavedTournaments().flatMap(t => K.people(t)).filter(p => p && p.name).flatMap(p => [lower(p.name), ...String(p.name).split('&').map(lower)]));
        box.innerHTML = `<h3>Accounts</h3>${accounts.map(x => `<p class="acc-row"><b>${esc(x.name)}</b><span class="mu">${ROLE[x.role]}${x.locked ? ', locked' : x.needsCode ? ', needs a new code' : x.mustChange ? ', not logged in yet' : ''}</span>${(x.needsCode || x.mustChange || x.locked) && !(me() && lower(me().name) === lower(x.name)) ? `<button type="button" class="link" data-acc-code="${x.id}" data-name="${esc(x.name)}">${x.needsCode || x.locked ? 'Make a code' : 'New code'}</button>` : ''}${known.has(lower(x.name)) || (me() && lower(me().name) === lower(x.name)) ? '' : `<button type="button" class="link warn" data-acc-remove="${x.id}" data-name="${esc(x.name)}">Remove</button>`}</p>${codeBox(x.name)}`).join('')}
            <p class="hint">With a code someone logs in for the first time. New accounts and other changes are on the player’s page, under Edit.</p>`;
    }
    function open() {
        changing = false; accounts = null; stuck = false;
        $('accountError').textContent = $('syncKeyError').textContent = '';
        $('syncKey').value = '';
        $('keyBox').open = false;
        render();
        if (!dialog.open) dialog.showModal();
        render();
    }
    async function run(button, work, where = 'accountError') {
        $(where).textContent = '';
        button.disabled = true;
        try { await work(); }
        catch (e) { $(where).textContent = e.status ? e.message : 'Could not reach the server. Check your connection.'; }
        button.disabled = false;
    }

    $('accountBtn').addEventListener('click', open);
    $('accountHelp').addEventListener('click', () => { stuck = true; render(); $('keyBox').open = true; $('syncKey').focus(); });
    dialog.addEventListener('close', () => { codes = {}; });
    dialog.addEventListener('click', e => { const b = e.target.closest('[data-acc-code]'); if (b) act(b.dataset.name, '/accounts', { method: 'PATCH', body: JSON.stringify({ id: +b.dataset.accCode, reset: true }) }, `The code for ${b.dataset.name} is ready.`); });
    $('accountLogin').addEventListener('submit', e => {
        e.preventDefault();
        const name = $('accountName').value.trim(), password = $('accountPass').value;
        if (!name || !password) return (name ? $('accountPass') : $('accountName')).focus();
        run($('accountSubmit'), async () => {
            await CloudSync.login(name, password);
            $('accountPass').value = '';
            render();
            if (me() && !me().mustChange) { dialog.close(); K.toast(`Welcome, ${me().name}.`); }
        });
    });
    $('accountPassword').addEventListener('submit', e => {
        e.preventDefault();
        const a = $('accountNew').value, b = $('accountRepeat').value;
        if (a !== b) { $('accountError').textContent = 'The two passwords don’t match.'; return; }
        run($('accountPasswordSave'), async () => {
            await CloudSync.changePassword(a);
            $('accountNew').value = $('accountRepeat').value = '';
            changing = false;
            render();
            K.toast('Password saved.');
        });
    });
    const logout = async () => { changing = false; accounts = null; $('accountError').textContent = ''; await CloudSync.logout(); render(); };
    $('accountLogout').addEventListener('click', logout);
    $('accountChange').addEventListener('click', () => { changing = true; $('accountError').textContent = ''; render(); });
    $('accountPasswordBack').addEventListener('click', () => { if (me() && me().mustChange) logout(); else { changing = false; render(); } });

    /* ---------- tools, database and keys ---------- */
    $('toolStream').addEventListener('click', () => { dialog.close(); WatchPage.settings(); });
    $('toolMerge').addEventListener('click', () => { dialog.close(); Players.openMerge(); });
    $('toolBackup').addEventListener('click', async () => { const b = $('toolBackup'); b.disabled = true; if (await Backup.download() !== false) K.toast('The backup is in your downloads.'); b.disabled = false; });
    $('syncNowBtn').addEventListener('click', async () => { await CloudSync.syncNow(); render(); });
    $('syncForget').addEventListener('click', async () => { await CloudSync.setKey(''); accounts = null; render(); });
    $('syncForm').addEventListener('submit', async e => {
        e.preventDefault();
        const value = $('syncKey').value.trim();
        if (!value) return $('syncKey').focus();
        $('syncKeyError').textContent = '';
        $('syncSave').disabled = true;
        const ok = await CloudSync.setKey(value);
        $('syncSave').disabled = false;
        if (ok) { $('syncKey').value = ''; accounts = null; render(); K.toast('The key works on this device now.'); return; }
        const reached = CloudSync.state.api === 'up';
        await CloudSync.setKey('');
        render();
        $('syncKeyError').textContent = reached ? 'That key was not accepted. Check it and try again.' : 'Could not check the key: the database can’t be reached.';
        $('syncKey').select();
    });

    /* ---------- a player's account (master), in the "edit" dialog ---------- */
    async function load() {
        if (loading || !isMaster()) return;
        loading = true;
        try { accounts = (await CloudSync.request('/accounts')).accounts; }
        catch (e) { accounts = null; loading = false; return; }
        loading = false;
        fill(true);
        renderList();
    }
    function panel(name) {
        const k = lower(name), a = accounts.find(x => lower(x.name) === k), draft = drafts[k] || {};
        const note = message[k] ? `<p class="hint" role="status"><b>${esc(message[k])}</b></p>` : '';
        const code = codeBox(name);
        const taken = accounts.find(x => x.role === 'master' && x !== a);
        const role = current => `<label class="lb" for="acc-role">May</label><select class="in" id="acc-role" name="role"><option value="organiser"${current === 'organiser' ? ' selected' : ''}>run tournaments (organiser)</option>${taken ? '' : `<option value="master"${current === 'master' ? ' selected' : ''}>do everything (master)</option>`}</select>`;
        if (!a) return `<section><h3>Account</h3><p class="hint">With an account they can run tournaments. You get a one-time code to send them. They log in with their name and that code, then choose their own password.</p>
            <form data-acc="create"><div class="fg">${role(draft.role || 'organiser')}</div>${note}<div class="dlg-foot"><button class="btn sec">Create account</button></div></form></section>`;
        const self = me() && lower(me().name) === lower(a.name);
        return `<section><h3>Account</h3><p class="hint">${ROLE[a.role]}${a.locked ? ', locked after wrong tries' : a.needsCode ? ', can’t log in yet: the first password no longer works. Make a one-time code and send it' : a.mustChange ? ', waiting for the first login' : ''}.${self ? ' This is you: change your password from the account menu.' : ''}</p>${code}${self ? '' : `
            <form data-acc="role" data-id="${a.id}"><div class="fg">${role(a.role)}</div><div class="dlg-foot"><button class="btn sec sm">Save</button></div></form>
            <form data-acc="reset" data-id="${a.id}"><div class="dlg-foot" style="margin-top:14px"><button class="btn sec sm">${a.mustChange ? 'Make a new one-time code' : 'Reset the password'}</button></div></form>
            <button type="button" class="link warn" style="margin-top:18px" data-acc-remove="${a.id}">Remove account</button>`}${note}</section>`;
    }
    const slot = () => $('playerDialog').querySelector('[data-account-slot]');
    function fill(force) {
        const s = slot();
        if (!s) return;
        if (!isMaster()) { s.innerHTML = ''; return; }
        if (!accounts) { load(); return; }
        if (force || !s.firstChild) s.innerHTML = panel(s.dataset.accountSlot);
    }
    async function act(name, path, options, done) {
        const k = lower(name);
        delete codes[k];
        try { const r = await CloudSync.request(path, options); accounts = r.accounts; if (r.code) codes[k] = r.code; delete drafts[k]; message[k] = done; }
        catch (e) { message[k] = e.status ? e.message : 'Could not reach the server.'; }
        fill(true);
        if (dialog.open) { renderList(); K.toast(message[k]); }
        delete message[k];
    }
    const players = $('playerDialog');
    players.addEventListener('input', e => {
        const s = e.target.closest('[data-account-slot]');
        if (s && e.target.name) (drafts[lower(s.dataset.accountSlot)] = drafts[lower(s.dataset.accountSlot)] || {})[e.target.name] = e.target.value;
    });
    players.addEventListener('submit', e => {
        const form = e.target.closest('form[data-acc]');
        if (!form) return;
        e.preventDefault();
        const name = form.closest('[data-account-slot]').dataset.accountSlot, f = new FormData(form), type = form.dataset.acc, id = Number(form.dataset.id);
        if (type === 'create') act(name, '/accounts', { method: 'POST', body: JSON.stringify({ name, role: f.get('role') }) }, 'Account created.');
        else if (type === 'role') act(name, '/accounts', { method: 'PATCH', body: JSON.stringify({ id, role: f.get('role') }) }, 'Saved.');
        else act(name, '/accounts', { method: 'PATCH', body: JSON.stringify({ id, reset: true }) }, 'They were logged out and need the new code.');
    });
    [players, dialog].forEach(d => d.addEventListener('click', async e => {
        const b = e.target.closest('[data-acc-copy]');
        if (!b) return;
        const name = b.dataset.accCopy, text = `PadelCenter: log in at ${location.origin}${location.pathname} with your name, ${name}, and this one-time code as the password: ${codes[lower(name)]}. You then choose your own password.`;
        try { await navigator.clipboard.writeText(text); K.toast('Copied. Send it to them.'); }
        catch (err) { K.tell('Copy it by hand', text); }
    }));
    players.addEventListener('close', () => { codes = {}; });
    [players, dialog].forEach(d => d.addEventListener('click', async e => {
        const b = e.target.closest('[data-acc-remove]');
        if (!b) return;
        const name = b.dataset.name || b.closest('[data-account-slot]').dataset.accountSlot;
        if (await K.ask({ title: `Remove ${name}’s account?`, text: 'They can no longer make changes. Their results stay.', yes: 'Remove', danger: true })) act(name, '/accounts?id=' + b.dataset.accRemove, { method: 'DELETE' }, 'Account removed.');
    }));
    // Two names became one: the login follows. Returns a sentence for the message, or nothing.
    async function renamed(from, to) {
        if (!isMaster()) return '';
        try {
            const list = (await CloudSync.request('/accounts')).accounts, a = list.find(x => lower(x.name) === lower(from)), b = list.find(x => lower(x.name) === lower(to));
            if (!a) return '';
            if (b) { accounts = list; return ` Both names have an account: remove ${from}’s in the account menu if it isn’t needed.`; }
            accounts = (await CloudSync.request('/accounts', { method: 'PATCH', body: JSON.stringify({ id: a.id, name: to }) })).accounts;
            return ` The login is now ${to} too.`;
        } catch (e) { return ` The login is still ${from}: it could not be changed (${e.status ? e.message.replace(/\.$/, '') : 'no connection'}).`; }
    }

    window.addEventListener('padel:data-changed', () => { render(); fill(false); });
    render();
    return { open, fill, renamed, render };
})();
