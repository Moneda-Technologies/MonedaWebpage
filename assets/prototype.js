// Blanket Selection Guide Data
const blanketMatrix = [
    { name: 'Active SF', thick: ['1.95'], tags: ['conv'], vals: ['rec','suit','no','no','no','no','no','no'] },
    { name: 'Active Prime', thick: ['1.95'], tags: ['conv','combi'], vals: ['rec','suit','suit','no','no','no','no','no'] },
    { name: 'Magnum SF', thick: ['1.95'], tags: ['conv','pkg'], vals: ['suit','rec','no','no','no','no','no','no'] },
    { name: 'SF DB6', thick: ['1.95'], tags: ['pkg'], vals: ['suit','rec','no','no','no','no','no','no'] },
    { name: 'Active UV K', thick: ['1.95'], tags: ['uv'], vals: ['no','suit','no','rec','no','no','no','no'] },
    { name: 'Magnum UV', thick: ['1.95'], tags: ['uv','pkg'], vals: ['no','rec','no','rec','no','no','no','no'] },
    { name: 'Magnum Duo', thick: ['1.95'], tags: ['combi','uv'], vals: ['suit','suit','rec','rec','no','no','no','no'] },
    { name: 'Metal UV', thick: ['1.95'], tags: ['uv','pkg'], vals: ['no','suit','no','rec','no','no','no','no'] },
    { name: 'Web X Press G3', thick: ['1.70','1.95'], tags: ['web'], vals: ['no','no','no','no','rec','no','no','no'] },
    { name: 'Web Primo G8', thick: ['1.70','1.95'], tags: ['web'], vals: ['no','no','no','no','rec','no','no','no'] },
    { name: 'EZ Peel', thick: ['1.95'], tags: ['coat'], vals: ['no','no','no','no','no','rec','suit','no'] },
    { name: 'EZ Peel Combi', thick: ['1.95'], tags: ['coat','combi'], vals: ['no','no','no','no','no','rec','rec','no'] },
    { name: 'Strip Plate Poly', thick: ['1.15','1.35','1.95'], tags: ['coat'], vals: ['no','no','no','no','no','rec','suit','no'] },
    { name: 'Strip Plate PL FLX', thick: ['1.15','1.35'], tags: ['coat'], vals: ['no','no','no','no','no','rec','suit','no'] },
    { name: 'Strip Plate UV BLK', thick: ['1.15','1.35'], tags: ['coat','uv'], vals: ['no','no','no','no','no','suit','rec','no'] },
    { name: 'Kleber BF', thick: ['0.95','1.05','1.95'], tags: ['forms'], vals: ['no','no','no','no','no','no','no','rec'] }
];

let currentGuideFilter = 'all';
const homePageUrl = new URL('../index.html', document.currentScript.src);

// Client-side SPA Navigation
function navigate(viewId, productTab = null, subSectionId = null, updateHistory = true) {
    closeNavigation(true);
    const hash = '#' + [viewId, productTab, subSectionId].filter(Boolean).join('/');
    const target = document.getElementById('view-' + viewId);
    if (!target) {
        if (updateHistory) location.assign(new URL(hash, homePageUrl));
        return;
    }
    if (updateHistory) {
        if (location.hash !== hash) history.pushState(null, '', hash);
    }
    document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
    target.classList.add('active');

    for (const link of document.querySelectorAll('[data-nav], [data-mobile-nav]')) {
        if ((link.dataset.nav ?? link.dataset.mobileNav) === viewId) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }

    if (viewId === 'products') switchProductTab(productTab || 'blankets', false);
    const subsection = subSectionId && target.querySelectorAll('[id]');
    const anchor = subsection && [...subsection].find(node =>
        node.id === (viewId === 'products' ? 'sub-' + subSectionId : subSectionId));
    if (anchor) {
        requestAnimationFrame(() => anchor.scrollIntoView({ block: 'start' }));
    } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (viewId === 'selection-guide') renderGuideTable();
}

// Product Category Tabs
function switchProductTab(tabName, updateHistory = true) {
    const panel = document.getElementById('tab-' + tabName);
    if (!panel) return;
    const hash = '#products/' + tabName;
    if (updateHistory && location.hash !== hash) history.pushState(null, '', hash);
    document.querySelectorAll('.product-panel').forEach(p => p.classList.add('hidden'));
    panel.classList.remove('hidden');

    document.querySelectorAll('.product-tab').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.tab === tabName));
    });
}

// Selection Guide Filtering & Rendering
function filterGuide(filterKey) {
    currentGuideFilter = filterKey;
    document.querySelectorAll('.guide-filter-btn').forEach(btn => {
        if (btn.dataset.filter === filterKey) {
            btn.className = 'guide-filter-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-navy-900 text-white';
        } else {
            btn.className = 'guide-filter-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200';
        }
    });
    renderGuideTable();
}

function badgeHtml(status) {
    if (status === 'rec') return '<span class="inline-block px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 font-bold text-[10px]">Recommended</span>';
    if (status === 'suit') return '<span class="inline-block px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-semibold text-[10px]">Suitable</span>';
    return '<span class="text-slate-300">&mdash;</span>';
}

