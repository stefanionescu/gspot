import { parse } from '@decimalturn/toml-patch';
import { GSPOT_INIT } from '#cli/config/manifests.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import type { TomlTable } from '#cli/types/settings.ts';
import { planInit, writeInitFiles } from '#cli/generation/setup/planner.ts';
import type { InitOptions, PlannedInit, GeneratedFilesReport } from '#cli/types/generation.ts';

export async function planSandboxInit(
    root: string,
    options: InitOptions = {},
): Promise<Pick<PlannedInit, 'plan' | 'settingsText'> & { settings: TomlTable }> {
    commitAll(root);
    const planned = await planInit(root, options, GSPOT_INIT);
    using _session = planned.session;
    const { plan, settingsText } = planned;
    return { plan, settingsText, settings: parse(settingsText) as TomlTable };
}

export async function applySandboxInit(
    root: string,
    options: InitOptions = {},
): Promise<Pick<PlannedInit, 'plan'> & { report: GeneratedFilesReport }> {
    commitAll(root);
    const planned = await planInit(root, options, GSPOT_INIT);
    using _session = planned.session;
    const report = await writeInitFiles(root, planned);
    return { plan: planned.plan, report };
}
