import { z } from 'zod';
import { resolve } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { statSync, readFileSync } from 'node:fs';
import { GspotError } from '#cli/system/errors.ts';
import { buildSettings } from '#cli/settings/parse.ts';
import { readUnlessMissing } from '#cli/system/paths.ts';
import { LEFT_OUT_NOTES } from '#cli/config/settings/file.ts';
import { settingsSchema } from '#cli/schemas/settings/file.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { removeUnselectedIgnores } from '#cli/settings/ignores.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import { parseTomlSyntax } from '#cli/parsers/formats/toml/syntax.ts';
import { findSchemaAt, unwrapSetting } from '#cli/settings/lookup.ts';
import type { TomlTable, IgnoreRecord } from '#cli/types/settings.ts';
import { setKey, removeUnknownKeys } from '#cli/settings/toml/edit.ts';
import type { ProposedConfigurations } from '#cli/types/repository.ts';
import type { Template, LeftOutSetting } from '#cli/types/generation.ts';
import { LOCAL_RECORDS, UNREAD_SETTING_NOTE } from '#cli/config/generation/setup.ts';
import { formatSettingsIssue, formatSettingsErrors } from '#cli/settings/validation/messages.ts';
import { listAlwaysSelected, selectConfigurations, listUnknownConfigurations } from '#cli/manifests/select.ts';

/**
List the values under a key of the settings: each value in a table that the settings schema describes as a table of
settings, or else the value itself.
*/
function listSettingValues(value: unknown, prefix: string): Array<{ key: string; value: unknown }> {
    if (typeof value !== 'object' || value === null || Array.isArray(value) || value instanceof Date)
        return [{ key: prefix, value }];
    return Object.entries(value).flatMap(([name, entry]: [string, unknown]) => {
        const key = prefix === '' ? name : `${prefix}.${name}`;
        const schema = findSchemaAt(key.split('.'));
        const isSettingsTable =
            schema !== undefined && unwrapSetting(schema) instanceof z.ZodObject && schema.meta()?.reasoned !== true;
        return isSettingsTable ? listSettingValues(entry, key) : [{ key, value: entry }];
    });
}

function hasPathRole(node: unknown): boolean {
    if (Array.isArray(node)) return node.some((value) => hasPathRole(value));
    return (
        typeof node === 'object' &&
        node !== null &&
        !Array.isArray(node) &&
        !(node instanceof Date) &&
        (Object.hasOwn(node, 'path_role') || Object.values(node).some((value) => hasPathRole(value)))
    );
}

function findIgnoreNote(ignore: TomlTable, commandChecks: Set<unknown>): string | undefined {
    if (ignore['paths'] !== undefined) return LEFT_OUT_NOTES.paths;
    return commandChecks.has(ignore['check']) ? LEFT_OUT_NOTES.check : undefined;
}

function splitIgnores(
    records: TomlTable[],
    commandChecks: Set<unknown>,
): { kept: TomlTable[]; leftOut: LeftOutSetting[] } {
    const leftOut: LeftOutSetting[] = [];
    const kept = records.filter((record) => {
        const note = findIgnoreNote(record, commandChecks);
        if (note === undefined) return true;
        leftOut.push({
            key: ['[[ignore]]', record['check'], record['rule']]
                .filter((segment) => segment !== undefined)
                .map(String)
                .join(' '),
            note,
        });
        return false;
    });
    return { kept, leftOut };
}

function findSettingNote(key: string): string | undefined {
    const schema = findSchemaAt(key.split('.'));
    const local = schema?.meta()?.leftOut;
    if (local !== undefined) return LEFT_OUT_NOTES[local];
    if (schema === undefined) return undefined;
    return hasPathRole(z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }))
        ? LEFT_OUT_NOTES.paths
        : undefined;
}

function splitSettings(settings: TomlTable): { table: TomlTable; leftOut: LeftOutSetting[] } {
    const table: TomlTable = {};
    const leftOut: LeftOutSetting[] = [];
    for (const { key, value } of listSettingValues(settings, '')) {
        const note = findSettingNote(key);
        if (note === undefined) setKey(table, key, value);
        else leftOut.push({ key, note });
    }
    return { table, leftOut };
}

