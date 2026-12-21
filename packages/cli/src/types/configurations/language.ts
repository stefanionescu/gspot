import type { z } from 'zod';
import type { CST } from 'yaml';
import type { Node } from 'web-tree-sitter';
import type { CheckFinding } from '#cli/types/engine.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import type { Files, TextRange } from '#cli/types/system.ts';
import type { FENCE_GRAMMARS } from '#cli/config/parsers/code.ts';
import type { ScriptSyntax, ParsedTsconfig } from '#cli/types/parsers.ts';
import type { DOCSTRING_STYLES } from '#cli/config/configurations/python.ts';
import type { xccovSchema, deptrySchema } from '#cli/schemas/configurations.ts';

export type LayoutFinding = Pick<CheckFinding, 'line' | 'rule' | 'message'>;

export type ScriptFile = ScriptSyntax & {
    path: string;
    lines: string[];
    executable: boolean;
};

export type MarkupAttribute = { name: string; value: string; element: string; node: Node };

export type FormatFenceParser = 'json' | 'jsonc' | 'toml' | 'yaml';

export type GrammarFenceParser = (typeof FENCE_GRAMMARS)[number];

export type FenceParser = FormatFenceParser | GrammarFenceParser;

export type FenceSyntaxError = { line: number; message: string };

export type DeptryProject = z.infer<typeof deptrySchema>;

export type PydoclintOptions = { command: string[]; style: PythonDocstringStyle | undefined };

export type PythonDocstringStyle = (typeof DOCSTRING_STYLES)[number];

type SwiftBuildPaths = {
    folder: string;
    log: string;
    store: string;
    commandArguments: string[];
    testArguments: string[];
};

export type SwiftBuildPlan = SwiftBuildPaths & ({ kind: 'package'; scratch: string } | { kind: 'xcode' });

export type SwiftBuildOutput = { code: number; output: string; source: string; files: Files };

export type SwiftBuildSetup = { files: Files; source: string };

export type CoverageOutput = z.infer<typeof xccovSchema>;

export type CoverageRun = CoverageOutput & { failures: CheckFinding[] };

export type BashCommandForm = {
    rule: string;
    message: string;
    present?: readonly RegExp[];
    absent?: RegExp;
    allLevel?: true;
};

export type StylelintComponent = {
    files: readonly string[];
    customSyntax: string;
    ignorePseudoClasses: readonly string[];
    functions?: readonly string[];
};

export type MarkdownlintFormatterInput = { results: unknown; logMessage: (message: string) => void };

export type TsconfigProject = { path: string; parsed: ParsedTsconfig };

export type YamlFinding = Pick<CheckFinding, 'rule' | 'message'> & { offset: number };

export type YamlAnchorToken = Pick<CST.SourceToken, 'offset' | 'source'>;

export type PostgresRange = TextRange & { kind: 'parameter' | 'operator' | 'savepoint'; position?: number };
export type SqlCopy = { text: string; replacements: Map<string, string> };

// The text that SQLFluff read, split into lines with the offset where each starts, and with its tokens masked by spaces.
export type SqlfluffSource = { lines: string[]; starts: number[]; masked: string; planning: Set<number> };

// A ROWS FROM clause: the offsets of its ROWS word and of its closing bracket, its alias, and the statement that holds
// it.
export type RowsFromClause = { start: number; close: number; alias: string; statement: TextRange };

// The function bodies of a file as the copy places them: the offset where each file line starts, the source text that
// the placed queries leave blank, such as an INTO target, the select lists that fill variables, outside brackets, and
// the expressions that the copy writes behind a SELECT of its own.
export type CopiedBodies = {
    starts: number[];
    gaps: TextRange[];
    selects: TextRange[];
    expressions: TextRange[];
    planning: Set<number>;
};

export type BodyCopy = { file: TrackedFile; copy: string; bodies: CopiedBodies };

export type SqlfluffFindingPlace = {
    rule: string;
    lineText: string;
    column: number;
    offset: number;
    source: SqlfluffSource;
};
