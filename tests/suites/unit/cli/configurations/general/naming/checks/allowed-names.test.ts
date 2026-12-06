import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { UNUSED_NAME_CASES } from '#tests/config/configurations/general/naming/allowed-names.ts';

test.each([...UNUSED_NAME_CASES])(
    'naming/allowed-names reports allowed names that no identifier or path uses, at the line of their record: $name',
    async ({ files, settings: { naming, ...selection }, unused }) => {
        const records = naming.exception.map((exception) => `[[naming.exception]]\n${stringify(exception)}`);
        const text = `${stringify({ level: 'all', ...selection })}${records.join('')}`;
        await using sandbox = await createGitSandbox({ ...files, 'gspot.toml': text });
        const findings = await runSandboxCheck(sandbox.path, 'naming/allowed-names');
        const headers = text.split('\n').flatMap((line, index) => (line === '[[naming.exception]]' ? [index + 1] : []));
        expect(
            findings.map(({ file, line, rule, message }) => {
                const [, record, name] = /record (\d+) allowed_names includes "([^"]+)"/u.exec(message) ?? [];
                return { file, line, rule, record: Number(record), name };
            }),
        ).toStrictEqual(
            unused.map(([record, name]) => ({
                file: 'gspot.toml',
                line: headers[record - 1],
                rule: 'unused-record',
                record,
                name,
            })),
        );
    },
);
