import { GspotError } from '#cli/system/errors.ts';
import type { CheckFinding } from '#cli/types/engine.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { detectGrammar } from '#cli/parsers/code/grammars.ts';
import type { Parsed, GrammarName } from '#cli/types/parsers.ts';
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

export function selectGrammar(file: Pick<TrackedFile, 'path' | 'tags'>, language: string): GrammarName | undefined {
    if (!GRAMMAR_CONFIGURATIONS.has(language)) return undefined;
    const found = detectGrammar(file);
    return found === language || (language === 'typescript' && found === 'tsx') ? found : undefined;
}
