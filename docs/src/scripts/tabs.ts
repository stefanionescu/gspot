import { TAB_SELECTOR } from '#docs/config/scripts.ts';

// A tab list with data-tabs shows the panel of its selected tab. A panel can hold another tab list, such as the
// frameworks of the chosen language. Arrow keys, Home, and End move between the tabs of one list.
const MOVES: Readonly<Record<string, (index: number, count: number) => number>> = {
    ArrowRight: (index, count) => (index + 1) % count,
    ArrowLeft: (index, count) => (index - 1 + count) % count,
    Home: () => 0,
    End: (_, count) => count - 1,
};

function selectTab(tab: HTMLElement): void {
    const list = tab.closest('[role="tablist"]');
    if (list === null) throw new Error(`The tab ${tab.id} sits outside a tab list.`);
    for (const other of list.querySelectorAll<HTMLElement>('[role="tab"]')) {
        const isSelected = other === tab;
        other.setAttribute('aria-selected', String(isSelected));
        other.tabIndex = isSelected ? 0 : -1;
        const panel = document.querySelector<HTMLElement>(`#${CSS.escape(other.getAttribute('aria-controls') ?? '')}`);
        if (panel === null) throw new Error(`The tab ${other.id} controls no panel.`);
        panel.hidden = !isSelected;
    }
}

document.addEventListener('click', (event) => {
    const tab = event.target instanceof Element ? event.target.closest<HTMLElement>(TAB_SELECTOR) : null;
    if (tab !== null) selectTab(tab);
});

document.addEventListener('keydown', (event) => {
    const move = MOVES[event.key];
    const tab = event.target instanceof Element ? event.target.closest<HTMLElement>(TAB_SELECTOR) : null;
    if (move === undefined || tab === null) return;
    const tabs = [...(tab.parentElement?.querySelectorAll<HTMLElement>(':scope > [role="tab"]') ?? [])];
    const next = tabs[move(tabs.indexOf(tab), tabs.length)];
    if (next === undefined) return;
    event.preventDefault();
    next.focus();
    selectTab(next);
});
