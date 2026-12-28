/* Accounts: the account button beside the cloud (log in, set a password, log out) and, for the
   master, creating a login from a player's card on the Player stats screen. */
window.Account = (() => {
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const lower = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const ROLE = { master: 'Master', organiser: 'Organiser' };
    const dialog = $('accountDialog');
    let accounts = null, loading = false, changing = false, drafts = {}, message = {};

    const isMaster = () => CloudSync.isMaster() && CloudSync.state.api === 'up';
    const me = () => CloudSync.account();

    /* ---------- the dialog ---------- */
    function view() {
        const a = me();
        if (!a) return 'login';
        return a.mustChange || changing ? 'password' : 'in';
    }
    function render() {
        const a = me(), v = view();
        ['accountLogin', 'accountPassword', 'accountIn'].forEach(id => { $(id).hidden = id !== { login: 'accountLogin', password: 'accountPassword', in: 'accountIn' }[v]; });
        $('accountTitle').textContent = v === 'login' ? 'Log in' : v === 'password' ? 'Set your password' : a.name;
        $('accountPasswordWhy').textContent = a && a.mustChange
            ? 'Phone numbers are easy to guess, so choose your own password before you can make changes.'
            : 'Choose a new password.';
        $('accountPasswordBack').textContent = a && a.mustChange ? 'Log out' : 'Back';
        if (v === 'in') {
            $('accountRole').textContent = a.role === 'master'
                ? 'Master: create, organise, record and delete, and manage accounts.'
                : 'Organiser: create and run tournaments and record past ones. Deleting needs the master.';
            renderList();
        }
        const label = a ? `Account: ${a.name}` : 'Log in';
        ['accountBtn', 'accountBtnMobile'].forEach(id => {
            $(id).title = label;
            $(id).setAttribute('aria-label', label);
            $(id).classList.toggle('signed-in', !!a);
        });
    }
    function renderList() {
        const box = $('accountList');
        box.hidden = !isMaster();
        if (box.hidden) return;
        if (!accounts) { box.innerHTML = '<p class="helper-text">Loading accounts…</p>'; load(); return; }
        box.innerHTML = `<p class="eyebrow">ACCOUNTS</p>` + (accounts.length ? accounts.map(x =>
            `<div class="acc-row"><span><b>${esc(x.name)}</b><small>${ROLE[x.role]}${x.locked ? ' · locked' : x.mustChange ? ' · not logged in yet' : ''}</small></span></div>`).join('') : '')
            + '<p class="helper-text">Create, reset or remove an account from that player’s card under Player stats.</p>';
    }
    function open() {
        document.getElementById('sidebar').classList.contains('open') && $('sideClose').click();
        changing = false; accounts = null;
        $('accountError').textContent = '';
        render();
        dialog.showModal();
    }

    async function run(button, work) {
        $('accountError').textContent = '';
        button.disabled = true;
        try { await work(); }
        catch (e) { $('accountError').textContent = e.status ? e.message : 'Could not reach the server. Check your connection.'; }
        button.disabled = false;
    }

    $('accountBtn').addEventListener('click', open);
    $('accountBtnMobile').addEventListener('click', open);
    $('accountClose').addEventListener('click', () => dialog.close());
    $('accountLogin').addEventListener('submit', e => {
        e.preventDefault();
        const name = $('accountName').value.trim(), password = $('accountPass').value;
        if (!name || !password) return (name ? $('accountPass') : $('accountName')).focus();
        run($('accountSubmit'), async () => {
            await CloudSync.login(name, password);
            $('accountPass').value = '';
            render();
            if (me() && !me().mustChange) dialog.close();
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
            if (window.showToast) window.showToast('Password saved.');
        });
    });
    const logout = async () => { changing = false; accounts = null; await CloudSync.logout(); render(); };
    $('accountLogout').addEventListener('click', logout);
    $('accountChange').addEventListener('click', () => { changing = true; $('accountError').textContent = ''; render(); });
    $('accountPasswordBack').addEventListener('click', () => { if (me() && me().mustChange) logout(); else { changing = false; render(); } });

    /* ---------- accounts on the player card (master) ---------- */
    async function load() {
        if (loading || !isMaster()) return;
        loading = true;
        try { accounts = (await CloudSync.request('/accounts')).accounts; }
        catch (e) { accounts = null; loading = false; return; }
        loading = false;
        fill(true);
        if (dialog.open) render();
    }

    function panel(name) {
        const a = accounts.find(x => lower(x.name) === lower(name));
        const note = message[lower(name)] ? `<p class="acc-msg" role="status">${esc(message[lower(name)])}</p>` : '';
        const draft = drafts[lower(name)] || {};
        const phone = `<input type="tel" name="phone" autocomplete="off" maxlength="40" value="${esc(draft.phone || '')}" placeholder="Phone number">`;
        const taken = accounts.find(x => x.role === 'master' && x !== a);
        const role = current => `<select name="role" aria-label="Access level">
            <option value="organiser" ${current === 'organiser' ? 'selected' : ''}>Organiser</option>
            ${taken ? '' : `<option value="master" ${current === 'master' ? 'selected' : ''}>Master</option>`}</select>`;
        if (!a) {
            return `<p class="eyebrow">ACCOUNT</p>
                <form data-acc="create">${role(draft.role || 'organiser')}${phone}<button class="btn btn-primary btn-sm">Create account</button></form>
                <p class="helper-text">They log in with their name and this phone number, then choose their own password.</p>${note}`;
        }
        const self = me() && lower(me().name) === lower(a.name);
        return `<p class="eyebrow">ACCOUNT</p>
            <p class="acc-state"><b>${ROLE[a.role]}</b>${a.locked ? ' · locked after wrong tries' : a.mustChange ? ' · waiting for first login' : ''}</p>
            ${self ? '<p class="helper-text">This is you. Change your password from the account button.</p>' : `
            <form data-acc="role" data-id="${a.id}">${role(a.role)}<button class="btn btn-secondary btn-sm">Save access</button></form>
            <form data-acc="reset" data-id="${a.id}">${phone}<button class="btn btn-secondary btn-sm">Reset password</button></form>
            <button type="button" class="btn btn-ghost btn-sm" data-acc-remove="${a.id}">Remove account</button>`}${note}`;
    }
    function fill(force) {
        document.querySelectorAll('[data-account-slot]').forEach(slot => {
            const show = isMaster() && slot.dataset.kind === 'player';
            if (!show) { if (slot.innerHTML) slot.innerHTML = ''; return; }
            if (!accounts) { load(); return; }
            if (force || !slot.firstChild) slot.innerHTML = panel(slot.dataset.accountSlot);
        });
    }

    async function act(name, path, options, done) {
        const k = lower(name);
        try {
            accounts = (await CloudSync.request(path, options)).accounts;
            delete drafts[k];
            message[k] = done;
        } catch (e) {
            message[k] = e.status ? e.message : 'Could not reach the server.';
        }
        fill(true);
    }
    const players = $('players-screen');
    players.addEventListener('input', e => {
        const slot = e.target.closest('[data-account-slot]');
        if (!slot || !e.target.name) return;
        const k = lower(slot.dataset.accountSlot);
        (drafts[k] = drafts[k] || {})[e.target.name] = e.target.value;
    });
    players.addEventListener('submit', e => {
        const form = e.target.closest('form[data-acc]');
        if (!form) return;
        e.preventDefault();
        const name = form.closest('[data-account-slot]').dataset.accountSlot;
        const f = new FormData(form), type = form.dataset.acc, id = Number(form.dataset.id);
        if (type === 'create') act(name, '/accounts', { method: 'POST', body: JSON.stringify({ name, role: f.get('role'), password: f.get('phone') }) }, 'Account created.');
        else if (type === 'role') act(name, '/accounts', { method: 'PATCH', body: JSON.stringify({ id, role: f.get('role') }) }, 'Access saved.');
        else act(name, '/accounts', { method: 'PATCH', body: JSON.stringify({ id, password: f.get('phone') }) }, 'Password reset. They were logged out.');
    });
    players.addEventListener('click', e => {
        const b = e.target.closest('[data-acc-remove]');
        if (!b) return;
        const name = b.closest('[data-account-slot]').dataset.accountSlot;
        if (confirm(`Remove ${name}’s account? They can no longer make changes.`)) act(name, '/accounts?id=' + b.dataset.accRemove, { method: 'DELETE' }, 'Account removed.');
    });
    new MutationObserver(() => fill(false)).observe(players, { childList: true, subtree: true });

    window.addEventListener('padel:data-changed', () => { render(); fill(false); });
    render();
    return { open };
})();
