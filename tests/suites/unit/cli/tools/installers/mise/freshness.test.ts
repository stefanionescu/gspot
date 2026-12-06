import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { isMiseLockfileFresh } from '#cli/tools/installers/mise.ts';

test('mise lock freshness needs the tool, its version, a URL and a sha256 checksum', () => {
    const checksum = `sha256:${'a'.repeat(64)}`;
    const project = [{ name: 'vale', version: '1.2.3', checksums: { 'linux-x64': checksum } }];
    const lock = `[[tools.vale]]\nversion = "1.2.3"\n[tools.vale."platforms.linux-x64"]\nurl = "https://github.com/vale-cli/vale/releases/download/v1.2.3/vale.zip"\nchecksum = "${checksum}"\n`;
    expect(isMiseLockfileFresh(project, lock)).toBe(true);
    expect(isMiseLockfileFresh(project, lock.replace('1.2.3', '1.2.4'))).toBe(false);
    expect(isMiseLockfileFresh(project, lock.replaceAll('tools.vale', 'tools.other'))).toBe(false);
    expect(isMiseLockfileFresh(project, lock.replace(/checksum =[^\n]+/u, ''))).toBe(false);
    expect(isMiseLockfileFresh(project, lock.replace(/url =[^\n]+/u, ''))).toBe(false);
    expect(isMiseLockfileFresh(project, '[[tools.')).toBe(false);
    expect(isMiseLockfileFresh(project, undefined)).toBe(false);
});

test('mise lock freshness refuses a download from another host and a checksum other than the audited one', () => {
    const checksum = `sha256:${'a'.repeat(64)}`;
    const project = [{ name: 'vale', version: '1.2.3', checksums: { 'linux-x64': checksum } }];
    const lock = stringify({
        tools: {
            vale: [
                {
                    version: '1.2.3',
                    'platforms.linux-x64': {
                        url: 'https://github.com/vale-cli/vale/releases/download/v1.2.3/vale.zip',
                        url_api: 'https://api.github.com/repos/vale-cli/vale/releases/assets/1',
                        checksum,
                    },
                },
            ],
        },
    });
    expect(isMiseLockfileFresh(project, lock)).toBe(true);
    const otherChecksum = lock.replace(checksum, () => `sha256:${'b'.repeat(64)}`);
    expect(isMiseLockfileFresh(project, otherChecksum)).toBe(false);
    expect(isMiseLockfileFresh(project, lock.replace('https://github.com/', 'https://example.com/'))).toBe(false);
    expect(isMiseLockfileFresh(project, lock.replaceAll('https:', 'http:'))).toBe(false);
    expect(isMiseLockfileFresh(project, lock.replace('https://api.github.com/', 'https://example.com/'))).toBe(false);
    expect(isMiseLockfileFresh([{ ...project[0]!, checksums: {} }], lock)).toBe(false);
});
