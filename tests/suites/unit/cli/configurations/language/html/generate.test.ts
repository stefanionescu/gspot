import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { HtmlValidate, type ConfigData } from 'html-validate';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SITE_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';

import {
    HTML_LAYOUT,
    TRUSTED_SCRIPT,
    INVALID_HTML_ID,
    EXTERNAL_SCRIPT,
    BUILT_PAGE_ERRORS,
} from '#tests/config/configurations/language/html.ts';

test.each([
    { ignored: 'html/html-validate', active: 'site' },
    { ignored: 'site/html-validate', active: 'html' },
])('ignoring valid-id for $ignored keeps it active for $active', async ({ ignored, active }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['html', 'site'], {
            level: 'all',
            tables: `[[ignore]]\ncheck = "${ignored}"\nrule = "valid-id"\nreason = "The external validator checks identifier syntax."\n`,
        }),
        'index.html': INVALID_HTML_ID,
    });
    using session = await openSession(sandbox.path);
    const { files } = buildGeneratedFiles(session);
    const reported: string[] = [];
    for (const name of ['html', 'site']) {
        const path = getManifestTarget(name, 'html-validate.json');
        const config = files.find((file) => file.path === path)!;
        const validator = new HtmlValidate(JSON.parse(config.content) as ConfigData);
        const report = await validator.validateString(INVALID_HTML_ID);
        const rules = report.results.flatMap(({ messages }) => messages.map(({ ruleId }) => ruleId));
        if (rules.includes('valid-id')) reported.push(name);
    }
    expect(reported).toStrictEqual([active]);
});

test.each([
    { configuration: 'html', rules: [] },
    { configuration: 'site', rules: ['attr-case', 'attr-quotes', 'element-case'] },
])('$configuration reports $rules for uppercase HTML with an unquoted attribute', async ({ configuration, rules }) => {
    const content = await readGeneratedFile(
        buildSandboxSettings(['html', 'site']),
        getManifestTarget(configuration, 'html-validate.json'),
        { 'index.html': HTML_LAYOUT },
    );
    const validator = new HtmlValidate(JSON.parse(content) as ConfigData);
    const report = await validator.validateString(HTML_LAYOUT);
    expect(report.results.flatMap(({ messages }) => messages.map(({ ruleId }) => ruleId)).toSorted()).toStrictEqual([
        ...rules,
    ]);
});

test('a script from another origin needs integrity and a local script does not', async () => {
    const content = await readGeneratedFile(
        buildSandboxSettings(['html']),
        getManifestTarget('html', 'html-validate.json'),
        { 'index.html': EXTERNAL_SCRIPT },
    );
    const validator = new HtmlValidate(JSON.parse(content) as ConfigData);
    const missing = await validator.validateString(EXTERNAL_SCRIPT);
    expect(missing.results.flatMap(({ messages }) => messages)).toMatchObject([{ ruleId: 'require-sri', line: 3 }]);
    const trusted = await validator.validateString(TRUSTED_SCRIPT);
    expect(trusted.valid).toBe(true);
    expect(trusted.results).toStrictEqual([]);
});

test.each(['@astrojs/starlight', 'astro-expressive-code', 'expressive-code'])(
    'installing %s leaves checks for local buttons, lists and navigation on',
    async (dependency) => {
        const content = await readGeneratedFile(
            buildSandboxSettings(['html', SITE_CONFIGURATION]),
            getManifestTarget(SITE_CONFIGURATION, 'html-validate.json'),
            { 'package.json': JSON.stringify({ dependencies: { [dependency]: '0.0.0-test' } }) },
        );
        const validator = new HtmlValidate(JSON.parse(content) as ConfigData);
        const report = await validator.validateString(BUILT_PAGE_ERRORS.source);
        expect(
            report.results.flatMap(({ messages }) => messages.map(({ ruleId, line }) => [ruleId, line])),
        ).toStrictEqual(BUILT_PAGE_ERRORS.findings);
    },
);
