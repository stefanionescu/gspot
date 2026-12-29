import { posix } from 'node:path';
import type { Node } from 'web-tree-sitter';
import { remember } from '#cli/system/cache.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { parseSource, detectGrammar } from '#cli/parsers/code/grammars.ts';

import type {
    ParseCache,
    PythonFiles,
    SourceFiles,
    PythonModule,
    PythonSearch,
    LocatedImport,
    PythonFunction,
} from '#cli/types/parsers/code.ts';
import {
    RELATIVE_IMPORT,
    DOCSTRING_PREFIXES,
    PYTHON_FROM_STATEMENT,
    PYTHON_FUNCTION_NODES,
    PYTHON_MODULE_SUFFIXES,
    PYTHON_IMPORT_STATEMENT,
} from '#cli/config/parsers/code.ts';

function listFunctions(module: PythonModule): PythonFunction[] {
    return module.tree.rootNode
        .descendantsOfType([...PYTHON_FUNCTION_NODES])
        .filter((node) => node.isNamed)
        .map((node) => {
            const statements = node.childForFieldName('body')?.namedChildren ?? [];
            return {
                path: module.path,
                name: node.childForFieldName('name')?.text ?? 'lambda',
                node,
                body: statements.filter((child) => child.type !== 'comment' && !isDocstring(child, statements)),
            };
        });
}

function findModuleFile(folder: string, dotted: string, files: ReadonlySet<string>): string | undefined {
    const base = posix.join(folder, ...dotted.split('.').filter((segment) => segment !== ''));
    return PYTHON_MODULE_SUFFIXES.map((suffix) => `${base}${suffix}`).find((path) => files.has(path));
}

function findAbsoluteModule(dotted: string, search: PythonSearch): string | undefined {
    for (const root of search.roots) {
        const found = findModuleFile(root, dotted, search.files);
        if (found !== undefined) return found;
    }
    return undefined;
}

function listImportedNames(node: Node): Array<string | undefined> {
    const names = node
        .childrenForFieldName('name')
        .map((nameNode) =>
            nameNode.type === 'aliased_import' ? (nameNode.childForFieldName('name')?.text ?? '') : nameNode.text,
        );
    return names.length === 0 ? [undefined] : names;
}

function listAbsoluteImports(node: Node, module: string, search: PythonSearch): LocatedImport[] {
    return listImportedNames(node).flatMap((name) => {
        if (name !== undefined) {
            const inner = [module, name].join('.');
            const innerPath = findAbsoluteModule(inner, search);
            if (innerPath !== undefined) return [{ node, module: inner, path: innerPath }];
        }
        const path = findAbsoluteModule(module, search);
        return path === undefined ? [] : [{ node, module, path }];
    });
}

function listRelativeImports(node: Node, prefix: Node, file: string, search: PythonSearch): LocatedImport[] {
    const dots = prefix.namedChildren.find((child) => child.type === 'import_prefix')?.text.length ?? 1;
    const dotted = prefix.namedChildren.find((child) => child.type === 'dotted_name')?.text ?? '';
    const folder = posix.join(posix.dirname(file), ...Array.from({ length: dots - 1 }, () => '..'));
    const packagePath = findModuleFile(folder, dotted, search.files);
    const packageImports = packagePath === undefined ? [] : [{ node, module: prefix.text, path: packagePath }];
    return listImportedNames(node).flatMap((name) => {
        if (name === undefined) return packageImports;
        const innerPath = findModuleFile(folder, [dotted, name].filter(Boolean).join('.'), search.files);
        if (innerPath === undefined) return packageImports;
        const module = prefix.text.endsWith('.') ? prefix.text + name : [prefix.text, name].join('.');
        return [{ node, module, path: innerPath }];
    });
}

function listModuleImports(node: Node, search: PythonSearch): LocatedImport[] {
    return listImportedNames(node).flatMap((module) => {
        if (module === undefined || search.externals.has(module.split('.', 1)[0] ?? '')) return [];
        const path = findAbsoluteModule(module, search);
        return path === undefined ? [] : [{ node, module, path }];
    });
}

function listFromImports(node: Node, file: string, search: PythonSearch): LocatedImport[] {
    const source = node.childForFieldName('module_name');
    if (source === null) return [];
    if (source.type === RELATIVE_IMPORT) return listRelativeImports(node, source, file, search);
    return search.externals.has(source.text.split('.', 1)[0] ?? '')
        ? []
        : listAbsoluteImports(node, source.text, search);
}

export function isDocstring(node: Node, siblings: Node[]): boolean {
    const literal = node.namedChildren[0];
    if (literal !== undefined && DOCSTRING_PREFIXES.test(literal.text)) return false;
    return (
        node.type === 'expression_statement' &&
        node.namedChildren[0]?.type === 'string' &&
        siblings.find((sibling) => !sibling.type.includes('comment'))?.equals(node) === true
    );
}

const PARSED_PYTHON_FILES = Symbol('python files');

export function readPythonFiles(sources: SourceFiles): Promise<PythonFiles> {
    return remember(
        sources.cache,
        PARSED_PYTHON_FILES,
        JSON.stringify(sources.files.map((file) => file.path)),
        async () => {
            const modules: PythonModule[] = [];
            for (const file of sources.files) {
                if (file.kind !== 'source' || detectGrammar(file) !== 'python') continue;
                const module = await parsePythonModule(file.path, readTrackedText(sources.cache, file.path), sources);
                sources.resources.push(module.tree);
                modules.push(module);
            }
            return { modules, functions: modules.flatMap((module) => listFunctions(module)) };
        },
    );
}

export async function parsePythonModule(path: string, text: string, cache: ParseCache): Promise<PythonModule> {
    const tree = await parseSource('python', text, cache);
    const statements = tree.rootNode.namedChildren.filter((child) => child.type !== 'comment');
    return {
        path,
        tree,
        statements: statements.map((node) =>
            node.type === 'decorated_definition' ? (node.childForFieldName('definition') ?? node) : node,
        ),
    };
}

/**
Find the docstring of a module, a class, or a function, with its text trimmed.
*/
export function findDocstring(owner: Node): { node: Node; text: string } | undefined {
    const siblings = (owner.childForFieldName('body') ?? owner).namedChildren;
    const first = siblings.find((child) => child.type !== 'comment');
    if (first === undefined || !isDocstring(first, siblings)) return undefined;
    const content = first.namedChildren[0]?.namedChildren.find((child) => child.type === 'string_content');
    return { node: first, text: content?.text.trim() ?? '' };
}

export function listPythonImports(syntaxRoot: Node, file: string, search: PythonSearch): LocatedImport[] {
    const statements = syntaxRoot.descendantsOfType([PYTHON_IMPORT_STATEMENT, PYTHON_FROM_STATEMENT]);
    return statements.flatMap((node) =>
        node.type === PYTHON_IMPORT_STATEMENT ? listModuleImports(node, search) : listFromImports(node, file, search),
    );
}
