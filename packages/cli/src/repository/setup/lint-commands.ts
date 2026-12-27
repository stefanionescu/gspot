import { posix } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { packageJsonSchema } from '#cli/schemas/parsers.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { YAML_EXTENSIONS } from '#cli/config/parsers/formats.ts';
import { LINE_BREAK, MISE_PROGRAM } from '#cli/config/system.ts';
import { readCommandFiles } from '#cli/repository/setup/read.ts';
import { preCommitConfigSchema } from '#cli/schemas/repository.ts';
import { hasToolSection } from '#cli/repository/setup/conflicts.ts';
import { parseSharedFile } from '#cli/parsers/formats/shared-files.ts';
import { listFileTaskNames } from '#cli/repository/setup/mise-tasks.ts';
import { listCommandWords } from '#cli/repository/setup/command-words.ts';
import { parseYamlFile, parseYamlDocuments } from '#cli/parsers/formats/yaml.ts';

import type {
    LintCommand,
    CommandSearch,
    LintCommandFile,
    LintCommandSearch,
    LintCommandPackage,
} from '#cli/types/repository.ts';
import {
    RUN_WORD,
    COMMAND_KEYS,
    RUNNER_NAMES,
    FORMAT_SCRIPT,
    MISE_TASKS_KEY,
    TASK_AFTER_RUN,
    LINT_STAGED_KEY,
    PRE_COMMIT_TOOL,
    PYGREP_LANGUAGE,
    HOOK_FOLDER_PATH,
    MISE_TASK_FOLDER,
    HOOK_ID_SEPARATOR,
    OVERLAPPING_TOOLS,
    LINT_COMMAND_FIXES,
    SLASH_COMMENT_LINE,
    SIMPLE_GIT_HOOKS_KEY,
    OTHER_FORMATTER_MESSAGE,
} from '#cli/config/repository/setup.ts';

function findCalledTool(command: string, search: CommandSearch, seen = new Set<string>()): string | undefined {
    const words = listCommandWords(command);
    const direct = words.find((word) => search.tools.has(word));
    if (direct !== undefined) return direct;
    const called = words.flatMap((word, index) => {
        if (!RUNNER_NAMES.includes(word)) return [];
        const next = words[index + 1];
        const task = (next === RUN_WORD ? words[index + TASK_AFTER_RUN] : next) ?? '';
        const body = (word === MISE_PROGRAM ? search.miseTasks : search.scripts).get(task);
        return body === undefined ? [] : [body];
    });
    return called
        .filter((body) => !seen.has(body))
        .map((body) => findCalledTool(body, search, seen.add(body)))
        .find((tool) => tool !== undefined);
}

function buildRow(
    commandFile: LintCommandFile,
    command: string,
    search: CommandSearch,
    words = command,
): LintCommand[] {
    const tool = findCalledTool(words, search);
    if (tool === undefined) return [];
    return [
        {
            file: commandFile.path,
            line: findLine(commandFile.text, command.trim()),
            source: commandFile.source,
            command: command.trim(),
            tool,
            fix: LINT_COMMAND_FIXES[commandFile.source],
        },
    ];
}

function listDocumentCommands(value: unknown, keys: ReadonlySet<string>): string[] {
    if (Array.isArray(value)) return value.flatMap((each) => listDocumentCommands(each, keys));
    if (!isTable(value)) return [];
    return Object.entries(value).flatMap(([key, child]) =>
        keys.has(key)
            ? [child].flat().filter((each): each is string => typeof each === 'string')
            : listDocumentCommands(child, keys),
    );
}

function parseCommandDocuments({ path: file, text }: LintCommandFile): unknown[] | undefined {
    const extension = posix.extname(file);
    return tryParseFile(() =>
        YAML_EXTENSIONS.includes(extension) ? parseYamlDocuments(file, text) : [parseSharedFile(file, text, extension)],
    );
}

function parseDocumentRows(commandFile: LintCommandFile, search: CommandSearch): LintCommand[] {
    const documents = parseCommandDocuments(commandFile);
    return listDocumentCommands(documents, COMMAND_KEYS).flatMap((command) =>
        command.split(LINE_BREAK).flatMap((line) => buildRow(commandFile, line, search)),
    );
}

function parsePreCommitRows(commandFile: LintCommandFile, search: CommandSearch): LintCommand[] {
    const config = tryParseFile(() => parseYamlFile(commandFile.path, commandFile.text, preCommitConfigSchema));
    const lines = commandFile.text.split(LINE_BREAK);
    let start = 0;
    return (config?.repos ?? [])
        .flatMap(({ hooks }) => hooks)
        .flatMap(({ id, entry, language }) => {
            const found = lines.findIndex((text, index) => index >= start && text.includes('id:') && text.includes(id));
            if (found !== -1) start = found + 1;
            if (language === PYGREP_LANGUAGE) return [];
            const words = `${id.split(HOOK_ID_SEPARATOR)[0] ?? id} ${entry ?? ''}`;
            const line = found === -1 ? 1 : start;
            return buildRow(commandFile, entry ?? id, search, words).map((row) => ({ ...row, line }));
        });
}

