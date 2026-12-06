import { NOT_LINE_BREAK } from '#cli/config/system.ts';
import { parseSource } from '#cli/parsers/code/grammars.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import { listScriptForms } from '#cli/parsers/code/bash/forms.ts';
import { parseGrammarComments } from '#cli/parsers/code/comments.ts';
import { parseBashFunctions } from '#cli/parsers/code/bash/functions.ts';
import { listTemporaryPaths } from '#cli/parsers/code/bash/temporary-paths.ts';
import type { ParseCache, NumberedLine, ScriptSyntax } from '#cli/types/parsers.ts';

import {
    parseTrapScripts,
    buildCommandCalls,
    listScriptCommands,
    listSwallowedLines,
} from '#cli/parsers/code/bash/commands.ts';

export async function parseBashScript(text: string, cache?: ParseCache): Promise<ScriptSyntax> {
    using tree = await parseSource('bash', text, cache);
    const comments = await parseGrammarComments('bash', text, { cache });
    // Blanked comments keep their line breaks, so offsets and lines stay where the text has them.
    const codeText = replaceRanges(
        text,
        text.replaceAll(NOT_LINE_BREAK, (character) => ' '.repeat(character.length)),
        comments,
    );
    const commands = tree.rootNode
        .descendantsOfType(['command', 'declaration_command'])
        .filter((node) => node.type === 'command' || node.child(0)?.text === 'export');
    const trapTrees: Disposable[] = [];
    try {
        const traps = await parseTrapScripts(commands, cache, trapTrees);
        const scripts = new Map(traps.map((script) => [script.trap.id, script]));
        const calls = commands.flatMap((node) => {
            const nodeCalls = buildCommandCalls([node]);
            const script = scripts.get(node.id);
            if (script !== undefined)
                nodeCalls.push(
                    ...buildCommandCalls(
                        script.syntaxRoot
                            .descendantsOfType(['command', 'declaration_command'])
                            .filter((node) => node.type === 'command' || node.child(0)?.text === 'export'),
                        script.sourceRows,
                    ),
                );
            return nodeCalls;
        });
        return {
            code: codeText.split('\n'),
            commands: listScriptCommands(commands, traps),
            forms: listScriptForms(tree.rootNode),
            swallowedLines: listSwallowedLines(tree.rootNode, traps),
            statements: tree.rootNode.namedChildren
                .filter((node) => node.type !== 'comment')
                .map((node) => ({ kind: node.type, text: node.text, line: node.startPosition.row + 1 })),
            functions: parseBashFunctions(tree.rootNode),
            calls,
            temporaryPaths: listTemporaryPaths(tree.rootNode, commands, traps),
        };
    } finally {
        for (const trapTree of trapTrees) trapTree[Symbol.dispose]();
    }
}

export function listCodeLines(lines: string[]): NumberedLine[] {
    return lines.flatMap((line, index) => {
        const code = line.trim();
        return code === '' ? [] : { number: index + 1, text: code };
    });
}
