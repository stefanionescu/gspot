import { test, expect } from 'bun:test';
import type { Tool } from '#cli/types/manifests.ts';
import { findMissingBuild } from '#cli/tools/host-builds.ts';

test('missing tool builds name the operating system and allow unrestricted tools', () => {
    const tool: Tool = { name: 'example', kind: 'program', version: '0.0.0-test', installers: {} };
    const host = { platform: 'macos', arch: 'arm64' } as const;
    expect(findMissingBuild({ ...tool, builds: ['linux'] }, host)).toBe('macOS');
    expect(findMissingBuild(tool, host)).toBeUndefined();
});
