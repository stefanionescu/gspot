import type { PageLimits, PageFailure } from '#docs/types/pages.ts';

// The layout checks of the site audit. Playwright sends them to each page as source text, so a function here reads
// only the other functions and the constants that buildPageScript writes beside them.

type ClipAxes = { x: boolean; y: boolean };

const PAGE_CONSTANTS = {
    // Astro adds a hashed class to each element of a component with scoped styles, which names nothing a reader knows.
    astroClass: 'astro-',
    classLimit: 2,
    clipping: ['hidden', 'clip'],
    // A box of this size or less that clips its content holds text for screen readers only.
    hiddenSize: 1,
    hiddenClips: ['rect(0px, 0px, 0px, 0px)', 'inset(50%)'],
    inlineParents: ['p', 'li', 'td', 'dd'],
    interactive: 'a[href], button, input, select, summary, [role="tab"]',
    overlapTolerance: 2,
    scrollRegion: '[data-scroll]',
    selectorDepth: 4,
    textLimit: 200,
    // Subpixel layout leaves a rounding error under one pixel.
    tolerance: 1,
};

function describeElement(element: Element): Pick<PageFailure, 'selector' | 'text'> {
    const names: string[] = [];
    for (
        let node: Element | null = element;
        node !== null && names.length < PAGE_CONSTANTS.selectorDepth;
        node = node.parentElement
    ) {
        const classes = [...node.classList]
            .filter((name) => !name.startsWith(PAGE_CONSTANTS.astroClass))
            .slice(0, PAGE_CONSTANTS.classLimit);
        names.unshift(node.id === '' ? [node.localName, ...classes].join('.') : `${node.localName}#${node.id}`);
        if (node.id !== '') break;
    }
    const content = element.textContent;
    const text = content.trim() === '' ? (element.getAttribute('aria-label') ?? '') : content;
    return { selector: names.join(' > '), text: text.slice(0, PAGE_CONSTANTS.textLimit) };
}

/**
Tell whether an element hides what it holds: a clip of zero size, or a box of a pixel or less that clips its overflow.
Screen reader text hides itself this way.
*/
function isClippedAway(element: Element): boolean {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    const isTiny =
        (box.width <= PAGE_CONSTANTS.hiddenSize || box.height <= PAGE_CONSTANTS.hiddenSize) &&
        style.overflowX !== 'visible';
    return (
        isTiny ||
        PAGE_CONSTANTS.hiddenClips.includes(style.getPropertyValue('clip')) ||
        PAGE_CONSTANTS.hiddenClips.includes(style.clipPath)
    );
}

function isShown(element: Element): boolean {
    const box = element.getBoundingClientRect();
    const isVisible = element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    if (!isVisible || box.width <= PAGE_CONSTANTS.hiddenSize || box.height <= PAGE_CONSTANTS.hiddenSize) return false;
    for (let node: Element | null = element; node !== null; node = node.parentElement)
        if (isClippedAway(node)) return false;
    return true;
}

/**
Tell whether an element from `element` up to `container`, `container` left out, clips or scrolls its content. That
element then decides what of the content shows, not `container`.
*/
function isInsideClip(element: Element, container: Element): boolean {
    for (let node: Element | null = element; node !== null && node !== container; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.overflowX !== 'visible' || style.overflowY !== 'visible' || node.matches(PAGE_CONSTANTS.scrollRegion))
            return true;
    }
    return false;
}

async function listBrokenImages(): Promise<PageFailure[]> {
    const images = [...document.images];
    for (const image of images) image.loading = 'eager';
    await Promise.allSettled(images.map(async (image) => image.decode()));
    return images
        .filter((image) => image.complete && image.naturalWidth === 0)
        .map((image) => ({
            rule: 'broken-image',
            selector: describeElement(image).selector,
            text: image.currentSrc,
            measure: 'naturalWidth 0',
        }));
}

function listPageOverflow(): PageFailure[] {
    const { clientWidth, scrollWidth } = document.documentElement;
    if (scrollWidth <= clientWidth + PAGE_CONSTANTS.tolerance) return [];
    const edges = [...document.body.querySelectorAll('*')].map((element) => ({
        element,
        right: element.getBoundingClientRect().right,
    }));
    const [widest = { element: document.body, right: 0 }] = edges
        .filter(
            ({ element, right }) =>
                right > clientWidth + PAGE_CONSTANTS.tolerance &&
                (element.parentElement === null || !isInsideClip(element.parentElement, document.body)),
        )
        .toSorted((first, second) => second.right - first.right);
    return [
        {
            rule: 'page-overflow',
            ...describeElement(widest.element),
            measure: `page ${String(scrollWidth)} px wide in a ${String(clientWidth)} px viewport, element right edge at ${widest.right.toFixed(1)} px`,
        },
    ];
}

