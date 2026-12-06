import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { isMacos } from '#tests/setup/system/platform.ts';
import { redirectCacheFolder } from '#tests/setup/cli/swift.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    TEST_TARGET_PBXPROJ,
    XCTEST_COVERAGE_TESTS,
    XCTEST_COVERAGE_SOURCE,
    COVERAGE_TARGET_SETTINGS,
} from '#tests/config/integration/swift.ts';

test.skipIf(!isMacos)(
    'swift/tests reports a target under its coverage limit and passes after testing the uncovered function',
    async () => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['swift', 'xcode'], COVERAGE_TARGET_SETTINGS),
            'Inspection.xcodeproj/project.pbxproj': TEST_TARGET_PBXPROJ,
            'Inspection.xcodeproj/xcshareddata/xcschemes/Inspection.xcscheme':
                '<Scheme version="1.3"><BuildAction><BuildActionEntries><BuildActionEntry buildForTesting="YES"><BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="T1" BuildableName="Inspection.xctest" BlueprintName="Inspection" ReferencedContainer="container:Inspection.xcodeproj"/></BuildActionEntry></BuildActionEntries></BuildAction><TestAction buildConfiguration="Debug" codeCoverageEnabled="YES"><Testables><TestableReference skipped="NO"><BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="T1" BuildableName="Inspection.xctest" BlueprintName="Inspection" ReferencedContainer="container:Inspection.xcodeproj"/></TestableReference></Testables></TestAction></Scheme>\n',
            'Value.swift': XCTEST_COVERAGE_SOURCE,
            'ValueTests.swift': XCTEST_COVERAGE_TESTS,
        });

        await using _cache = await redirectCacheFolder();
        const command = [process.execPath, CLI_BIN, 'check', '--only', 'swift/tests', '--json'];
        const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
        const failedOutput = await spawnCommand(command, options);
        const failed = runReportSchema.parse(JSON.parse(failedOutput.stdout));
        expect(failed.exitCode, JSON.stringify(failed)).toBe(1);
        expect(failed.checks).toMatchObject([
            {
                check: 'swift/tests',
                status: 'failed',
                findings: [
                    {
                        file: 'Inspection.xcodeproj',
                        rule: 'coverage',
                        line: 1,
                        message: expect.stringMatching(/Inspection\.xctest.+\b72%.+\b100%/u) as string,
                    },
                ],
            },
        ]);
        await writeFile(
            join(sandbox.path, 'ValueTests.swift'),
            XCTEST_COVERAGE_TESTS.replace(
                'XCTAssertEqual(first(), 1)',
                'XCTAssertEqual(first(), 1)\n        XCTAssertEqual(second(), 2)',
            ),
        );
        const correctedOutput = await spawnCommand(command, options);
        const corrected = runReportSchema.parse(JSON.parse(correctedOutput.stdout));
        expect(corrected.exitCode, JSON.stringify(corrected)).toBe(0);
        expect(corrected.checks).toMatchObject([{ check: 'swift/tests', status: 'passed', findings: [] }]);
    },
);
