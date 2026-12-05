import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { rm, writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { listFindingRows } from '#tests/setup/cli/commands.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { GROUPED_PBXPROJ } from '#tests/config/setup/configurations.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    LOGO_IMAGE_SET,
    ASSET_SETTING_CASES,
    SINGLE_FILE_PBXPROJ,
    ENTITLEMENT_SCOPE_RESULTS,
    PARTLY_TRANSLATED_STRINGS,
    INVALID_RESOURCE_DOCUMENTS,
} from '#tests/config/configurations/infrastructure/xcode.ts';

test('Xcode sources follow group paths and target membership instead of duplicate filenames', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode'], { level: 'all' }),
        'App.xcodeproj/project.pbxproj': GROUPED_PBXPROJ,
        'First Group/Shared.swift': 'let first = 1\n',
        'Second/Shared.swift': 'let second = 2\n',
        'Root.swift': 'let root = 1\n',
        'Synced/Included.swift': 'let included = 1\n',
        'Synced/Excluded.swift': 'let excluded = 1\n',
    });

    expect(await runSandboxCheck(sandbox.path, 'xcode/files-without-target')).toStrictEqual([
        matchFields({ file: 'Second/Shared.swift', rule: 'untargeted' }),
        matchFields({ file: 'Synced/Excluded.swift', rule: 'untargeted' }),
    ]);
});

test('membership combines projects in a scope and checks nested scopes independently', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode'], { scopes: [{ path: 'nested' }] }),
        'One.xcodeproj/project.pbxproj': SINGLE_FILE_PBXPROJ.replace('path = Root.swift;', 'path = One.swift;'),
        'Two.xcodeproj/project.pbxproj': SINGLE_FILE_PBXPROJ.replace('path = Root.swift;', 'path = Two.swift;'),
        'One.swift': 'let one = 1\n',
        'Two.swift': 'let two = 2\n',
        'nested/App.xcodeproj/project.pbxproj': SINGLE_FILE_PBXPROJ.replace(
            'path = Root.swift;',
            'path = Nested.swift;',
        ),
        'nested/Nested.swift': 'let nested = 1\n',
        'nested/Extra.swift': 'let verbatim = 1\n',
    });

    const broken = await runChecks(
        await openSession(sandbox.path),
        buildRunOptions({ only: ['xcode/files-without-target'] }),
    );

    expect(broken.report.checks.map(({ scope, findings }) => ({ scope, findings }))).toStrictEqual([
        { scope: '', findings: [] },
        { scope: 'nested', findings: [matchFields({ file: 'nested/Extra.swift', rule: 'untargeted' })] },
    ]);
});

test('xcode/assets reports an image that the set names and the repository does not hold', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode']),
        ...LOGO_IMAGE_SET.files,
    });
    commitAll(sandbox.path);
    await rm(join(sandbox.path, LOGO_IMAGE_SET.image));
    expect(await runSandboxCheck(sandbox.path, 'xcode/assets')).toMatchObject([LOGO_IMAGE_SET.missingFinding]);
});

test('xcode/assets reports an ignored image that is on disk but not in the repository', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode']),
        '.gitignore': `${LOGO_IMAGE_SET.image}\n`,
        ...LOGO_IMAGE_SET.files,
    });
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'xcode/assets')).toMatchObject([LOGO_IMAGE_SET.missingFinding]);

    await writeFile(join(sandbox.path, '.gitignore'), '');
    expect(await runSandboxCheck(sandbox.path, 'xcode/assets')).toStrictEqual([]);
});

test('a commit of a Swift file alone skips xcode/assets', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode']),
        ...LOGO_IMAGE_SET.files,
    });
    commitAll(sandbox.path);
    const { report } = await runChecks(
        await openSession(sandbox.path),
        buildRunOptions({
            stage: 'commit',
            only: ['xcode/assets'],
            verbose: true,
            selection: { content: 'index', paths: ['App/Home.swift'] },
        }),
    );
    expect(report.checks.map(({ status, cause }) => ({ status, cause }))).toStrictEqual([
        { status: 'skipped', cause: 'no-files' },
    ]);
});

test.each(['Logo Mark', 'Logo MarkImage', 'logo-markColor'])(
    'Xcode asset %s accepts its camel-case symbol and reports an unrelated symbol',
    async (name) => {
        const path = `App/Assets.xcassets/${name}.imageset/Contents.json`;
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['xcode'], { level: 'all' }),
            [path]: '{"images":[{"filename":"logo.png"}]}\n',
            [`App/Assets.xcassets/${name}.imageset/logo.png`]: new Uint8Array([0, 1, 2]),
            'App/Home.swift': 'let logo = Image(.logoMark)\n',
        });
        expect(await runSandboxCheck(sandbox.path, 'xcode/unused-assets')).toStrictEqual([]);
        await writeFile(join(sandbox.path, 'App/Home.swift'), 'let logo = Image(.differentLogo)\n');
        expect(await runSandboxCheck(sandbox.path, 'xcode/unused-assets')).toMatchObject([
            { file: path, rule: 'unused-asset', message: expect.stringContaining(name) as string },
        ]);
    },
);

test.each([...ASSET_SETTING_CASES])('$title counts the asset and rejects an unrelated name', async ({ path, text }) => {
    const asset = 'Assets.xcassets/AccentColor.colorset/Contents.json';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode'], { level: 'all' }),
        [asset]: '{}\n',
        [path]: text,
    });
    expect(await runSandboxCheck(sandbox.path, 'xcode/unused-assets')).toStrictEqual([]);
    await writeFile(join(sandbox.path, path), text.replaceAll('AccentColor', 'DifferentAccentColor'));
    const orphan = await runSandboxCheck(sandbox.path, 'xcode/unused-assets');
    expect(orphan.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: asset, line: 1, rule: 'unused-asset' },
    ]);
});

