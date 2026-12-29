import { FAVICON } from '#docs/config/site.ts';
import type { Page, Locator } from 'playwright';
import { checkIntegrationLinks } from './content.ts';
import { DOCS_HOME_URL } from '#docs/config/frame.ts';
import { formatSettingsFile } from '#docs/mock-text.ts';
import type { PageFailure } from '#docs/types/pages.ts';
import { SETUP_GROUPS } from '#docs/config/home/mocks.ts';

const CONTENTS_LISTS = 2;
const PREVIOUS_LINK = -2;
const CONTENTS = 'gspot-contents';
const QUICKSTART = '/docs/quickstart/';

async function waitForLayout(page: Page): Promise<void> {
    await page.evaluate(
        () =>
            new Promise<void>((done) => {
                globalThis.requestAnimationFrame(() =>
                    globalThis.requestAnimationFrame(() => {
                        done();
                    }),
                );
            }),
    );
}

async function checkSidebar(page: Page, route: string): Promise<PageFailure[]> {
    if (!route.startsWith(DOCS_HOME_URL)) return [];
    const menu = page.locator('.docs-menu-button');
    const isMobile = await menu.isVisible();
    if (isMobile) {
        await menu.press('Enter');
        await waitForLayout(page);
    }
    const selector = '[data-sidebar-tree]';
    const state = await page.locator(selector).evaluateAll(([tree]) => {
        if (!tree) return { sidebar: false };
        const { location } = globalThis;
        const isDirect = [...tree.querySelectorAll('a')].some((link) => link.pathname === location.pathname);
        const selected = tree.querySelectorAll('[aria-current]');
        const [link] = selected;
        if (!(link instanceof HTMLAnchorElement)) return { currentLink: false };
        const fill = globalThis.getComputedStyle(link).backgroundColor;
        const rows = [...tree.querySelectorAll('a, summary')];
        const highlighted = rows.filter((row) => globalThis.getComputedStyle(row).backgroundColor === fill);
        const bounds = link.getBoundingClientRect();
        const parent = new URL('..', location.href).pathname;
        return {
            onlyLink: selected.length === 1,
            onlyHighlight: highlighted.length === 1,
            destination: isDirect
                ? link.pathname === location.pathname
                : link.pathname === parent && parent !== '/docs/',
            state: link.ariaCurrent === (isDirect ? 'page' : 'true'),
            visible: link.checkVisibility() && bounds.top >= 0 && bounds.bottom <= globalThis.innerHeight,
        };
    });
    if (isMobile) await page.keyboard.press('Escape');
    if (Object.values(state).every(Boolean)) return [];
    return [{ rule: 'sidebar', selector, text: 'Current page', measure: JSON.stringify(state) }];
}

async function checkActiveHeading(page: Page, target: string, action: string): Promise<PageFailure[]> {
    await waitForLayout(page);
    const state = await page.evaluate(() => {
        const selected = [
            ...globalThis.document.querySelectorAll<HTMLAnchorElement>('gspot-contents a[aria-current="true"]'),
        ];
        const label = globalThis.document.querySelector('.contents-current')?.textContent;
        return { hashes: selected.map((link) => link.hash), labelMatches: selected[0]?.textContent === label };
    });
    if (state.hashes.length === CONTENTS_LISTS && state.hashes.every((hash) => hash === target) && state.labelMatches)
        return [];
    return [
        {
            rule: 'contents',
            selector: CONTENTS,
            text: action,
            measure: `Expected ${target}. Got ${JSON.stringify(state)}.`,
        },
    ];
}

