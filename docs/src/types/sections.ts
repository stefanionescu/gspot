import type { ArtFile, IconName, LogoName } from '#docs/types/frame.ts';

export type PageLink = { label: string; href: string };

/**
A section of text beside a mock: a heading, one or two sentences, and a link.
*/
type SplitSection = { title: string; text: string; link: PageLink };

/**
A cell of a grid: a line icon, a title, and one sentence. Backticks in the sentence mark code.
*/
export type FeatureCell = { href: string; icon: IconName; title: string; text: string };

/**
A link to a guide, with its icon or logo.
*/
export type GuideColumn = {
    mark: { icon: IconName } | { logo: LogoName };
    title: string;
    text: string;
    link: PageLink;
};

/**
A tool of the tools row. A tool without a Simple Icons logo shows its name alone.
*/
export type ToolMark = { name: string; logo?: LogoName };

/**
The copy of a feature page: its hero, three sections, and three columns.
*/
export type FeaturePage = {
    art: ArtFile;
    heading: string;
    lead: string;
    docs: PageLink;
    sections: readonly [SplitSection, SplitSection, SplitSection];
    columns: readonly [GuideColumn, GuideColumn, GuideColumn];
};
