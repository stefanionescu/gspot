import type { Session } from '#cli/types/tools.ts';
import { readText } from '#cli/system/files/reads.ts';
import { WHITESPACE_RUN } from '#cli/config/system.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { buildSyntaxFinding } from '#cli/configurations/syntax.ts';
import { listSourcePaths } from '#cli/repository/files/selection.ts';
import type { HeaderBlock, NumberedLine } from '#cli/types/parsers.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { parseHeadersFile, splitContentLines } from '#cli/parsers/formats/cloudflare.ts';
import { HEADER_EXPLANATIONS } from '#cli/configurations/platform/cloudflare/explanations.ts';

import {
    HEADERS_FILE,
    REDIRECTS_FILE,
    FRAME_ANCESTORS,
    REDIRECT_FIELDS,
    REQUIRED_HEADERS,
    MISSING_HEADER_RULE,
    REDIRECT_STATUS_CODES,
    REDIRECT_FIELDS_MESSAGE,
    REDIRECT_SOURCE_MESSAGE,
    REDIRECT_DESTINATION_MESSAGE,
    REDIRECT_DESTINATION_PREFIXES,
} from '#cli/config/configurations/cloudflare.ts';

function listMissingHeaders(blocks: HeaderBlock[]): string[] {
    const held = new Map(
        blocks
            .filter((block) => block.path === '/*')
            .flatMap((block) => block.headers.map(({ name, value }) => [name, value])),
    );
    const hasFrameRule = FRAME_ANCESTORS.test(held.get('content-security-policy') ?? '');
    return Object.entries(REQUIRED_HEADERS)
        .filter(
            ([name, pattern]) => !pattern.test(held.get(name) ?? '') && !(name === 'x-frame-options' && hasFrameRule),
        )
        .map(([name]) => name);
}

function validateRedirectLine(text: string): string | undefined {
    const segments = text.trim().split(WHITESPACE_RUN);
    const [source, destination, status] = segments as [string, string, string | undefined];
    if (segments.length < REDIRECT_FIELDS.minimum || segments.length > REDIRECT_FIELDS.maximum)
        return REDIRECT_FIELDS_MESSAGE;
    if (!source.startsWith('/')) return REDIRECT_SOURCE_MESSAGE;
    if (REDIRECT_DESTINATION_PREFIXES.every((prefix) => !destination.startsWith(prefix)))
        return REDIRECT_DESTINATION_MESSAGE;
    return status === undefined || REDIRECT_STATUS_CODES.has(status)
        ? undefined
        : `Use a supported Cloudflare redirect status instead of ${status}.`;
}

function validateRedirects(text: string): NumberedLine[] {
    return splitContentLines(text).flatMap((line) => {
        const message = validateRedirectLine(line.text);
        return message === undefined ? [] : [{ number: line.number, text: message }];
    });
}

function checkRedirects(session: Session, planned: PlannedCheck): CheckFinding[] {
    return listSourcePaths(planned.files, [REDIRECTS_FILE]).flatMap((path) =>
        validateRedirects(readText(session.cache, path)).map((invalidLine) =>
            buildSyntaxFinding(path, { line: invalidLine.number, text: invalidLine.text }),
        ),
    );
}

function checkHeaders(session: Session, planned: PlannedCheck): CheckFinding[] {
    return listSourcePaths(planned.files, [HEADERS_FILE]).flatMap((path) => {
        const { blocks, errors } = parseHeadersFile(readText(session.cache, path));
        return [
            ...errors.map((error) => buildSyntaxFinding(path, { line: error.number, text: error.text })),
            ...listMissingHeaders(blocks).map((name) => ({
                file: path,
                line: 1,
                rule: MISSING_HEADER_RULE,
                message: `The block for /* sets no valid ${name} header.`,
            })),
        ];
    });
}

export const CLOUDFLARE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'cloudflare/headers': { check: checkHeaders, explanations: HEADER_EXPLANATIONS },
    'cloudflare/redirects': { check: checkRedirects },
};
