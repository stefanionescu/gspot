import { posix } from 'node:path';
import type { Node } from 'web-tree-sitter';
import { remember } from '#cli/system/cache.ts';
import type { RunCache } from '#cli/types/system.ts';
import { parseSource } from '#cli/parsers/code/grammars.ts';
import { PACKAGE_SWIFT } from '#cli/config/parsers/projects.ts';
import type { SwiftMemberCall, GrammarSourceFiles } from '#cli/types/parsers.ts';

import {
    SWIFT_TEST_TAG,
    SWIFT_CALL_NODE,
    SWIFT_TAG_WORDS,
    SWIFT_TYPE_NODE,
    SWIFT_IMPORT_TAG,
    SWIFT_IMPORT_NODE,
    SWIFT_TEST_MODULES,
    SWIFT_ATTRIBUTE_NODE,
    SWIFT_IDENTIFIER_NODE,
    SWIFT_TEST_ATTRIBUTES,
    SWIFT_TEST_TARGET_TAG,
    SWIFT_TEST_TARGET_CALLS,
    PRIVATE_SWIFT_VISIBILITIES,
} from '#cli/config/parsers/code.ts';

const SWIFT_MEMBER_CALLS = Symbol('swift member calls');

function getSwiftStringLiteral(node: Node | null): string | undefined {
    if (node?.type !== 'line_string_literal') return undefined;
    const children = node.namedChildren;
    return children.every((child) => child.type === 'line_str_text')
        ? children.map((child) => child.text).join('')
        : undefined;
}

/**
Identify Swift imports, test declarations, and package targets without matching comment or string text.
*/
export async function detectSwiftTags(path: string, text: string): Promise<string[]> {
    if (!SWIFT_TAG_WORDS.test(text)) return [];
    using tree = await parseSource('swift', text);
    const imports = tree.rootNode
        .descendantsOfType(SWIFT_IMPORT_NODE)
        .map((node) => findImportedModule(node))
        .filter((name) => name !== undefined);
    const attributes = tree.rootNode.descendantsOfType(SWIFT_ATTRIBUTE_NODE);
    const isTest =
        imports.some((name) => SWIFT_TEST_MODULES.has(name)) ||
        attributes.some((node) => {
            const name = node.namedChildren.find((child) => child.type === SWIFT_TYPE_NODE)?.text;
            return name !== undefined && SWIFT_TEST_ATTRIBUTES.has(name);
        });
    const hasTarget = tree.rootNode
        .descendantsOfType(SWIFT_CALL_NODE)
        .some((node) => SWIFT_TEST_TARGET_CALLS.has(node.firstNamedChild?.text ?? ''));
    return [
        ...new Set(imports.map((name) => `${SWIFT_IMPORT_TAG}${name}`)),
        ...(isTest ? [SWIFT_TEST_TAG] : []),
        ...(hasTarget && posix.basename(path) === PACKAGE_SWIFT ? [SWIFT_TEST_TARGET_TAG] : []),
    ];
}

export function findImportedModule(node: Node): string | undefined {
    return node.namedChildren.find((child) => child.type === SWIFT_IDENTIFIER_NODE)?.text.split('.', 1)[0];
}

export function listSwiftSources(files: ReadonlyArray<{ path: string }>): GrammarSourceFiles<'swift'>['files'] {
    return files.map(({ path }) => ({ path, grammar: 'swift' }));
}

export function isPrivateSwiftDeclaration(declaration: Node): boolean {
    const modifiers = declaration.namedChildren.find((child) => child.type === 'modifiers')?.namedChildren ?? [];
    return modifiers.some(
        (modifier) => modifier.type === 'visibility_modifier' && PRIVATE_SWIFT_VISIBILITIES.has(modifier.text),
    );
}

export function listSwiftCallArguments(call: Node): Node[] {
    const argumentsNode = call.namedChildren
        .find((node) => node.type === 'call_suffix')
        ?.namedChildren.find((node) => node.type === 'value_arguments');
    return argumentsNode?.namedChildren ?? [];
}

/**
List the calls of a member after a dot in a Swift text, such as `.target(name: "App")`, with their string arguments by
label. An argument that is not a plain string, such as a string that interpolates a value or escapes a character, keeps
its label with no value. The text of such a string is not its value, and the label tells the argument from an absent
one. The run cache keeps the calls of each text, so the readers of one `Package.swift` parse it once.
*/
export function listSwiftMemberCalls(cache: RunCache, text: string): Promise<SwiftMemberCall[]> {
    return remember(cache, SWIFT_MEMBER_CALLS, text, async (): Promise<SwiftMemberCall[]> => {
        using tree = await parseSource('swift', text);
        return tree.rootNode.descendantsOfType(SWIFT_CALL_NODE).flatMap((call) => {
            const callee = call.firstNamedChild;
            const member = callee?.type === 'prefix_expression' ? callee.childForFieldName('target')?.text : undefined;
            if (member === undefined) return [];
            const strings = listSwiftCallArguments(call).flatMap((argument) => {
                const label = argument.childForFieldName('name')?.text;
                const value = getSwiftStringLiteral(argument.childForFieldName('value'));
                return label === undefined ? [] : [[label, value] as const];
            });
            return [{ member, strings: new Map(strings) }];
        });
    });
}
