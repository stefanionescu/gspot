import { listPackagePins } from '#cli/tools/pins.ts';
import { listDistinctTools } from '#cli/manifests/tools.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import type { LintCommandSearch } from '#cli/types/repository.ts';
import { LINT_PACKAGE, OVERLAPPING_TOOLS } from '#cli/config/repository/setup.ts';

export function listReplacedTools(configurations: Configuration[]): Pick<LintCommandSearch, 'tools' | 'pins'> {
    const replaced = listDistinctTools(configurations).filter(
        ({ replace, replace_key }) => replace !== undefined || replace_key !== undefined,
    );
    const names = new Set(replaced.map(({ name }) => name));
    const covered = OVERLAPPING_TOOLS.filter(({ owner }) => names.has(owner)).map(({ name }) => name);
    const stack = configurations.map((configuration) => ({
        ...configuration,
        tools: configuration.tools.filter(
            ({ name, kind }) => names.has(name) || (kind === 'package' && LINT_PACKAGE.test(name)),
        ),
    }));
    return { tools: new Set([...names, ...covered]), pins: listPackagePins(stack).npm };
}
