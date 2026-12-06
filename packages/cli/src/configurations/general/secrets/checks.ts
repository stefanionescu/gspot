import { join, posix } from 'node:path';
import { statSync, type Stats } from 'node:fs';
import { remember } from '#cli/system/cache.ts';
import { CheckStop } from '#cli/system/errors.ts';
import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readGitText } from '#cli/repository/git/run.ts';
import { readUnlessMissing } from '#cli/system/paths.ts';
import { keepListedFindings } from '#cli/engine/results.ts';
import { parseSource } from '#cli/parsers/code/grammars.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { PYTHON_EXTENSION } from '#cli/config/parsers/code.ts';
import { ROOT_FOLDER_NAME } from '#cli/config/tools/programs.ts';
import type { EnvironmentReference } from '#cli/types/parsers.ts';
import { RAN_STATUSES, PASSED_RESULT } from '#cli/config/engine.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { listTaggedExtensions } from '#cli/repository/files/tags.ts';
import { GIT_EMPTY_TREE_ARGUMENTS } from '#cli/config/repository/revisions.ts';
import { readPushedRange, readSelectedCommits } from '#cli/repository/revisions/push.ts';
import { ENVIRONMENT_REFERENCE_LISTERS, listJavascriptEnvironmentReferences } from '#cli/parsers/code/environment.ts';

import type {
    CheckCode,
    CheckResult,
    PlannedCheck,
    CheckFinding,
    CheckSession,
    CheckRunOptions,
    CommandCheckOptions,
} from '#cli/types/engine.ts';
import {
    ENV_KEY_LINE,
    SECRET_KEY_NAME,
    MISSING_KEY_RULE,
    ROOT_PLACEHOLDER,
    GITLEAKS_GIT_MODE,
    GITLEAKS_LOG_FLAG,
    GITLEAKS_FILES_MODE,
    GITLEAKS_IGNORE_FILE,
    GITLEAKS_LOG_OPTIONS,
    GITLEAKS_STAGED_FLAG,
    GITLEAKS_IGNORE_FINDING,
    ENVIRONMENT_DEFAULT_RULE,
    ENVIRONMENT_READ_LANGUAGES,
    GIT_ATTRIBUTE_SOURCE_VARIABLE,
} from '#cli/config/configurations/secrets.ts';

const ENVIRONMENT_REFERENCES_KEY = Symbol('environment references');

async function readEnvironmentReferences(
    session: Session,
    path: string,
    environmentFunctions: string[],
): Promise<EnvironmentReference[]> {
    const text = readTrackedText(session.cache, path);
    if (!path.endsWith(PYTHON_EXTENSION))
        return await listJavascriptEnvironmentReferences(path, text, environmentFunctions, session);
    using tree = await parseSource('python', text, session);
    return ENVIRONMENT_REFERENCE_LISTERS.python(tree.rootNode, { environmentFunctions, readerVariables: new Set() });
}

function listEnvironmentSources(planned: PlannedCheck): PlannedCheck['files'] {
    const extensions = listTaggedExtensions(...ENVIRONMENT_READ_LANGUAGES);
    return planned.files.filter(
        (file) => file.kind === 'source' && extensions.some((extension) => file.path.endsWith(extension)),
    );
}

/**
Parses the environment sources of the scope once in a run, for the two checks that read them.
*/
function listFileEnvironmentReferences(
    session: Session,
    planned: PlannedCheck,
): Promise<Array<{ path: string; references: EnvironmentReference[] }>> {
    return remember(session.cache, ENVIRONMENT_REFERENCES_KEY, planned.scope.path, async () => {
        const { environment_functions: environmentFunctions } = getTable(planned.scope.settings, 'secrets');
        const files: Array<{ path: string; references: EnvironmentReference[] }> = [];
        for (const { path } of listEnvironmentSources(planned))
            files.push({ path, references: await readEnvironmentReferences(session, path, environmentFunctions) });
        return files;
    });
}

function listMissingKeyFindings(
    path: string,
    environmentReferences: EnvironmentReference[],
    exampleKeys: Set<string>,
): CheckFinding[] {
    const findings: CheckFinding[] = [];
    const seen = new Set<string>();
    const ordered = environmentReferences.toSorted(
        (left, right) => left.line - right.line || compareText(left.key ?? '', right.key ?? ''),
    );
    for (const { key, line } of ordered) {
        if (key === undefined || exampleKeys.has(key) || seen.has(key)) continue;
        seen.add(key);
        findings.push({
            file: path,
            line,
            rule: MISSING_KEY_RULE,
            message: `${key} is read here and appears in no example environment file.`,
        });
    }
    return findings;
}

/**
Add a finding for a .gitleaksignore at the root of the scan. Gitleaks drops the secrets that it lists, and no flag turns
that off, so each entry belongs in an ignore with a reason. It follows a link to the file, and takes a link loop for no
file, as Gitleaks does. The finding names no file, as a failure of the whole check does, so a run that names some paths
still reports it. The findings filter sets the status after the run.
*/
function addGitleaksIgnoreFinding(session: CheckSession, result: CheckResult): CheckResult {
    if (!RAN_STATUSES.has(result.status)) return result;
    let ignoreFile: Stats | undefined;
    try {
        ignoreFile = readUnlessMissing(() => statSync(join(session.root, GITLEAKS_IGNORE_FILE)));
    } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ELOOP')) throw error;
    }
    if (ignoreFile?.isFile() !== true) return result;
    return { ...result, findings: [...result.findings, { ...GITLEAKS_IGNORE_FINDING, check: result.check }] };
}