function parseLineRows(commandFile: LintCommandFile, search: CommandSearch): LintCommand[] {
    return commandFile.text
        .split(LINE_BREAK)
        .filter((line) => !SLASH_COMMENT_LINE.test(line))
        .flatMap((line) => buildRow(commandFile, line, search));
}

function listMiseRunCommands(commandFile: LintCommandFile): Array<[name: string, commands: string[]]> {
    const [document] = parseCommandDocuments(commandFile) ?? [];
    const tasks = findValueAt(document, [MISE_TASKS_KEY]);
    const entries: Array<[string, unknown]> = isTable(tasks) ? Object.entries(tasks) : [];
    return entries.map(([name, task]) => [
        name,
        [findValueAt(task, [RUN_WORD])].flat().filter((each): each is string => typeof each === 'string'),
    ]);
}

/**
List the mise tasks by each name that `mise run` takes, each with the commands it runs. A file task takes its names from
its path below the tasks folder, and a task in a mise config file from its table.
*/
function listMiseTasks(commandFiles: LintCommandFile[]): Map<string, string> {
    return new Map(
        commandFiles
            .filter(({ source }) => source === 'mise-task')
            .flatMap((commandFile): Array<[string, string]> => {
                if (!MISE_TASK_FOLDER.test(commandFile.path))
                    return listMiseRunCommands(commandFile).map(([name, commands]) => [name, commands.join('\n')]);
                return listFileTaskNames(commandFile.path.replace(MISE_TASK_FOLDER, '')).map((name) => [
                    name,
                    commandFile.text,
                ]);
            }),
    );
}

function parseMiseTaskRows(commandFile: LintCommandFile, search: CommandSearch): LintCommand[] {
    if (MISE_TASK_FOLDER.test(commandFile.path)) return parseLineRows(commandFile, search);
    return listMiseRunCommands(commandFile)
        .flatMap(([, commands]) => commands)
        .flatMap((command) => command.split(LINE_BREAK).flatMap((line) => buildRow(commandFile, line, search)));
}

function readRootPackage(root: string): { text: string; manifest: LintCommandPackage['manifest'] } | undefined {
    const bytes = readOptionalBytes(root, PACKAGE_JSON, PACKAGE_JSON);
    const text = bytes === undefined || !isUtf8(bytes) ? undefined : bytes.toString('utf8');
    if (text === undefined) return undefined;
    const manifest = tryParseFile(() => parseJsonFile(PACKAGE_JSON, text, packageJsonSchema));
    return manifest === undefined ? undefined : { text, manifest };
}

function readDependencyRows({ root, pins }: LintCommandSearch): LintCommand[] {
    const rootPackage = readRootPackage(root);
    const devDependencies = rootPackage?.manifest.devDependencies;
    if (rootPackage === undefined || devDependencies === undefined) return [];
    const { text } = rootPackage;
    return Object.entries(devDependencies).flatMap(([name, version]) => {
        const shipped = pins[name];
        if (shipped === undefined) return [];
        return [
            {
                file: PACKAGE_JSON,
                line: findLine(text, `"${name}"`, findLine(text, '"devDependencies"')),
                source: 'dependency' as const,
                command: `${name} ${version}, and gspot pins ${shipped}`,
                tool: name,
                fix: LINT_COMMAND_FIXES.dependency,
            },
        ];
    });
}

function readOverlappingToolRows({ root, files, tools }: LintCommandSearch): LintCommand[] {
    const settings = { source: 'settings', fix: LINT_COMMAND_FIXES.settings } as const;
    const tracked = new Set(files.map(({ path }) => path));
    return OVERLAPPING_TOOLS.filter(({ owner }) => tools.has(owner)).flatMap(({ name, files: own, sections }) => [
        ...own
            .filter((file) => tracked.has(file))
            .map((file) => ({ ...settings, file, line: 1, command: file, tool: name })),
        ...sections.flatMap(([file, table]) => {
            const bytes = tracked.has(file) ? readOptionalBytes(root, file, file) : undefined;
            const text = bytes === undefined || !isUtf8(bytes) ? undefined : bytes.toString('utf8');
            return text === undefined || !hasToolSection(text, file, { table })
                ? []
                : [{ ...settings, file, line: findLine(text, `[${table}`), command: `[${table}]`, tool: name }];
        }),
    ]);
}

function listPackageRows({ commandFile, manifest }: LintCommandPackage, search: CommandSearch): LintCommand[] {
    const hook = { ...commandFile, source: 'hook' } as const;
    const { scripts } = manifest;
    const hooks = manifest[SIMPLE_GIT_HOOKS_KEY];
    return [
        ...(scripts === undefined ? [] : Object.values(scripts)).flatMap((command) =>
            buildRow(commandFile, command, search),
        ),
        ...(hooks === undefined ? [] : Object.values(hooks)).flatMap((command) => buildRow(hook, command, search)),
    ];
}

