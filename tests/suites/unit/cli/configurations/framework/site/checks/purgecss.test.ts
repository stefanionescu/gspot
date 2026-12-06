import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { getTool } from '#cli/manifests/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { toolModules } from '#tests/setup/sandboxes/node-modules.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { PURGECSS_STYLE_CASES } from '#tests/config/configurations/framework/site.ts';

test.each([...PURGECSS_STYLE_CASES])('site/purgecss checks $name', async ({ source, css, expected }) => {
    const { version } = getTool(readConfigurations().values(), 'purgecss');
    const library = pathToFileURL(join(toolModules, 'purgecss/lib/purgecss.esm.js')).href;
    const buildCommand = [
        process.execPath,
        join(import.meta.dir, '../../../../../../../setup/programs/fakes/site-build.ts'),
        '--copy',
        'index.html=dist/index.html',
        '--copy',
        'bundle.txt=dist/site.css',
    ];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['site'], {
            level: 'all',
            tables: `[site]\nbuild_command = ${JSON.stringify(buildCommand)}\n`,
        }),
        'index.html': '<!doctype html><html lang="en"><body><h1>Test</h1></body></html>\n',
        'bundle.txt': css,
        ...source,
        [`${GSPOT_PATHS.nodeModules}/purgecss/package.json`]: JSON.stringify({
            name: 'purgecss',
            version,
            main: 'index.mjs',
        }),
        [`${GSPOT_PATHS.nodeModules}/purgecss/index.mjs`]: `export * from ${JSON.stringify(library)};\n`,
    });
    await writeProgramCommand(
        sandbox.path,
        `${GSPOT_PATHS.nodeModules}/.bin/purgecss`,
        'fakes/tool',
        '--line',
        version!,
    );
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
    const findings = await runSandboxCheck(sandbox.path, 'site/purgecss');
    expect(findings.map(({ file, rule, message }) => ({ file, rule, message }))).toStrictEqual(
        expected.map((selector) => ({
            file: 'dist/site.css',
            rule: 'unused-selector',
            message: expect.stringContaining(selector) as string,
        })),
    );
});
