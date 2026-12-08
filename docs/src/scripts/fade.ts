// A scroll region with data-scroll-fade fades the side that holds more content, so a reader sees that it scrolls.
function markOverflow(region: HTMLElement): void {
    const offset = Math.abs(region.scrollLeft);
    region.classList.toggle('has-overflow-start', offset > 1);
    region.classList.toggle('has-overflow-end', offset < region.scrollWidth - region.clientWidth - 1);
}

const observer = new ResizeObserver((entries) => {
    for (const entry of entries) if (entry.target instanceof HTMLElement) markOverflow(entry.target);
});
for (const region of document.querySelectorAll<HTMLElement>('[data-scroll-fade]')) {
    observer.observe(region);
    region.addEventListener(
        'scroll',
        () => {
            markOverflow(region);
        },
        { passive: true },
    );
}
