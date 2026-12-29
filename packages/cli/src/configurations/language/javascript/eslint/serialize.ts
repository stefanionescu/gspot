import picomatch from 'picomatch';
import { isDeepStrictEqual } from 'node:util';
import { remember } from '#cli/system/cache.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { escapeGlobLiteral } from '#cli/system/patterns.ts';
import { convertToMinimatchGlob } from '#cli/configurations/language/javascript/eslint/files.ts';

import {
    VUE_ESLINT_PARSER,
    SVELTE_ESLINT_PARSER,
    TYPESCRIPT_ESLINT_PARSER,
} from '#cli/config/configurations/shared.ts';
import type {
    ListCounts,
    EslintReference,
    EslintFileWriter,
    EslintBlockFields,
    EslintCallArgument,
    PlannedEslintBlock,
} from '#cli/types/configurations/javascript.ts';
import {
    EMPTY_LIST,
    ESLINT_INDENT,
    NAME_SEPARATOR,
    SHARED_LIST_MARK,
    PACKAGE_SCOPE_MARK,
    SHARED_LIST_SUFFIX,
    GSPOT_PRESET_LEVELS,
    ESLINT_NAMED_IMPORTS,
    IDENTIFIER_SEPARATOR,
    SHARED_LIST_REFERENCE,
    ESLINT_PACKAGE_IMPORTERS,
    ESLINT_RUNTIMES_CONSTANT,
} from '#cli/config/configurations/javascript/eslint.ts';

const COMPILED_GLOBS = Symbol('compiled globs');

/**
The calls that print as the object they build, given the name of the constant that holds the block and the printed
arguments. A missing argument prints as `undefined`, the value that a call passes for it.
*/
const CALL_BODIES: Readonly<
    Record<string, (block: string, callArguments: string[], writer: EslintFileWriter) => string>
> = {
    addPlugins: (block, [plugins = 'undefined']) => `{ ...${block}, plugins: { ...${block}.plugins, ...${plugins} } }`,
    setBoundaryLookup: (block, [projects = 'undefined'], writer) => {
        writer.functions.add('root');
        // The modules map prints its key as the import clause.
        writer.modules.set('{ join }', 'node:path');
        const projectPaths = `${projects}.map((project) => join(root, project))`;
        const resolver = `{ typescript: { project: ${projectPaths}, noWarnOnMultipleProjects: true } }`;
        return `{ ...${block}, settings: { ...${block}.settings, "import/resolver": ${resolver} } }`;
    },
    setComponentParser: (block, [parser = 'undefined', typescriptParser]) => {
        let typescriptOption = '';
        if (typescriptParser !== undefined) {
            const scriptParsers = `{ ts: ${typescriptParser}, typescript: ${typescriptParser} }`;
            typescriptOption = `, ...(${typescriptParser} !== undefined && { parser: ${scriptParsers} })`;
        }
        const parserOptions = `{ ...${block}.languageOptions?.parserOptions${typescriptOption} }`;
        const languageOptions = `{ ...${block}.languageOptions, parser: ${parser}, parserOptions: ${parserOptions} }`;
        return `{ ...${block}, languageOptions: ${languageOptions} }`;
    },
    setScriptParser: (block, [parser = 'undefined']) => {
        const parserOptions = `{ ...${block}.languageOptions?.parserOptions, parser: ${parser} }`;
        return `{ ...${block}, languageOptions: { ...${block}.languageOptions, parserOptions: ${parserOptions} } }`;
    },
    setJestGlobals: (block, [plugin = 'undefined']) => {
        const globals = `${plugin}.environments.globals.globals`;
        return `{ ...${block}, languageOptions: { ...${block}.languageOptions, globals: ${globals} } }`;
    },
};

function serializeReference(writer: EslintFileWriter, { package: name, path }: EslintReference): string {
    const importer = ESLINT_PACKAGE_IMPORTERS[name];
    if (importer === undefined) writer.packages.add(name);
    else writer.functions.add(importer);
    const value = importer === undefined ? (ESLINT_NAMED_IMPORTS[name] ?? buildImportName(name)) : `${importer}()`;
    const keys = path?.split('.') ?? [];
    return value + keys.map((key) => `[${JSON.stringify(key)}]`).join('');
}

// A shared list prints as its constant name. The constant prints the list itself, and declares the shared lists inside it
// first, because a module reads its constants in order.
function serializeValue(writer: EslintFileWriter, value: unknown, constantList?: unknown): string {
    const text = JSON.stringify(
        value,
        (_key, member: unknown) => {
            const name =
                member !== constantList && Array.isArray(member)
                    ? writer.sharedLists.get(JSON.stringify(member))
                    : undefined;
            if (name === undefined) return member;
            if (!writer.constants.has(name)) writer.constants.set(name, serializeValue(writer, member, member));
            return SHARED_LIST_MARK + name;
        },
        JSON_INDENT,
    );
    return text.replaceAll(SHARED_LIST_REFERENCE, '$<name>');
}

