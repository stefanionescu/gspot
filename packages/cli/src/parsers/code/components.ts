import type { Node } from 'web-tree-sitter';
import { extractExtension } from '#cli/system/paths.ts';
import { parseSource } from '#cli/parsers/code/grammars.ts';
import { blankText, replaceRanges } from '#cli/system/text/positions.ts';
import type { ParseCache, ComponentScript } from '#cli/types/parsers.ts';

import {
    TSX_LANGUAGES,
    ASTRO_EXTENSION,
    ASTRO_FRONT_MATTER,
    SCRIPT_LANGUAGE_ATTRIBUTE,
} from '#cli/config/parsers/code.ts';

function selectScriptGrammar(element: Node | null): ComponentScript['grammar'] {
    const language = element?.namedChildren
        .find((node) => node.type === 'start_tag')
        ?.text.match(SCRIPT_LANGUAGE_ATTRIBUTE)?.groups?.['language'];
    return TSX_LANGUAGES.includes(language ?? '') ? 'tsx' : 'typescript';
}

/**
Read the markup, the scripts, and the styles of a component, each padded so that its lines stay where the file has them.
*/
export async function parseComponentSources(
    text: string,
    path: string,
    cache?: ParseCache,
): Promise<{ markup: string; scripts: ComponentScript[]; styles: string[] }> {
    const masked = blankText(text);
    const front = extractExtension(path) === ASTRO_EXTENSION ? ASTRO_FRONT_MATTER.exec(text) : null;
    const markup = front === null ? text : masked.slice(0, front[0].length) + text.slice(front[0].length);
    using tree = await parseSource('html', markup, cache);
    const embedded = tree.rootNode.descendantsOfType('raw_text').map((node) => ({
        element: node.parent,
        source: replaceRanges(masked, text, [{ start: node.startIndex, end: node.endIndex }]),
    }));
    const styles = embedded.filter(({ element }) => element?.type === 'style_element').map(({ source }) => source);
    const scripts: ComponentScript[] = embedded
        .filter(({ element }) => element?.type === 'script_element')
        .map(({ element, source }) => ({ grammar: selectScriptGrammar(element), source }));
    if (front !== null) {
        const start = text.indexOf('\n') + 1;
        scripts.push({
            grammar: 'typescript',
            source: replaceRanges(masked, text, [{ start, end: start + (front[1] as string).length }]),
        });
    }
    return { markup, scripts, styles };
}
