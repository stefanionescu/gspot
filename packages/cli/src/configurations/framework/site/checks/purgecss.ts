import { CheckStop } from '#cli/system/errors.ts';
import { getTable } from '#cli/settings/tables.ts';
import { WHITESPACE_RUN } from '#cli/config/system.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { getTool, findTool } from '#cli/manifests/tools.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { COMPONENT_EXTENSION } from '#cli/config/parsers/code.ts';
import { getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { purgecssOutputSchema } from '#cli/schemas/configurations.ts';
import { parseComponentSources } from '#cli/parsers/code/components.ts';
import { runPooledToolProcess } from '#cli/engine/run/tool-runs/launch.ts';
import { join, extname, relative, normalize, isAbsolute } from 'node:path';
import { readSuccessfulBuild } from '#cli/configurations/framework/site/checks/build.ts';
import { readToolInspection, buildToolAvailability } from '#cli/tools/programs/inspect.ts';
import type { CheckCode, PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';

import {
    SITE_RULES,
    CSS_COMMENT,
    CSS_EXTENSION,
    PURGECSS_TOOL,
    STYLE_SCOPING,
    PURGECSS_CONTENT,
    PURGECSS_PROCESS,
    STYLE_EXTENSIONS,
    SELECTOR_NAME_CHARACTER,
} from '#cli/config/configurations/site.ts';

async function readScopeStyles(session: CheckSession, planned: PlannedCheck): Promise<string> {
    const files = session.repository.files
        .filter((file) => selectScopePath(file.path, session.scopes) === planned.scope.path)
        .filter(
            (file) =>
                file.kind === 'source' &&
                (STYLE_EXTENSIONS.has(extname(file.path)) || COMPONENT_EXTENSION.test(file.path)),
        );
    const styles: string[] = [];
    for (const file of files) {
        const text = readTrackedText(session.cache, file.path);
        if (STYLE_EXTENSIONS.has(extname(file.path))) {
            styles.push(text);
            continue;
        }
        const component = await parseComponentSources(file.path, text, session);
        styles.push(...component.styles.map(({ source }) => source));
    }
    return styles.join('\n').replaceAll(CSS_COMMENT, '').replaceAll(WHITESPACE_RUN, '');
}

/**
Tell whether the styles of a scope hold a selector as a whole name. A selector that starts or ends with a name character
does not match inside a longer name, such as `hr` inside `three`, or `canvas` inside `--color-canvas`.
*/
function holdsSelector(styles: string, selector: string): boolean {
    const hasNameStart = SELECTOR_NAME_CHARACTER.test(selector.charAt(0));
    const hasNameEnd = SELECTOR_NAME_CHARACTER.test(selector.slice(-1));
    for (let index = styles.indexOf(selector); index !== -1; index = styles.indexOf(selector, index + 1)) {
        const isJoinedBefore = hasNameStart && SELECTOR_NAME_CHARACTER.test(styles.charAt(index - 1));
        const isJoinedAfter = hasNameEnd && SELECTOR_NAME_CHARACTER.test(styles.charAt(index + selector.length));
        if (!isJoinedBefore && !isJoinedAfter) return true;
    }
    return false;
}

async function checkPurgecss(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const build = await readSuccessfulBuild(session, planned);
    const sheets = build.files.filter((path) => path.endsWith(CSS_EXTENSION));
    if (sheets.length === 0) return [];
    const config = join(session.root, getConfigPath(session, planned, PURGECSS_TOOL));
    const program = join(import.meta.dirname, PURGECSS_PROCESS + extname(import.meta.filename));
    const purgecssTool =
        findTool(session.toolConfigurations, PURGECSS_TOOL) ?? getTool(readConfigurations().values(), PURGECSS_TOOL);
    const purgecss = buildToolAvailability(
        purgecssTool,
        await readToolInspection(session, purgecssTool, build.folder),
        session.toolCache,
    );
    if ('status' in purgecss)
        throw new CheckStop(purgecss.status === 'missing' ? 'missing' : 'error', purgecss.note, {
            missing: purgecss.missing,
        });
    const { result, failure } = await runPooledToolProcess(session, [process.execPath, program, purgecss.path], {
        cwd: build.folder,
        stdin: JSON.stringify({ config, css: sheets, content: PURGECSS_CONTENT }),
        name: PURGECSS_TOOL,
        exitCodes: [],
    });
    if (failure !== undefined)
        throw new CheckStop(failure.status === 'missing' ? 'missing' : 'error', failure.note, {
            missing: failure.missing,
        });
    const report = parseToolOutput('PurgeCSS', result.stdout, purgecssOutputSchema);
    const styles = await readScopeStyles(session, planned);
    return report.flatMap((sheet) =>
        sheet.rejected
            .filter((selector) => {
                const owned = selector.replaceAll(STYLE_SCOPING, '').replaceAll(WHITESPACE_RUN, '');
                return owned !== '' && holdsSelector(styles, owned);
            })
            .map((selector) => {
                const buildFolderPath = getTable(planned.scope.settings, 'site').build_folder;
                const sheetPath = normalize(isAbsolute(sheet.file) ? relative(build.folder, sheet.file) : sheet.file);
                return {
                    file: `${buildFolderPath}/${convertToPosixPath(sheetPath)}`,
                    line: 1,
                    rule: SITE_RULES.unusedSelector,
                    message: `No built page uses the selector ${selector.trim()}.`,
                };
            }),
    );
}

export const SITE_PURGECSS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'site/purgecss': { check: checkPurgecss },
};
