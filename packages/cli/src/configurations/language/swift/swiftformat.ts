import { isUtf8 } from 'node:buffer';
import { join } from 'node:path/posix';
import type { RunCache } from '#cli/types/system.ts';
import { getTable, selectFormat } from '#cli/settings/tables.ts';
import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import { findBytes, decodeCachedText } from '#cli/system/files/reads.ts';
import { parseBuildSettings } from '#cli/parsers/projects/xcode/targets.ts';
import { PBXPROJ_FILE, PACKAGE_SWIFT } from '#cli/config/parsers/projects.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';

import {
    SWIFT_FILES,
    SWIFTFORMAT_COMMAS,
    SWIFT_TOOLS_VERSION,
    SWIFTFORMAT_OPTIONS,
    SWIFTFORMAT_OFF_REASONS,
    SWIFTFORMAT_ALL_LEVEL_ON,
} from '#cli/config/configurations/swift/linters.ts';

function readSwiftVersion(cache: RunCache, scopePath: string, projectPath: string): string | undefined {
    const packagePath = join(scopePath, PACKAGE_SWIFT);
    const packageBytes = findBytes(cache, packagePath, packagePath);
    const packageText = packageBytes !== undefined && isUtf8(packageBytes) ? packageBytes.toString('utf8') : undefined;
    if (packageText !== undefined) return SWIFT_TOOLS_VERSION.exec(packageText)?.[1];
    if (projectPath === '') return undefined;
    const projectFile = join(projectPath, PBXPROJ_FILE);
    const projectBytes = findBytes(cache, projectFile, projectFile);
    const projectText = projectBytes === undefined ? undefined : decodeCachedText(cache, projectBytes, projectFile);
    return projectText === undefined
        ? undefined
        : parseBuildSettings(join(projectPath, PBXPROJ_FILE), projectText, cache).swiftVersion;
}

function buildSwiftformatFile(planned: PlannedConfig): string {
    const { scope } = planned;
    const { cache } = planned.session;
    const format = selectFormat(scope.settings.tables.format, SWIFT_FILES, scope.path);
    const isAll = planned.level === 'all';
    const version = readSwiftVersion(cache, scope.path, getTable(scope.settings, 'swift').xcode_project ?? '');
    const { ignored, always, levelOff } = splitDisabledRules(planned);
    const disabled = [...new Set([...ignored, ...always, ...levelOff])];
    const options = {
        ...SWIFTFORMAT_OPTIONS,
        indent: format.indent_style === 'tab' ? 'tab' : format.indent_width,
        maxwidth: format.print_width,
        commas: SWIFTFORMAT_COMMAS[format.trailing_commas],
        linebreaks: 'lf',
        ...(version !== undefined && { swiftversion: version }),
    };
    const enabled = isAll ? SWIFTFORMAT_ALL_LEVEL_ON.filter((rule) => !disabled.includes(rule)) : [];
    return [
        ...Object.entries(options).map(([option, value]) => `--${option} ${String(value)}`),
        '',
        ...enabled.map((rule) => `--enable ${rule}`),
        '',
        ...disabled.flatMap((rule) => {
            const reason = SWIFTFORMAT_OFF_REASONS[rule];
            return [...(reason === undefined ? [] : [reason]), `--disable ${rule}`];
        }),
    ].join('\n');
}

export const SWIFTFORMAT_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'swift/swiftformat': buildSwiftformatFile,
};