function listLocalRecords(written: TomlTable): LeftOutSetting[] {
    return Object.entries(LOCAL_RECORDS).flatMap(([name, label]) => {
        const note = name === 'command_check' ? LEFT_OUT_NOTES.code : LEFT_OUT_NOTES.paths;
        const records = (written[name] ?? []) as TomlTable[];
        return records.map((record) => ({ key: `[[${name}]] ${String(record[label])}`, note }));
    });
}

function splitTemplate(written: TomlTable): { table: TomlTable; leftOut: LeftOutSetting[] } {
    const commandChecks = new Set(((written['command_check'] ?? []) as TomlTable[]).map((record) => record['id']));
    const ignores = splitIgnores((written['ignore'] ?? []) as TomlTable[], commandChecks);
    const copied = splitSettings(
        Object.fromEntries(
            Object.entries(written).filter(([name]) => name !== 'ignore' && !Object.hasOwn(LOCAL_RECORDS, name)),
        ),
    );
    if (ignores.kept.length > 0) copied.table['ignore'] = ignores.kept;
    return {
        table: copied.table,
        leftOut: [...listLocalRecords(written), ...ignores.leftOut, ...copied.leftOut],
    };
}

function readTemplateBytes(file: string, cwd: string): Buffer {
    const path = resolve(cwd, file);
    const bytes = readUnlessMissing(() => {
        if (statSync(path).isDirectory())
            throw new GspotError('arguments', `--from needs a file, and ${file} is a folder.`);
        return readFileSync(path);
    });
    if (bytes === undefined) throw new GspotError('arguments', `There is no file at ${file}.`);
    return bytes;
}

/**
Leave out the settings that no selected configuration reads, and the ignores of the checks that no scope selects, which
settings validation refuses or gspot/unmatched-paths reports.
*/
export function leaveOutUnreadSettings(template: Template, configurations: ProposedConfigurations): Template {
    const selected = selectConfigurations([
        ...configurations.rootNames,
        ...configurations.scopeConfigurations.values().toArray().flat(),
        ...listAlwaysSelected(),
    ]);
    const table = structuredClone(template.table);
    const written = buildSettings(settingsSchema.parse(table), table);
    const unread = removeUnknownKeys(table, written, buildAvailableSettings(selected, 'basic'));
    const ignores = removeUnselectedIgnores(table, [{ configurations: selected }]);
    const keys = [
        ...unread,
        ...ignores.map(({ index }) => {
            const record = written.ignore[index] as IgnoreRecord;
            return ['[[ignore]]', record.check, record.rule]
                .filter((segment) => segment !== undefined)
                .map(String)
                .join(' ');
        }),
    ];
    return {
        ...template,
        table,
        leftOut: [...template.leftOut, ...keys.map((key) => ({ key, note: UNREAD_SETTING_NOTE }))],
    };
}

export function readTemplate(file: string, cwd: string): Template {
    const bytes = readTemplateBytes(file, cwd);
    const text = isUtf8(bytes) ? bytes.toString('utf8').replaceAll('\r\n', '\n') : undefined;
    if (text === undefined) throw new GspotError('settings', `${file} must contain valid UTF-8 text.`);
    const written = parseTomlFile(file, text);
    const result = settingsSchema.safeParse(written);
    const syntax = parseTomlSyntax(text, written);
    const errors = result.success
        ? listUnknownConfigurations(
              result.data.configurations.map((name, index) => ({ name, path: ['configurations', index] })),
          )
        : result.error.issues.flatMap((issue) => formatSettingsIssue(issue, syntax));
    if (!result.success || errors.length > 0)
        throw new GspotError('settings', formatSettingsErrors(errors, syntax, file));
    return {
        file,
        text,
        configurations: result.data.configurations,
        removed: Object.keys(result.data.removed_configurations),
        ...splitTemplate(written),
    };
}
