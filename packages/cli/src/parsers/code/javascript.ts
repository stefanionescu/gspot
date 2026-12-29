import type { Node } from 'web-tree-sitter';
import { detectGrammar } from '#cli/parsers/code/grammars.ts';
import type { ComponentBlock } from '#cli/types/parsers/code.ts';
import { COMPONENT_EXTENSION } from '#cli/config/parsers/code.ts';
import { parseComponentSources } from '#cli/parsers/code/components.ts';

export function getStringLiteral(node: Node | null | undefined): string | undefined {
    if (node?.type === 'string') return node.text.slice(1, -1);
    const isStaticTemplate =
        node?.type === 'template_string' && node.namedChildren.every(({ type }) => type !== 'template_substitution');
    return isStaticTemplate ? node.text.slice(1, -1) : undefined;
}

/**
List the scripts of a file: the text of a JavaScript or TypeScript file, or each script block of a component. The
callers select their files by extension, so the extension alone gives the grammar.
*/
export async function listJavaScriptSources(path: string, text: string): Promise<ComponentBlock[]> {
    if (!COMPONENT_EXTENSION.test(path))
        return [{ grammar: detectGrammar({ path, tags: [] }) ?? 'typescript', source: text }];
    const { scripts } = await parseComponentSources(path, text);
    return scripts;
}
