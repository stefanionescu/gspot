import type { Node } from 'web-tree-sitter';
import type { ImportRule } from '#cli/types/settings.ts';
import type { ParsedLanguage } from '#cli/types/parsers/code.ts';

export type FolderChild = { name: string; kind: 'file' | 'folder' };

export type ParsedSource = { path: string; language: ParsedLanguage; rootNode: Node; captures: Map<string, Node[]> };

export type ImportOwners = { node: Node; module: string; owners: Array<number | undefined> };

export type ImportRuleLookup = {
    rules: ImportRule[];
    findOwner: (path: string) => number | undefined;
    allowed: string[][];
};

export type TopLevelFunction = { name: string; isPrivate: boolean };

// `owners` maps each type that other files can name to the rules that declare it. `hidden` maps each rule to the names
// that its files declare for a narrower reach: inside a type, as a generic parameter, or as a private top-level type.
export type SwiftDeclarations = { owners: Map<string, Set<string>>; hidden: Map<string, Set<string>> };
