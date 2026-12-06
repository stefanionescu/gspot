import { posix } from 'node:path';
import type { Session } from '#cli/types/tools.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { pyprojectSchema } from '#cli/schemas/parsers.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { PACKAGE_JSON, PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { DOCS_RULES, CHANGELOG_FILE, VERSION_STRING_MESSAGE } from '#cli/config/configurations/docs.ts';

function listScopeVersions(session: Session, scopePath: string): string[] {
    return session.repository.files
        .filter((file) => selectScopePath(file.path, session.scopes) === scopePath)
        .filter(({ kind }) => kind === 'source')
        .flatMap(({ path }) => {
            const name = posix.basename(path);
            if (name === PACKAGE_JSON) return [tryParseFile(() => readPackageJson(session.cache, path))?.version];
            return name === PYPROJECT_TOML
                ? [
                      tryParseFile(() => parseTomlFile(path, readTrackedText(session.cache, path), pyprojectSchema))
                          ?.project?.version,
                  ]
                : [];
        })
        .filter((version): version is string => typeof version === 'string');
}

function checkVersionStrings(session: Session, planned: PlannedCheck): CheckFinding[] {
    const versions = listScopeVersions(session, planned.scope.path);
    if (versions.length === 0) return [];
    const versionPatterns = versions.map((version) => version.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`));
    const copied = new RegExp(String.raw`(?<![\w.])(?:${versionPatterns.join('|')})(?![\w.])`, 'u');
    const isTest = buildPathMatcher(planned.scope.settings.test_files);
    return planned.files
        .filter(({ kind }) => kind === 'source')
        .filter(({ path, tags }) => (tags.includes('markdown') || isTest(path)) && !CHANGELOG_FILE.test(path))
        .flatMap(({ path }) =>
            readTrackedText(session.cache, path)
                .split('\n')
                .flatMap((line, index) => (copied.test(line) ? [index + 1] : []))
                .map((line) => ({
                    file: path,
                    line,
                    rule: DOCS_RULES.versionString,
                    message: VERSION_STRING_MESSAGE,
                })),
        );
}

export const DOCS_VERSION_STRINGS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'docs/version-strings': { check: checkVersionStrings },
};
