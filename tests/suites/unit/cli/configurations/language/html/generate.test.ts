import { parse } from 'jsonc-parser';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { HtmlValidate, type ConfigData } from 'html-validate';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SITE_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { BUILT_PAGE_ERRORS } from '#tests/config/configurations/language/html.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';

test.each(['html/html-validate', 'site/html-validate'])(
    'an ignore for %s turns valid-id off only in its own html-validate file',
    async (check) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['html', 'site'], {
                level: 'all',
                tables: `[[ignore]]\ncheck = "${check}"\nrule = "valid-id"\nreason = "The external validator checks identifier syntax."\n`,
            }),
            'index.html': '<!doctype html><title>Root</title>',
        });

        const output = buildGeneratedFiles(await openSession(sandbox.path));
        for (const [name, selected] of [
            ['html', 'html/html-validate'],
            ['site', 'site/html-validate'],
        ] as const) {
            const file = output.files.find(({ path }) => path.endsWith(`/${name}/html-validate.json`))!;
            if (selected === check) expect(parse(file.content)).toHaveProperty('rules.valid-id', 'off');
            else expect(parse(file.content)).not.toHaveProperty('rules.valid-id', 'off');
        }
    },
);

test('source HTML leaves layout to Prettier while built pages keep their existing validation', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['html', 'site']),
        'index.html':
            '<!doctype html><html lang="en"><head><title>Example</title></head><body><DIV CLASS=sample>Example</DIV></body></html>',
    });
    const outputs = buildGeneratedFiles(await openSession(sandbox.path)).files;
    const source =
        '<!doctype html><html lang="en"><head><title>Example</title></head><body><DIV CLASS=sample>Example</DIV></body></html>';
    for (const configuration of ['html', 'site']) {
        const file = outputs.find(({ path }) => path.endsWith(`/${configuration}/html-validate.json`))!;
        const report = await new HtmlValidate(JSON.parse(file.content) as ConfigData).validateString(source);
        const rules = report.results.flatMap(({ messages }) => messages.map(({ ruleId }) => ruleId));
        if (configuration === 'html') expect(rules).toStrictEqual([]);
        else for (const rule of ['attr-case', 'attr-quotes', 'element-case']) expect(rules).toContain(rule);
    }
});

test('source HTML needs integrity on a script or stylesheet from another origin, and not on its own files', async () => {
    const content = await readGeneratedFile(
        buildSandboxSettings(['html']),
        getManifestTarget('html', 'html-validate.json'),
        { 'index.html': '<!doctype html><title>Root</title>' },
    );
    const validator = new HtmlValidate(JSON.parse(content) as ConfigData);
    const listRules = async (source: string): Promise<string[]> => {
        const report = await validator.validateString(source);
        return report.results.flatMap(({ messages }) => messages.map(({ ruleId }) => ruleId));
    };
    expect(
        await listRules(
            '<!doctype html><html lang="en"><head><title>Example</title><script src="https://cdn.example.com/library.js"></script><script src="/app.js"></script></head><body></body></html>',
        ),
    ).toStrictEqual(['require-sri']);
    expect(
        await listRules(
            '<!doctype html><html lang="en"><head><title>Example</title><script src="https://cdn.example.com/library.js" integrity="sha384-example" crossorigin="anonymous"></script><script src="/app.js"></script></head><body></body></html>',
        ),
    ).toStrictEqual([]);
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
