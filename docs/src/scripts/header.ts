import { HEADER_SCROLL_OFFSET } from '#docs/config/scripts.ts';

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
