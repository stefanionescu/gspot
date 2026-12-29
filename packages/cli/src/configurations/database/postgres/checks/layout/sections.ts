import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { SqlStatement } from '#cli/types/parsers/sql.ts';
import { BUCKETS_TABLE } from '#cli/config/configurations/shared.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import type { SqlStatementVisitors } from '#cli/types/configurations/shared.ts';
import { TRIGGER_RETURN_TYPES } from '#cli/config/configurations/postgres/schema.ts';
import type { Migration, MigrationCheck } from '#cli/types/configurations/postgres/schema.ts';
import { fixLayoutEdits } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import { buildMigrationLayout } from '#cli/configurations/database/postgres/checks/layout/banners.ts';
import { qualifyNameList, qualifyRelation } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type { Sections, MigrationLayout, MigrationSection } from '#cli/types/configurations/postgres/layout.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    listRowSecurityEdits,
    listStatementFindings,
} from '#cli/configurations/database/postgres/checks/layout/statements.ts';
import {
    CRON_SCHEMA,
    KIND_SECTIONS,
    SECTION_RULES,
    PLACED_SECTIONS,
    DATA_API_CHANNEL,
    PREAMBLE_MESSAGE,
    FUNCTION_SECTIONS,
    STATEMENT_SECTIONS,
    MIGRATION_SECTIONS,
    NO_SECTIONS_MESSAGE,
    BANNER_LINE_MESSAGE,
    PREAMBLE_STATEMENTS,
    BANNER_TITLE_MESSAGE,
    SECTION_EXPLANATIONS,
    ROW_SECURITY_SUBTYPES,
    SECTION_TOPIC_SEPARATOR,
} from '#cli/config/configurations/postgres/sections.ts';

const SECTION_SELECTORS: SqlStatementVisitors<Sections> = {
    CreateFunctionStmt: ({ fields }) => {
        const returnType = qualifyNameList(fields.returnType?.names);
        const returned = returnType.slice(returnType.indexOf('.') + 1);
        return TRIGGER_RETURN_TYPES.has(returned) ? PLACED_SECTIONS.triggerFunctions : FUNCTION_SECTIONS;
    },
    AlterTableStmt: ({ fields }) =>
        listNodeFields(fields.cmds, 'AlterTableCmd').every(({ subtype }) => ROW_SECURITY_SUBTYPES.has(subtype ?? ''))
            ? PLACED_SECTIONS.rowSecurity
            : PLACED_SECTIONS.tables,
    CreateTableAsStmt: ({ fields }) =>
        fields.objtype === 'OBJECT_MATVIEW' ? PLACED_SECTIONS.views : PLACED_SECTIONS.tables,
    DropStmt: ({ fields }) => (fields.removeType === undefined ? undefined : KIND_SECTIONS[fields.removeType]),
    RenameStmt: ({ fields }) => (fields.renameType === undefined ? undefined : KIND_SECTIONS[fields.renameType]),
    AlterObjectSchemaStmt: ({ fields }) =>
        fields.objectType === undefined ? undefined : KIND_SECTIONS[fields.objectType],
    InsertStmt: ({ fields }) =>
        qualifyRelation(fields.relation) === BUCKETS_TABLE ? PLACED_SECTIONS.buckets : PLACED_SECTIONS.rows,
    UpdateStmt: ({ fields }) =>
        qualifyRelation(fields.relation) === BUCKETS_TABLE ? PLACED_SECTIONS.buckets : PLACED_SECTIONS.rows,
    DeleteStmt: ({ fields }) =>
        qualifyRelation(fields.relation) === BUCKETS_TABLE ? PLACED_SECTIONS.buckets : PLACED_SECTIONS.rows,
    SelectStmt: ({ fields }) =>
        listNodeFields(fields.targetList, 'ResTarget').some((target) => {
            const call = target.val !== undefined && 'FuncCall' in target.val ? target.val.FuncCall : undefined;
            const name = qualifyNameList(call?.funcname);
            return name.slice(0, name.indexOf('.')) === CRON_SCHEMA;
        })
            ? PLACED_SECTIONS.cron
            : undefined,
    AlterRoleSetStmt: ({ fields }) =>
        fields.setstmt?.name?.startsWith(`${DATA_API_CHANNEL}.`) === true
            ? PLACED_SECTIONS.dataApi
            : PLACED_SECTIONS.roles,
    NotifyStmt: ({ fields }) => (fields.conditionname === DATA_API_CHANNEL ? PLACED_SECTIONS.dataApi : undefined),
};

/**
Format the message for a banner title that names no section. A title whose section name differs from one only in case
gets the title to write, with its topic kept.
*/
function formatTitleMessage(title: string): string {
    const split = title.indexOf(SECTION_TOPIC_SEPARATOR);
    const name = split === -1 ? title : title.slice(0, split);
    const section = MIGRATION_SECTIONS.find((other) => other.toLowerCase() === name.toLowerCase());
    if (section !== undefined && section !== name)
        return `Write this title as \`${section}${title.slice(name.length)}\`.`;
    const sectionList = new Intl.ListFormat('en', { type: 'disjunction' }).format(MIGRATION_SECTIONS);
    return `This title names no section of a migration. Use ${sectionList}, with ": <topic>" after it for a topic.`;
}