export function findLine(text: string, needle: string, from = 1): number {
    const lines = text.split(LINE_BREAK);
    const index = lines.findIndex((line, lineIndex) => lineIndex >= from - 1 && line.includes(needle));
    return index === -1 ? from : index + 1;
}

/**
List the format scripts of the root package that call a tool gspot does not know. It stays out of listLintCommands,
because a row there fails a commit, and gspot cannot tell what such a tool formats.
*/
export function listOtherFormatScripts(input: Pick<LintCommandSearch, 'root' | 'files' | 'tools'>): LintCommand[] {
    const { root, tools } = input;
    const rootPackage = readRootPackage(root);
    const scripts = rootPackage?.manifest.scripts;
    if (rootPackage === undefined || scripts === undefined) return [];
    const { text } = rootPackage;
    const search = {
        tools,
        scripts: new Map(Object.entries(scripts)),
        miseTasks: listMiseTasks(readCommandFiles(input)),
    };
    return Object.entries(scripts)
        .filter(([name, command]) => FORMAT_SCRIPT.test(name) && findCalledTool(command, search) === undefined)
        .map(([name, command]) => ({
            file: PACKAGE_JSON,
            line: findLine(text, `"${name}"`),
            source: 'script' as const,
            command,
            tool: name,
            fix: OTHER_FORMATTER_MESSAGE,
        }));
}

/**
List the CI files that do not parse. listLintCommands gives them no row, because a row there fails the commit of a
user, so the init plan names them instead.
*/
export function listUnparsedCiFiles(input: Pick<LintCommandSearch, 'root' | 'files'>): string[] {
    return readCommandFiles(input)
        .filter(
            (commandFile) =>
                commandFile.source === 'ci' &&
                // A hook folder holds shell files, and a CI file without an extension, such as a Jenkinsfile, holds
                // steps that gspot reads line by line.
                !(HOOK_FOLDER_PATH.test(commandFile.path) || posix.extname(commandFile.path) === '') &&
                parseCommandDocuments(commandFile) === undefined,
        )
        .map(({ path }) => path);
}

/**
Find duplicate lint commands in package scripts, hooks, lint-staged entries, CI steps and mise tasks.
Include settings and root development dependencies for tools that gspot already manages.
*/
export function listLintCommands(input: LintCommandSearch): LintCommand[] {
    const commandFiles = readCommandFiles(input);
    const packages = commandFiles
        .filter(({ source }) => source === 'script')
        .flatMap((commandFile) => {
            const manifest = tryParseFile(() => parseJsonFile(commandFile.path, commandFile.text, packageJsonSchema));
            return manifest === undefined ? [] : [{ commandFile, manifest }];
        });
    const scripts = new Map(
        packages.flatMap(({ manifest }) => (manifest.scripts === undefined ? [] : Object.entries(manifest.scripts))),
    );
    const search = { ...input, scripts, miseTasks: listMiseTasks(commandFiles) };
    const staged = [
        ...packages.flatMap(({ commandFile, manifest }) => {
            const keyLine = findLine(commandFile.text, `"${LINT_STAGED_KEY}"`);
            return (manifest[LINT_STAGED_KEY] ?? []).flatMap((command) =>
                buildRow({ ...commandFile, source: 'lint-staged' }, command, search).map((row) => ({
                    ...row,
                    line: findLine(commandFile.text, row.command, keyLine),
                })),
            );
        }),
        ...commandFiles
            .filter(({ source }) => source === 'lint-staged')
            .flatMap((commandFile) => parseLineRows(commandFile, search)),
    ];
    const preCommit = commandFiles
        .filter(({ source }) => source === 'pre-commit')
        .flatMap((commandFile) => parsePreCommitRows(commandFile, search));
    const wide = {
        ...search,
        tools: new Set([
            ...input.tools,
            ...(staged.length > 0 ? [LINT_STAGED_KEY] : []),
            ...(preCommit.length > 0 ? [PRE_COMMIT_TOOL] : []),
        ]),
    };
    return [
        ...packages.flatMap((each) => listPackageRows(each, wide)),
        ...staged,
        ...preCommit,
        ...commandFiles
            .filter(({ source }) => source === 'hook' || source === 'ci')
            .flatMap((commandFile) =>
                // A hook folder holds shell files, and a CI file without an extension, such as a Jenkinsfile, holds
                // steps that gspot reads line by line.
                HOOK_FOLDER_PATH.test(commandFile.path) || posix.extname(commandFile.path) === ''
                    ? parseLineRows(commandFile, wide)
                    : parseDocumentRows(commandFile, wide),
            ),
        ...commandFiles
            .filter(({ source }) => source === 'mise-task')
            .flatMap((commandFile) => parseMiseTaskRows(commandFile, wide)),
        ...readDependencyRows(input),
        ...readOverlappingToolRows(input),
    ];
}
