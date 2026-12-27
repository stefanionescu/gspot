import { sep } from 'node:path';
import { createTwoFilesPatch } from 'diff';
import { OCTAL_RADIX } from '#cli/config/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { WritePlan } from '#cli/types/repository.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import type { Session, Generation } from '#cli/types/tools.ts';
import { buildConfigs } from '#cli/generation/configs/build.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import type { FileSystem, FileContents } from '#cli/types/system.ts';
import { convertIgnoreSections } from '#cli/configurations/ignores.ts';
import { buildGspotSection } from '#cli/generation/configs/ignores.ts';
import { findBlockSpan } from '#cli/parsers/formats/managed-blocks.ts';
import { listStaleLockfiles } from '#cli/tools/installers/projects.ts';
import type { StaleFile, CheckGeneration } from '#cli/types/engine.ts';
import { ON_DISK_LABEL, DIFF_CONTEXT_LINES } from '#cli/config/generation/files.ts';
import { planGeneratedWrites, writeEveryGeneratedFile } from '#cli/generation/write.ts';

function buildPlanDiff({ path, after }: WritePlan, onDisk: FileContents): string | undefined {
    if (after === undefined) return undefined;
    if (after.bytes.equals(onDisk.bytes))
        return `old mode ${onDisk.mode.toString(OCTAL_RADIX)}\nnew mode ${after.mode.toString(OCTAL_RADIX)}\n`;
    return createTwoFilesPatch(
        `a/${sep === '/' ? path : path.split(sep).join('/')}`,
        `b/${sep === '/' ? path : path.split(sep).join('/')}`,
        onDisk.bytes.toString('utf8'),
        after.bytes.toString('utf8'),
        ON_DISK_LABEL,
        'generated',
        { context: DIFF_CONTEXT_LINES },
    );
}

function buildStaleWrite(
    fileSystem: FileSystem,
    plan: WritePlan,
    options: { verbose?: boolean | undefined },
): StaleFile {
    const onDisk = fileSystem.read(plan.path);
    if (onDisk === undefined) return { path: plan.path, kind: 'absent' };
    const diff = options.verbose === true ? buildPlanDiff(plan, onDisk) : undefined;
    return { path: plan.path, kind: 'changed', ...(diff !== undefined && { diff }) };
}

/**
List each generated file that `gspot install` changes, from the write plan of the install. A plan that the install
refuses counts as changed, because the file on disk differs from the generated one.
*/
function listStaleFiles(
    session: Session,
    generated: Generation,
    options: { verbose?: boolean | undefined } = {},
): StaleFile[] {
    const fileSystem = openFileSystem(session.root);
    const plans = planGeneratedWrites(session, generated, fileSystem);
    const stale: StaleFile[] = [
        ...listStaleLockfiles(session, generated.files).map(({ path, kind }) => ({ path, kind })),
        ...plans.replacements
            .filter((plan) => plan.status !== 'unchanged')
            .map((plan) => buildStaleWrite(fileSystem, plan, options)),
        ...plans.blocks
            .filter((plan) => plan.status !== 'unchanged')
            .map((plan): StaleFile => {
                const text = fileSystem.read(plan.path)?.bytes.toString('utf8') ?? '';
                return findBlockSpan(plan.path, text) === undefined
                    ? { path: plan.path, kind: 'absent' }
                    : buildStaleWrite(fileSystem, plan, options);
            }),
        ...plans.managedKeys
            .filter((plan) => plan.status !== 'unchanged')
            .map(({ path }): StaleFile => ({ path, kind: fileSystem.read(path) === undefined ? 'absent' : 'changed' })),
        ...plans.removals
            .filter((plan) => plan.status !== 'unchanged')
            .map(({ path }): StaleFile => ({ path, kind: 'stray' })),
    ];
    return stale.toSorted((a, b) => compareText(a.path, b.path));
}

export const CHECK_GENERATION: CheckGeneration = {
    buildConfigs,
    listStaleFiles: (session, flags) => listStaleFiles(session, buildGeneratedFiles(session), flags),
    listWrittenGlobs: (session) =>
        convertIgnoreSections([buildGspotSection(session, buildConfigs(session))], 'glob').flatMap(
            ({ patterns }) => patterns,
        ),
    writeStaleFiles: async (session) => {
        const { written, updated, deleted } = await writeEveryGeneratedFile(session, openFileSystem(session.root));
        return [...written, ...updated, ...deleted];
    },
};