/**
Run a Gitleaks scan of the staged change or the pushed commits with the attributes of the empty tree of the
repository, in its object format. No line of .gitattributes, such as one with -diff, then makes a text file a binary
patch that Gitleaks skips. Git older than 2.40 ignores the variable. The full scan reads the files with no Git, so it
needs none of this.
*/
async function runGitleaksGitScan(
    session: CheckSession,
    planned: PlannedCheck,
    options: Pick<CommandCheckOptions, 'verbose' | 'command'>,
): Promise<CheckResult> {
    const { cancelSignal } = session;
    const emptyTree = await readGitText(session.toolsRoot, GIT_EMPTY_TREE_ARGUMENTS, { cancelSignal });
    const env = { ...planned.check.env, [GIT_ATTRIBUTE_SOURCE_VARIABLE]: emptyTree.trim() };
    return runCommandCheck(session, { ...planned, check: { ...planned.check, env } }, options);
}

/**
Scans the staged change with Gitleaks. A full check, with no staged change, path, or pushed range to narrow it, scans
every file that Git does not ignore, so a secret that an earlier commit added still reports.
*/
async function checkGitleaksStaged(
    session: CheckSession,
    planned: PlannedCheck,
    options: CheckRunOptions,
): Promise<CheckResult> {
    const { selection } = session;
    const isRepositoryWide =
        selection === undefined ||
        (selection.content === 'working-tree' && selection.paths === undefined && selection.reference === undefined);
    if (!isRepositoryWide)
        return addGitleaksIgnoreFinding(session, await runGitleaksGitScan(session, planned, options));
    if (planned.check.command === undefined) throw new Error(`${planned.check.id} has check code but no command.`);
    const command = planned.check.command
        .filter((argument) => argument !== GITLEAKS_STAGED_FLAG)
        .map((argument) => {
            if (argument === GITLEAKS_GIT_MODE) return GITLEAKS_FILES_MODE;
            return argument === ROOT_PLACEHOLDER ? '.' : argument;
        });
    const result = keepListedFindings(session, await runCommandCheck(session, planned, { ...options, command }));
    return addGitleaksIgnoreFinding(session, result);
}

/**
Scans each pushed commit with Gitleaks, so a secret removed before the last commit still shows.
*/
async function checkGitleaksPushed(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    const commits = await readSelectedCommits(session.toolsRoot, session.selection?.commits, session.cancelSignal);
    if (commits.length === 0)
        return {
            check: planned.check.id,
            scope: planned.scope.path,
            ...PASSED_RESULT,
            fileCount: listCheckedFiles(planned).length,
        };
    const range = session.selection?.range ?? (await readPushedRange(session.toolsRoot, session.cancelSignal));
    if (planned.check.command === undefined) throw new Error(`${planned.check.id} has check code but no command.`);
    const result = await runGitleaksGitScan(session, planned, {
        command: [...planned.check.command, GITLEAKS_LOG_FLAG, `${GITLEAKS_LOG_OPTIONS} ${range.join(' ')} --`],
    });
    return addGitleaksIgnoreFinding(session, result);
}

async function checkEnvironmentExamples(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const { environment_examples: names } = getTable(planned.scope.settings, 'secrets');
    const examples = planned.files.filter((file) => names.includes(posix.basename(file.path)));
    if (examples.length === 0)
        throw new CheckStop(
            'skipped',
            `No example environment file exists in ${planned.scope.path === '' ? ROOT_FOLDER_NAME : planned.scope.path}. List the example environment files in secrets.environment_examples.`,
        );
    const exampleKeys = new Set(
        examples.flatMap((file) => {
            const lines = readTrackedText(session.cache, file.path).split('\n');
            return lines.flatMap((line) => {
                const key = ENV_KEY_LINE.exec(line.trim())?.groups?.['key'];
                return key === undefined ? [] : [key];
            });
        }),
    );
    const files = await listFileEnvironmentReferences(session, planned);
    return files.flatMap(({ path, references }) => listMissingKeyFindings(path, references, exampleKeys));
}

async function checkEnvironmentDefaults(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const files = await listFileEnvironmentReferences(session, planned);
    return files.flatMap(({ path, references }) =>
        references
            .filter(({ key = '', hasDefault }) => hasDefault === true && SECRET_KEY_NAME.test(key))
            .map(({ key, line, column }) => ({
                file: path,
                line,
                column,
                rule: ENVIRONMENT_DEFAULT_RULE,
                message: `${String(key)} has a literal fallback. A secret has no default: fail when it is missing.`,
            })),
    );
}

export const SECRETS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'secrets/environment-examples': { check: checkEnvironmentExamples },
    'secrets/environment-defaults': { check: checkEnvironmentDefaults },
    'secrets/gitleaks-staged': { run: checkGitleaksStaged },
    'secrets/gitleaks-pushed': { run: checkGitleaksPushed },
};