function listBannerFindings(migration: Migration, layout: MigrationLayout): CheckFinding[] {
    const titled = new Set(layout.sections.map(({ banner }) => banner));
    return layout.banners
        .filter(({ header }) => !header)
        .flatMap((banner) => {
            const at = { file: migration.path, line: banner.line, rule: SECTION_RULES.banner };
            let title: string | undefined;
            if (banner.titles.length !== 1) title = BANNER_TITLE_MESSAGE;
            else if (!titled.has(banner)) title = formatTitleMessage(banner.titles[0] ?? '');
            return [
                ...(banner.valid ? [] : [{ ...at, message: BANNER_LINE_MESSAGE }]),
                ...(title === undefined ? [] : [{ ...at, message: title }]),
            ];
        });
}

function formatOrderMessage(
    section: MigrationSection,
    previous: MigrationSection | undefined,
    furthest: MigrationSection | undefined,
    seen: ReadonlySet<string>,
): string | undefined {
    if (seen.has(section.name) && previous?.name !== section.name)
        return `Move this topic next to the other topics of ${section.name}.`;
    if (furthest !== undefined && MIGRATION_SECTIONS.indexOf(section.name) < MIGRATION_SECTIONS.indexOf(furthest.name))
        return `Move the ${section.name} section above the ${furthest.name} section.`;
    return undefined;
}

/**
Report a section that comes after a section that follows it in the order, and a topic away from the other topics of
its section.
*/
function listOrderFindings(migration: Migration, sections: readonly MigrationSection[]): CheckFinding[] {
    const findings: CheckFinding[] = [];
    const seen = new Set<string>();
    let furthest: MigrationSection | undefined;
    for (const [index, section] of sections.entries()) {
        const message = formatOrderMessage(section, sections[index - 1], furthest, seen);
        if (message !== undefined)
            findings.push({ file: migration.path, line: section.banner.line, rule: SECTION_RULES.order, message });
        if (
            furthest === undefined ||
            MIGRATION_SECTIONS.indexOf(section.name) > MIGRATION_SECTIONS.indexOf(furthest.name)
        )
            furthest = section;
        seen.add(section.name);
    }
    return findings;
}

function listEmptyFindings(migration: Migration, sections: readonly MigrationSection[]): CheckFinding[] {
    return sections
        .filter(({ statements }) => statements.length === 0)
        .map(({ name, banner }) => ({
            file: migration.path,
            line: banner.line,
            rule: SECTION_RULES.empty,
            message: `The ${name} section holds no statement. Delete its banner.`,
        }));
}

/**
Report the statements outside the sections that may hold them. A migration without any section gets one finding, at
its first statement, instead of one for each statement.
*/
function listPlacementFindings(migration: Migration, layout: MigrationLayout): CheckFinding[] {
    const stray = layout.preamble.filter(({ kind }) => !PREAMBLE_STATEMENTS.has(kind));
    const isUnsectioned = layout.sections.length === 0;
    const loose = (isUnsectioned ? stray.slice(0, 1) : stray).map((statement) => ({
        file: migration.path,
        ...getPosition(migration.text, statement.start),
        rule: SECTION_RULES.misplaced,
        message: isUnsectioned ? NO_SECTIONS_MESSAGE : PREAMBLE_MESSAGE,
    }));
    const misplaced = layout.sections.flatMap(({ name, statements }) =>
        statements.flatMap((statement) => {
            const select = SECTION_SELECTORS[statement.kind] as ((statement: SqlStatement) => Sections) | undefined;
            const sections =
                select === undefined
                    ? STATEMENT_SECTIONS[statement.kind as keyof typeof STATEMENT_SECTIONS]
                    : select(statement);
            if (sections === undefined || sections.includes(name)) return [];
            const sectionList = new Intl.ListFormat('en', { type: 'disjunction' }).format(sections);
            const message = `Move this statement to the ${sectionList} section.`;
            return [
                {
                    file: migration.path,
                    ...getPosition(migration.text, statement.start),
                    rule: SECTION_RULES.misplaced,
                    message,
                },
            ];
        }),
    );
    return [...loose, ...misplaced];
}

async function checkSections(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    return migrations.flatMap((migration) => {
        const layout = buildMigrationLayout(migration);
        return [
            ...listBannerFindings(migration, layout),
            ...listOrderFindings(migration, layout.sections),
            ...listEmptyFindings(migration, layout.sections),
            ...listPlacementFindings(migration, layout),
            ...listStatementFindings(migration, layout),
        ];
    });
}

export const POSTGRES_SECTIONS_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/sections': {
        check: checkSections,
        fix: (session, planned) => fixLayoutEdits(session, planned, [listRowSecurityEdits], 'reordered'),
        explanations: SECTION_EXPLANATIONS,
    },
};
