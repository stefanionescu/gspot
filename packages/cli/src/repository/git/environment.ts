import { realpathSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { isInside } from '#cli/system/paths.ts';
import { GIT_PROGRAM } from '#cli/config/system.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { spawnProcess } from '#cli/system/processes/run.ts';
import type { GitLookup, GitEnvironment } from '#cli/types/repository.ts';
import { foldVariableName, buildSpawnEnvironment, readEnvironmentVariable } from '#cli/system/environment.ts';

import {
    COPIES_FOLDER,
    TRAILING_NEWLINE,
    GIT_PATH_VARIABLES,
    GIT_FOLDER_VARIABLE,
    GIT_VARIABLE_PREFIX,
    GIT_CREATION_COMMANDS,
    GIT_WORK_TREE_VARIABLE,
    GIT_TOP_LEVEL_ARGUMENTS,
    GIT_COMMAND_CONFIGURATION,
    GIT_LOCAL_VARIABLES_ARGUMENTS,
    GIT_NONLOCAL_ENVIRONMENT_NAME,
} from '#cli/config/repository/git.ts';

const localVariableReads = new Map<string, Promise<SpawnResult>>();

const inheritedRepositories = new Map<string, Promise<GitLookup>>();

async function readInheritedGitEnvironment(origin: string): Promise<GitLookup> {
    const env = Object.fromEntries(
        GIT_PATH_VARIABLES.flatMap((name) => {
            const value = readEnvironmentVariable(name);
            return value === undefined ? [] : [[name, resolve(origin, value)]];
        }),
    );
    const worktree = await spawnProcess([GIT_PROGRAM, ...GIT_TOP_LEVEL_ARGUMENTS], { cwd: origin, env });
    if (worktree.code !== 0) return { failure: worktree };
    const root = worktree.stdout.replace(TRAILING_NEWLINE, '');
    if (
        readEnvironmentVariable(GIT_FOLDER_VARIABLE) !== undefined &&
        readEnvironmentVariable(GIT_WORK_TREE_VARIABLE) === undefined
    )
        env[GIT_WORK_TREE_VARIABLE] = root;
    return { root: realpathSync(root), environment: env };
}

async function readWorkTreeVariables(
    cwd: string,
    origin: string,
    isolated: Record<string, undefined>,
): Promise<GitEnvironment> {
    const repositoryRead = inheritedRepositories.get(origin) ?? readInheritedGitEnvironment(origin);
    inheritedRepositories.set(origin, repositoryRead);
    const repository = await repositoryRead;
    if ('failure' in repository) return repository;
    const local = relative(repository.root, realpathSync(cwd));
    const isWorkTree = isInside(local) && !isInside(relative(COPIES_FOLDER, local));
    return { variables: isWorkTree ? repository.environment : isolated };
}

/**
Build the environment of one command that gspot starts, Git or a tool. Git lists the repository-local variables and the
work tree once for each working folder of the process. A command in that work tree inherits the variables with absolute
paths. `git init`, `git clone`, and a command in a check copy under .gspot-copies or outside the work tree run without
them. The caller overrides apply last.
*/
export async function buildGitEnvironment(
    cwd: string,
    command: readonly string[],
    explicit: Record<string, string | undefined>,
): Promise<GitEnvironment> {
    if (
        !Object.keys(buildSpawnEnvironment()).some((key) => {
            const name = foldVariableName(key);
            return name.startsWith(GIT_VARIABLE_PREFIX) && !GIT_NONLOCAL_ENVIRONMENT_NAME.test(name);
        })
    )
        return { variables: explicit };
    const origin = process.cwd();
    const localVariablesRead =
        localVariableReads.get(origin) ??
        spawnProcess([GIT_PROGRAM, ...GIT_LOCAL_VARIABLES_ARGUMENTS], { cwd: origin, env: {} });
    localVariableReads.set(origin, localVariablesRead);
    const listed = await localVariablesRead;
    if (listed.code !== 0) return { failure: listed };
    const localVariables = listed.stdout
        .replace(TRAILING_NEWLINE, '')
        .split('\n')
        .filter((name) => !GIT_COMMAND_CONFIGURATION.has(name));
    if (localVariables.every((name) => readEnvironmentVariable(name) === undefined)) return { variables: explicit };
    const isolated = Object.fromEntries(localVariables.map((name) => [name, undefined]));
    if (GIT_CREATION_COMMANDS.some((words) => words.every((word, index) => command[index] === word)))
        return { variables: { ...isolated, ...explicit } };
    const environment = await readWorkTreeVariables(cwd, origin, isolated);
    return 'failure' in environment ? environment : { variables: { ...environment.variables, ...explicit } };
}
