import { test, expect } from 'bun:test';
import { parse } from '@decimalturn/toml-patch';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { PythonToolProject } from '#cli/types/tools.ts';
import { parseUvLockfile } from '#cli/parsers/projects/tool-lockfiles.ts';
import { hasLockedPythonPins, hasAllowedPythonOrigins } from '#cli/tools/installers/python/lockfiles.ts';

import {
    UV_LOCKFILE_ORIGINS,
    PYTHON_TOOL_LOCKFILE,
    UV_LOCKFILE_MISMATCHES,
    PYTHON_TOOL_PROJECT_TEXT,
} from '#tests/config/tools/installers.ts';

const pythonProject = (parse(PYTHON_TOOL_PROJECT_TEXT) as { project: PythonToolProject }).project;

test('the uv lockfile check ignores name spelling and requirement order and refuses invalid TOML and a range', () => {
    const lockfile = parseUvLockfile(GSPOT_PATHS.uvLockfile, PYTHON_TOOL_LOCKFILE)!;
    expect(hasLockedPythonPins(pythonProject, lockfile)).toBe(true);
    expect(parseUvLockfile(GSPOT_PATHS.uvLockfile, 'not valid =')).toBeUndefined();
    const rangedProject = (
        parse(PYTHON_TOOL_PROJECT_TEXT.replace('==1.2.3', '>=1.2.3')) as { project: PythonToolProject }
    ).project;
    expect(hasLockedPythonPins(rangedProject, lockfile)).toBe(false);
});

test.each([...UV_LOCKFILE_MISMATCHES])('a changed %s makes the uv lockfile stale', (_name, before, after) => {
    const lockfile = parseUvLockfile(
        GSPOT_PATHS.uvLockfile,
        PYTHON_TOOL_LOCKFILE.replace(before, () => after),
    )!;
    expect(hasLockedPythonPins(pythonProject, lockfile)).toBe(false);
});

test.each([...UV_LOCKFILE_ORIGINS])(
    'a uv lockfile with $name is fresh: $expected',
    ({ registry, url, expected, indexes }) => {
        const lockfile = `${PYTHON_TOOL_LOCKFILE}
[[package]]
name = "example-package"
version = "1.2.3"
source = { registry = "${registry}" }
sdist = { url = "${url}" }
wheels = [{ url = "${url}" }]

[options]
exclude-newer-span = "P7D"
`;
        expect(hasAllowedPythonOrigins(parseUvLockfile(GSPOT_PATHS.uvLockfile, lockfile)!, indexes, 7)).toBe(expected);
    },
);
