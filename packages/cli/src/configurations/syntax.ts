import { GspotError } from '#cli/system/errors.ts';
import type { CheckFinding } from '#cli/types/engine.ts';
import type { Parsed } from '#cli/types/parsers/formats.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { detectGrammar } from '#cli/parsers/code/grammars.ts';
import type { GrammarName } from '#cli/types/parsers/code.ts';
import { SYNTAX_RULE, GRAMMAR_CONFIGURATIONS } from '#cli/config/configurations/shared.ts';

export function parseCheckedFile<Value>(path: string, parse: () => Value): Parsed<Value, CheckFinding> {
    try {
        return { value: parse() };
    } catch (error) {
        if (!(error instanceof GspotError) || error.code !== 'parse') throw error;
        return {
            error: {
                file: path,
                line: error.line ?? 1,
                ...(error.column !== undefined && { column: error.column }),
                rule: SYNTAX_RULE,
                message: error.message,
            },
        };
    }
}

/**
Select the grammar that a language configuration reads a file with. The configuration takes the grammar of the file when
that grammar has the name of the configuration, or when the file carries that name as a tag. So `typescript` reads a
`.tsx` file, and `javascript` reads a Bun script with the TypeScript grammar.
*/
export function selectGrammar(file: Pick<TrackedFile, 'path' | 'tags'>, language: string): GrammarName | undefined {
    if (!GRAMMAR_CONFIGURATIONS.has(language)) return undefined;
    const found = detectGrammar(file);
    return found === language || file.tags.includes(language) ? found : undefined;
}