function renderGuideTable() {
    const tbody = document.getElementById('guide-tbody');
    const thickVal = document.getElementById('thickness-filter').value;
    const filtered = blanketMatrix.filter(item => {
        const matchTag = currentGuideFilter === 'all' || item.tags.includes(currentGuideFilter);
        const matchThick = thickVal === 'all' || item.thick.includes(thickVal);
        return matchTag && matchThick;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="10" class="py-8 text-center text-slate-500">No blankets match the selected filters.</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(item => `
        <tr class="hover:bg-slate-50 transition-colors">
            <td class="py-3 px-4 font-bold text-navy-900"><a class="hover:underline" href="${new URL("products/product.html?product=" + item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), homePageUrl)}">${item.name}</a></td>
            <td class="py-3 px-3 text-slate-600">${item.thick.join(' / ')}</td>
            ${item.vals.map(v => `<td class="py-3 px-2 text-center">${badgeHtml(v)}</td>`).join('')}
        </tr>
    `).join('');
}

function setMobileMenu(open, restoreFocus = false) {
    const menu = document.getElementById('mobile-menu');
    if (!menu || menu.classList.contains('hidden') === !open) return;
    const button = document.getElementById('mobile-menu-btn');
    if (!open) {
        if (restoreFocus && menu.contains(document.activeElement)) button.focus({ preventScroll: true });
        menu.querySelectorAll('details[open]').forEach(disclosure => { disclosure.open = false; });
    }
    menu.classList.toggle('hidden', !open);
    document.getElementById('menu-icon-open').classList.toggle('hidden', open);
    document.getElementById('menu-icon-close').classList.toggle('hidden', !open);
    button.setAttribute('aria-expanded', String(open));
}

function toggleMobileMenu() {
    setMobileMenu(document.getElementById('mobile-menu').classList.contains('hidden'));
}

function setDropdown(dropdown, open, restoreFocus = false) {
    const trigger = dropdown.querySelector('.nav-disclosure');
    const popup = document.getElementById(trigger.getAttribute('aria-controls'));
    if (!open && restoreFocus && popup.contains(document.activeElement)) trigger.focus({ preventScroll: true });
    popup.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
}

function closeDropdowns(except = null, restoreFocus = false) {
    for (const trigger of document.querySelectorAll('.nav-disclosure[aria-expanded="true"]')) {
        const dropdown = trigger.closest('.nav-dropdown');
        if (dropdown !== except) setDropdown(dropdown, false, restoreFocus);
    }
}

function closeNavigation(restoreFocus = false) {
    closeDropdowns(null, restoreFocus);
    setMobileMenu(false, restoreFocus);
}

document.addEventListener('pointerover', event => {
    const dropdown = event.target.closest('.nav-dropdown');
    if (event.pointerType !== 'mouse' || !dropdown || dropdown.contains(event.relatedTarget)) return;
    closeDropdowns(dropdown);
    setDropdown(dropdown, true);
});

document.addEventListener('pointerout', event => {
    const dropdown = event.target.closest('.nav-dropdown');
    if (event.pointerType !== 'mouse' || !dropdown || dropdown.contains(event.relatedTarget)) return;
    if (!dropdown.querySelector('.nav-popup').contains(document.activeElement)) setDropdown(dropdown, false);
});

document.addEventListener('click', event => {
    const trigger = event.target.closest('.nav-disclosure');
    if (trigger) {
        const dropdown = trigger.closest('.nav-dropdown');
        closeDropdowns(dropdown);
        setDropdown(dropdown, trigger.getAttribute('aria-expanded') === 'false');
    } else if (event.target.closest('.nav-popup a, #mobile-menu a')) {
        closeNavigation(true);
    }
});

document.addEventListener('pointerdown', event => {
    closeDropdowns(event.target.closest('.nav-dropdown'));
    if (!event.target.closest('#mobile-menu, #mobile-menu-btn')) setMobileMenu(false);
});

document.addEventListener('focusin', event => {
    closeDropdowns(event.target.closest('.nav-dropdown'));
    if (!event.target.closest('#mobile-menu, #mobile-menu-btn')) setMobileMenu(false);
});

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeNavigation(true);
    if (event.key !== 'ArrowDown') return;
    const dropdown = event.target.closest('.nav-dropdown');
    if (!dropdown || event.target.closest('.nav-popup')) return;
    event.preventDefault();
    closeDropdowns(dropdown);
    setDropdown(dropdown, true);
    dropdown.querySelector('.nav-popup :is(a, button)').focus({ preventScroll: true });
});

document.addEventListener('click', event => {
    const button = event.target.closest('[data-office-accordion] .office-heading');
    if (!button) return;
    const accordion = button.closest('[data-office-accordion]');
    const expand = button.getAttribute('aria-expanded') !== 'true';
    for (const item of accordion.querySelectorAll('.office-heading')) {
        const isExpanded = item === button && expand;
        item.setAttribute('aria-expanded', String(isExpanded));
        const panel = document.getElementById(item.getAttribute('aria-controls'));
        panel.hidden = !isExpanded;
    }
});

window.addEventListener('pageshow', () => closeNavigation());

// Open an email draft so the visitor can review and send their enquiry.
function handleQuoteSubmit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const subject = 'Pressroom quote: ' + values.get('category');
    const body = [
        'Name: ' + values.get('name'),
        'Work email: ' + values.get('email'),
        'Press model / width: ' + values.get('press'),
        'Region: ' + values.get('region'),
        '',
        values.get('message')
    ].join('\r\n');
    window.location.href = 'mailto:business@monedatechnologies.com?subject='
        + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
}

function restoreView() {
    const [view, tab, subsection] = location.hash.slice(1).split('/');
    const legacy = {
        'pressroom-systems': ['products', 'blankets'],
        enquiry: ['contact'],
        'blanket-docs': ['technical'],
        'underpacking-docs': ['technical'],
        'wash-docs': ['technical']
    };
    const [destination, productTab, section] = Object.hasOwn(legacy, view)
        ? legacy[view] : [view, tab, subsection];
    const page = document.getElementById('view-' + destination) ? destination : 'home';
    navigate(page, page === 'products' ? productTab || 'blankets' : null,
        page === 'services' ? productTab : section, false);
}
if (document.getElementById('view-home')) {
    window.addEventListener('popstate', restoreView);
    restoreView();
}
