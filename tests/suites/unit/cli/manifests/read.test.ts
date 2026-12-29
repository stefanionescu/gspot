import { readFileSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { join, posix } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { GspotError } from '#cli/system/errors.ts';
import { compareText } from '#cli/system/text/order.ts';
import { MISE_PLATFORMS } from '#cli/config/tools/mise.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { listDistinctTools } from '#cli/manifests/tools.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { buildConfiguration } from '#tests/setup/cli/manifests.ts';
import { manifestSchema } from '#cli/schemas/manifests/manifest.ts';
import type { Tool, ManifestSource } from '#cli/types/manifests.ts';
import { parseTomlDocument } from '#cli/parsers/formats/toml/syntax.ts';
import type { KeyPath, TomlBlock } from '#cli/types/parsers/formats.ts';
import { listAssets, packageFolder } from '#cli/system/package/assets.ts';
import { readConfigurations, parseConfigurations } from '#cli/manifests/read.ts';
import { DOCS_ROUTES, MANIFEST_FILE, CONFIGURATIONS_FOLDER } from '#cli/config/manifests.ts';

import {
    ABSOLUTE_URL,
    CONFIGURATION_TABLE,
    EXAMPLE_MANIFEST_FOLDER,
    MANIFEST_INVARIANT_CASES,
} from '#tests/config/manifests.ts';

function listShippedManifests(): ManifestSource[] {
    return listAssets(`${CONFIGURATIONS_FOLDER}/`)
        .filter((path) => posix.basename(path) === MANIFEST_FILE)
        .map((path) => ({ folder: posix.dirname(path), text: readFileSync(join(packageFolder, path), 'utf8') }));
}

function listUnsortedRecords(text: string): string[] {
    const { cst } = parseTomlDocument(text);
    const records: Array<{ name: string; blocks: readonly TomlBlock[] }> = [
        { name: '', blocks: cst },
        ...cst.flatMap((block) =>
            'items' in block ? [{ name: block.key.item.value.join('.'), blocks: block.items }] : [],
        ),
    ];
    return records
        .filter(({ blocks }) => {
            const keys = blocks.flatMap((block) => ('value' in block ? [block.key.value.join('.')] : []));
            return !isDeepStrictEqual(keys, keys.toSorted(compareText));
        })
        .map(({ name }) => `[${name}]`);
}

/**
Read the fields of a manifest as the reader passes them to the manifest schema, with the configuration name and group
of its folder.
*/
function readManifestFields({ folder, text }: ManifestSource): Record<string, unknown> {
    const fields = parseTomlFile(posix.join(folder, MANIFEST_FILE), text);
    const configurationField = fields['configuration'];
    const configuration =
        typeof configurationField === 'object' &&
        configurationField !== null &&
        !Array.isArray(configurationField) &&
        !(configurationField instanceof Date)
            ? configurationField
            : {};
    return {
        ...fields,
        folder,
        configuration: { ...configuration, name: posix.basename(folder), group: posix.basename(posix.dirname(folder)) },
    };
}

/**
List the copies of a value that each leave out one field, with the path of that field.
*/
function listOmissions(value: unknown, keyPath: KeyPath = []): Array<{ keyPath: KeyPath; value: unknown }> {
    if (Array.isArray(value)) {
        const elements: unknown[] = value;
        return elements.flatMap((element, index) =>
            listOmissions(element, [...keyPath, index]).map((omission) => ({
                keyPath: omission.keyPath,
                value: elements.with(index, omission.value),
            })),
        );
    }
    if (typeof value !== 'object' || value === null || value instanceof Date) return [];
    return Object.entries(value).flatMap(([key, child]) => [
        {
            keyPath: [...keyPath, key],
            value: Object.fromEntries(Object.entries(value).filter(([name]) => name !== key)),
        },
        ...listOmissions(child, [...keyPath, key]).map((omission) => ({
            keyPath: omission.keyPath,
            value: { ...value, [key]: omission.value },
        })),
    ]);
}

function listMissingChecksums({ name, builds, installers: { mise } }: Tool): string[] {
    if (mise === undefined) return [];
    const platforms = MISE_PLATFORMS.filter(
        (platform) => builds?.some((system) => platform.startsWith(`${system}-`)) ?? true,
    );
    return platforms
        .filter((platform) => mise.checksums[platform] === undefined)
        .map((platform) => `${name} ${platform}`);
}

test('a manifest without [detect] takes the matchers of [files]', () => {
    const tables = '[files]\nfilenames = ["native.project"]\npaths = ["source/**"]\n';
    const inherited = buildConfiguration('native', { tables });
    expect(inherited.detect.filenames).toStrictEqual(['native.project']);
    expect(inherited.detect.paths).toStrictEqual(['source/**']);
    const explicit = buildConfiguration('native', {
        tables: `[detect]\nfilenames = ["explicit.project"]\n${tables}`,
    });
    expect(explicit.detect.filenames).toStrictEqual(['explicit.project']);
    expect(explicit.detect.paths).toStrictEqual([]);
    const empty = buildConfiguration('native', { tables: `[detect]\n${tables}` });
    expect(empty.detect.filenames).toStrictEqual([]);
    expect(empty.detect.paths).toStrictEqual([]);
});

test('a tool name links to the configuration that declares it, listed after the consumer', () => {
    const consumer = {
        folder: 'src/configurations/infrastructure/consumer',
        text: `${CONFIGURATION_TABLE}[[tool]]\nname = "probe"\n`,
    };
    const owner = {
        folder: 'src/configurations/general/owner',
        text: `${CONFIGURATION_TABLE}[[tool]]\nname = "probe"\nsystem = true\n`,
    };
    const configurationsByName = parseConfigurations([consumer, owner]);
    expect(configurationsByName.get('owner')!.tools).toStrictEqual([
        { name: 'probe', kind: 'program', system: true, installers: {} },
    ]);
    expect(configurationsByName.get('consumer')!.tools).toStrictEqual(configurationsByName.get('owner')!.tools);
});

test.each([...MANIFEST_INVARIANT_CASES])('the loader refuses $name and names the field', ({ tables, field }) => {
    const manifests = [{ folder: EXAMPLE_MANIFEST_FOLDER, text: CONFIGURATION_TABLE + tables }];
    expect(() => parseConfigurations(manifests)).toThrow(`\n${field}: `);
});

test('a manifest with invalid TOML names its file and line', () => {
    const manifests = [{ folder: EXAMPLE_MANIFEST_FOLDER, text: `${CONFIGURATION_TABLE}broken = \n` }];
    const position = new RegExp(String.raw`^${EXAMPLE_MANIFEST_FOLDER}/manifest\.toml:\d+:\d+ `, 'u');
    expect(() => parseConfigurations(manifests)).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'parse',
            message: expect.stringMatching(position) as string,
        }),
    );
});

