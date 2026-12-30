import type { ICONS } from '#docs/config/icons.ts';
import type { LOGOS } from '#docs/config/logos.ts';
import type { IntegrationSlug } from '#docs/types/pages.ts';

export type IconName = keyof typeof ICONS;

export type LogoName = keyof typeof LOGOS;

/**
A file of `src/assets/art/`, the renders in the gspot material.
*/
export type ArtFile =
    | 'cover-0.4.8.png'
    | 'feature-agents.jpg'
    | 'feature-checks.jpg'
    | 'feature-ci.jpg'
    | 'feature-hooks.jpg'
    | 'hero.jpg'
    | 'mark-tile.png'
    | `tile-${IntegrationSlug}.png`;

export type ButtonKind = 'ghost' | 'primary';

export type HeaderVariant = 'docs' | 'site';

export type FooterColumn = { title: string; links: ReadonlyArray<{ label: string; href: string }> };

export type FeatureLink = { name: string; line: string; href: string; icon: IconName };
