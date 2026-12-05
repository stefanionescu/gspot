import type { z } from 'zod';
import type { RunCache } from '#cli/types/system.ts';
import type { Scope, Settings } from '#cli/types/settings.ts';
import type { checkStateSchema } from '#cli/schemas/engine.ts';
import type { Tool, Check, Configuration } from '#cli/types/manifests.ts';
import type { Host, Session, ScopeCheck, SessionBase } from '#cli/types/tools.ts';
import type { SKIP_CAUSES, STAGE_FILTERS, COMPARED_CONTENTS } from '#cli/config/engine.ts';
import type { StartRunner, TrackedFile, UntrackedFiles, RepositoryListing } from '#cli/types/repository.ts';

type SkipCause = (typeof SKIP_CAUSES)[number];

export type Skip = { cause: SkipCause; note: string };

export type RunSelection = {
    content: (typeof COMPARED_CONTENTS)[number] | 'message';
    reference?: string | undefined;
    base?: string | undefined;
    paths?: string[] | undefined;
    commits?: string[] | undefined;
    range?: string[] | undefined;
    shallow?: boolean | undefined;
    messageFile?: string | undefined;
    messageArgument?: string | undefined;
    unstagedChanges?: number | undefined;
};

export type CheckState = z.infer<typeof checkStateSchema>;

export type PlanOptions = {
    stage: StageFilter | 'any';
    keepLevelOff?: boolean | undefined;
    only?: string[] | undefined;
    skip?: string[] | undefined;
    paths?: string[] | undefined;
    selection?: RunSelection | undefined;
};

export type PlannedScope = {
    session: SessionBase & Pick<Session, 'toolConfigurations'>;
    scope: Scope;
    options: PlanOptions;
    host: Host;
    narrowedPaths: Set<string> | undefined;
    children: string[];
    inventory: PlanInventory;
};

export type PlanInventory = {
    narrowedFiles: TrackedFile[] | undefined;
    scopeFiles: Map<string, TrackedFile[]>;
    // Keyed by the scope path and the child scopes, which differ between the configurations of one scope.
    ownFiles: Map<string, TrackedFile[]>;
};

/**
A check as the plan decides it, which the run reads. `command` is the manifest command after the coverage choice, and
`children` are the nested scopes whose files a check that runs per scope leaves out: each nested scope, apart from one
whose tests this check runs.
*/
export type PlannedCheck = ScopeCheck & {
    files: TrackedFile[];
    skip?: Skip | undefined;
    triggerPaths: string[];
    narrowedLinks?: string[] | undefined;
    command: string[] | undefined;
    secondaryTools: string[];
    children: string[];
};

export type ShippedPlannedCheck = PlannedCheck & { configuration: Configuration };

export type FixerPlannedCheck = PlannedCheck & { check: Omit<Check, 'fix'> & { fix: [string, ...string[]] } };

export type StageFilter = (typeof STAGE_FILTERS)[number];

export type SettingReader = { check: string; enabled: boolean; note?: string };

export type PrettierPlugin = {
    name: string;
    module: string;
    overrides: Array<{ files: string; options: Record<string, unknown> }>;
};

export type CheckDescription = {
    toolName: string | undefined;
    tools: string[];
    programs: string[];
    systems: string[] | undefined;
    needs: NonNullable<Check['needs']>;
    minVersions: Record<string, string>;
    turnOff: { paths: string | null; rule: string | undefined };
    suppression: Tool['suppression'];
    crashPattern: string | undefined;
};

export type SessionOptions = {
    toolsRoot?: string;
    cache?: RunCache | undefined;
    toolCache?: RunCache | undefined;
    listing?: RepositoryListing | undefined;
    untracked?: UntrackedFiles | undefined;
    settings?: Settings | undefined;
    unreadablePaths?: string[] | undefined;
    resources?: Disposable[];
    cancelSignal?: AbortSignal | undefined;
    startRunner?: StartRunner | undefined;
};
