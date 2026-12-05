import { test, expect } from 'bun:test';
import { TAIL_LINES } from '#cli/config/system.ts';
import { extractUrlPasswords, redactInstallOutput } from '#cli/tools/installers/credentials.ts';

const REGISTRY_PASSWORDS = [
    ['https://alex@example.com/simple', []],
    ['https://alex:test%2Bpassword@example.com/simple', ['test%2Bpassword', 'test+password']],
] as const;

test.each(REGISTRY_PASSWORDS)('registry passwords are read in both encodings from %s', (url, expected) => {
    expect(extractUrlPasswords(url)).toStrictEqual([...expected]);
});

test('a URL that does not parse has no password, and a bare percent stays as written', () => {
    expect(extractUrlPasswords('https://exa mple.com/simple')).toStrictEqual([]);
    expect(extractUrlPasswords('https://user:100%@example.com/simple')).toStrictEqual(['100%', '100%']);
});

test('installation output hides the password in a registry URL', () => {
    expect(
        redactInstallOutput(
            { stdout: '', stderr: 'GET https://alex:unknown-password@registry.example.com/private-tool: 404' },
            [],
        ),
    ).toBe('GET https://[redacted]@registry.example.com/private-tool: 404');
});

test('installation output keeps the last lines of each stream, with known passwords hidden in raw, URL-encoded, and base64 form', () => {
    const credential = 'synthetic-secret/with spaces';
    const printed = [credential, encodeURIComponent(credential), Buffer.from(credential).toString('base64')].join(' ');
    const output = redactInstallOutput(
        {
            stdout: `${'Earlier output\n'.repeat(TAIL_LINES)}Fetched ${printed}\n`,
            stderr: `${'Earlier error\n'.repeat(TAIL_LINES)}Missing tool: ${printed}\n`,
        },
        [credential],
    );
    expect(output.split('\n')).toStrictEqual([
        ...Array.from({ length: TAIL_LINES - 1 }, () => 'Earlier error'),
        'Missing tool: [redacted] [redacted] [redacted]',
        ...Array.from({ length: TAIL_LINES - 1 }, () => 'Earlier output'),
        'Fetched [redacted] [redacted] [redacted]',
    ]);
});
