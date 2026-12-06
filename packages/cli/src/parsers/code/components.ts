import type { Node } from 'web-tree-sitter';
import { getExtension } from '#cli/system/paths.ts';
import { NOT_LINE_BREAK } from '#cli/config/system.ts';
import { parseSource } from '#cli/parsers/code/grammars.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import type { ParseCache, GrammarName, ComponentBlock } from '#cli/types/parsers.ts';

import {
    TSX_LANGUAGES,
    ASTRO_EXTENSION,
    COMPONENT_GRAMMARS,
    ASTRO_FRONT_MATTER,
    SCRIPT_LANGUAGE_ATTRIBUTE,
} from '#cli/config/parsers/code.ts';

function selectScriptGrammar(element: Node | null): GrammarName {
    const language = element?.namedChildren
        .find((node) => node.type === 'start_tag')
        ?.text.match(SCRIPT_LANGUAGE_ATTRIBUTE)?.groups?.['language'];
    return TSX_LANGUAGES.includes(language ?? '') ? COMPONENT_GRAMMARS.jsxScript : COMPONENT_GRAMMARS.script;
}

/**
Read the markup, the scripts, and the styles of a component, each padded so that its lines stay where the file has them.
The markup leaves out the text of the scripts and the styles.
*/
export async function parseComponentSources(
    path: string,
    text: string,
    cache?: ParseCache,
): Promise<{ markup: ComponentBlock; scripts: ComponentBlock[]; styles: ComponentBlock[] }> {
    const masked = text.replaceAll(NOT_LINE_BREAK, (character) => ' '.repeat(character.length));
    const front = getExtension(path) === ASTRO_EXTENSION ? ASTRO_FRONT_MATTER.exec(text) : null;
    const markup = front === null ? text : masked.slice(0, front[0].length) + text.slice(front[0].length);
    using tree = await parseSource(COMPONENT_GRAMMARS.markup, markup, cache);
    const embedded = tree.rootNode.descendantsOfType('raw_text').map((node) => {
        const range = { start: node.startIndex, end: node.endIndex };
        return { element: node.parent, range, source: replaceRanges(masked, text, [range]) };
    });
    const styles = embedded
        .filter(({ element }) => element?.type === 'style_element')
        .map(({ source }) => ({ grammar: COMPONENT_GRAMMARS.style, source }));
    const scripts = embedded
        .filter(({ element }) => element?.type === 'script_element')
        .map(({ element, source }) => ({ grammar: selectScriptGrammar(element), source }));
    if (front !== null) {
        const start = text.indexOf('\n') + 1;
        scripts.push({
            grammar: COMPONENT_GRAMMARS.script,
            source: replaceRanges(masked, text, [{ start, end: start + (front[1] as string).length }]),
        });
    }
    const source = replaceRanges(
        markup,
        masked,
        embedded.map(({ range }) => range),
    );
    return { markup: { grammar: COMPONENT_GRAMMARS.markup, source }, scripts, styles };
}
