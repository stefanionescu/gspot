import { INSTALL_OPTION_SELECTOR } from '#docs/config/scripts.ts';

/**
Show and copy the add command of the package manager that an option of the pill names, and close the menu.
*/
function selectInstallOption(option: HTMLElement, pill: HTMLElement): void {
    const { installOption: command, installName: name } = option.dataset;
    if (command === undefined || name === undefined) throw new Error('An install option names no command.');
    for (const other of pill.querySelectorAll(INSTALL_OPTION_SELECTOR))
        other.setAttribute('aria-pressed', String(other === option));
    for (const label of pill.querySelectorAll('[data-install-label]')) label.textContent = name;
    for (const text of pill.querySelectorAll('[data-install-command]')) text.textContent = command;
    for (const button of pill.querySelectorAll<HTMLElement>('.copy-button')) button.dataset['copy'] = command;
    option.closest<HTMLElement>('[popover]')?.hidePopover();
}

// The menu of an install pill picks a package manager.
document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const option = event.target.closest<HTMLElement>(INSTALL_OPTION_SELECTOR);
    const pill = option?.closest<HTMLElement>('[data-install-pill]') ?? null;
    if (option !== null && pill !== null) selectInstallOption(option, pill);
});
