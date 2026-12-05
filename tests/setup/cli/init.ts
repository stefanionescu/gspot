import { parse } from '@decimalturn/toml-patch';
import { commitAll } from '#tests/setup/system/git.ts';
import type { TomlTable } from '#cli/types/settings.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { planInit, writeInitFiles } from '#cli/generation/setup/planner.ts';
import type { InitOptions, InitPlanning, GeneratedFilesReport } from '#cli/types/generation.ts';

export async function planSandboxInit(
    root: string,
    options: InitOptions = {},
): Promise<Pick<InitPlanning, 'plan' | 'settingsText'> & { settings: TomlTable }> {
    commitAll(root);
    const { plan, settingsText } = await planInit(root, options, GSPOT_INSTALL);
    return { plan, settingsText, settings: parse(settingsText) as TomlTable };
}

export async function applySandboxInit(
    root: string,
    options: InitOptions = {},
): Promise<Pick<InitPlanning, 'plan'> & { report: GeneratedFilesReport }> {
    commitAll(root);
    const initPlan = await planInit(root, options, GSPOT_INSTALL);
    const report = await writeInitFiles(root, initPlan);
    return { plan: initPlan.plan, report };
}