async function checkContents(page: Page): Promise<PageFailure[]> {
    const { last, straight } = await page.evaluate(() => {
        const links = [...globalThis.document.querySelectorAll<HTMLAnchorElement>('.contents-column a')];
        const visible = links.filter((link) => link.getClientRects().length > 0);
        const first = visible[0]?.getBoundingClientRect().left ?? 0;
        const isAligned = visible.every((link, index) => {
            const style = globalThis.getComputedStyle(link);
            const rect = link.getBoundingClientRect();
            const previous = visible[index - 1]?.getBoundingClientRect();
            return (
                style.borderRadius === '0px' &&
                style.borderInlineStartWidth === '1px' &&
                Math.abs(rect.left - first) <= 1 &&
                Math.abs(rect.top - (previous?.bottom ?? rect.top)) <= 1
            );
        });
        const root = globalThis.document.documentElement;
        const end = root.scrollHeight - root.clientHeight;
        globalThis.scrollTo(0, end);
        return { last: end > 1 ? links.at(-1)?.hash : '#_top', straight: isAligned };
    });
    if (last === undefined) return [{ rule: 'contents', selector: CONTENTS, text: 'Missing links', measure: '' }];
    const failures = await checkActiveHeading(page, last, 'End of the page');
    const navigation = page.locator(CONTENTS).getByRole('navigation', { name: /\S/u });
    const [navigationCount, unnamedSidebarCount] = await Promise.all([
        navigation.count(),
        page.getByRole('complementary', { name: '', exact: true }).filter({ has: navigation }).count(),
    ]);
    if (navigationCount !== 1 || unnamedSidebarCount > 0)
        failures.push({
            rule: 'contents',
            selector: CONTENTS,
            text: 'The contents list needs one named navigation landmark.',
            measure:
                unnamedSidebarCount > 0
                    ? 'An unnamed sidebar contains the list.'
                    : `Expected 1 named landmark. Found ${navigationCount}.`,
        });
    if (!straight)
        failures.push({ rule: 'contents', selector: CONTENTS, text: 'The indicator bends or has gaps.', measure: '' });
    await page.evaluate(() => {
        globalThis.scrollTo(0, 0);
    });
    return [...failures, ...(await checkActiveHeading(page, '#_top', 'Top of the page'))];
}

async function checkNavigation(page: Page): Promise<PageFailure[]> {
    const address = page.url();
    const column = page.locator('.contents-column a');
    const last = await column.last().evaluate((link: HTMLAnchorElement) => link.hash);
    await page.goto(address + last);
    const failures = await checkActiveHeading(page, last, 'Direct link');
    const summary = page.locator('.contents-menu summary');
    const isMobile = await summary.isVisible();
    const links = isMobile ? page.locator('.contents-menu a') : column;
    const previous = links.nth(PREVIOUS_LINK);
    if (isMobile) {
        await summary.press('Enter');
        await previous.press('Escape');
        if (
            !(await summary.evaluate((element) => globalThis.document.activeElement === element)) ||
            (await previous.isVisible())
        )
            failures.push({
                rule: 'contents',
                selector: CONTENTS,
                text: 'Escape should return focus to the menu.',
                measure: '',
            });
        await summary.press('Enter');
    }
    const hash = await previous.evaluate((link: HTMLAnchorElement) => link.hash);
    await previous.press('Enter');
    failures.push(...(await checkActiveHeading(page, hash, 'Keyboard activation')));
    if (isMobile && (await previous.isVisible()))
        failures.push({
            rule: 'contents',
            selector: CONTENTS,
            text: 'The menu stayed open after a click.',
            measure: '',
        });
    await page.goBack();
    failures.push(...(await checkActiveHeading(page, last, 'Back')));
    await page.goForward();
    failures.push(...(await checkActiveHeading(page, hash, 'Forward')));
    await page.evaluate(() => {
        globalThis.scrollTo(0, 0);
    });
    failures.push(...(await checkActiveHeading(page, '#_top', 'Scroll away from a link')));
    await page.keyboard.press('End');
    await page.waitForFunction(() => {
        const root = globalThis.document.documentElement;
        return root.scrollHeight - root.clientHeight - globalThis.scrollY <= 1;
    });
    failures.push(...(await checkActiveHeading(page, last, 'Scroll after following a link')));
    if (page.url() !== address + hash)
        failures.push({
            rule: 'contents',
            selector: CONTENTS,
            text: 'Scrolling changed the URL.',
            measure: page.url(),
        });
    await page.goto(address);
    return failures;
}

