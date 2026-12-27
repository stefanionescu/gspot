import { test, expect } from 'bun:test';
import type { Tool } from '#cli/types/manifests.ts';
import { findMissingBuild } from '#cli/manifests/tools.ts';

test('missing tool builds name the operating system and allow unrestricted tools', () => {
    const tool: Tool = { name: 'example', kind: 'program', version: '0.0.0-test', installers: {} };
    const labels: Record<string, string> = { linux: 'Linux', darwin: 'macOS', win32: 'Windows' };
    const label = labels[process.platform] ?? process.platform;
    expect(findMissingBuild({ ...tool, builds: [process.platform === 'linux' ? 'macos' : 'linux'] })).toBe(label);
    expect(findMissingBuild(tool)).toBeUndefined();
});
