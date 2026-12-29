import { SCROLL_KEYS } from '#docs/config/scripts.ts';
import type { ContentsMenu, ContentsHeading } from '#docs/types/pages.ts';

function readHeadings(contents: HTMLElement): ContentsHeading[] {
    const column = contents.querySelectorAll<HTMLAnchorElement>(':scope .contents-column a');
    const menu = contents.querySelectorAll<HTMLAnchorElement>(':scope .contents-dropdown a');
    return [...column].map((columnLink, index) => {
        const menuLink = menu[index];
        const id = decodeURIComponent(columnLink.hash.slice(1));
        const target = document.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
        if (target === null || menuLink?.hash !== columnLink.hash)
            throw new Error(`The contents lists and headings disagree on ${columnLink.hash}.`);
        return { target, columnLink, menuLink };
    });
}

// Two headings near the end can stop at exactly the same position. A link wins until the reader scrolls.
function watchNavigation(signal: AbortSignal, select: (hash?: string) => void): void {
    for (const event of ['hashchange', 'popstate']) {
        globalThis.addEventListener(
            event,
            () => {
                select(location.hash);
            },
            { signal },
        );
    }
    document.addEventListener(
        'click',
        (event) => {
            if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            const link =
                event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null;
            if (link !== null) select(link.hash);
        },
        { signal },
    );
    const release = (event: Event): void => {
        if (event.target instanceof Element && event.target.closest('.right-sidebar, .sidebar-pane')) return;
        select();
    };
    globalThis.addEventListener('wheel', release, { signal, passive: true });
    globalThis.addEventListener('touchmove', release, { signal, passive: true });
    document.addEventListener(
        'pointerdown',
        (event) => {
            if (event.clientX >= document.documentElement.clientWidth) select();
        },
        { signal },
    );
    document.addEventListener(
        'keydown',
        (event) => {
            if (!SCROLL_KEYS.has(event.key)) return;
            if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))
                return;
            if (event.key === ' ' && event.target instanceof Element && event.target.closest('button, summary')) return;
            select();
        },
        { signal },
    );
}

function revealLink(pane: HTMLElement, link: HTMLAnchorElement): void {
    const row = link.getBoundingClientRect();
    if (row.height === 0) {
        if (link.hash === '#_top') pane.scrollTop = 0;
        return;
    }
    const bounds = pane.getBoundingClientRect();
    const padding = Number(getComputedStyle(pane).scrollPaddingBlockStart.replace(/px$/u, '')) || 0;
    if (row.top < bounds.top + padding) pane.scrollTop += row.top - bounds.top - padding;
    else if (row.bottom > bounds.bottom - padding) pane.scrollTop += row.bottom - bounds.bottom + padding;
}

// Browsers can stop short of the exact anchor. Use the heading's height to allow for rounding and font changes.
function isAtAnchor(target: HTMLElement, offset: number, remaining: number): boolean {
    const { top, bottom, height } = target.getBoundingClientRect();
    if (bottom <= offset) return false;
    return remaining <= 1 || top <= offset + height;
}

function findActiveHeading(
    headings: ContentsHeading[],
    preferred: ContentsHeading | undefined,
): ContentsHeading | undefined {
    const root = document.documentElement;
    const range = root.scrollHeight - root.clientHeight;
    if (range <= 1) return preferred ?? headings[0];
    // Match the browser's anchor position, including the gap below the sticky header.
    const offset = Number(getComputedStyle(root).scrollPaddingBlockStart.replace(/px$/u, '')) || 0;
    const remaining = range - globalThis.scrollY;
    if (preferred && isAtAnchor(preferred.target, offset, remaining)) return preferred;
    if (remaining <= 1) return headings.at(-1);
    return headings.findLast(({ target }) => target.getBoundingClientRect().top <= offset + 1) ?? headings[0];
}

function watchMenu(menu: HTMLDetailsElement, summary: HTMLElement, signal: AbortSignal): void {
    document.addEventListener(
        'click',
        (event) => {
            if (!(event.target instanceof Element)) return;
            if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
        },
        { signal },
    );
    document.addEventListener(
        'keydown',
        (event) => {
            if (event.key !== 'Escape' || !menu.open) return;
            const isReturnFocus = menu.contains(document.activeElement);
            menu.open = false;
            if (isReturnFocus) summary.focus({ preventScroll: true });
        },
        { signal },
    );
}

function readMenu(contents: HTMLElement): ContentsMenu {
    const menu = contents.querySelector('details');
    const summary = contents.querySelector('summary');
    const label = contents.querySelector('.contents-current');
    const dropdown = contents.querySelector<HTMLElement>('.contents-dropdown');
    if (!menu || !summary || !label || !dropdown) throw new Error('The contents menu is incomplete.');
    return { menu, summary, label, dropdown };
}

class PageContents extends HTMLElement {
    #listeners = new AbortController();
    #observer: ResizeObserver | undefined;
    #frame = 0;

    connectedCallback(): void {
        const header = document.querySelector<HTMLElement>('header.header');
        const article = document.querySelector('main');
        const column = this.closest<HTMLElement>('.right-sidebar');
        if (!header || !article || !column) throw new Error('The page is missing its header, main content or sidebar.');
        const { menu, summary, label, dropdown } = readMenu(this);
        const headings = readHeadings(this);
        let preferred = headings.find(({ columnLink }) => columnLink.hash === location.hash);
        let selected: ContentsHeading | undefined;
        const refresh = (): void => {
            this.#frame = 0;
            const next = findActiveHeading(headings, preferred);
            if (next === undefined || next === selected) return;
            selected?.columnLink.removeAttribute('aria-current');
            selected?.menuLink.removeAttribute('aria-current');
            selected = next;
            next.columnLink.setAttribute('aria-current', 'true');
            next.menuLink.setAttribute('aria-current', 'true');
            label.textContent = next.menuLink.textContent;
            revealLink(column, next.columnLink);
            if (menu.open) revealLink(dropdown, next.menuLink);
        };
        const schedule = (): void => {
            if (this.#frame !== 0) return;
            this.#frame = requestAnimationFrame(refresh);
        };
        if (this.#listeners.signal.aborted) this.#listeners = new AbortController();
        const { signal } = this.#listeners;
        watchNavigation(signal, (hash) => {
            preferred = headings.find(({ columnLink }) => columnLink.hash === hash);
            schedule();
        });
        watchMenu(menu, summary, signal);
        menu.addEventListener(
            'toggle',
            () => {
                if (menu.open && selected) revealLink(dropdown, selected.menuLink);
            },
            { signal },
        );
        globalThis.addEventListener('scroll', schedule, { signal, passive: true });
        globalThis.addEventListener('resize', schedule, { signal });
        globalThis.addEventListener('load', schedule, { signal });
        document.fonts.addEventListener('loadingdone', schedule, { signal });
        this.#observer = new ResizeObserver(schedule);
        for (const element of [article, header, summary]) this.#observer.observe(element);
        schedule();
    }

    disconnectedCallback(): void {
        this.#listeners.abort();
        this.#observer?.disconnect();
        cancelAnimationFrame(this.#frame);
        this.#frame = 0;
    }
}

customElements.define('gspot-contents', PageContents);
