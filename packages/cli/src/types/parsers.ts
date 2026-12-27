import type { z } from 'zod';
import type ts from 'typescript';
import type { Document } from 'yaml';
import type { Node as SqlNode } from '@pgsql/types';
import type { Node, Tree, Parser } from 'web-tree-sitter';
import type { parseDocument } from '@decimalturn/toml-patch';
import type { fromMarkdown } from 'mdast-util-from-markdown';
import type { RunCache, TextRange } from '#cli/types/system.ts';
import type { GRAMMAR_NAMES } from '#cli/config/parsers/code.ts';
import type { JAVASCRIPT_LOCKFILES } from '#cli/config/parsers/projects.ts';

import type {
    composeSchema,
    pbxprojSchema,
    pipfileSchema,
    tsconfigSchema,
    pyprojectSchema,
    uvLockfileSchema,
    packageJsonSchema,
    dependencySectionsSchema,
} from '#cli/schemas/parsers.ts';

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

export type RelationScope = { outer: ReadonlySet<string>; visible: ReadonlySet<string> };

export type SqlReference = 'row' | 'parameter' | 'qualifier' | 'collation' | 'normalization';

export type PostgresToken = TextRange & { text: string; location: number };

export type SqlToken = {
    start: number;
    end: number;
    kind: 'block-comment' | 'line-comment' | 'dollar' | 'command' | 'variable' | 'other';
};

export type BlankedSql = { text: string; variables: TextRange[] };

export type SqlNodeFields = { [Variant in SqlNode as keyof Variant]: Variant[keyof Variant] };

export type SqlStatement<Kind extends keyof SqlNodeFields = keyof SqlNodeFields> = {
    [Name in Kind]: { kind: Name; fields: SqlNodeFields[Name]; start: number; end: number };
}[Kind];

export type SqlFile = {
    source: string;
    variables: TextRange[];
    statements: SqlStatement[];
    error: { text: string; line: number; column: number } | undefined;
};

// The line of a variable or statement counts from the line where the function body opens, as PL/pgSQL counts it.
export type PlpgsqlVariable = {
    name: string;
    line: number;
    constant: boolean;
    initial: string | undefined;
    cursor: string | undefined;
};

// The text of one expression of a statement, how the parser reads it (a query, an expression, or an assignment), and the
// line where its part of the statement starts.
type PlpgsqlSource = { assignment?: string; text: string; mode: number; line: number };

export type PlpgsqlCatch = { conditions: string[]; line: number; statements: PlpgsqlStatement[] };

export type StatementNode = { kind: string; fields: object };

export type PlpgsqlStatement = {
    kind: string;
    line: number;
    expressions: string[];
    sources: PlpgsqlSource[];
    targets: string[];
    query: string | undefined;
    dynamic: string | undefined;
    raiseLevel: number | undefined;
    stacked: boolean;
    children: PlpgsqlStatement[];
    blocks: PlpgsqlStatement[][];
    catches: PlpgsqlCatch[];
};

// The names are every parameter and variable of the function. The records are the variables of the generic RECORD
// type, whose fields take the names of the query that fills them.
export type PlpgsqlFunction = {
    variables: PlpgsqlVariable[];
    body: PlpgsqlStatement[];
    names: string[];
    records: string[];
};

// A statement that holds code in a body: a function, a procedure, or a DO block.
export type CodeBlock = SqlStatement<'CreateFunctionStmt'> | SqlStatement<'DoStmt'>;

export type StandardBody = BodyStatement & { opener: number; statements: number };

export type BodyStatement = { start: number; text: string };

// A source of a body with the facts of its statement that decide how it is placed: the text that the body holds for
// it, how far into that text it starts, and whether its select list fills variables by position. The parser hands the
// query of a PERFORM back as SELECT, so the body holds PERFORM for it, and the query starts one character in.
export type BodySource = PlpgsqlSource & { names: ReadonlySet<string>; search: string; shift: number; fills: boolean };

// The file text, the body in it, and the body with the inside of each string and comment masked.
export type BodyText = { text: string; body: BodyStatement; masked: string };

// A query or an expression of a function body, written as SQL at its file offset. Its source is the range of the body
// that a SQL linter reads through it. It fills when its select list fills PL/pgSQL variables or the function result by
// position. The blanked ranges hold the source text that it leaves out, such as an INTO target.
export type PlacedQuery = BodyStatement & {
    names: ReadonlySet<string>;
    source: TextRange;
    fills: boolean;
    blanked: TextRange[];
};

export type MatchedToken = Omit<SqlToken, 'start'>;

export type KeyPath = ReadonlyArray<string | number>;

export type EditableFile = {
    getValue(keyPath: KeyPath): unknown;
    set(keyPath: KeyPath, value: unknown): void;
    getText(): string;
};

export type SwiftModule = { name: string; files: string[] };

export type SwiftMemberCall = { member: string; strings: ReadonlyMap<string, string | undefined> };

export type EditorconfigSection = { files: string; fields: Record<string, string> };

export type CodeFence = { language: string; attributes: string; body: string; startLine: number; endLine: number };

