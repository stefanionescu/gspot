import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { parse } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { hasToolBuild } from '#tests/setup/cli/tools.ts';
import { CLEAN_SWIFT } from '#tests/config/setup/languages.ts';
import { runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import type { LinterJsonFinding } from '#tests/types/integration.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';
import { getManifestTarget } from '#tests/setup/cli/generated-files.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { spawnCommand, spawnBlockingCommand } from '#tests/setup/system/processes.ts';

import {
    CAST_SWIFT,
    PARSER_SOURCE,
    SWIFT_SANDBOX,
    XCTEST_SCOPES,
    BRANCHING_SOURCE,
    LONG_LINE_REASON,
    PARAMETER_LIMITS,
    COMPLEXITY_LEVELS,
    CORRECTED_PARSER_SOURCE,
    SWIFTLINT_FILE_LENGTH_CASE,
    SWIFTLINT_PARAMETER_LIMIT_CASE,
} from '#tests/config/integration/swift.ts';

const installedSandbox = createSharedSandbox(SWIFT_SANDBOX);

async function prepareSwiftScope(scopePath: string) {
    await using resources = new AsyncDisposableStack();
    const sandbox = resources.use(await createGitSandbox({}));
    const root = sandbox.path;
    const prefix = scopePath === '' ? '' : `${scopePath}/`;
    await createFileTree(root, {
        'gspot.toml': buildSandboxSettings(scopePath === '' ? ['swift'] : [], {
            level: 'all',
            scopes: scopePath === '' ? [] : [{ path: scopePath, configurations: ['swift'] }],
        }),
        [`${prefix}Sources/Value.swift`]: CORRECTED_PARSER_SOURCE,
        [`${prefix}AppTests/Value.swift`]: PARSER_SOURCE,
        [`${prefix}AppTests/Deep/Value.swift`]: PARSER_SOURCE,
    });
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFiles(root));
    const lifetime = resources.move();
    return { root, prefix, [Symbol.asyncDispose]: lifetime[Symbol.asyncDispose].bind(lifetime) };
}

test.skipIf(!hasToolBuild('swiftlint')).each([...XCTEST_SCOPES])(
    'SwiftLint $name reports the source lint rules and passes after the fix',
    async ({ scope }) => {
        await using sandbox = await prepareSwiftScope(scope);
        const { root, prefix } = sandbox;
        await writeFile(join(root, `${prefix}Sources/Value.swift`), PARSER_SOURCE);
        const command = [process.execPath, CLI_BIN, 'check', '--only', 'swift/swiftlint', '--json'];
        const options = { cwd: root, env: { ...GSPOT_ENVIRONMENT } };
        const broken = await spawnCommand(command, options);
        expect(broken.code, broken.stdout + broken.stderr).toBe(1);
        const brokenRows = listFindingRows(runReportSchema.parse(JSON.parse(broken.stdout)));
        expect(brokenRows).toStrictEqual([
            { file: `${prefix}Sources/Value.swift`, line: 2, rule: 'force_unwrapping' },
            { file: `${prefix}Sources/Value.swift`, line: 2, rule: 'no_magic_numbers' },
        ]);
        await writeFile(join(root, `${prefix}Sources/Value.swift`), CORRECTED_PARSER_SOURCE);
        const corrected = await spawnCommand(command, options);
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    },
);

test.skipIf(!hasToolBuild('swiftlint'))('SwiftLint at the root fixes a negated flag with --fix', async () => {
    await using sandbox = await prepareSwiftScope('');
    const { root, prefix } = sandbox;
    const source = `/// Inverts a sample flag.
public func inverted(_ value: Bool) -> Bool {
    var flag = value
    flag = !flag
    return flag
}
`;
    await writeFile(join(root, `${prefix}Sources/Value.swift`), source);
    const fixed = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'swift/swiftlint', '--json', '--fix'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(fixed.code, fixed.stdout + fixed.stderr).toBe(0);
    expect(await readFile(join(root, `${prefix}Sources/Value.swift`), 'utf8')).toBe(
        source.replace('flag = !flag', 'flag.toggle()'),
    );
});

