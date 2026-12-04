import type { CallText } from '../types/security.ts';
import { getQualifiedName } from '../language/modules.ts';
import { CIPHER_FUNCTION } from '../config/cryptography.ts';
import { ASTUtils, type TSESLint, type TSESTree } from '@typescript-eslint/utils';

/**
Get the algorithm of a `crypto.createCipheriv` call, when its first argument holds a known string.
*/
export function getCallText(node: TSESTree.CallExpression, source: TSESLint.SourceCode): CallText | undefined {
    const [argument] = node.arguments;
    if (argument === undefined || getQualifiedName(node, source) !== CIPHER_FUNCTION) return undefined;
    const value = ASTUtils.getStaticValue(argument, source.getScope(argument))?.value;
    return typeof value === 'string' ? { argument, text: value } : undefined;
}