function serializeArgument(writer: EslintFileWriter, argument: EslintCallArgument): string {
    if ('value' in argument) return serializeValue(writer, argument.value);
    if ('package' in argument) return serializeReference(writer, argument);
    const shipped = argument.plugins.map((plugin) => {
        const reference = typeof plugin === 'string' ? { package: plugin } : plugin;
        return `${JSON.stringify(writer.rulePrefixes.get(reference.package))}: ${serializeReference(writer, reference)}`;
    });
    const local = Object.entries('local' in argument ? argument.local : {}).map(([prefix, [importName, module]]) => {
        writer.modules.set(importName, module);
        return `${JSON.stringify(prefix)}: ${importName}`;
    });
    return `{ ${[...shipped, ...local].join(', ')} }`;
}

// The config file of every scope lists the runtimes of every scope, so each glob compiles once per run.
function serializeRuntimes({ runtimes, constants, cache }: EslintFileWriter): string {
    if (constants.has(ESLINT_RUNTIMES_CONSTANT)) return ESLINT_RUNTIMES_CONSTANT;
    function compileGlobs(globs: readonly string[]): string[] {
        const patterns: string[] = Array.from(globs, (glob) =>
            remember(cache, COMPILED_GLOBS, glob, () => picomatch.makeRe(glob, { dot: true }).source),
        );
        return patterns;
    }
    const compiled = runtimes.map((runtime) => ({
        ...runtime,
        includes: compileGlobs(runtime.includes),
        excludes: compileGlobs(runtime.excludes),
    }));
    constants.set(ESLINT_RUNTIMES_CONSTANT, JSON.stringify(compiled, null, JSON_INDENT));
    return ESLINT_RUNTIMES_CONSTANT;
}

function buildScopeFields(writer: EslintFileWriter, block: PlannedEslintBlock): EslintBlockFields {
    const { fields, scope } = block;
    const { ignores: fieldIgnores = [], ...blockFields } = fields;
    const ignores = [...fieldIgnores, ...(scope?.excluded ?? [])];
    return {
        ...blockFields,
        ...(scope !== undefined && {
            files: (fields.files ?? writer.codeFiles).map((pattern) => {
                const folder = escapeGlobLiteral(scope.path);
                return [
                    ...(Array.isArray(pattern) ? pattern : [pattern]),
                    scope.path === '' ? '**/*' : `${folder}/**/*`,
                ];
            }),
        }),
        ...(ignores.length > 0 && { ignores }),
    };
}

function serializeExtends(writer: EslintFileWriter, block: PlannedEslintBlock): string {
    const presets = (block.presets ?? [])
        .filter(({ merge }) => merge === 'fields')
        .map((preset) => {
            const value = serializeReference(writer, preset);
            if (block.scope === undefined) return value;
            const globals = serializeReference(writer, { package: 'globals' });
            writer.functions.add('stripRuntimeGlobals');
            return `stripRuntimeGlobals(${value}, ${globals})`;
        });
    return `"extends": [${presets.join(', ')}]`;
}

function serializeFilePattern(
    writer: EslintFileWriter,
    value: NonNullable<PlannedEslintBlock['fields']['files']>[number],
): string {
    if (Array.isArray(value)) return `[${value.map((pattern) => serializeFilePattern(writer, pattern)).join(', ')}]`;
    if (typeof value === 'string') return JSON.stringify(convertToMinimatchGlob(value));
    if ('runtime' in value) {
        const runtimes = serializeRuntimes(writer);
        writer.functions.add('buildRuntimeMatcher');
        return `buildRuntimeMatcher(${String(value.runtime)}, ${runtimes})`;
    }
    const parsers =
        value.component === 'vue'
            ? [serializeReference(writer, VUE_ESLINT_PARSER)]
            : [serializeReference(writer, SVELTE_ESLINT_PARSER), serializeReference(writer, TYPESCRIPT_ESLINT_PARSER)];
    writer.functions.add('buildComponentMatcher');
    return `buildComponentMatcher(${parsers.join(', ')})`;
}

function serializeFields(writer: EslintFileWriter, block: PlannedEslintBlock): string {
    const { files, ...fields } = block.fields;
    const members = Object.entries(fields).map(([key, value]) => {
        const printed = key === 'ignores' ? fields.ignores?.map((glob) => convertToMinimatchGlob(glob)) : value;
        return `${JSON.stringify(key)}: ${serializeValue(writer, printed)}`;
    });
    if (block.presets?.some(({ merge }) => merge === 'fields') === true) members.push(serializeExtends(writer, block));
    if (files !== undefined)
        members.push(`"files": [${files.map((pattern) => serializeFilePattern(writer, pattern)).join(', ')}]`);
    return `{${members.join(',\n')}}`;
}

