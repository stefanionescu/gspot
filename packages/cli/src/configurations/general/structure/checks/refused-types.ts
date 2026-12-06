import { posix } from 'node:path';
import type { Node } from 'web-tree-sitter';
import type { Session } from '#cli/types/tools.ts';
import type { ImportRule } from '#cli/types/settings.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { PACKAGE_SWIFT } from '#cli/config/parsers/projects.ts';
import { isPrivateSwiftDeclaration } from '#cli/parsers/code/swift.ts';
import type { CheckFinding, PlannedCheck } from '#cli/types/engine.ts';
import { IMPORT_RULE_CATEGORY } from '#cli/config/configurations/shared.ts';
import type { SourceTree, GrammarSourceFiles } from '#cli/types/parsers.ts';
import { detectGrammar, visitParsedSources } from '#cli/parsers/code/grammars.ts';
import type { ImportRuleLookup, SwiftDeclarations } from '#cli/types/configurations/structure.ts';
import { formatRefusedImport } from '#cli/configurations/general/structure/checks/allowed-imports.ts';

import {
    USE_NODES,
    MEMBER_DOT,
    NON_USE_PARENTS,
    CAPITALIZED_NAME,
    DECLARATION_NODES,
    IMPORT_RULE_CHECK_RULES,
} from '#cli/config/configurations/structure.ts';

/**
List the Swift sources among `files` that an import rule owns, apart from the package manifest.
*/
function listRuleSwiftFiles(
    files: readonly TrackedFile[],
    lookup: ImportRuleLookup,
): GrammarSourceFiles<'swift'>['files'] {
    return files
        .filter(
            (file) =>
                file.kind === 'source' &&
                detectGrammar(file) === 'swift' &&
                posix.basename(file.path) !== PACKAGE_SWIFT &&
                lookup.findOwner(file.path) !== undefined,
        )
        .map(({ path }) => ({ path, grammar: 'swift' }));
}

async function readDeclarations(
    session: Session,
    planned: PlannedCheck,
    lookup: ImportRuleLookup,
): Promise<SwiftDeclarations> {
    const declarations: SwiftDeclarations = { owners: new Map(), hidden: new Map() };
    const files = listRuleSwiftFiles(session.repository.files, lookup);
    const isTest = buildPathMatcher(planned.scope.settings.test_files);
    await visitParsedSources({ cache: session.cache, resources: session.resources, files }, ({ path, rootNode }) => {
        const { name: rule } = lookup.rules[lookup.findOwner(path) as number] as ImportRule;
        const sharedTopLevel = new Set(
            rootNode.namedChildren.filter((child) => !isPrivateSwiftDeclaration(child)).map((child) => child.id),
        );
        for (const node of rootNode.descendantsOfType(DECLARATION_NODES)) {
            const name = node.type === 'type_parameter' ? node.firstNamedChild : node.childForFieldName('name');
            if (name?.type !== 'type_identifier') continue;
            const [table, key, value] =
                !isTest(path) && sharedTopLevel.has(node.id)
                    ? [declarations.owners, name.text, rule]
                    : [declarations.hidden, rule, name.text];
            table.set(key, (table.get(key) ?? new Set()).add(value));
        }
    });
    return declarations;
}

function findRefusedOwner(name: string, allowed: string[], declarations: SwiftDeclarations): string | undefined {
    const owners = declarations.owners.get(name);
    if (owners?.size !== 1) return undefined;
    const [owner] = owners;
    if (owner === undefined || allowed.includes(owner)) return undefined;
    return allowed.some((rule) => declarations.hidden.get(rule)?.has(name) === true) ? undefined : owner;
}

function isTypeUse(node: Node): boolean {
    const parent = node.parent;
    if (parent === null) return false;
    if (node.type === 'type_identifier') return parent.firstNamedChild?.id === node.id;
    if (!CAPITALIZED_NAME.test(node.text) || NON_USE_PARENTS.has(parent.type)) return false;
    return node.previousSibling?.type !== MEMBER_DOT;
}

function listRefusedUseFindings(
    { path, rootNode }: Pick<SourceTree, 'path' | 'rootNode'>,
    lookup: ImportRuleLookup,
    declarations: SwiftDeclarations,
): CheckFinding[] {
    const allowed = lookup.allowed[lookup.findOwner(path) as number] as string[];
    const findings = new Map<string, CheckFinding>();
    for (const node of rootNode.descendantsOfType(USE_NODES)) {
        const name = node.text;
        const owner = findings.has(name) ? undefined : findRefusedOwner(name, allowed, declarations);
        if (owner === undefined || !isTypeUse(node)) continue;
        findings.set(name, {
            file: path,
            line: node.startPosition.row + 1,
            column: node.startPosition.column + 1,
            rule: IMPORT_RULE_CHECK_RULES.refusedImport,
            message: formatRefusedImport(allowed, name, `${IMPORT_RULE_CATEGORY}${owner}`),
        });
    }
    return findings.values().toArray();
}

/**
Report each Swift type that a file uses from a rule that its own rule may not import. Files of one target use each
other with no import line, so this matches names: the first use of a name in each file, when exactly one rule declares
that name as a type that other files can read.

@param planned the files to report on, and the test files, whose types no other file reads.
*/
export async function listRefusedTypeFindings(
    session: Session,
    planned: PlannedCheck,
    lookup: ImportRuleLookup,
): Promise<CheckFinding[]> {
    const declarations = await readDeclarations(session, planned, lookup);
    const findings: CheckFinding[] = [];
    const files = listRuleSwiftFiles(planned.files, lookup);
    await visitParsedSources({ cache: session.cache, resources: session.resources, files }, (source) => {
        findings.push(...listRefusedUseFindings(source, lookup, declarations));
    });
    return findings;
}
