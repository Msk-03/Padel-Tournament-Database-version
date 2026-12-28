// Saved player and team names: a sorted drop-down on every name box (new tournament and
// Record past). Names already entered in another box are left out. A new name can still be typed.
(() => {
    const TEAM_FORMATS = ['team-mexicano', 'team-americano', 'beat-the-box'];
    const BOXES = '#participant-grid .pill-input, #rec-body .rec-name';
    const key = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();
    const members = name => key(name).split(/\s*&\s*/).filter(Boolean);
    let input = null, list = null, active = -1;

    const teamBox = el => TEAM_FORMATS.includes(document.getElementById(el.closest('#rec-body') ? 'rec-format' : 'tournament-type').value);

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
        const others = [...el.closest('#participant-grid, #rec-body').querySelectorAll(BOXES)].filter(x => x !== el);
        const taken = new Set(others.flatMap(x => members(x.value)));
        const all = saved(teamBox(el));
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
        const r = (input.closest('.participant-pill') || input).getBoundingClientRect();
        list.style.left = `${r.left + window.scrollX}px`;
        list.style.top = `${r.bottom + window.scrollY + 4}px`;
        list.style.width = `${Math.max(r.width, 180)}px`;
    }

    function open(el) {
        const names = matches(el);
        close();
        if (!names.length) return;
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
        // New tournament: carry on to the next empty box.
        if (el.closest('#participant-grid')) {
            const boxes = [...document.querySelectorAll('#participant-grid .pill-input')];
            const next = boxes.slice(boxes.indexOf(el) + 1).find(x => !x.value.trim());
            if (next) next.focus(); else el.blur();
        }
    }

    const isBox = el => el instanceof Element && el.matches(BOXES);
    document.addEventListener('focusin', e => { if (isBox(e.target)) open(e.target); else close(); });
    document.addEventListener('click', e => { if (isBox(e.target) && !list) open(e.target); });
    document.addEventListener('input', e => { if (isBox(e.target) && e.isTrusted) open(e.target); });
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