export type PositionedYaml = {
    documents: Document.Parsed[];
    findPosition: (offset: number | undefined) => { line: number; col: number };
};

export type ComposeDeclaration = {
    name: string;
    path: string;
    service: NonNullable<z.infer<typeof composeSchema>['services']>[string];
};

export type DockerInstruction = { name: string; text: string; line: number };

export type DockerignorePattern = { negated: boolean; glob: string };

export type HeaderBlock = { path: string; headers: Array<{ name: string; value: string }> };

export type ParsedHeadersFile = { blocks: HeaderBlock[]; errors: NumberedLine[] };

export type SitemapLocation = { value: string; url: URL | undefined; offset: number };

export type TranslationMessage = { text: string; line: number };

export type DirectiveScan = { token: string | undefined; end: number };

type TomlComment = { raw: string; start: number };

export type TomlDocument = ReturnType<typeof parseDocument>;

export type TomlBlock = TomlDocument['cst'][number];

export type TomlLocation = TomlBlock['loc'];

export type TomlKeyValue = Extract<TomlBlock, { type: 'KeyValue' }>;

export type TomlValue = TomlKeyValue['value'];

export type TomlCommentNode = Extract<TomlBlock, { type: 'Comment' }>;

export type TomlKind = 'inline-array' | 'table-array';

export type SourceRange = { range?: readonly [number, number] };

export type TomlTableOptions = { keyPath: KeyPath; create: boolean };

export type TomlPathNode = { keyPath: KeyPath } & (
    | { kind: 'key'; node: TomlKeyValue }
    | { kind: 'item'; node: TomlValue }
    | { kind: 'header'; node: Exclude<TomlBlock, TomlKeyValue | TomlCommentNode>['key'] }
);

export type TomlSyntax = {
    document: TomlDocument;
    value: Record<string, unknown>;
    pathNodes: TomlPathNode[];
    comments: TomlCommentNode[];
};

export type TomlComments = Map<string, TomlComment[]>;

export type TomlTablePositions = {
    value: Record<string, unknown>;
    counts: Map<string, number>;
    active: Map<string, number>;
};

export type TomlTextChunk = { start: number; end: number; text: string };

export type TomlAnchoredComment = { comment: TomlCommentNode; anchor: TomlPathNode | undefined; identity: string };

export type TomlCommentMove = { source: TomlAnchoredComment; found: TomlAnchoredComment | undefined };

export type PackageJson = z.infer<typeof packageJsonSchema>;

export type Dependencies = Record<string, string>;

export type DependencySections<Value> = {
    [Section in keyof typeof dependencySectionsSchema.shape]?: Record<string, Value> | undefined;
};

export type DependencyFile = {
    path: string;
    kind: 'package.json' | 'pyproject.toml' | 'Package.swift' | 'Pipfile' | 'requirements.txt';
    dependencies: Dependencies;
    installed: Dependencies;
    runtimes?: Record<string, string>;
    scripts?: string[];
    moduleType?: string;
};

export type DependencyFileParser = (
    path: string,
    text: string,
    cache: RunCache,
) => DependencyFile | Promise<DependencyFile>;

export type PythonDependency = NonNullable<z.infer<typeof pipfileSchema>['packages']>[string];

export type Pyproject = z.infer<typeof pyprojectSchema>;

export type LockfileName = (typeof JAVASCRIPT_LOCKFILES)[number];
export type FoundLockfile<Name extends string> = { lockfile: Name; path: string; base: string; text: string };

export type LockedTarball = { name: string; version: string; address: string; integrity: string };

export type UvLockfile = z.infer<typeof uvLockfileSchema>;

export type ParsedTsconfig = Omit<ts.ParsedCommandLine, 'raw'> & {
    raw: z.infer<typeof tsconfigSchema>;
    tsconfigFiles: string[];
    extendedTsconfigFiles: string[];
};

export type TypeScriptProject = {
    path: string;
    config: ParsedTsconfig;
    projects: Map<string, ParsedTsconfig>;
};

export type PbxElement = z.infer<typeof pbxprojSchema>['objects'][string];

export type ParsedPbxproj = { objects: Record<string, PbxElement>; root: PbxElement };

export type XcodeProject = {
    objects: Record<string, PbxElement>;
    root: PbxElement & { mainGroup: string };
    folder: string;
    parents: Map<string, string>;
    visiting: Set<string>;
};

export type TargetFolder = { path: string; excluded: Set<string> };

export type ProjectSources = {
    sources: Set<string>;
    folders: TargetFolder[];
    targets: Array<{ name: string; sources: string[]; folders: TargetFolder[] }>;
};

export type ProjectBuildTarget = {
    name: string;
    isStrict: boolean;
    scripts: Array<{ name: string; script: string; hasFiles: boolean }>;
};

export type ProjectBuildSettings = { sdkRoot: string | undefined; swiftVersion: string | undefined };

export type ProjectTokens = { tokens: string[]; index: number };

export type Parsed<Value, Failure> = { value: Value } | { error: Failure };

export type NumberedLine = { text: string; number: number };

export type MarkdownNode = ReturnType<typeof fromMarkdown>['children'][number];

export type ProseLine = NumberedLine & { command: boolean };
