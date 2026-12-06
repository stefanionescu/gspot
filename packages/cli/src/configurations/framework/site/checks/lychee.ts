import { pathToFileURL } from 'node:url';
import { getTable } from '#cli/settings/tables.ts';
import { REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import { parseGroupedRun } from '#cli/engine/outputs/formats.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { EXCLUDE_FLAG } from '#cli/config/configurations/shared.ts';
import { splitFileArguments } from '#cli/engine/run/tool-runs/batches.ts';
import { assertToolFindings } from '#cli/engine/run/tool-runs/failures.ts';
import { readSitemapUrls } from '#cli/configurations/framework/site/checks/sitemap.ts';
import { readSuccessfulBuild } from '#cli/configurations/framework/site/checks/build.ts';
import type { CheckCode, PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';

import {
    REMAP_FLAG,
    LYCHEE_TOOL,
    HTML_EXTENSION,
    LYCHEE_ARGUMENTS,
    ROOT_FOLDER_FLAG,
} from '#cli/config/configurations/site.ts';

async function checkLychee(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const build = await readSuccessfulBuild(session, planned);
    const pages = new Set(build.files);
    const { urls, base } = readSitemapUrls(build.folder, pages, planned);
    const location = urls[0];
    const buildUrl = `${pathToFileURL(build.folder).href}/`;
    const paths = [...pages].filter((path) => path.endsWith(HTML_EXTENSION));
    if (paths.length === 0) return [];
    const siteUrls = location === undefined ? [] : [location.origin + base, buildUrl + base.slice(1)];
    const command = [
        LYCHEE_TOOL,
        ...LYCHEE_ARGUMENTS,
        ROOT_FOLDER_FLAG,
        build.folder,
        ...siteUrls.flatMap((url) => {
            const pattern = url.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
            return [REMAP_FLAG, `^${pattern} ${buildUrl}`];
        }),
        ...getTable(planned.scope.settings, 'docs').allowed_urls.flatMap((value) => [EXCLUDE_FLAG, value]),
    ];
    const findings: CheckFinding[] = [];
    for (const batch of splitFileArguments(paths, command, process.platform)) {
        const finished = await runCheckTool(session, planned, [...command, ...batch], { cwd: build.folder });
        const parsed = parseGroupedRun(planned.check, finished, { root: build.root, cwd: build.folder });
        findings.push(...assertToolFindings(parsed.result, parsed.findings, LYCHEE_TOOL));
    }
    return findings;
}

export const SITE_LYCHEE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'site/lychee': { check: checkLychee },
};
