import { PANEL_CLOSE_DELAY, PANEL_HOVER_QUERY, HEADER_SCROLL_OFFSET } from '#docs/config/scripts.ts';

// The site header is transparent at the top of the page, and shows its background once the page scrolls. The docs
// header always shows it.
const header = document.querySelector<HTMLElement>('[data-site-header][data-variant="site"]');
if (header !== null) {
    header.classList.toggle('is-scrolled', window.scrollY > HEADER_SCROLL_OFFSET);
    window.addEventListener(
        'scroll',
        () => header.classList.toggle('is-scrolled', window.scrollY > HEADER_SCROLL_OFFSET),
        { passive: true },
    );
}

// The header panels and the menu are popovers, so the browser opens them on a click and closes them on Escape or a
// click outside. This script mirrors the open state on each trigger, and opens a header panel on hover with a mouse.
const hover = globalThis.matchMedia(PANEL_HOVER_QUERY);

function openOnHover(trigger: HTMLButtonElement, panel: HTMLElement): void {
    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    const open = (event: PointerEvent): void => {
        if (event.pointerType !== 'mouse' || !hover.matches) return;
        clearTimeout(closeTimer);
        if (!panel.matches(':popover-open')) panel.showPopover();
    };
    const close = (event: PointerEvent): void => {
        if (event.pointerType !== 'mouse' || !hover.matches) return;
        closeTimer = setTimeout(() => {
            if (panel.matches(':popover-open')) panel.hidePopover();
        }, PANEL_CLOSE_DELAY);
    };
    trigger.addEventListener('pointerenter', open);
    panel.addEventListener('pointerenter', open);
    trigger.addEventListener('pointerleave', close);
    panel.addEventListener('pointerleave', close);
    // A mouse click on a panel that hover opened keeps it open. A key press still toggles it.
    trigger.addEventListener('click', (event) => {
        if (event.detail > 0 && hover.matches && panel.matches(':popover-open')) event.preventDefault();
    });
}

for (const trigger of document.querySelectorAll<HTMLButtonElement>('[data-popover-trigger]')) {
    const panel = trigger.popoverTargetElement;
    if (!(panel instanceof HTMLElement)) throw new TypeError(`The trigger ${trigger.textContent} names no popover.`);
    panel.addEventListener('toggle', (event) => {
        trigger.setAttribute('aria-expanded', String(event.newState === 'open'));
    });
    if ('hoverOpen' in trigger.dataset) openOnHover(trigger, panel);
}
