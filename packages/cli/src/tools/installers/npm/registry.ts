import type NpmConfig from '@npmcli/config';
import { GspotError } from '#cli/system/errors.ts';
import { join, dirname, resolve } from 'node:path';
import { realpathSync, writeFileSync } from 'node:fs';
import { buildSpawnEnvironment } from '#cli/system/environment.ts';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { listUrlPasswords } from '#cli/tools/installers/credentials.ts';
import { NPM_PROGRAM, NODE_MODULES, PRIVATE_FILE, NODE_PROGRAM } from '#cli/config/system.ts';

import {
    NPMRC_FILE,
    CREDENTIAL_KEY,
    CONNECTION_KEYS,
    CERTIFICATE_KEYS,
    REGISTRY_AUTH_KEY,
    CONNECTION_URL_KEY,
    NPM_SETTING_PREFIX,
    REGISTRY_URL_MESSAGE,
    READ_REGISTRY_MESSAGE,
    ENCODED_CREDENTIAL_KEY,
    NPM_SCOPE_REGISTRY_KEY,
    NPMRC_SETTINGS_MESSAGE,
    NPM_SETTING_VARIABLE_PREFIX,
} from '#cli/config/tools/installers.ts';

function assertRegistryUrls(merged: Record<string, unknown>): void {
    // npm accepts malformed percent escapes that a package manager can fail to decode later.
    for (const [key, value] of Object.entries(merged)) {
        if ((key !== 'registry' && !NPM_SCOPE_REGISTRY_KEY.test(key)) || typeof value !== 'string') continue;
        const registry = new URL(value);
        decodeURIComponent(registry.username);
        decodeURIComponent(registry.password);
    }
}

function mergeRegistrySettings(config: NpmConfig): Record<string, unknown> {
    const merged: Record<string, unknown> = {};
    let isValid: boolean;
    try {
        isValid = config.validate();
        for (const layer of config.list.toReversed()) Object.assign(merged, layer);
        assertRegistryUrls(merged);
    } catch (error) {
        if (
            error instanceof URIError ||
            (error instanceof Error && 'code' in error && error.code === 'ERR_INVALID_URL')
        )
            throw new GspotError('install', REGISTRY_URL_MESSAGE, { cause: error });
        throw error;
    }
    if (!isValid) throw new GspotError('install', NPMRC_SETTINGS_MESSAGE);
    return merged;
}

async function readRegistrySettings(root: string): Promise<Record<string, unknown>> {
    const [npmConfig, { default: npmDefinitions }] = await Promise.all([
        import('@npmcli/config'),
        import('@npmcli/config/lib/definitions/index.js'),
    ]);
    const inherited = buildSpawnEnvironment();
    const npmPath = readNpmPath();
    const config = new npmConfig.default({
        npmPath,
        // npm reads the settings for the Node.js that runs gspot, or under Bun for the first Node.js on PATH.
        execPath: realpathSync(
            process.versions['bun'] === undefined
                ? process.execPath
                : (listProgramPaths(NODE_PROGRAM)[0] ?? process.execPath),
        ),
        definitions: npmDefinitions.definitions,
        flatten: npmDefinitions.flatten,
        shorthands: npmDefinitions.shorthands,
        argv: [],
        env: inherited,
        cwd: root,
    });
    try {
        await config.load();
    } catch (error) {
        throw new GspotError('install', READ_REGISTRY_MESSAGE, {
            cause: error,
        });
    }
    return mergeRegistrySettings(config);
}

function readNpmPath(): string {
    const npm = listProgramPaths(NPM_PROGRAM)[0];
    if (npm === undefined) return dirname(process.execPath);
    return process.platform === 'win32'
        ? join(dirname(npm), NODE_MODULES, NPM_PROGRAM)
        : dirname(dirname(realpathSync(npm)));
}

function buildSettingVariable(root: string, [key, value]: [string, unknown]): Array<[string, string]> {
    if (value === undefined || value === null) return [];
    let text: string;
    if (Array.isArray(value)) text = value.join('\n\n');
    else text = typeof value === 'string' ? value : JSON.stringify(value);
    if (CERTIFICATE_KEYS.some((suffix) => key.endsWith(suffix))) text = resolve(root, text);
    return [[`${NPM_SETTING_PREFIX}${key}`, text]];
}

export function listRegistryCredentials(environment: Record<string, string>): string[] {
    const credentials = Object.entries(environment)
        .filter(([key]) => CREDENTIAL_KEY.test(key))
        .map(([, value]) => value)
        .filter((value) => value.length > 0);
    const encoded = Object.entries(environment)
        .filter(([key]) => ENCODED_CREDENTIAL_KEY.test(key))
        .flatMap(([key, value]) => {
            const decoded = Buffer.from(value, 'base64').toString('utf8');
            return key.endsWith('_auth') ? [decoded, decoded.slice(decoded.indexOf(':') + 1)] : [decoded];
        });
    const passwords = Object.entries(environment)
        .filter(([key]) => CONNECTION_URL_KEY.test(key))
        .flatMap(([, value]) => listUrlPasswords(value));
    return [...credentials, ...encoded, ...passwords];
}

/**
Write npm connection settings through environment references, so the temporary .npmrc contains no credentials. Return
the variables that the references name, for the environment of the package manager run.
*/
export function writeNpmrc(settingsFolder: string, environment: Record<string, string>): Record<string, string> {
    const variables: Record<string, string> = {};
    const references: string[] = [];
    for (const [key, value] of Object.entries(environment)) {
        if (!key.startsWith(NPM_SETTING_PREFIX)) continue;
        const name = `${NPM_SETTING_VARIABLE_PREFIX}${String(references.length)}`;
        variables[name] = value;
        references.push(`${key.slice(NPM_SETTING_PREFIX.length)}=\${${name}}`);
    }
    writeFileSync(join(settingsFolder, NPMRC_FILE), `${references.join('\n')}\n`, { mode: PRIVATE_FILE });
    return variables;
}

export async function readRegistryEnvironment(root: string): Promise<Record<string, string>> {
    const merged = await readRegistrySettings(root);
    const env: Record<string, string> = Object.fromEntries(
        Object.entries(merged)
            .filter(
                ([key]) => CONNECTION_KEYS.has(key) || NPM_SCOPE_REGISTRY_KEY.test(key) || REGISTRY_AUTH_KEY.test(key),
            )
            .flatMap((setting) => buildSettingVariable(root, setting)),
    );
    const registry = env[`${NPM_SETTING_PREFIX}registry`];
    if (registry !== undefined) env['BUN_CONFIG_REGISTRY'] = registry;
    return env;
}
