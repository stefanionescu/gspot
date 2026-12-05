import { CheckStop } from '#cli/system/errors.ts';
import { readText } from '#cli/system/files/reads.ts';
import { WHITESPACE_RUN } from '#cli/config/system.ts';
import { getSessionTool } from '#cli/manifests/read.ts';
import { listOwnFiles } from '#cli/repository/scopes.ts';
import { findToolPath } from '#cli/tools/programs/inspect.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { join, extname, relative, isAbsolute } from 'node:path';
import { COMPONENT_EXTENSION } from '#cli/config/parsers/code.ts';
import { getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { purgecssOutputSchema } from '#cli/schemas/configurations.ts';
import { parseComponentSources } from '#cli/parsers/code/components.ts';
import { runPooledToolProcess } from '#cli/engine/run/tool-runs/launch.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { convertToBuildPath, readSuccessfulBuild } from '#cli/configurations/framework/site/checks/build.ts';

import {
    SITE_RULES,
    CSS_EXTENSION,
    PURGECSS_TOOL,
    STYLE_SCOPING,
    PURGECSS_CONTENT,
    PURGECSS_PROCESS,
    STYLE_EXTENSIONS,
} from '#cli/config/configurations/site.ts';

async function readScopeStyles(session: CheckSession, planned: PlannedCheck): Promise<string> {
    const files = listOwnFiles(session.repository.files, session.scopes, planned.scope.path).filter(
        (file) =>
            file.kind === 'source' && (STYLE_EXTENSIONS.has(extname(file.path)) || COMPONENT_EXTENSION.test(file.path)),
    );
    const styles: string[] = [];
    for (const file of files) {
        const text = readText(session.cache, file.path);
        if (STYLE_EXTENSIONS.has(extname(file.path))) {
            styles.push(text);
            continue;
        }
        const component = await parseComponentSources(text, file.path, session);
        styles.push(...component.styles.map(({ source }) => source));
    }
    return styles.join('\n').replaceAll(WHITESPACE_RUN, '');
}

async function checkPurgecss(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const build = await readSuccessfulBuild(session, planned);
    const sheets = build.files.filter((path) => path.endsWith(CSS_EXTENSION));
    if (sheets.length === 0) return [];
    const config = join(session.root, getConfigPath(session, planned, PURGECSS_TOOL));
    const program = join(import.meta.dirname, PURGECSS_PROCESS + extname(import.meta.filename));
    const purgecss = await findToolPath(session, getSessionTool(session, PURGECSS_TOOL), build.folder);
    if ('status' in purgecss) throw new CheckStop(purgecss.status === 'missing' ? 'missing' : 'error', purgecss.note);
    const { result, failure } = await runPooledToolProcess(session, [process.execPath, program, purgecss.path], {
        cwd: build.folder,
        stdin: JSON.stringify({ config, css: sheets, content: PURGECSS_CONTENT }),
        name: PURGECSS_TOOL,
        exitCodes: [],
    });
    if (failure !== undefined) throw new CheckStop(failure.status === 'missing' ? 'missing' : 'error', failure.note);
    const report = parseToolOutput('PurgeCSS', result.stdout, purgecssOutputSchema);
    const styles = await readScopeStyles(session, planned);
    return report.flatMap((sheet) =>
        sheet.rejected
            .filter((selector) => {
                const owned = selector.replaceAll(STYLE_SCOPING, '').replaceAll(WHITESPACE_RUN, '');
                return owned !== '' && styles.includes(owned);
            })
            .map((selector) => ({
                file: convertToBuildPath(
                    planned,
                    isAbsolute(sheet.file) ? relative(build.folder, sheet.file) : sheet.file,
                ),
                line: 1,
                rule: SITE_RULES.unusedSelector,
                message: `No built page uses the selector ${selector.trim()}.`,
            })),
    );
}

export const SITE_PURGECSS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'site/purgecss': { check: checkPurgecss },
};
