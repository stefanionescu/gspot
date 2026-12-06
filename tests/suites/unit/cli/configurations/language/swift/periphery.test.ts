import { parse } from 'yaml';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getSandboxConfigPath } from '#tests/setup/cli/generated-files.ts';
import { BUILD_SETTINGS_PBXPROJ } from '#tests/config/setup/configurations.ts';

test('periphery.yml names the Xcode project and scheme of its scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['swift'], {
            tables: '[[scope]]\npath = "app"\nswift = { xcode_project = "App.xcodeproj", xcode_scheme = "App" }\n',
        }),
        'Package.swift': '// swift-tools-version:6.0\nimport PackageDescription\n',
        'app/App.xcodeproj/project.pbxproj': BUILD_SETTINGS_PBXPROJ,
        'app/source.swift': '',
    });
    const session = await openSession(sandbox.path);
    const outputs = buildGeneratedFiles(session).files;
    expect(
        parse(outputs.find((file) => file.path === getSandboxConfigPath(session, 'periphery', 'app'))?.content ?? ''),
    ).toMatchObject({ project: 'app/App.xcodeproj', schemes: ['App'] });
    expect(
        parse(outputs.find((file) => file.path === getSandboxConfigPath(session, 'periphery', ''))?.content ?? ''),
    ).not.toHaveProperty('project');
    expect(
        parse(outputs.find((file) => file.path === getSandboxConfigPath(session, 'periphery', ''))?.content ?? ''),
    ).not.toHaveProperty('schemes');
});
