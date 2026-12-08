import {
    siRuff,
    siYaml,
    siBiome,
    siAstro,
    siReact,
    siSwift,
    siEslint,
    siDjango,
    siDocker,
    siPython,
    siSvelte,
    siGnubash,
    siFastapi,
    siPrettier,
    siVuedotjs,
    siSupabase,
    siNextdotjs,
    siJavascript,
    siPostgresql,
    siTypescript,
    siGithubactions,
} from 'simple-icons';

// logo contrast
// A logo color under the WCAG contrast of essential graphics on the canvas draws the logo in white, as Next.js and
// Django draw their own logos on dark backgrounds.
export const LOGO_LIGHT_COLOR = '#fff';
export const LOGO_MIN_CONTRAST = 3;

// logos
// Simple Icons names each logo by its slug, and the site uses the same names.
export const LOGOS = {
    astro: siAstro,
    biome: siBiome,
    django: siDjango,
    docker: siDocker,
    eslint: siEslint,
    fastapi: siFastapi,
    githubactions: siGithubactions,
    gnubash: siGnubash,
    javascript: siJavascript,
    nextdotjs: siNextdotjs,
    postgresql: siPostgresql,
    prettier: siPrettier,
    python: siPython,
    react: siReact,
    ruff: siRuff,
    supabase: siSupabase,
    svelte: siSvelte,
    swift: siSwift,
    typescript: siTypescript,
    vuedotjs: siVuedotjs,
    yaml: siYaml,
} as const;

// relative luminance
// WCAG 2 computes the relative luminance of an sRGB color from these weights and transfer constants.
export const CONTRAST_OFFSET = 0.05;
export const HEX_CHANNEL = /[\da-f]{2}/giu;
export const HEX_RADIX = 16;
export const LUMINANCE_WEIGHTS = [0.2126, 0.7152, 0.0722] as const;
export const SRGB_CHANNEL_MAX = 255;
export const SRGB_GAMMA = { offset: 0.055, scale: 1.055, exponent: 2.4 } as const;
export const SRGB_LINEAR_LIMIT = 0.04045;
export const SRGB_LINEAR_SLOPE = 12.92;