test.skipIf(!hasToolBuild('swiftlint')).each(['AppTests', 'AppTests/Helpers'])(
    'a Swift test scope %s gets one complete SwiftLint config file',
    async (scope) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([], {
                level: 'all',
                scopes: [{ path: scope, configurations: ['swift'] }],
            }),
            [`${scope}/Value.swift`]: PARSER_SOURCE,
        });

        using generationSession = await openSession(sandbox.path);
        await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
        expect(existsSync(join(sandbox.path, `${scope}/.swiftlint.yml`))).toBe(true);
        const toolResult = await spawnCommand(
            ['swiftlint', 'lint', '--strict', '--quiet', '--no-cache', '--reporter', 'json', 'Value.swift'],
            { cwd: join(sandbox.path, scope) },
        );
        expect(toolResult.code, toolResult.stdout + toolResult.stderr).toBe(0);
        expect(JSON.parse(toolResult.stdout)).toStrictEqual([]);
        const result = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'swift/swiftlint', '--json'], {
            cwd: sandbox.path,
            env: { ...GSPOT_ENVIRONMENT },
        });
        expect(result.code, result.stdout + result.stderr).toBe(0);
    },
);

test.skipIf(!hasToolBuild('swiftlint'))(
    'SwiftLint and SwiftFormat read the configuration of their scope, and the findings keep the scope path',
    async () => {
        const { root } = installedSandbox();
        await using _change = await writeSandboxChanges(installedSandbox(), {
            removed: Object.keys(SWIFT_SANDBOX.files),
            files: {
                'ios/Sources/App/Greeting.swift': CLEAN_SWIFT,
                'README.md': '# test\n',
                'ios/Sources/App/Cast.swift': '',
                'gspot.toml': buildSandboxSettings([], {
                    level: 'all',
                    scopes: [{ path: 'ios', configurations: ['swift'] }],
                }),
            },
        });

        for (const id of ['swift/swiftlint', 'swift/swiftformat']) {
            const clean = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', id], {
                cwd: root,
                env: { ...GSPOT_ENVIRONMENT },
            });
            expect(clean.code, `${id}: ${clean.stdout}${clean.stderr}`).toBe(0);
        }
        const resultOutput = await runCheckOnChanges(installedSandbox(), {
            check: 'swift/swiftlint',
            files: { 'ios/Sources/App/Cast.swift': CAST_SWIFT },
        });
        const result = { ...resultOutput, report: runReportSchema.parse(JSON.parse(resultOutput.stdout)) };
        expect(result.code, result.stdout + result.stderr).toBe(1);
        expect(result.report.checks).toMatchObject([{ check: 'swift/swiftlint', scope: 'ios', status: 'failed' }]);
        expect(listFindingRows(result.report)).toStrictEqual([
            { file: 'ios/Sources/App/Cast.swift', line: 5, rule: 'force_cast' },
        ]);
        await writeFile(join(root, 'ios/Sources/App/Cast.swift'), CLEAN_SWIFT.replace('greeting', 'correctedGreeting'));
        const corrected = await spawnCommand(
            [process.execPath, CLI_BIN, 'check', '--only', 'swift/swiftlint', '--json'],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
        expect(runReportSchema.parse(JSON.parse(corrected.stdout)).checks).toMatchObject([
            { check: 'swift/swiftlint', scope: 'ios', status: 'passed', findings: [] },
        ]);
    },
);

test.skipIf(!hasToolBuild('swiftlint')).each([...PARAMETER_LIMITS])(
    'SwiftLint with max_function_parameters $limit reports a function of eight parameters only past the limit',
    async ({ limit, code, findings: expected }) => {
        const scenario = SWIFTLINT_PARAMETER_LIMIT_CASE;
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['swift'], {
                level: 'all',
                tables: `[limits.swift]\nmax_function_parameters = { value = ${String(limit)}, reason = "The project API declares its required parameters." }\n`,
            }),
            [scenario.file]: scenario.source,
        });
        using generationSession = await openSession(sandbox.path);
        await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
        const result = spawnBlockingCommand(
            [
                'swiftlint',
                'lint',
                '--config',
                getManifestTarget('swift', 'swiftlint.yml'),
                '--reporter',
                'json',
                '--quiet',
                '--no-cache',
                scenario.file,
            ],
            { cwd: sandbox.path },
        );
        const findings = JSON.parse(result.stdout) as LinterJsonFinding[];
        expect(result.code, result.stdout + result.stderr).toBe(code);
        expect(findings.filter((finding) => finding.rule_id === 'function_parameter_count')).toMatchObject([
            ...expected,
        ]);
    },
);