test('a reference to an undeclared tool names the missing tool', () => {
    const manifests = [{ folder: EXAMPLE_MANIFEST_FOLDER, text: `${CONFIGURATION_TABLE}[[tool]]\nname = "absent"\n` }];
    expect(() => parseConfigurations(manifests)).toThrow(/\babsent\b/u);
});

test('each record of a shipped manifest lists its keys in name order', () => {
    const unsorted = listShippedManifests().flatMap(({ folder, text }) =>
        listUnsortedRecords(text).map((record) => `${folder} ${record}`),
    );
    expect(unsorted).toStrictEqual([]);
});

test('no field of a shipped manifest holds the value that the reader falls back to', () => {
    const repeatedDefaults = listShippedManifests().flatMap((manifest) => {
        const fields = readManifestFields(manifest);
        const parsed = manifestSchema.parse(fields);
        return listOmissions(fields)
            .filter(({ value }) => isDeepStrictEqual(manifestSchema.safeParse(value).data, parsed))
            .map(({ keyPath }) => `${manifest.folder} ${keyPath.join('.')}`);
    });
    expect(repeatedDefaults).toStrictEqual([]);
});

test('each docs site URL in a shipped manifest names a route of the docs route table', () => {
    const routes: ReadonlySet<string> = new Set(Object.values(DOCS_ROUTES));
    const siteRoutes = listShippedManifests().flatMap(({ text }) =>
        (text.match(ABSOLUTE_URL) ?? [])
            .filter((url) => url.startsWith(`${cliPackage.homepage}/`))
            .map((url) => url.slice(cliPackage.homepage.length)),
    );
    expect(siteRoutes).not.toStrictEqual([]);
    expect(siteRoutes.filter((route) => !routes.has(route))).toStrictEqual([]);
});

test('each mise pin has a checksum for every platform of the systems that its tool builds on', () => {
    const missing = listDistinctTools(readConfigurations().values().toArray()).flatMap((tool) =>
        listMissingChecksums(tool),
    );
    expect(missing).toStrictEqual([]);
});
