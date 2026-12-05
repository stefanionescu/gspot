import { openSession } from '#cli/engine/session.ts';
import type { NamingSettings } from '#cli/types/configurations/naming.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { readNamingSettings } from '#cli/configurations/general/naming/checks/settings.ts';

export async function buildScopeNamingSettings(text: string, scopePath = ''): Promise<NamingSettings> {
    await using sandbox = await createGitSandbox({
        'gspot.toml': text,
        ...(scopePath !== '' && { [`${scopePath}/.keep`]: '' }),
    });
    using session = await openSession(sandbox.path);
    const scope = session.scopes.find(({ path }) => path === scopePath);
    if (scope === undefined) throw new Error(`The settings declare no scope at ${scopePath}.`);
    return readNamingSettings(session.settings, scope);
}