/**
Print a call that finishes a block. The object that a call of `CALL_BODIES` builds reads the block more than once, so
the block prints first as a constant.
*/
function serializeBlockCall(
    writer: EslintFileWriter,
    { name, arguments: callArguments }: NonNullable<PlannedEslintBlock['calls']>[number],
    value: string,
): string {
    const serialized = callArguments.map((argument) => serializeArgument(writer, argument));
    const serializeBody = CALL_BODIES[name];
    if (serializeBody === undefined) {
        writer.functions.add(name);
        return `${name}(${[value, ...serialized].join(', ')})`;
    }
    let block = 'block';
    for (let index = 2; writer.constants.has(block); index += 1) block = `block${String(index)}`;
    writer.constants.set(block, value);
    return serializeBody(block, serialized, writer);
}

function buildBlockCalls(writer: EslintFileWriter, block: PlannedEslintBlock): string {
    const { presets = [], calls = [] } = block;
    let value = serializeFields(writer, block);
    for (const preset of presets.toReversed())
        if (preset.merge === 'rules') {
            const reference = serializeReference(writer, preset);
            writer.functions.add('mergePresetRules');
            value = `mergePresetRules(${value}, ${reference})`;
        }
    if (block.scope === undefined) {
        const plugin = serializeReference(writer, { package: '@gspothq/eslint-plugin' });
        writer.functions.add('setLevelRules');
        value = `setLevelRules(${value}, ${plugin}, ${JSON.stringify(GSPOT_PRESET_LEVELS[writer.level])})`;
    }
    for (const call of calls) value = serializeBlockCall(writer, call, value);
    return value
        .split('\n')
        .map((line) => ESLINT_INDENT + line)
        .join('\n');
}

function isSameBlock(left: PlannedEslintBlock, right: PlannedEslintBlock): boolean {
    const [first, second] = [left, right].map((block) => ({
        ...block,
        scope: block.scope !== undefined,
        fields: { ...block.fields, files: block.fields.files === undefined },
    }));
    return left.fields.files !== undefined && right.fields.files !== undefined && isDeepStrictEqual(first, second);
}

function placeBlocks(writer: EslintFileWriter, blocks: PlannedEslintBlock[]): PlannedEslintBlock[] {
    const merged: PlannedEslintBlock[] = [];
    for (const block of blocks) {
        const placed = { ...block, fields: buildScopeFields(writer, block) };
        const previous = merged.at(-1);
        if (previous === undefined || !isSameBlock(previous, placed)) merged.push(placed);
        else
            merged[merged.length - 1] = {
                ...previous,
                fields: {
                    ...previous.fields,
                    files: [...(previous.fields.files ?? []), ...(placed.fields.files ?? [])],
                },
            };
    }
    return merged;
}

function countList(counts: ListCounts, list: unknown[], key: string): boolean {
    const text = JSON.stringify(list);
    const counted = counts.get(text);
    if (counted !== undefined) {
        counted.count += 1;
        return false;
    }
    counts.set(text, { key, count: 1 });
    return true;
}

// A list takes the key of the object member that holds it, so a list inside a list takes the key of the outer list. The
// lists inside a repeated list count once, with the first copy.
function countLists(value: unknown, key: string, counts: ListCounts): void {
    if (typeof value !== 'object' || value === null) return;
    const isList = Array.isArray(value);
    if (isList && !countList(counts, value, key)) return;
    for (const [name, member] of Object.entries(value)) countLists(member, isList ? key : name, counts);
}

function nameRepeatedLists(writer: EslintFileWriter, blocks: PlannedEslintBlock[]): Map<string, string> {
    const counts: ListCounts = new Map();
    for (const { fields } of blocks) {
        const { files: _files, ...values } = fields;
        countLists(values, '', counts);
    }
    const shared = new Map(writer.sharedLists);
    const names = new Set(shared.values());
    for (const [text, { key, count }] of counts) {
        if (text === EMPTY_LIST || count === 1 || shared.has(text)) continue;
        const base = buildImportName(key).replaceAll(IDENTIFIER_SEPARATOR, '') + SHARED_LIST_SUFFIX;
        let name = base;
        for (let index = 2; names.has(name); index += 1) name = base + String(index);
        names.add(name);
        shared.set(text, name);
    }
    return shared;
}

export function buildImportName(name: string): string {
    const unscoped = name.replace(PACKAGE_SCOPE_MARK, '');
    return unscoped.replaceAll(NAME_SEPARATOR, (_, letter: string) => letter.toUpperCase());
}

/**
Print groups of blocks in order: each block with the files of its scope, and adjacent blocks that differ only in their
files as one block. A block prints its fields, the presets it extends, and the calls that finish it. A list that more
than one place of the groups holds prints once, as a constant at the top of the file, named after its key.
*/
export function buildBlockLists(writer: EslintFileWriter, groups: PlannedEslintBlock[][]): string[][] {
    const placed = groups.map((blocks) => placeBlocks(writer, blocks));
    const fileWriter = { ...writer, sharedLists: nameRepeatedLists(writer, placed.flat()) };
    return placed.map((blocks) => blocks.map((block) => buildBlockCalls(fileWriter, block)));
}
