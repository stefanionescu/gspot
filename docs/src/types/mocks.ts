import type { LogoName } from '#docs/types/frame.ts';

/**
The state of a commit or a check that a mock shows with a pill.
*/
export type PillState = 'blocked' | 'fixed' | 'passed';

/**
A word of a mock line, or a chip that holds a name, such as a branch.
*/
export type MockSpan = string | { chip: string };

/**
A label and the chip it names in a timeline row: `in` and a file path, `rule` and a rule, or `commit` and a hash.
*/
type TimelineDetail = { label: string; chip: string };

export type TimelineRow = {
    state: PillState;
    time: string;
    message: string;
    /**
    The message is a command line, shown in the mono font.
    */
    command?: boolean;
    /**
    Each line under the message, such as `in` and a file chip, then `rule` and a rule chip.
    */
    details: ReadonlyArray<readonly TimelineDetail[]>;
    /**
    The message of the finding. Backticks mark code.
    */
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
A step of a coding agent, such as reading a file or running a command. An edit counts the lines it adds and removes. A
command keeps to one line.
*/
export type AgentStep = {
    verb: string;
    target: string;
    command?: boolean;
    change?: { added: number; removed: number };
};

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

type SetupFramework = { key: string; name: string; settings: SetupSettings };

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
The lines that a file view shows, and the number of each line in its file. A line without a number stands for lines
that the view leaves out.
*/
export type FileExcerpt = { code: string; numbers: ReadonlyArray<number | undefined> };

/**
A line of a file view and its number in the file. A row without a number is a gap, where the view leaves out lines.
*/
export type FileRow = { text: string; number?: number };

/**
A finding that a mock shows: the check, the rule, and the message.
*/
export type MockFinding = { check: string; rule: string; message: string };

/**
A row of a list: a name in the mono font, such as a check or a tool, with a short detail beside it, such as a version,
or a sentence under it. Backticks in the sentence mark code.
*/
export type ListRow = { name?: string | undefined; detail?: string | undefined; text?: string | undefined };

/**
A group of rows in a list window, under a label when the window holds more than one group. `more` counts the rows that
the group leaves out, with `{count}` for their number.
*/
export type ListGroup = { label?: string | undefined; rows: readonly ListRow[]; more: string };
