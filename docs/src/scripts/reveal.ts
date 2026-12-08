import { REVEAL_MARGIN, REVEAL_ROW_DELAY, REDUCED_MOTION_QUERY } from '#docs/config/scripts.ts';

// A section with the reveal class fades in once as it scrolls into view, and the rows of a mock with data-rows appear one
// by one. The script hides only what lies below the screen when the page loads, so without scripts or with reduced
// motion every section and row shows at once.
if (!globalThis.matchMedia(REDUCED_MOTION_QUERY).matches) {
    const observer = new IntersectionObserver(
        (entries) => {
            for (const { target, isIntersecting } of entries) {
                target.classList.toggle('is-waiting', !isIntersecting);
                if (isIntersecting) observer.unobserve(target);
            }
        },
        { rootMargin: REVEAL_MARGIN },
    );
    for (const element of document.querySelectorAll('.reveal, [data-rows]')) observer.observe(element);
    for (const list of document.querySelectorAll('[data-rows]'))
        for (const [index, row] of list.querySelectorAll<HTMLElement>('[data-row]').entries())
            row.style.transitionDelay = `${String(index * REVEAL_ROW_DELAY)}ms`;
}