function detectClipAxes(element: Element, style: CSSStyleDeclaration): ClipAxes {
    const isX =
        PAGE_CONSTANTS.clipping.includes(style.overflowX) &&
        element.scrollWidth > element.clientWidth + PAGE_CONSTANTS.tolerance;
    const isY =
        PAGE_CONSTANTS.clipping.includes(style.overflowY) &&
        element.scrollHeight > element.clientHeight + PAGE_CONSTANTS.tolerance;
    return { x: isX, y: isY };
}

function isVisibleText(node: Node, container: Element): boolean {
    const parent = node.parentElement;
    const hasText = (node.textContent ?? '').trim() !== '';
    return (
        hasText &&
        parent !== null &&
        parent.checkVisibility({ visibilityProperty: true }) &&
        !isInsideClip(parent, container)
    );
}

/**
Find text that `element` cuts off on an axis that it clips. A scroll region clips nothing, because people scroll it.
*/
function findCutText(element: Element, axes: ClipAxes): string {
    if ((!axes.x && !axes.y) || element.closest(PAGE_CONSTANTS.scrollRegion) !== null) return '';
    const outer = element.getBoundingClientRect();
    const box = new DOMRect(
        outer.left + element.clientLeft,
        outer.top + element.clientTop,
        element.clientWidth,
        element.clientHeight,
    );
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const isCut = [...range.getClientRects()].some(
            (rect) =>
                (axes.x &&
                    (rect.left < box.left - PAGE_CONSTANTS.tolerance ||
                        rect.right > box.right + PAGE_CONSTANTS.tolerance)) ||
                (axes.y &&
                    (rect.top < box.top - PAGE_CONSTANTS.tolerance ||
                        rect.bottom > box.bottom + PAGE_CONSTANTS.tolerance)),
        );
        if (isCut && isVisibleText(node, element)) return node.textContent ?? '';
    }
    return '';
}

function checkClipping(element: Element): PageFailure[] {
    const style = getComputedStyle(element);
    const axes = detectClipAxes(element, style);
    const isTruncated = (style.textOverflow === 'ellipsis' && axes.x) || (style.webkitLineClamp !== 'none' && axes.y);
    const text = isTruncated ? element.textContent : findCutText(element, axes);
    if (text.trim() === '' || !isShown(element)) return [];
    return [
        {
            rule: isTruncated ? 'truncated-text' : 'clipped-text',
            selector: describeElement(element).selector,
            text: text.slice(0, PAGE_CONSTANTS.textLimit),
            measure: `content ${String(element.scrollWidth)} x ${String(element.scrollHeight)} px in a ${String(element.clientWidth)} x ${String(element.clientHeight)} px box`,
        },
    ];
}

/**
List the boxes of the ancestors that clip or scroll an element. The ancestors of a fixed element do not clip it.
*/
function listClips(element: Element): DOMRect[] {
    const clips: DOMRect[] = [];
    let style = getComputedStyle(element);
    for (let node = element.parentElement; node !== null && style.position !== 'fixed'; node = node.parentElement) {
        style = getComputedStyle(node);
        if (style.overflow !== 'visible') clips.push(node.getBoundingClientRect());
    }
    return clips;
}

/**
Measure the boxes of an element, one per line for a link that wraps, cut to what its clipping ancestors leave in view.
*/
function measureVisibleBoxes(element: Element): DOMRect[] {
    const clips = listClips(element);
    const boxes: DOMRect[] = [];
    for (const rect of element.getClientRects()) {
        const left = Math.max(rect.left, ...clips.map((clip) => clip.left));
        const top = Math.max(rect.top, ...clips.map((clip) => clip.top));
        const right = Math.min(rect.right, ...clips.map((clip) => clip.right));
        const bottom = Math.min(rect.bottom, ...clips.map((clip) => clip.bottom));
        if (right > left && bottom > top) boxes.push(new DOMRect(left, top, right - left, bottom - top));
    }
    return boxes;
}

function measureOverlap(first: DOMRect[], second: DOMRect[]): DOMRect | undefined {
    for (const one of first)
        for (const other of second) {
            const [left, top] = [Math.max(one.left, other.left), Math.max(one.top, other.top)];
            const [width, height] = [Math.min(one.right, other.right) - left, Math.min(one.bottom, other.bottom) - top];
            if (width > PAGE_CONSTANTS.overlapTolerance && height > PAGE_CONSTANTS.overlapTolerance)
                return new DOMRect(left, top, width, height);
        }
    return undefined;
}

