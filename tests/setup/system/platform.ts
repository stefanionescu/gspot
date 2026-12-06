import { spawnBlockingCommand } from '#tests/setup/system/processes.ts';

export const isWindows = process.platform === 'win32';

export const isLinux = process.platform === 'linux';

export const isMacos = process.platform === 'darwin';

/**
Tell whether a Docker daemon that runs Linux containers answers. A Docker CLI without a daemon, as on the hosted macOS
image, fails the probe, and Docker Desktop on macOS passes it.
*/
export function hasLinuxDocker(): boolean {
    if (Bun.which('docker') === null) return false;
    const daemon = spawnBlockingCommand(['docker', 'info', '--format', '{{.OSType}}'], { cwd: process.cwd() });
    return daemon.code === 0 && daemon.stdout.trim() === 'linux';
}

/**
Set the platform and the architecture that the code under test reads from process, and restore both on dispose.
*/
export function fakeHost(platform: NodeJS.Platform, arch: NodeJS.Architecture = process.arch): Disposable {
    const host = {
        platform: Object.getOwnPropertyDescriptor(process, 'platform')!,
        arch: Object.getOwnPropertyDescriptor(process, 'arch')!,
    };
    Object.defineProperties(process, { platform: { value: platform }, arch: { value: arch } });
    return {
        [Symbol.dispose]: () => {
            Object.defineProperties(process, host);
        },
    };
}
