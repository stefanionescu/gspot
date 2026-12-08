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
