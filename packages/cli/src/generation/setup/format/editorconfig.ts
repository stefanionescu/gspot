import { isUtf8 } from 'node:buffer';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import type { PrettierOptions } from '#cli/types/generation.ts';
import { DIGITS_ONLY } from '#cli/config/configurations/naming.ts';
import { prettierOptionsSchema } from '#cli/schemas/generation.ts';
import { EDITORCONFIG_FILE } from '#cli/config/generation/setup.ts';
import { parseEditorconfigSections } from '#cli/parsers/formats/ini.ts';
import { EDITORCONFIG_FIXED_SECTIONS } from '#cli/config/configurations/general.ts';

function listLineSettings(files: string, fields: Record<string, string>): string[] {
    const sections: Readonly<Record<string, object>> = EDITORCONFIG_FIXED_SECTIONS;
    return Object.entries({ ...sections['*'], ...sections[files] })
        .filter(([key, value]) => fields[key] !== undefined && fields[key] !== String(value))
        .map(([key]) => key);
}

function parseEditorWidths(fields: Record<string, string>): Record<string, unknown> {
    const { max_line_length: lineWidth } = fields;
    const width = fields['indent_size'] === 'tab' ? fields['tab_width'] : fields['indent_size'];
    const widths: Record<string, unknown> = {};
    if (width !== undefined && DIGITS_ONLY.test(width)) widths['tabWidth'] = Number(width);
    if (lineWidth === 'off') widths['printWidth'] = lineWidth;
    if (lineWidth !== undefined && DIGITS_ONLY.test(lineWidth)) widths['printWidth'] = Number(lineWidth);
    return widths;
}

function parseEditorSection(files: string, fields: Record<string, string>): PrettierOptions {
    const { indent_style: style, quote_type: quotes } = fields;
    const options = parseEditorWidths(fields);
    if (style === 'tab' || style === 'space') options['useTabs'] = style === 'tab';
    if (quotes === 'single' || quotes === 'double') options['singleQuote'] = quotes === 'single';
    const parsed = prettierOptionsSchema.parse(options);
    return { ...parsed, dropped: [...parsed.dropped, ...listLineSettings(files, fields)] };
}

export function readEditorconfig(folder: string): PrettierOptions | null {
    const bytes = readOptionalBytes(folder, EDITORCONFIG_FILE, EDITORCONFIG_FILE);
    const text = bytes !== undefined && isUtf8(bytes) ? bytes.toString('utf8') : undefined;
    if (text === undefined) return null;
    const sections = parseEditorconfigSections(text);
    const project = Object.fromEntries(
        sections.filter(({ files }) => files === '*').flatMap(({ fields }) => Object.entries(fields)),
    );
    return {
        ...parseEditorSection('*', project),
        overrides: sections
            .filter(({ files }) => files !== '*')
            .map(({ files, fields }) => ({ files, options: parseEditorSection(files, fields) })),
    };
}
