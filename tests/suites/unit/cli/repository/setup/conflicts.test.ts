import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { readConfigurations } from '#cli/manifests/read.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { listConflictingConfigs } from '#cli/repository/setup/conflicts.ts';
import { INI_HEADING_CASES, COMMITLINT_KEY_SAMPLE } from '#tests/config/repository/setup.ts';

test('INI tool headings include their exact sections and subsections', async () => {
    await using sandbox = await testdir({
        'tox.ini': '[unrelated]\r\nvalue = 1\r\n[sqlfluff:rules]; selected\r\nvalue = 2\r\n',
    });
    const sql = readConfigurations().get('sql')!;
    expect(listConflictingConfigs(sandbox.path, [], [sql])).toStrictEqual([
        { tool: 'sqlfluff', path: 'tox.ini', shared: true, table: 'sqlfluff' },
    ]);
});

test.each([...INI_HEADING_CASES])('an INI heading that is %s does not select the tool', async (_, text) => {
    await using sandbox = await testdir({ 'tox.ini': text });
    const sql = readConfigurations().get('sql')!;
    expect(listConflictingConfigs(sandbox.path, [], [sql])).toStrictEqual([]);
});

test('the commitlint key of package.json comes before a commitlint file, as commitlint reads them', async () => {
    const { files, conflicts } = COMMITLINT_KEY_SAMPLE;
    await using sandbox = await testdir(files);
    const commits = readConfigurations().get('commits')!;
    expect(listConflictingConfigs(sandbox.path, [], [commits])).toStrictEqual([...conflicts]);
});

test('conflict candidates retain replacement order, project boundaries, shared fields, and literal root fallbacks', async () => {
    const files = {
        '.toolrc': '{}',
        'nested/.toolrc': '{}',
        'tool.config': '{}',
        'nested/tool.config': '{}',
        'app/package.json': '{"name":"app"}',
        'app/tool.config': '{}',
        'shared.json': '{"first":{},"second":{}}',
        'root.config': '{}',
        'ignored.untracked': '{}',
    };
    await using sandbox = await testdir(files);
    const configuration = readConfigurations().get('javascript')!;
    const tool = configuration.tools[0]!;
    const inventory: TrackedFile[] = Object.keys(files)
        .filter((path) => !['root.config', 'ignored.untracked'].includes(path))
        .map((path) => ({ path, kind: 'source', kindOrigin: 'test', tags: [], executable: false, size: 0 }));
    const conflicts = listConflictingConfigs(sandbox.path, inventory, [
        {
            ...configuration,
            tools: [
                {
                    ...tool,
                    name: 'first',
                    replace: [
                        '.toolrc',
                        'tool.config',
                        'root.config',
                        '*.untracked',
                        { file: 'shared.json', key: 'first' },
                        { file: 'shared.json', key: 'second' },
                    ],
                },
                { ...tool, name: 'second', replace: ['.toolrc'] },
            ],
        },
    ]);
    expect(conflicts).toStrictEqual([
        { tool: 'first', path: '.toolrc', shared: false },
        { tool: 'first', path: 'nested/.toolrc', shared: false },
        { tool: 'first', path: 'tool.config', shared: false },
        { tool: 'first', path: 'app/tool.config', shared: false },
        { tool: 'first', path: 'root.config', shared: false },
        { tool: 'first', path: 'shared.json', shared: true, key: 'first' },
        { tool: 'first', path: 'shared.json', shared: true, key: 'second' },
        { tool: 'second', path: '.toolrc', shared: false },
        { tool: 'second', path: 'nested/.toolrc', shared: false },
    ]);
});

test('a replaced package.json that is not UTF-8 gives no conflict, tracked or untracked', async () => {
    await using sandbox = await testdir();
    await writeFile(
        join(sandbox.path, 'package.json'),
        Buffer.from('{"prettier":{"semi":false},"name":"\u{E9}"}', 'latin1'),
    );
    const format = readConfigurations().get('format')!;
    const tracked: TrackedFile[] = [
        { path: 'package.json', kind: 'source', kindOrigin: 'test', tags: [], executable: false, size: 0 },
    ];
    expect(listConflictingConfigs(sandbox.path, tracked, [format])).toStrictEqual([]);
    expect(listConflictingConfigs(sandbox.path, [], [format])).toStrictEqual([]);
});

test('a whole file conflicts even outside the Git inventory and regardless of encoding', async () => {
    await using sandbox = await testdir();
    await writeFile(join(sandbox.path, '.sqlfluff'), Buffer.from([255, 254, 0]));
    const sql = readConfigurations().get('sql')!;
    const paths = listConflictingConfigs(sandbox.path, [], [sql]).map(({ path }) => path);
    expect(paths).toContain('.sqlfluff');
});
