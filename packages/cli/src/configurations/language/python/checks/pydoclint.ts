import type { Session } from '#cli/types/tools.ts';
import type { Level } from '#cli/types/settings.ts';
import type { RunCache } from '#cli/types/system.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import { readText } from '#cli/system/files/reads.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import { readPyproject } from '#cli/parsers/projects/pyproject.ts';
import { PYTHON_DEFINITION_NODES } from '#cli/config/parsers/code.ts';
import { docstringStyleSchema } from '#cli/schemas/configurations.ts';
import { runCommandBatches } from '#cli/engine/run/tool-runs/check.ts';
import { findDocstring, parsePythonModule } from '#cli/parsers/code/python.ts';
import type { CheckCode, CheckResult, CheckSession } from '#cli/types/engine/run.ts';
import type { PydoclintOptions, PythonDocstringStyle } from '#cli/types/configurations/language.ts';

import {
    NUMPY_DOCSTRING,
    GOOGLE_DOCSTRING,
    PYDOCLINT_COMMAND,
    PYDOCLINT_STYLE_FLAG,
    RAISES_MISMATCH_HELP,
    RAISES_MISMATCH_RULE,
    PYDOCLINT_TYPE_OPTIONS,
    PYDOCLINT_DEFAULT_STYLE,
    PYDOCLINT_ALL_LEVEL_OPTIONS,
} from '#cli/config/configurations/python.ts';

async function detectDocstringStyle(session: Session, path: string): Promise<PythonDocstringStyle | undefined> {
    const module = await parsePythonModule(path, readText(session.cache, path), session);
    using tree = module.tree;
    const definitions = tree.rootNode.descendantsOfType([...PYTHON_DEFINITION_NODES]);
    for (const node of definitions) {
        const docstring = findDocstring(node)?.text;
        if (docstring === undefined) continue;
        if (GOOGLE_DOCSTRING.test(docstring)) return 'google';
        if (NUMPY_DOCSTRING.test(docstring)) return 'numpy';
    }
    return undefined;
}

async function groupByDocstringStyle(
    session: Session,
    files: TrackedFile[],
    configured: PythonDocstringStyle | undefined,
) {
    const styled: Array<{ file: TrackedFile; style: PythonDocstringStyle | undefined }> = [];
    for (const file of files) {
        const style = configured ?? (await detectDocstringStyle(session, file.path));
        styled.push({ file, style });
    }
    return new Map(
        Map.groupBy(styled, ({ style }) => style)
            .entries()
            .map(([style, group]) => [style, group.map(({ file }) => file)]),
    );
}

function readPydoclintOptions(cache: RunCache, scopePath: string, convention: unknown, level: Level): PydoclintOptions {
    const path = joinScope(scopePath, PYPROJECT_TOML);
    const { tool } = readPyproject(cache, path, docstringStyleSchema) ?? docstringStyleSchema.parse({});
    const inherited = tool.ruff.lint.pydocstyle.convention ?? convention;
    const style = tool.pydoclint.style ?? (inherited === 'google' || inherited === 'numpy' ? inherited : undefined);
    const written = new Set(Object.keys(tool.pydoclint).map((name) => name.replaceAll('_', '-')));
    const options =
        level === 'all' ? [...PYDOCLINT_TYPE_OPTIONS, ...PYDOCLINT_ALL_LEVEL_OPTIONS] : PYDOCLINT_TYPE_OPTIONS;
    const defaults = options.flatMap((name) => (written.has(name) ? [] : [`--${name}`, 'false']));
    return { command: [...PYDOCLINT_COMMAND, ...defaults], style };
}

async function checkPydoclint(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    const configured = readPydoclintOptions(
        session.cache,
        planned.scope.path,
        planned.scope.settings.tables.python?.docstring_convention,
        session.settings.level,
    );
    const groups = await groupByDocstringStyle(session, planned.files, configured.style);
    const result = await runCommandBatches(
        session,
        planned,
        [...groups].map(([style, files]) => ({
            files,
            command: [...configured.command, PYDOCLINT_STYLE_FLAG, style ?? PYDOCLINT_DEFAULT_STYLE],
        })),
    );
    return {
        ...result,
        findings: result.findings.map((finding) =>
            finding.rule === RAISES_MISMATCH_RULE ? { ...finding, help: RAISES_MISMATCH_HELP } : finding,
        ),
    };
}

export const PYTHON_PYDOCLINT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'python/pydoclint': { run: checkPydoclint },
};
