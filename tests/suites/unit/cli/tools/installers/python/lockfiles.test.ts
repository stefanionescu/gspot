import { test, expect } from 'bun:test';
import { parse } from '@decimalturn/toml-patch';
import type { PythonToolProject } from '#cli/types/tools.ts';
import { hasLockedPythonPins, hasAllowedPythonOrigins } from '#cli/tools/installers/python/lockfiles.ts';

import {
    PYTHON_TOOL_PROJECT,
    UV_LOCKFILE_ORIGINS,
    PYTHON_TOOL_LOCKFILE,
    UV_LOCKFILE_MISMATCHES,
} from '#tests/config/tools/installers.ts';

const pythonProject = (parse(PYTHON_TOOL_PROJECT) as { project: PythonToolProject }).project;

test('the uv lockfile check ignores name spelling and requirement order and refuses invalid TOML and a range', () => {
    expect(hasLockedPythonPins(pythonProject, PYTHON_TOOL_LOCKFILE)).toBe(true);
    expect(hasLockedPythonPins(pythonProject, 'not valid =')).toBe(false);
    const rangedProject = (parse(PYTHON_TOOL_PROJECT.replace('==1.2.3', '>=1.2.3')) as { project: PythonToolProject })
        .project;
    expect(hasLockedPythonPins(rangedProject, PYTHON_TOOL_LOCKFILE)).toBe(false);
});

test.each([...UV_LOCKFILE_MISMATCHES])('a changed %s makes the uv lockfile stale', (_name, before, after) => {
    expect(
        hasLockedPythonPins(
            pythonProject,
            PYTHON_TOOL_LOCKFILE.replace(before, () => after),
        ),
    ).toBe(false);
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
        expect(hasAllowedPythonOrigins(lockfile, indexes, 7)).toBe(expected);
    },
);
