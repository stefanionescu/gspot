import { getTable } from '#cli/settings/tables.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { buildHtmlValidateFile } from '#cli/configurations/language/html/generate.ts';
import { listProjectDependencyNames } from '#cli/repository/projects/dependencies.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';

import {
    GENERATED_MARKUP_RULES,
    SITE_HTML_VALIDATE_RULES,
    GENERATED_MARKUP_PACKAGES,
} from '#cli/config/configurations/site.ts';

/**
List the rules that report the markup of Starlight and Expressive Code when the scope builds its site with them. The
built pages leave those rules out, because the user does not write that markup.
*/
function listGeneratedMarkupRules(planned: PlannedConfig): readonly string[] {
    const dependencies = listProjectDependencyNames(planned.session.repository.dependencyFiles, planned.scope.path);
    return dependencies.some((name) => GENERATED_MARKUP_PACKAGES.has(name)) ? GENERATED_MARKUP_RULES : [];
}

export const SITE_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'site/purgecss-safelist.json': (planned) =>
        JSON.stringify(getTable(planned.scope.settings, 'site').allowed_classes, null, JSON_INDENT),
    'site/html-validate.json': (planned) =>
        buildHtmlValidateFile(planned, SITE_HTML_VALIDATE_RULES, listGeneratedMarkupRules(planned)),
};
