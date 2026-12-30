import { test, expect } from 'bun:test';
import type { Config } from 'stylelint';
import type stylelintModule from 'stylelint';
import { compareText } from '#cli/system/text/order.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { toolModules } from '#tests/setup/sandboxes/node-modules.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';

import {
    CSS_MODULE,
    MODULE_ERRORS,
    CLASS_NAME_CSS,
    PROPERTY_IGNORE,
    STYLELINT_LEVELS,
} from '#tests/config/configurations/language/css.ts';

const { default: stylelint } = (await import(Bun.resolveSync('stylelint', toolModules))) as {
    default: typeof stylelintModule;
};

async function lintCssModule(overrides: string) {
    const settings = buildSandboxSettings(['css'], { level: 'all', tables: overrides });
    const config = JSON.parse(
        await readGeneratedFile(settings, getManifestTarget('css', 'stylelint.json'), { 'card.module.css': '' }),
    ) as Config;
    const { results } = await stylelint.lint({
        code: MODULE_ERRORS,
        codeFilename: 'card.module.css',
        config,
        configBasedir: toolModules,
    });
    return {
        isPropertyDisabled: config.rules?.['property-no-unknown'] === null,
        rules: results.flatMap(({ warnings }) => warnings.map((warning) => warning.rule)),
    };
}

test.each([...STYLELINT_LEVELS])(
    'Stylelint reports the expected class name and property violations at level $level',
    async ({ level, warnings }) => {
        const config = JSON.parse(
            await readGeneratedFile(
                buildSandboxSettings(['css'], { level }),
                getManifestTarget('css', 'stylelint.json'),
                { 'site.css': CLASS_NAME_CSS },
            ),
        ) as Config;
        const { results } = await stylelint.lint({
            code: CLASS_NAME_CSS,
            codeFilename: 'site.css',
            config,
            configBasedir: toolModules,
        });
        const found = results.flatMap((result) => result.warnings.map(({ line, rule }) => ({ line, rule })));
        expect(found.toSorted((a, b) => a.line - b.line)).toStrictEqual([...warnings]);
    },
);

test('only CSS Modules files accept composes, :global, and @value', async () => {
    const config = JSON.parse(
        await readGeneratedFile(
            buildSandboxSettings(['css'], { level: 'all' }),
            getManifestTarget('css', 'stylelint.json'),
            { 'button.module.css': CSS_MODULE },
        ),
    ) as Config;
    const rules = new Set(['property-no-unknown', 'selector-pseudo-class-no-unknown', 'at-rule-no-unknown']);
    async function listReportedRules(codeFilename: string): Promise<string[]> {
        const result = await stylelint.lint({ code: CSS_MODULE, codeFilename, config, configBasedir: toolModules });
        return result.results
            .flatMap(({ warnings }) => warnings.map(({ rule }) => rule))
            .filter((rule) => rules.has(rule));
    }
    expect(await listReportedRules('button.module.css')).toStrictEqual([]);
    const defaultFindings = await listReportedRules('plain.css');
    expect(defaultFindings.toSorted(compareText)).toStrictEqual([
        'at-rule-no-unknown',
        'property-no-unknown',
        'selector-pseudo-class-no-unknown',
    ]);
});

test('a disabled Stylelint rule stays off for CSS modules without hiding another error', async () => {
    const enabled = await lintCssModule('');
    expect(enabled.rules).toContain('property-no-unknown');
    const disabled = await lintCssModule(PROPERTY_IGNORE);
    expect(disabled.isPropertyDisabled).toBe(true);
    expect(disabled.rules).toStrictEqual(['declaration-property-value-no-unknown']);
});