function listOverlaps(targets: Element[]): PageFailure[] {
    const entries = targets
        .map((element) => ({ element, boxes: measureVisibleBoxes(element) }))
        .filter(({ boxes }) => boxes.length > 0);
    return entries.flatMap((first, index) =>
        entries.slice(index + 1).flatMap((second): PageFailure[] => {
            const overlap = measureOverlap(first.boxes, second.boxes);
            const isNested = first.element.contains(second.element) || second.element.contains(first.element);
            if (overlap === undefined || isNested) return [];
            const measure = `overlaps ${describeElement(second.element).selector} by ${overlap.width.toFixed(1)} x ${overlap.height.toFixed(1)} px`;
            return [{ rule: 'overlap', ...describeElement(first.element), measure }];
        }),
    );
}

function isLinkInText(element: Element): boolean {
    const parent = element.parentElement;
    const otherText = (parent?.textContent ?? '').replace(element.textContent, '').trim();
    return (
        element.localName === 'a' &&
        parent !== null &&
        PAGE_CONSTANTS.inlineParents.includes(parent.localName) &&
        otherText !== ''
    );
}

function listSmallTargets(targets: Element[], minimum: number): PageFailure[] {
    return targets.flatMap((element): PageFailure[] => {
        const { width, height } = element.getBoundingClientRect();
        if ((width >= minimum && height >= minimum) || isLinkInText(element)) return [];
        const measure = `${width.toFixed(1)} x ${height.toFixed(1)} px, under ${String(minimum)} x ${String(minimum)} px`;
        return [{ rule: 'small-target', ...describeElement(element), measure }];
    });
}

/**
Measure the font size of an element as the screen shows it: an SVG viewBox and each CSS transform or scale of an
ancestor shrink or grow the computed size.
*/
function measureFontSize(element: Element): number {
    const size = Number(getComputedStyle(element).fontSize.replace('px', ''));
    const matrix = element instanceof SVGGraphicsElement ? element.getScreenCTM() : null;
    if (matrix !== null) return size * Math.hypot(matrix.a, matrix.b);
    let scale = 1;
    for (let node: Element | null = element; node !== null; node = node.parentElement) {
        const style = getComputedStyle(node);
        const transform = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
        const [factor = 'none'] = style.scale.split(' ', 1);
        scale *= Math.hypot(transform.a, transform.b) * (factor === 'none' ? 1 : Number(factor));
    }
    return size * scale;
}

function listTextParents(): Set<Element> {
    const parents = new Set<Element>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode())
        if (node.parentElement !== null && (node.textContent ?? '').trim() !== '') parents.add(node.parentElement);
    return parents;
}

/**
List the elements whose own text shows under `minimum` pixels. Elements with the same selector and size form one
failure, so that a code block with a span per token does not fill the report.
*/
function listSmallText(minimum: number): PageFailure[] {
    const groups = new Map<string, PageFailure & { count: number }>();
    for (const parent of listTextParents()) {
        const size = measureFontSize(parent);
        if (size >= minimum || !isShown(parent)) continue;
        const failure = { rule: 'small-text' as const, ...describeElement(parent), measure: `${size.toFixed(1)} px` };
        const key = `${failure.selector} ${failure.measure}`;
        groups.set(key, { ...failure, count: (groups.get(key)?.count ?? 0) + 1 });
    }
    return groups
        .values()
        .map(({ count, ...failure }) => ({
            ...failure,
            measure: count === 1 ? failure.measure : `${failure.measure} in ${String(count)} elements`,
        }))
        .toArray();
}

async function checkPage(limits: PageLimits): Promise<PageFailure[]> {
    const images = await listBrokenImages();
    await document.fonts.ready;
    const targets = [...document.querySelectorAll(PAGE_CONSTANTS.interactive)].filter((element) => isShown(element));
    return [
        ...images,
        ...listPageOverflow(),
        ...[...document.body.querySelectorAll('*')].flatMap((element) => checkClipping(element)),
        ...listOverlaps(targets),
        ...listSmallTargets(targets, limits.target),
        ...listSmallText(limits.text),
    ];
}

const PAGE_FUNCTIONS = [
    describeElement,
    isClippedAway,
    isShown,
    isInsideClip,
    listBrokenImages,
    listPageOverflow,
    detectClipAxes,
    isVisibleText,
    findCutText,
    checkClipping,
    listClips,
    measureVisibleBoxes,
    measureOverlap,
    listOverlaps,
    isLinkInText,
    listSmallTargets,
    measureFontSize,
    listTextParents,
    listSmallText,
    checkPage,
];

/**
Build the expression that runs every layout check in a page and evaluates to its failures. It first makes each lazy
image load, so that a broken image shows and the screenshot holds every image.
*/
export function buildPageScript(limits: PageLimits): string {
    const constants = `const PAGE_CONSTANTS = ${JSON.stringify(PAGE_CONSTANTS)};`;
    const functions = PAGE_FUNCTIONS.map(String);
    return `(() => {\n${[constants, ...functions].join('\n')}\nreturn checkPage(${JSON.stringify(limits)});\n})()`;
}
