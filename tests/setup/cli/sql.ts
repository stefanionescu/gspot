import { join } from 'node:path';
import { chmod } from 'node:fs/promises';
import { createFileTree } from 'testdirs';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { EXECUTABLE_FILE } from '#cli/config/system.ts';
import { buildPythonToolFiles } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { executableLayout } from '#cli/system/processes/programs.ts';
import { SQL_MIGRATION } from '#tests/config/configurations/language/sql/sqlfluff.ts';

export async function writeSqlProject(root: string, dialect: string, source: string): Promise<void> {
    const executable = join(
        GSPOT_PATHS.pythonEnvironment,
        executableLayout.environmentFolder,
        `sqlfluff${executableLayout.environmentSuffix}`,
    );
    await createFileTree(root, {
        [SQL_MIGRATION]: source,
        'gspot.toml': buildSandboxSettings(['sql'], { tables: `[sql]\ndialect = "${dialect}"\n` }),
        '.gspot/configurations/sql/sqlfluff.cfg': '[sqlfluff]\n',
        [executable]: '',
        ...buildPythonToolFiles('sqlfluff'),
    });
    await chmod(join(root, executable), EXECUTABLE_FILE);
}
