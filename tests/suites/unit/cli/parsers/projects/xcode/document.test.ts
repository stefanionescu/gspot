import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { GspotError } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { parseBuildSettings } from '#cli/parsers/projects/xcode/targets.ts';
import { parseProjectSources } from '#cli/parsers/projects/xcode/sources.ts';

test.each([{ parse: parseProjectSources }, { parse: parseBuildSettings }])(
    'invalid Xcode syntax names the file and its fix once',
    ({ parse }) => {
        expect(() =>
            parse('App.xcodeproj/project.pbxproj', '{broken', {
                root: realpathSync(process.cwd()),
                sources: new Map(),
                texts: new WeakMap(),
                values: new Map(),
            }),
        ).toThrow(
            matchFields<GspotError>({
                name: 'GspotError',
                code: 'parse',
                message:
                    'App.xcodeproj/project.pbxproj is not a valid Xcode project: The Xcode project requires =. Fix the file, then run the command again.',
            }),
        );
    },
);
