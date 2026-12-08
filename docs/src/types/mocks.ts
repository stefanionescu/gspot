import type { LogoName } from '#docs/types/frame.ts';

/**
The state of a commit or a check that a mock shows with a pill.
*/
export type PillState = 'blocked' | 'fixed' | 'passed';

/**
A word of a timeline row, or a chip that holds a file path, a rule, or a commit hash.
*/
export type TimelineSpan = string | { chip: string };

export type TimelineRow = {
    state: PillState;
    time: string;
    message: string;
    /**
    The message is a command line, shown in the mono font.
    */
    command?: boolean;
    /**
    Each line under the message, such as `in`, a file chip, `rule`, and a rule chip.
    */
    details: ReadonlyArray<readonly TimelineSpan[]>;
    note?: string;
};

/**
A language that a file view highlights.
*/
export type FileLanguage = 'markdown' | 'shellscript' | 'toml' | 'typescript' | 'yaml';

/**
A file that `gspot check --fix` fixed, and the tool that fixed it.
*/
export type FixLine = { file: string; tool: string };

/**
A step of a coding agent, such as reading a file or running a command. An edit counts the lines it adds and removes.
*/
export type AgentStep = { verb: string; target: string; change?: { added: number; removed: number } };

/**
A value of `gspot.toml` that a mock writes.
*/
export type TomlValue = string | number | boolean | readonly string[];

/**
The `gspot.toml` that `gspot init` writes for one stack: its configurations, then its tables of settings.
*/
export type SetupSettings = {
    configurations: readonly string[];
    tables?: Readonly<Record<string, Readonly<Record<string, TomlValue>>>>;
};

export type SetupFramework = { key: string; name: string; settings: SetupSettings };

export type SetupLanguage = { key: string; name: string; logo: LogoName; frameworks: readonly SetupFramework[] };

/**
A check of a run and what it read. A row without a state shows a check that did not run.
*/
export type CheckRunRow = { check: string; detail: string; state?: PillState };

/**
A file of a commit. A file without a state waits for another commit.
*/
export type StagedFile = { status: string; path: string; state?: PillState };

/**
A line of code that a mock shows with its line number.
*/
export type CodeLine = { number: number; text: string };

/**
A finding that a mock shows: the check, the rule, and the message.
*/
export type MockFinding = { check: string; rule: string; message: string };
