import { test, expect } from 'bun:test';
import { DOCS_PATHS } from '#cli/config/manifests.ts';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { formatInitPlan } from '#cli/generation/setup/report.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { WORKSPACE_PYTHON_FILES } from '#tests/config/generation/setup.ts';

test('the init plan prints each scope, folds the always-selected configurations, names the CI page, and shows gspot.toml', async () => {
    await using sandbox = await createGitSandbox({ ...WORKSPACE_PYTHON_FILES, 'AGENTS.md': '# Agents\n' });
    const { plan, settingsText } = await planSandboxInit(sandbox.path);
    const printed = formatInitPlan(plan, settingsText);
    expect(printed).toMatch(/^ {2}python +detected +service +\d+ checks \(\d+ off at basic\)$/mu);
    expect(printed).toMatch(/^ {2}\d+ always-selected configurations: \d+ checks \(\d+ off at basic\)$/mu);
    expect(printed).not.toMatch(/^ {2}format /mu);
    expect(printed).toContain(`Call gspot from your pipeline as ${DOCS_PATHS.ci} shows`);
    expect(printed).toContain('gspot.toml\n  # Change these settings');
    expect(printed).toMatch(/^ {2}\.gspot\/package\.json +\d+ pinned npm tools; lockfile written by gspot install$/mu);
    expect(printed).toMatch(/^change\n(?: {2}.+\n)*? {2}AGENTS\.md +adds the gspot block$/mu);
});

test('the init plan names the section of a shared file in each carryover row of that file', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true,"eslintConfig":{},"stylelint":{}}\n',
        'src/a.css': 'a { color: red; }\n',
        'src/a.js': 'export const a = 1;\n',
    });
    const { plan, settingsText } = await planSandboxInit(sandbox.path, { level: 'all' });
    const printed = formatInitPlan(plan, settingsText);
    expect(printed).toMatch(/^ {2}eslintConfig in package\.json +dropped: /mu);
    expect(printed).toMatch(/^ {2}stylelint in package\.json +dropped: /mu);
});
