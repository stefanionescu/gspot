import type { Node, Tree, Parser } from 'web-tree-sitter';
import type { RunCache, TextRange } from '#cli/types/system.ts';
import type { GRAMMAR_NAMES } from '#cli/config/parsers/code.ts';

export type TrapScript = {
    trap: Node;
    body: Node;
    syntaxRoot: Node;
    sourceRows: Array<{ offset: number; line: number }>;
};

type CommandCall = {
    name: string;
    count: number;
    line: number;
    forwards: boolean;
};

type ScriptFunction = {
    name: string;
    start: number;
    end: number;
    highestRead: number;
    branches: number;
    nesting: number;
    assignments: number;
};

export type TemporaryPath = { name: string; line: number; cleanupLines: number[]; removalLines: number[] };

export type ScriptTemporaryPaths = {
    paths: TemporaryPath[];
    variables: Map<string, TemporaryPath>;
    assigned: Set<string>;
};

export type TrapCleanup = {
    sourceRows: TrapScript['sourceRows'];
    owner: number | undefined;
    temporaryPaths: ScriptTemporaryPaths;
    removals: Removal[];
};

export type BashForm =
    | 'function-keyword'
    | 'typeset'
    | 'combined-redirect'
    | 'combined-pipe'
    | 'brace-for'
    | 'seq-loop'
    | 'script-ifs'
    | 'curl-pipe-shell';

export type Removal = { line: number; paths: TemporaryPath[] };

export type ScriptSyntax = {
    commands: Array<{ name: string; arguments: Array<string | undefined>; line: number }>;
    forms: Array<{ form: BashForm; line: number }>;
    swallowedLines: number[];
    statements: Array<{ kind: string; text: string; line: number }>;
    code: string[];
    functions: ScriptFunction[];
    calls: CommandCall[];
    temporaryPaths: TemporaryPath[];
};

export type GrammarName = (typeof GRAMMAR_NAMES)[number];

export type ParseCache = { cache: RunCache; resources?: Disposable[] };

export type GrammarSourceFiles<Grammar extends GrammarName = GrammarName> = ParseCache & {
    files: Array<{ path: string; grammar: Grammar }>;
};

export type SourceTree<Grammar extends GrammarName = GrammarName> = {
    path: string;
    grammar: Grammar;
    text: string;
    rootNode: Node;
};

export type ParserGrammars = {
    runtime: Promise<void> | undefined;
    parsers: Map<string, Promise<Parser>>;
    parses: number;
};

export type SourceComment = TextRange & { line: number; text: string; standalone: boolean };

export type CommentParser = (
    text: string,
    path: string,
    cache: ParseCache,
) => SourceComment[] | Promise<SourceComment[]>;

export type ComponentBlock = { grammar: GrammarName; source: string };

export type EnvironmentReference = { key: string | undefined; line: number; column: number; hasDefault?: true };

export type EnvironmentKind = 'os' | 'environ' | 'getenv' | undefined;

export type EnvironmentImports = Map<string, EnvironmentKind>;

export type EnvironmentNames = Map<number, Map<string, Array<{ position: number; kind: EnvironmentKind }>>>;

export type ParsedLanguage = 'python' | 'swift' | 'bash';

export type ReaderNames = { environmentFunctions: string[]; readerVariables: Set<string> };

export type PythonModule = {
    path: string;
    tree: Tree & Disposable;
    statements: Node[];
};

export type PythonFunction = { path: string; name: string; node: Node; body: Node[] };

export type PythonFiles = { modules: PythonModule[]; functions: PythonFunction[] };

export type LocatedImport = { module: string; path: string; node: Node };

export type PythonSearch = { files: ReadonlySet<string>; roots: string[]; externals: ReadonlySet<string> };

export type SourceFiles = Required<ParseCache> & {
    files: Array<{ path: string; kind: string; tags: readonly string[] }>;
};

export type SwiftModule = { name: string; files: string[] };

export type SwiftMemberCall = { member: string; strings: ReadonlyMap<string, string | undefined> };
