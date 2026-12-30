// Saved names of players and pairs: a sorted list under every name box of "Add a past result". Names
// already entered in another box are left out. A new name can still be typed.
(() => {
    const TEAM_FORMATS = ['team-mexicano', 'team-americano', 'beat-the-box'];
    const BOXES = '#rec-body .rec-name';
    const key = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();
    const members = name => key(name).split(/\s*&\s*/).filter(Boolean);
    let input = null, list = null, active = -1;

    const teamBox = () => TEAM_FORMATS.includes(document.getElementById('rec-format').value);

    // From every saved tournament. Player boxes also offer the members of saved teams ("Ali & Omar").
    function saved(team) {
        const out = new Map();
        const add = n => { const k = key(n); if (k && !out.has(k)) out.set(k, titleCaseName(n)); };
        for (const t of getSavedTournaments()) {
            const isTeam = TEAM_FORMATS.includes(t.format);
            for (const p of t.participants || []) {
                if (!p || !p.name) continue;
                if (team) { if (isTeam) add(p.name); } else members(p.name).forEach(add);
            }
        }
        return [...out.values()].sort((a, b) => a.localeCompare(b));
    }

    function matches(el) {
        const others = [...el.closest('#rec-body').querySelectorAll(BOXES)].filter(x => x !== el);
        const taken = new Set(others.flatMap(x => members(x.value)));
        const all = saved(teamBox());
        const typed = key(el.value);
        // A box that already holds a saved name shows the whole list again, so it can be swapped.
        const filter = all.some(n => key(n) === typed) ? '' : typed;
        return all.filter(n => !members(n).some(m => taken.has(m)) && key(n).includes(filter));
    }

    function close() {
        if (list) list.remove();
        if (input) input.setAttribute('aria-expanded', 'false');
        list = input = null; active = -1;
    }

    function place() {
        if (!list) return;
        const r = input.getBoundingClientRect();
        list.style.left = `${r.left + window.scrollX}px`;
        list.style.top = `${r.bottom + window.scrollY + 4}px`;
        list.style.width = `${Math.max(r.width, 180)}px`;
    }

    // typed: a name typed in full needs no list.
    function open(el, typed) {
        const names = matches(el), now = key(el.value);
        close();
        const full = typed && names.some(n => key(n) === now) && names.filter(n => key(n).includes(now)).length === 1;
        if (!names.length || full) return;
        input = el;
        list = document.createElement('ul');
        list.className = 'name-list'; list.id = 'name-list'; list.setAttribute('role', 'listbox');
        names.forEach(n => {
            const li = document.createElement('li');
            li.setAttribute('role', 'option');
            li.textContent = n;
            list.appendChild(li);
        });
        list.addEventListener('mousedown', e => e.preventDefault()); // keep the box focused
        list.addEventListener('click', e => { const li = e.target.closest('li'); if (li) choose(li.textContent); });
        document.body.appendChild(list);
        el.setAttribute('aria-expanded', 'true');
        el.setAttribute('autocomplete', 'off');
        place();
    }

    function choose(name) {
        const el = input;
        el.value = name;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        close();
    }

    const isBox = el => el instanceof Element && el.matches(BOXES);
    document.addEventListener('focusin', e => { if (isBox(e.target)) open(e.target); else close(); });
    document.addEventListener('click', e => { if (isBox(e.target) && !list) open(e.target); });
    document.addEventListener('input', e => { if (isBox(e.target) && e.isTrusted) open(e.target, true); });
    document.addEventListener('focusout', e => { if (e.target === input) close(); });
    document.addEventListener('keydown', e => {
        if (!list || e.target !== input) return;
        const items = [...list.children];
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            active = (active + (e.key === 'ArrowDown' ? 1 : active < 0 ? 0 : -1) + items.length) % items.length;
            items.forEach((li, i) => li.classList.toggle('active', i === active));
            items[active].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter' && active >= 0) {
            e.preventDefault(); e.stopPropagation();
            choose(items[active].textContent);
        } else if (e.key === 'Escape' || e.key === 'Tab' || e.key === 'Enter') {
            close();
        }
    }, true);
    window.addEventListener('resize', place);
    window.addEventListener('hashchange', close);
})();