test.skipIf(!hasToolBuild('swiftlint')).each([...SWIFTLINT_FILE_LENGTH_CASE.limits])(
    'SwiftLint with max_file_lines $limit counts three code lines, without blank and comment-only lines',
    async ({ limit, code, findings }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['swift'], {
                level: 'all',
                tables: `[limits.swift]\nmax_file_lines = ${String(limit)}\n`,
            }),
            [SWIFTLINT_FILE_LENGTH_CASE.file]: SWIFTLINT_FILE_LENGTH_CASE.source,
        });
        using generationSession = await openSession(sandbox.path);
        await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
        const resultOutput = await spawnCommand(
            [process.execPath, CLI_BIN, 'check', '--only', 'swift/swiftlint', '--json'],
            { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
        );
        const result = { ...resultOutput, report: runReportSchema.parse(JSON.parse(resultOutput.stdout)) };
        expect(result.code, result.stdout + result.stderr).toBe(code);
        expect(listFindingRows(result.report)).toStrictEqual([...findings]);
    },
);

test.skipIf(!hasToolBuild('swiftlint')).each([...COMPLEXITY_LEVELS])(
    'SwiftLint at level $level takes every generated rule name, and level all applies the complexity limit',
    async ({ level, findings: expected }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['swift'], {
                level,
                tables: '[limits.swift]\nmax_cyclomatic_complexity = 2\n',
            }),
            'Value.swift': BRANCHING_SOURCE,
        });
        using generationSession = await openSession(sandbox.path);
        await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
        const result = await spawnCommand(
            ['swiftlint', 'lint', '--strict', '--quiet', '--no-cache', '--reporter', 'json', 'Value.swift'],
            { cwd: sandbox.path },
        );
        expect(result.stderr).toBe('');
        const findings = JSON.parse(result.stdout) as LinterJsonFinding[];
        expect(findings.filter((finding) => finding.rule_id === 'cyclomatic_complexity')).toMatchObject([...expected]);
    },
);

test.skipIf(!hasToolBuild('swiftlint'))(
    'gspot explain and ignore read a rule from the installed SwiftLint',
    async () => {
        await using sandbox = await prepareSwiftScope('');
        const { root } = sandbox;
        const explained = await spawnCommand(
            [process.execPath, CLI_BIN, 'explain', 'swift/swiftlint', 'line_length', '--json'],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        expect(explained.code, explained.stdout + explained.stderr).toBe(0);
        expect(JSON.parse(explained.stdout)).toMatchObject({
            description: expect.stringContaining('(line_length)') as string,
        });
        const unknown = await spawnCommand(
            [process.execPath, CLI_BIN, 'explain', 'swift/swiftlint', 'no_such_rule', '--json'],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        expect(unknown.code).toBe(2);
        expect(JSON.parse(unknown.stdout)).toMatchObject({ error: 'arguments' });
        const refused = await spawnCommand(
            [
                process.execPath,
                CLI_BIN,
                'ignore',
                'swift/swiftlint',
                '--rule',
                'no_such_rule',
                '--reason',
                LONG_LINE_REASON,
                '--json',
            ],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        expect(refused.code).toBe(2);
        expect(JSON.parse(refused.stdout)).toMatchObject({ error: 'arguments' });
        const ignored = await spawnCommand(
            [
                process.execPath,
                CLI_BIN,
                'ignore',
                'swift/swiftlint',
                '--rule',
                'line_length',
                '--reason',
                LONG_LINE_REASON,
            ],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        expect(ignored.code, ignored.stdout + ignored.stderr).toBe(0);
        const settings = parse(await readFile(join(root, 'gspot.toml'), 'utf8')) as { ignore?: unknown };
        expect(settings.ignore).toStrictEqual([
            { check: 'swift/swiftlint', rule: 'line_length', reason: LONG_LINE_REASON },
        ]);
    },
);
