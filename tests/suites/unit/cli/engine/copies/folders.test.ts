import * as fs from 'node:fs';
import { join } from 'node:path';
import { testdir } from 'testdirs';
import { symlink } from 'node:fs/promises';
import { test, spyOn, expect } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { openSession } from '#cli/engine/session.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { runCheckPlan } from '#cli/engine/run/checks.ts';
import { COPY_FOLDER_TRIES } from '#cli/config/engine.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { createCopyFolder } from '#cli/engine/copies/folders.ts';
import { AUTHORED_TEXT } from '#tests/config/setup/sandboxes.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('the ignore file of the copies stays until every check of a run ends', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'run.sh': '#!/usr/bin/env bash\n',
    });
    const ignoreFile = join(sandbox.path, '.gspot-copies/.gitignore');
    let isHeld = false;
    await runCheckPlan(await openSession(sandbox.path), {
        generation: CHECK_GENERATION,
        only: ['bash/safety'],
        selectCheckCode: () => ({
            check: () => {
                createCopyFolder(sandbox.path)[Symbol.dispose]();
                isHeld = existsSync(ignoreFile);
                return [];
            },
        }),
    });
    expect(isHeld).toBe(true);
    expect(existsSync(ignoreFile)).toBe(false);
});

test('a run with no check copy writes nothing to the repository', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'run.sh': '#!/usr/bin/env bash\n',
    });
    using session = await openSession(sandbox.path);
    using _refused = spyOn(fs, 'mkdirSync').mockImplementation(() => {
        throw Object.assign(new Error('Read-only file system'), { code: 'EROFS' });
    });
    const { report } = await runCheckPlan(session, {
        generation: CHECK_GENERATION,
        only: ['bash/safety'],
        selectCheckCode: () => ({ check: () => [] }),
    });
    expect(report.exitCode).toBe(0);
});

test('copies stay ignored until the last copy removes their shared folder', async () => {
    await using sandbox = await createGitSandbox({ 'source.txt': AUTHORED_TEXT }, { commit: true });
    const first = createCopyFolder(sandbox.path);
    const second = createCopyFolder(sandbox.path);
    const folder = join(sandbox.path, '.gspot-copies');
    expect(runGitStep(sandbox.path, ['status', '--porcelain'])).toBe('');
    first[Symbol.dispose]();
    expect(existsSync(first.path)).toBe(false);
    expect(existsSync(second.path)).toBe(true);
    second[Symbol.dispose]();
    expect(existsSync(folder)).toBe(false);
    expect(readFileSync(join(sandbox.path, 'source.txt'), 'utf8')).toBe(AUTHORED_TEXT);
});

test('a new copy removes exited owners and keeps live owners and unknown folders', async () => {
    const exited = 12_345;
    await using sandbox = await testdir({
        [`.gspot-copies/${String(exited)}-abandoned/source.txt`]: 'old copy',
        [`.gspot-copies/${String(process.pid)}-active/source.txt`]: 'active copy',
        '.gspot-copies/notes/source.txt': 'unowned',
        '.gspot-copies/999999999999999999999-invalid/source.txt': 'invalid owner',
    });
    using _processes = spyOn(process, 'kill').mockImplementation((pid) => {
        if (pid !== process.pid) throw Object.assign(new Error('The process exited.'), { code: 'ESRCH' });
        return true;
    });
    using _copy = createCopyFolder(sandbox.path);
    const abandoned = join(sandbox.path, `.gspot-copies/${String(exited)}-abandoned`);
    const active = join(sandbox.path, `.gspot-copies/${String(process.pid)}-active/source.txt`);
    expect(existsSync(abandoned)).toBe(false);
    expect(existsSync(active)).toBe(true);
    expect(existsSync(join(sandbox.path, '.gspot-copies/notes'))).toBe(true);
    expect(existsSync(join(sandbox.path, '.gspot-copies/999999999999999999999-invalid'))).toBe(true);
});

test('a copy survives another check removing its parent during creation', async () => {
    await using sandbox = await testdir();
    const previous = createCopyFolder(sandbox.path);
    const create = fs.mkdtempSync;
    let isRemoved = false;
    using _creation = spyOn(fs, 'mkdtempSync').mockImplementation(
        new Proxy(create, {
            apply(target, receiver, callArguments) {
                if (!isRemoved) {
                    isRemoved = true;
                    previous[Symbol.dispose]();
                }
                return Reflect.apply(target, receiver, callArguments) as string | Buffer;
            },
        }),
    );
    const copy = createCopyFolder(sandbox.path);
    expect(existsSync(copy.path)).toBe(true);
    copy[Symbol.dispose]();
});

test('a copies folder that vanishes on each try stops the copy with the error after a fixed number of tries', async () => {
    await using sandbox = await testdir();
    const create = fs.mkdtempSync;
    let tries = 0;
    using _creation = spyOn(fs, 'mkdtempSync').mockImplementation(
        new Proxy(create, {
            apply(target, receiver, callArguments) {
                tries += 1;
                fs.rmSync(join(sandbox.path, '.gspot-copies'), { recursive: true, force: true });
                return Reflect.apply(target, receiver, callArguments) as string | Buffer;
            },
        }),
    );
    expect(() => createCopyFolder(sandbox.path)).toThrow(matchFields<NodeJS.ErrnoException>({ code: 'ENOENT' }));
    expect(tries).toBe(COPY_FOLDER_TRIES);
});

test('a failed copy setup removes its private folder', async () => {
    await using sandbox = await testdir();
    const rename = fs.renameSync;
    using _writes = spyOn(fs, 'renameSync').mockImplementation((source, destination) => {
        if (String(destination).includes('.gspot-copies'))
            throw Object.assign(new Error('The disk is full.'), { code: 'ENOSPC' });
        rename(source, destination);
    });
    expect(() => createCopyFolder(sandbox.path)).toThrow(matchFields<NodeJS.ErrnoException>({ code: 'ENOSPC' }));
    expect(existsSync(join(sandbox.path, '.gspot-copies'))).toBe(false);
});

test.skipIf(isWindows)('a linked copy folder cannot write outside the repository', async () => {
    await using sandbox = await testdir();
    await using outside = await testdir({ 'source.txt': 'external\n' });
    await symlink(outside.path, join(sandbox.path, '.gspot-copies'), 'dir');
    expect(() => createCopyFolder(sandbox.path)).toThrow(
        expect.objectContaining({ name: 'GspotError', code: 'filesystem' }),
    );
    expect(existsSync(join(outside.path, '.gitignore'))).toBe(false);
});
