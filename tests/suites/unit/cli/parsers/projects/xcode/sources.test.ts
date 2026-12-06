import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { RunCache } from '#cli/types/system.ts';
import type { GspotError } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { GROUPED_PBXPROJ } from '#tests/config/setup/configurations.ts';
import { parseProjectSources } from '#cli/parsers/projects/xcode/sources.ts';
import { NAMED_TARGET_SOURCE, NATIVE_TARGET_SOURCE } from '#tests/config/setup/languages.ts';
import { PROJECT_SYNTAX_CASES, FIRST_GROUP_SWIFT_PATH } from '#tests/config/parsers/projects.ts';

test('the project folder offset and source roots apply separately', () => {
    const cache: RunCache = {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    const source = GROUPED_PBXPROJ.replace('mainGroup = MAIN;', 'mainGroup = MAIN; projectDirPath = ../Code;');
    const project = parseProjectSources('/repo/project/App.xcodeproj/project.pbxproj', source, cache);
    expect([...project.sources]).toStrictEqual(['/repo/Code/First Group/Shared.swift', '/repo/project/Root.swift']);
    expect(project.folders).toStrictEqual([
        { path: '/repo/Code/Synced/', excluded: new Set(['/repo/Code/Synced/Excluded.swift']) },
    ]);
});

test('quoted project strings keep escapes and ignore comment-like text', () => {
    const cache: RunCache = {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    const source = GROUPED_PBXPROJ.replace(
        'path = "First Group";',
        String.raw`path = "First \U00e9 \"Group\"";`,
    ).replace('path = Shared.swift;', 'path = "//Shared.swift";');
    expect([...parseProjectSources('/repo/App.xcodeproj/project.pbxproj', source, cache).sources]).toStrictEqual([
        '/Shared.swift',
        '/repo/Root.swift',
    ]);
    expect(
        [
            ...parseProjectSources(
                '/repo/App.xcodeproj/project.pbxproj',
                GROUPED_PBXPROJ.replace('path = "First Group";', String.raw`path = "First \U00e9 Group";`),
                cache,
            ).sources,
        ][0],
    ).toBe('/repo/First é Group/Shared.swift');
});

test('a project with an unresolved source tree is refused', () => {
    const cache: RunCache = {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    const source = GROUPED_PBXPROJ.replace('sourceTree = SOURCE_ROOT;', 'sourceTree = CUSTOM_BUILD_ROOT;');
    expect(() => parseProjectSources('/repo/App.xcodeproj/project.pbxproj', source, cache)).toThrow(
        matchFields<GspotError>({ name: 'GspotError', code: 'parse' }),
    );
});

test.each([...PROJECT_SYNTAX_CASES])('the project reader accepts $name', ({ source }) => {
    const cache: RunCache = {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    expect([...parseProjectSources('/repo/App.xcodeproj/project.pbxproj', source, cache).sources]).toStrictEqual([
        FIRST_GROUP_SWIFT_PATH,
        '/repo/Root.swift',
    ]);
});

test('each native target keeps its own name, sources, and folders', () => {
    const cache: RunCache = {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    const source = GROUPED_PBXPROJ.replace(NATIVE_TARGET_SOURCE, () => NAMED_TARGET_SOURCE);
    expect(parseProjectSources('/repo/App.xcodeproj/project.pbxproj', source, cache).targets).toStrictEqual([
        {
            name: 'App Kit',
            sources: [FIRST_GROUP_SWIFT_PATH, '/repo/Root.swift'],
            folders: [{ path: '/repo/Synced/', excluded: new Set(['/repo/Synced/Excluded.swift']) }],
        },
    ]);
});
