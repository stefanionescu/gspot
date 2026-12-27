// The browser scripts import this file, so it imports nothing.

// contents
export const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' ']);

// copy
export const COPY_MESSAGES = {
    copied: 'Copied to the clipboard.',
    failed: 'Copy failed. Select and copy the text.',
} as const;
export const COPY_RESET_DELAY = 1500;

// header
export const HEADER_SCROLL_OFFSET = 8;

// panels
// A panel opens on hover only with a mouse, and waits this long before it closes, so the pointer can cross the gap.
export const PANEL_CLOSE_DELAY = 160;
export const PANEL_HOVER_QUERY = '(hover: hover) and (pointer: fine)';

// install pill
export const INSTALL_OPTION_SELECTOR = '[data-install-option]';

// tabs
// A tab belongs to the tab list that holds it directly, so a panel can hold a tab list of its own.
export const TAB_SELECTOR = '[data-tabs] > [role="tab"]';

// theme switch
// The docs open dark until a reader picks another theme, as the site pages are dark.
export const DEFAULT_THEME = 'dark';
export const THEME_SCHEME_QUERY = '(prefers-color-scheme: light)';
export const THEME_STORAGE_KEY = 'starlight-theme';
