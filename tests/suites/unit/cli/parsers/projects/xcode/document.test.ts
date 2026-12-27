import { test, expect } from 'bun:test';
import { openRunCache } from '#cli/system/cache.ts';
import type { GspotError } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { parseBuildSettings } from '#cli/parsers/projects/xcode/targets.ts';
import { parseProjectSources } from '#cli/parsers/projects/xcode/sources.ts';

test.each([
    { name: 'project sources', parse: parseProjectSources },
    { name: 'build settings', parse: parseBuildSettings },
])('invalid Xcode syntax in $name names the file and its fix once', ({ parse }) => {
    expect(() => parse('App.xcodeproj/project.pbxproj', '{broken', openRunCache(process.cwd()))).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'parse',
            message:
                'App.xcodeproj/project.pbxproj is not a valid Xcode project: The Xcode project requires =. Fix the file, then run the command again.',
        }),
    );
});
