import { remember } from '#cli/system/cache.ts';
import { LINE_BREAK } from '#cli/config/system.ts';
import type { Session } from '#cli/types/tools.ts';
import type { PlannedCheck } from '#cli/types/engine.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { parseBashScript } from '#cli/parsers/code/bash/script.ts';
import type { ScriptFile } from '#cli/types/configurations/language.ts';

const PARSED_SCRIPTS = Symbol('parsed scripts');

async function readScript(session: Session, file: TrackedFile): Promise<ScriptFile> {
    const text = readTrackedText(session.cache, file.path);
    const syntax = await parseBashScript(text, session);
    return {
        ...syntax,
        path: file.path,
        lines: text.split(LINE_BREAK),
        executable: file.executable,
    };
}

export function readScripts(session: Session, planned: PlannedCheck): Promise<ScriptFile[]> {
    const key = JSON.stringify([planned.scope.path, planned.files.map((file) => file.path)]);
    return remember(session.cache, PARSED_SCRIPTS, key, async () => {
        const scripts: ScriptFile[] = [];
        for (const file of planned.files) scripts.push(await readScript(session, file));
        return scripts;
    });
}
