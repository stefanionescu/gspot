import { CheckStop } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import { chmodSync, writeFileSync } from 'node:fs';
import { getExtension } from '#cli/system/paths.ts';
import { readBytes } from '#cli/system/files/reads.ts';
import { getConfigName } from '#cli/manifests/configs.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import type { ParsedTsconfig } from '#cli/types/parsers.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { JSCONFIG_FILE } from '#cli/config/parsers/projects.ts';
import { readTsconfig } from '#cli/parsers/projects/tsconfig.ts';
import { sep, join, dirname, extname, relative } from 'node:path';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';
import { addTsbuildinfoFlag } from '#cli/configurations/tsc/compiler.ts';
import { listCompilerFiles } from '#cli/configurations/tsc/references.ts';
import { createCopy, createCheckCopy } from '#cli/engine/copies/files.ts';
import { PRIVATE_FILE, DECLARATION_EXTENSIONS } from '#cli/config/system.ts';
import { mergeCheckResults, keepListedFindings } from '#cli/engine/results.ts';
import { JSCONFIG_TSBUILDINFO } from '#cli/config/configurations/javascript/projects.ts';
import { listTypeRoots, readAuthoredTypes } from '#cli/configurations/tsc/scope-tsconfig.ts';
import type { CheckCode, CheckResult, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { TSC_PROJECT_COMMAND, TSC_UNFORMATTED_OUTPUT } from '#cli/config/configurations/shared.ts';
import { RAN_STATUSES, PASSED_RESULT, MISSING_GENERATED_FILE_MESSAGE } from '#cli/config/engine.ts';

/**
Narrow the parsed generated jsconfig of a scope to the files of the scope and the declaration files, and give it the
type roots of the scope when it names none. It works on the parsed config in memory, so it stays apart from
buildTsconfig, which writes a tsconfig file.
*/
function buildScopeCompilerProject(
    session: Session,
    scopePath: string,
    config: ParsedTsconfig,
): Pick<ParsedTsconfig, 'fileNames' | 'options'> {
    const { root, repository, scopes } = session;
    const sources = repository.files.filter((file) => file.kind === 'source');
    const files = new Set(
        sources
            .filter((file) => selectScopePath(file.path, scopes) === scopePath)
            .map((file) => {
                const absolutePath = join(root, file.path);
                return sep === '/' ? absolutePath : absolutePath.split(sep).join('/');
            }),
    );
    return {
        fileNames: config.fileNames.filter(
            (path) => DECLARATION_EXTENSIONS.includes(getExtension(path)) || files.has(path),
        ),
        options: {
            ...config.options,
            ...(config.options.typeRoots === undefined && { typeRoots: listTypeRoots(session, scopePath) }),
        },
    };
}

async function checkJavaScriptTsc(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    const scopePath = planned.scope.path;
    const empty: CheckResult = { check: planned.check.id, scope: scopePath, ...PASSED_RESULT };
    if (listCheckedFiles(planned).length === 0) return empty;
    const target = getConfigPath(session, planned, getConfigName(JSCONFIG_FILE));
    const generated = readTsconfig(session.root, join(session.root, target), session.cache);
    if (generated === undefined)
        throw new CheckStop(
            'error',
            MISSING_GENERATED_FILE_MESSAGE.replace('<path>', () => target),
        );
    const project = {
        ...generated,
        ...buildScopeCompilerProject(session, scopePath, generated),
    };
    if (project.fileNames.length === 0) return empty;
    const prerequisites = listCompilerFiles(session, [[scopePath, project]]);
    using folder = await createCheckCopy(session, planned, [target, ...prerequisites]);
    const generatedPath = join(folder.path, target);
    chmodSync(generatedPath, PRIVATE_FILE);
    const { files, types } = readAuthoredTypes(
        { path: join(session.root, scopePath, JSCONFIG_FILE), config: project },
        dirname(generatedPath),
    );
    writeFileSync(
        generatedPath,
        JSON.stringify({
            ...generated.raw,
            compilerOptions: {
                ...generated.raw.compilerOptions,
                ...(generated.options.typeRoots === undefined && { typeRoots: project.options.typeRoots }),
                ...(types !== undefined && { types }),
                // tsc refuses emitDeclarationOnly beside the --noEmit flag that the check passes.
                ...(generated.options.emitDeclarationOnly === true && { emitDeclarationOnly: false }),
            },
            files: [
                ...project.fileNames.map((path) => {
                    const copied = join(folder.path, relative(session.root, path));
                    const relativePath = relative(dirname(generatedPath), copied);
                    return sep === '/' ? relativePath : relativePath.split(sep).join('/');
                }),
                ...files,
            ],
            include: [],
            exclude: [],
        }),
    );
    const command = [...TSC_PROJECT_COMMAND, generatedPath, ...TSC_UNFORMATTED_OUTPUT];
    addTsbuildinfoFlag(command, project.options, folder.path, JSCONFIG_TSBUILDINFO);
    return await runCommandCheck(session, planned, { command, root: folder.path });
}

async function checkJavaScriptBiome(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    const files = listCheckedFiles(planned);
    const biomeExtensions = new Set(planned.check.files?.extensions);
    const groups = Map.groupBy(files, (file) => biomeExtensions.has(extname(file.path).toLowerCase()));
    const regular = groups.get(true) ?? [];
    let result: CheckResult = {
        check: planned.check.id,
        scope: planned.scope.path,
        ...PASSED_RESULT,
        fileCount: files.length,
    };
    if (regular.length > 0)
        result = mergeCheckResults(result, await runCommandCheck(session, planned, { files: regular }));
    const scripts = groups.get(false) ?? [];
    if (scripts.length === 0 || !RAN_STATUSES.has(result.status)) return result;
    const config = getConfigPath(session, planned, 'biome');
    using copy = await createCopy(session, [config]);
    const fileSystem = openFileSystem(copy.path);
    const names = new Map<string, string>();
    const scriptFiles = scripts.map((file) => {
        const path = `${file.path}.js`;
        names.set(path, file.path);
        fileSystem.write(path, { bytes: readBytes(session.cache, file.path), mode: PRIVATE_FILE });
        return { ...file, path };
    });
    const scriptResult = await runCommandCheck(session, planned, { root: copy.path, files: scriptFiles });
    return mergeCheckResults(result, {
        ...scriptResult,
        findings: scriptResult.findings.map((finding) => ({
            ...finding,
            file: names.get(finding.file) ?? finding.file,
        })),
    });
}

export const JAVASCRIPT_CHECKS: Readonly<Record<string, CheckCode>> = {
    // Knip can read a folder that Git ignores, and each file there reports as unused.
    'javascript/knip': {
        run: async (session, planned) => keepListedFindings(session, await runCommandCheck(session, planned)),
    },
    'javascript/tsc': { run: checkJavaScriptTsc },
    'javascript/biome': { run: checkJavaScriptBiome },
};
