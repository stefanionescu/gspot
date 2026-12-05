import type { REEXPORT_MODES } from '../config/structure.ts';
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

export type ImportBoundariesOptions = [
    { folders: readonly string[]; aliases: Record<string, string>; externals: readonly string[] },
];

export type RelativeImport = { target: string; query: string };

export type RenamedValue = { node: TSESTree.Node; name: string; source: string };

export type RestrictedSyntaxOptions = ReadonlyArray<{
    selector: string;
    message: string;
    files?: readonly string[];
    ignores?: readonly string[];
}>;

export type TrivialFilesOptions = [
    { reexports: (typeof REEXPORT_MODES)[number]; indexExports: number; forwardingFiles: readonly string[] },
];

export type TrivialFilesContext = Readonly<
    TSESLint.RuleContext<'trivial' | 'reexport' | 'barrel', TrivialFilesOptions>
>;

export type ImportBlock = { first: TSESTree.Statement; last: TSESTree.Statement };

export type CommentGroup = { first: TSESTree.Comment; last: TSESTree.Comment; comments: TSESTree.Comment[] };
