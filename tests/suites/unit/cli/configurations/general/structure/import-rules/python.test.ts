import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { commitAll } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

import {
    PYTHON_EXTERNALS,
    APP_IMPORT_RULES,
    VENDOR_IMPORT_RULES,
} from '#tests/config/configurations/general/structure/code.ts';

test('structure/import-rules reports a Python file outside every rule', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], {
            tables: `[[import_rule]]
name = "core"
paths = ["src/app/core/**"]
`,
        }),
        'src/app/__init__.py': '',
        'src/app/core/__init__.py': '',
    });
    expect(await runSandboxCheck(sandbox.path, 'structure/import-rules')).toMatchObject([
        { file: 'src/app/__init__.py', line: 1, rule: 'uncovered-file' },
    ]);
});

test('structure/import-rules reports denied absolute and relative Python imports', async () => {
    await using sandbox = await createGitSandbox({
        'src/app/__init__.py': '',
        'src/app/core/__init__.py': '',
        'src/app/core/model.py': 'VALUE = 1\n',
        'src/app/core/uses_web.py': 'from app.web import views\n',
        'src/app/storage/__init__.py': '',
        'src/app/storage/db.py': 'from app.core.model import VALUE\n',
        'src/app/web/views.py': `import folder_paths
from app.core import model
from app.storage.db import VALUE
from ..core.model import VALUE as AGAIN
import requests
`,
        'tests/test_views.py': 'from app.web import views\n',
        'setup.py': '',
        'gspot.toml': buildSandboxSettings(['python'], {
            tables: PYTHON_EXTERNALS,
        }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/import-rules');
    expect(findings.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual([
        {
            file: 'src/app/core/uses_web.py',
            line: 1,
            rule: 'refused-import',
            message: expect.stringMatching(/\bcore\b.+\bapp\.web\.views\b/u) as string,
        },
        {
            file: 'src/app/web/views.py',
            line: 2,
            rule: 'refused-import',
            message: expect.stringMatching(/\bweb\b.+\bapp\.core\.model\b/u) as string,
        },
        {
            file: 'src/app/web/views.py',
            line: 4,
            rule: 'refused-import',
            message: expect.stringMatching(/\bweb\b.*\.\.core\.model\b/u) as string,
        },
    ]);
});

test('without import rules the check is skipped', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python']),
        'main.py': 'import os\n',
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: ['structure/import-rules'] });
    expect(report.checks).toMatchObject([
        { check: 'structure/import-rules', status: 'skipped', note: expect.stringContaining('import_rule') as string },
    ]);
});

test('a vendored Python file under a rule reports nothing', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], {
            tables: VENDOR_IMPORT_RULES,
        }),
        'imported/client.py': 'from app import model\n',
        'app/model.py': 'VALUE = 1\n',
        '.gitattributes': 'imported/** linguist-vendored\n',
    });
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'structure/import-rules')).toStrictEqual([]);
    await writeFile(join(sandbox.path, '.gitattributes'), '');
    const findings = await runSandboxCheck(sandbox.path, 'structure/import-rules');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'imported/client.py', rule: 'refused-import' },
    ]);
});

test('import_folders lets an import rule read a module under that folder', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], { tables: APP_IMPORT_RULES }),
        'app/main.py': 'from hostlib import VALUE\n',
        'vendor/host/hostlib.py': 'VALUE = 1\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'structure/import-rules')).toStrictEqual([]);
    const listed = `${APP_IMPORT_RULES}[python]\nimport_folders = ["vendor/host"]\n`;
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings(['python'], { tables: listed }));
    expect(await runSandboxCheck(sandbox.path, 'structure/import-rules')).toMatchObject([
        { file: 'app/main.py', line: 1, rule: 'refused-import' },
    ]);
});
