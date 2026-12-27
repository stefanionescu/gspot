import { COPY_MESSAGES, COPY_RESET_DELAY } from '#docs/config/scripts.ts';

// A copy button copies its data-copy text, or else the code that its window shows. It shows its copied state for a
// moment, and the status line of the page announces the result.
const status = document.querySelector<HTMLElement>('[data-copy-status]');
const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

// A copy link opens a page that shows the text to a reader without scripts. With this script it copies instead, so it
// acts as a button, and Space presses it as Enter does.
for (const link of document.querySelectorAll('a.copy-button')) link.setAttribute('role', 'button');
document.addEventListener('keydown', (event) => {
    if (event.key !== ' ' || !(event.target instanceof HTMLAnchorElement)) return;
    if (!event.target.classList.contains('copy-button')) return;
    event.preventDefault();
    event.target.click();
});

document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLElement>('.copy-button');
    if (button === null) return;
    event.preventDefault();
    const code = [...(button.closest('[data-window]')?.querySelectorAll('pre') ?? [])].find(
        (pre) => pre.closest('[hidden]') === null && pre.checkVisibility(),
    );
    const text = button.dataset['copy'] ?? code?.textContent;
    if (text === undefined) throw new Error('A copy button has no text and no visible code to copy.');
    navigator.clipboard
        .writeText(text)
        .then(() => {
            button.classList.add('is-copied');
            if (status !== null) status.textContent = COPY_MESSAGES.copied;
            clearTimeout(timers.get(button));
            timers.set(
                button,
                setTimeout(() => {
                    button.classList.remove('is-copied');
                    if (status !== null) status.textContent = '';
                }, COPY_RESET_DELAY),
            );
        })
        .catch((error: unknown) => {
            if (!(error instanceof DOMException)) throw error;
            if (status !== null) status.textContent = COPY_MESSAGES.failed;
        });
});
