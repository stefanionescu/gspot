import type { z } from 'zod';
import type { Document } from 'yaml';
import type { parseDocument } from '@decimalturn/toml-patch';
import type { composeSchema } from '#cli/schemas/parsers.ts';
import type { fromMarkdown } from 'mdast-util-from-markdown';

export type KeyPath = ReadonlyArray<string | number>;

export type EditableFile = {
    getValue(keyPath: KeyPath): unknown;
    set(keyPath: KeyPath, value: unknown): void;
    getText(): string;
};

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

export type Parsed<Value, Failure> = { value: Value } | { error: Failure };

export type NumberedLine = { text: string; number: number };

export type MarkdownNode = ReturnType<typeof fromMarkdown>['children'][number];

export type ProseLine = NumberedLine & { command: boolean };
