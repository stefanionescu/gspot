// The orbit turns only while it is on screen. The hero shows the orbit until its render loads, then the render.
const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) entry.target.classList.toggle('is-paused', !entry.isIntersecting);
});
for (const orbit of document.querySelectorAll('[data-orbit]')) observer.observe(orbit);

for (const visual of document.querySelectorAll('[data-hero-art]')) {
    const image = visual.querySelector('img');
    if (image === null) throw new Error('The hero holds no render.');
    if (image.complete && image.naturalWidth > 0) visual.classList.add('has-art');
    else
        image.addEventListener(
            'load',
            () => {
                visual.classList.add('has-art');
            },
            { once: true },
        );
}