test.each([...INVALID_RESOURCE_DOCUMENTS])(
    '$check reports malformed $path as a source finding',
    async ({ check, path, text }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['xcode'], { level: 'all' }),
            'Source.swift': 'let image = Image("Logo")\n',
            [path]: text,
        });

        const findings = await runSandboxCheck(sandbox.path, check);
        expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
            { file: path, line: 1, rule: 'syntax' },
        ]);
    },
);

test('xcode/assets reports an image set that names no image file', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode']),
        [LOGO_IMAGE_SET.contents]: '{"images":[{"idiom":"universal"}]}\n',
        'App/Home.swift': LOGO_IMAGE_SET.files['App/Home.swift'],
    });
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'xcode/assets')).toStrictEqual([
        matchFields({
            file: LOGO_IMAGE_SET.contents,
            line: 1,
            rule: 'empty-set',
        }),
    ]);
});

test('xcode/xcstrings reports a string without a translation for a locale the catalog uses', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode']),
        'App/Localizable.xcstrings': JSON.stringify(PARTLY_TRANSLATED_STRINGS),
    });
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'xcode/xcstrings')).toStrictEqual([
        matchFields({
            file: 'App/Localizable.xcstrings',
            line: 1,
            rule: 'missing-translation',
            message: expect.stringMatching(/"Goodbye".+\bfr\b/u) as string,
        }),
    ]);
});

test('xcode/entitlements checks the deepest scope only', async () => {
    const path = 'App.entitlements';
    const broken = '<plist><dict><key>unlisted-capability</key><true/></dict></plist>';
    const corrected = '<plist><dict><key>nested-capability</key><true/></dict></plist>';
    const check = 'xcode/entitlements';
    const rootContent = corrected.replace('nested-capability', 'root-capability');
    const settings = buildSandboxSettings(['xcode'], {
        tables: '[xcode]\nallowed_entitlements = ["root-capability"]\n[[scope]]\npath = "app"\n[scope.xcode]\nallowed_entitlements = ["nested-capability"]\n[[scope]]\npath = "app/child"\n[[scope]]\npath = "sibling"\n',
        level: 'all',
    });
    await using sandbox = await createGitSandbox({
        'gspot.toml': settings,
        [path]: rootContent,
        [`app/${path}`]: corrected,
        [`app/child/${path}`]: broken,
        [`sibling/${path}`]: rootContent,
    });
    const { report } = await runChecks(await openSession(sandbox.path), buildRunOptions({ only: [check] }));
    expect(report.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual([...ENTITLEMENT_SCOPE_RESULTS]);
    expect(listFindingRows(report)).toStrictEqual([{ file: `app/child/${path}`, line: 1, rule: 'entitlement' }]);
});

test('xcode/app-transport-security reports arbitrary loads at its line and passes when disabled', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode']),
        'App/Info.plist': '<plist><dict>\n<key>NSAllowsArbitraryLoads</key><true/>\n</dict></plist>\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'xcode/app-transport-security')).toStrictEqual([
        expect.objectContaining({ file: 'App/Info.plist', line: 2, rule: 'arbitrary-loads' }),
    ]);
    await writeFile(
        join(sandbox.path, 'App/Info.plist'),
        '<plist><dict>\n<key>NSAllowsArbitraryLoads</key><false/>\n</dict></plist>\n',
    );
    expect(await runSandboxCheck(sandbox.path, 'xcode/app-transport-security')).toStrictEqual([]);
});

test('xcode/build-settings reports each target and run-script finding, and passes a strict project', async () => {
    const project = `// !$*UTF8*$!
{
    objects = {
        P = { isa = PBXProject; mainGroup = G; targets = (T,); buildConfigurationList = PL; };
        G = { isa = PBXGroup; children = (); sourceTree = "<group>"; };
        PL = { isa = XCConfigurationList; buildConfigurations = (PD,); };
        PD = { isa = XCBuildConfiguration; name = Debug; buildSettings = { }; };
        T = { isa = PBXNativeTarget; name = App; buildPhases = (S,); buildConfigurationList = TL; };
        TL = { isa = XCConfigurationList; buildConfigurations = (TD,); };
        TD = { isa = XCBuildConfiguration; name = Debug; buildSettings = { SETTINGS }; };
        S = { isa = PBXShellScriptBuildPhase; name = Lint; PHASE };
    };
    rootObject = P;
}
`;
    const path = 'App.xcodeproj/project.pbxproj';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode']),
        [path]: project
            .replace('SETTINGS', 'SWIFT_VERSION = 5.10;')
            .replace('PHASE', 'shellScript = "swiftlint lint";'),
    });
    const findings = await runSandboxCheck(sandbox.path, 'xcode/build-settings');
    expect(findings.map(({ rule }) => rule)).toStrictEqual(['strict-concurrency', 'undeclared-script', 'lint-script']);
    await writeFile(
        join(sandbox.path, path),
        project
            .replace('SETTINGS', 'SWIFT_VERSION = 6.0;')
            .replace('PHASE', 'shellScript = "./gen.sh"; outputPaths = (out.swift,);'),
    );
    expect(await runSandboxCheck(sandbox.path, 'xcode/build-settings')).toStrictEqual([]);
});
