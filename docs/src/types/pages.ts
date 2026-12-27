import type { z } from 'astro/zod';
import type { MarkdownHeading } from 'astro';
import type { LogoName } from '#docs/types/frame.ts';
import type { CollectionEntry } from 'astro:content';
import type { ListRow, FileExcerpt } from '#docs/types/mocks.ts';
import type { StarlightRouteData } from '@astrojs/starlight/route-data';
import type { INTEGRATIONS, INTEGRATION_SECTIONS, integrationPageSchema } from '#docs/config/integrations.ts';

export type ReferencePage = {
    data: {
        title: string;
        description?: string;
        editUrl: false;
        tableOfContents?: false | { maxHeadingLevel: number };
        head?: Array<{ tag: 'title'; content: string }>;
    };
    body: string;
    headings?: MarkdownHeading[];
};

export type ConfigurationGuide = { title: string; slug: string };

export type IntegrationSlug = (typeof INTEGRATIONS)[number]['slug'];

export type IntegrationPage = z.output<typeof integrationPageSchema>;

type TimelineStage = keyof (typeof INTEGRATION_SECTIONS)['timeline']['stages'];

/**
The settings, checks and examples that a page gets from the CLI reference. Empty lists hide their sections.
*/
export type IntegrationFacts = {
    page: IntegrationPage;
    settingsFile: string;
    checks: Array<{ id: string; stage: string; level: string }>;
    timeline: IntegrationPage['timeline'] & { stage: TimelineStage };
    examples: ListRow[];
    lint: { plugins: ListRow[]; added: ListRow[]; off: ListRow[] };
    rule: { file: string; text: string; excerpt: FileExcerpt } | undefined;
    settings: ListRow[];
    level: ListRow[];
    tools: ListRow[];
};

export type IntegrationRoute = {
    params: { integration: IntegrationSlug };
    props: { integration: (typeof INTEGRATIONS)[number]; facts: IntegrationFacts; docsHref: string };
};

/**
A release of CHANGELOG.md: its version, its title from src/config/changelog.ts, the first sentences of its intro, and
its notes in Markdown.
*/
export type Release = { version: string; title: string; summary: string; notes: string };

export type ReleaseRoute = { params: { version: string }; props: { release: CollectionEntry<'changelog'> } };

/**
The data URLs that the Open Graph cards share: the font, and each tile render by file name.
*/
export type OpenGraphAssets = { font: string; art: Map<string, string> };

/**
The image file of a page, and the HTML of the card that Chromium draws into it.
*/
export type OpenGraphCard = { output: URL; html: string };

export type ContentsMenu = {
    menu: HTMLDetailsElement;
    summary: HTMLElement;
    label: Element;
    dropdown: HTMLElement;
};

export type ContentsHeading = {
    target: HTMLElement;
    columnLink: HTMLAnchorElement;
    menuLink: HTMLAnchorElement;
};

export type SidebarEntry = StarlightRouteData['sidebar'][number];

/**
The sidebar link of a page, or of the index page that holds it, with the label of its top-level group. Its state is
`page` for the link of the page itself and `true` for the index page that holds it.
*/
export type SidebarPlace = { href: string; section: string; state: 'page' | 'true' };

export type SidebarTreeLink = {
    type: 'link';
    href: string;
    label: string;
    logo: LogoName | undefined;
    state: SidebarPlace['state'] | undefined;
};

/**
A language group of the sidebar, which opens to its own page and the pages of its frameworks.
*/
export type SidebarTreeGroup = {
    type: 'group';
    label: string;
    logo: LogoName | undefined;
    entries: SidebarEntry[];
    isOpen: boolean;
    /**
    An empty string when the page of the language is the current page, which marks the group as current.
    */
    current: '' | undefined;
};

type PageRule =
    | 'bad-status'
    | 'broken-image'
    | 'clipped-text'
    | 'contents'
    | 'copy'
    | 'console-error'
    | 'icon'
    | 'link'
    | 'markdown'
    | 'metadata'
    | 'overlap'
    | 'setup-window'
    | 'table-label'
    | 'page-overflow'
    | 'small-target'
    | 'small-text'
    | 'truncated-text';
export type PageFailure = { rule: PageRule; selector: string; text: string; measure: string };
export type PageLimits = { target: number; text: number };