async function measureExample(page: Page, id: string): Promise<{ height: number; gap: number; fits: boolean }> {
    return page.locator(`#${id}`).evaluate((panel) => {
        const frame = panel.closest('[data-window]');
        if (!frame) throw new Error(`Missing window around ${panel.id}`);
        const footer = frame.querySelector('.window-footer');
        const pre = panel.querySelector('pre');
        if (!footer || !pre) throw new Error(`Missing code or footer in ${panel.id}`);
        const lines = [...pre.querySelectorAll<HTMLElement>('.line')];
        const gap = footer.getBoundingClientRect().top - pre.getBoundingClientRect().bottom;
        const hasRoom = [pre, ...lines].every((row) => row.scrollWidth <= row.clientWidth + 1);
        const active = [...globalThis.document.querySelectorAll('.setup-file')].filter(
            (file) => !file.closest('[hidden]'),
        );
        return {
            height: frame.getBoundingClientRect().height,
            gap,
            fits: gap >= -1 && hasRoom && active.length === 1 && active[0] === panel && panel.checkVisibility(),
        };
    });
}

async function checkCopy(group: Locator, id: string, expected: string): Promise<PageFailure[]> {
    const failures: PageFailure[] = [];
    await group.locator('.copy-button').press('Enter');
    const copy = await group.evaluate(() => {
        const text = globalThis.document.body.dataset['copy'];
        delete globalThis.document.body.dataset['copy'];
        return text;
    });
    if (copy !== expected)
        failures.push({
            rule: 'copy',
            selector: id,
            text: 'The clipboard differs from the example.',
            measure: copy ?? '',
        });
    return failures;
}

async function checkSetup(page: Page): Promise<PageFailure[]> {
    const failures: PageFailure[] = [];
    await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', {
            value: {
                writeText: (text: string) => {
                    globalThis.document.body.dataset['copy'] = text;
                    return Promise.resolve();
                },
            },
        });
    });
    const groups = page.locator('.setup-groups [aria-selected="true"]');
    const heights: number[] = [];
    const gaps: number[] = [];
    for (const [index, group] of SETUP_GROUPS.entries()) {
        await groups.press(index === 0 ? 'Home' : 'ArrowRight');
        const panel = page.locator(`#setup-${group.key}-panel`);
        for (const [position, example] of group.examples.entries()) {
            await panel.locator('[aria-selected="true"]').press(position === 0 ? 'Home' : 'ArrowRight');
            const id = `setup-${group.key}-${example.key}-panel`;
            const { height, gap, fits } = await measureExample(page, id);
            heights.push(height);
            gaps.push(gap);
            if (!fits)
                failures.push({
                    rule: 'setup-window',
                    selector: id,
                    text: 'The example does not fit.',
                    measure: String(gap),
                });
            failures.push(...(await checkCopy(panel, id, formatSettingsFile(example.settings))));
        }
    }
    const variation = Math.max(...heights) - Math.min(...heights);
    const unused = Math.min(...gaps);
    if (variation > 1 || unused > 1)
        failures.push({
            rule: 'setup-window',
            selector: '.setup',
            text: 'The window should fit the tallest example.',
            measure: `Height varies by ${variation} px with ${unused} px to spare.`,
        });
    return failures;
}

async function checkTableLabels(page: Page): Promise<PageFailure[]> {
    const tables = await page.locator('.table-scroll').evaluateAll((elements) =>
        elements.map((table) => ({
            label: table.getAttribute('aria-label')?.trim() ?? '',
            tabIndex: table.tabIndex,
        })),
    );
    const labels = new Set<string>();
    const failures: PageFailure[] = [];
    for (const [index, { label, tabIndex }] of tables.entries()) {
        if (label === '' || labels.has(label) || tabIndex !== 0)
            failures.push({
                rule: 'table-label',
                selector: `.table-scroll >> nth=${index}`,
                text: label,
                measure: 'Each table needs its own name and a tab stop.',
            });
        labels.add(label);
    }
    return failures;
}

export async function checkInteractions(page: Page, route: string): Promise<PageFailure[]> {
    const failures = await checkTableLabels(page);
    const icons = await page
        .locator('link[rel~="icon"]')
        .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    if (icons.length !== 1 || icons[0] !== FAVICON)
        failures.push({ rule: 'icon', selector: 'link', text: FAVICON, measure: icons.join(', ') });
    failures.push(...(await checkSidebar(page, route)));
    if (await page.locator('html[data-has-toc]').count()) failures.push(...(await checkContents(page)));
    if (route === QUICKSTART) failures.push(...(await checkNavigation(page)));
    if (route === '/' || route === DOCS_HOME_URL) failures.push(...(await checkIntegrationLinks(page, route)));
    if (route === '/') failures.push(...(await checkSetup(page)));
    return failures;
}
