import {
    HEX_RADIX,
    SRGB_GAMMA,
    HEX_CHANNEL,
    CONTRAST_OFFSET,
    SRGB_CHANNEL_MAX,
    LUMINANCE_WEIGHTS,
    SRGB_LINEAR_LIMIT,
    SRGB_LINEAR_SLOPE,
} from '#docs/config/logos.ts';

/**
Measure the contrast ratio of two colors as WCAG 2 defines it, from 1 for one color to 21 for black on white.

@param color a six-digit hex color, with or without its `#`
@param background a six-digit hex color, with or without its `#`
*/
export function measureContrast(color: string, background: string): number {
    const [lighter = 0, darker = 0] = [color, background]
        .map((hex) => {
            const channels = (hex.match(HEX_CHANNEL) ?? []).map((pair) => {
                const value = Number.parseInt(pair, HEX_RADIX) / SRGB_CHANNEL_MAX;
                return value <= SRGB_LINEAR_LIMIT
                    ? value / SRGB_LINEAR_SLOPE
                    : ((value + SRGB_GAMMA.offset) / SRGB_GAMMA.scale) ** SRGB_GAMMA.exponent;
            });
            return channels.reduce((total, channel, index) => total + channel * (LUMINANCE_WEIGHTS[index] ?? 0), 0);
        })
        .toSorted((first, second) => second - first);
    return (lighter + CONTRAST_OFFSET) / (darker + CONTRAST_OFFSET);
}
