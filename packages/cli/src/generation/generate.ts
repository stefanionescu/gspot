import { hash } from 'node:crypto';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { RuleFile } from '#cli/types/generation.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import type { ConfigTargets } from '#cli/types/manifests.ts';
import { listHookNames } from '#cli/tools/installers/hooks.ts';
import type { Session, Generation } from '#cli/types/tools.ts';
import { buildConfigs } from '#cli/generation/configs/build.ts';
import { buildToolProjects } from '#cli/tools/project-files.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { GSPOT_FOLDER, NODE_PROGRAM } from '#cli/config/system.ts';
import { buildHookFiles } from '#cli/generation/builders/hooks.ts';
import { listWrittenPaths } from '#cli/generation/configs/paths.ts';
import { listTestChecks } from '#cli/generation/builders/ci/jobs.ts';
import { SWIFT_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { readRuleFiles } from '#cli/generation/builders/rule-files.ts';
import { findBlockSpan } from '#cli/parsers/formats/managed-blocks.ts';
import { TOOL_NODE, TOOL_PROJECTS } from '#cli/config/tools/installers.ts';
import { buildGithubWorkflow } from '#cli/generation/builders/ci/github.ts';
import { buildGitlabWorkflow } from '#cli/generation/builders/ci/gitlab.ts';
import { buildPointerFieldEdits } from '#cli/generation/configs/pointers.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { listProjectInstallLines } from '#cli/generation/builders/ci/installs.ts';
import { hasTopHeading, buildAgentsBlock } from '#cli/generation/builders/agents.ts';
import { findMiseFilePin, readRootMiseFiles } from '#cli/repository/projects/pin.ts';
import { buildBunScannerEdits } from '#cli/configurations/general/dependencies/bunfig.ts';
import { AGENTS_FILE, GITATTRIBUTES_FILE, DEFAULT_JSON_INDENT } from '#cli/config/parsers/formats.ts';

import {
    LFS_FILTER,
    FILTER_ATTRIBUTE,
    MISE_SHARED_FILES,
    GENERATED_ATTRIBUTE,
    GIT_ATTRIBUTES_BLOCK,
    ATTRIBUTE_GLOB_CHARACTERS,
    ATTRIBUTE_QUOTED_CHARACTERS,
} from '#cli/config/repository/files.ts';

function addWorkflow(session: Session, generated: Generation): void {
    const { settings, scopes } = session;
    if (settings.ci?.enabled !== true) return;
    // CI runs gspot and the package managers with the Node.js that the root mise files pin, so that it runs what the
    // developers run. It leaves out the local mise files, which CI never has, so that every machine writes the same
    // workflow. When the other files pin none, CI runs them with the Node.js that gspot is tested with.
    const version = findMiseFilePin(readRootMiseFiles(session.root, MISE_SHARED_FILES), [NODE_PROGRAM])?.version;
    const node = version === undefined ? TOOL_NODE : `${NODE_PROGRAM}@${version}`;
    generated.files.push(
        (settings.ci.provider === 'github' ? buildGithubWorkflow : buildGitlabWorkflow)({
            version: cliPackage.version,
            node,
            packageManager: session.packageManager,
            setupCommand: settings.ci.setup_command,
            projectInstall: settings.ci.setup_command === undefined ? listProjectInstallLines(session, node) : [],
            operatingSystems: isConfigurationSelected(scopes, SWIFT_CONFIGURATION) ? ['linux', 'macos'] : ['linux'],
            testChecks: listTestChecks(session),
        }),
    );
}

function formatAttributePath(path: string): string {
    const escaped = path.replaceAll(ATTRIBUTE_GLOB_CHARACTERS, (character) => `\\${character}`);
    const pattern = `/${escaped}`;
    if (!ATTRIBUTE_QUOTED_CHARACTERS.test(pattern)) return pattern;
    const quoted = pattern.replaceAll('\\', '\\\\').replaceAll('"', String.raw`\"`);
    return `"${quoted}"`;
}

function addManagedBlocks(session: Session, rules: RuleFile[], generated: Generation, configs: ConfigTargets): void {
    const { settings, cache } = session;
    const generatedLines = listWrittenPaths(session, configs).map(
        (path) => `${formatAttributePath(path)} ${GENERATED_ATTRIBUTE}`,
    );
    generated.blocks.push({ path: GITATTRIBUTES_FILE, body: [GIT_ATTRIBUTES_BLOCK, ...generatedLines].join('\n') });
    if (!settings.rule_files.enabled) return;
    const bytes = readOptionalBytes(cache, AGENTS_FILE, AGENTS_FILE);
    const agents = (bytes === undefined ? undefined : decodeCachedText(cache, bytes, AGENTS_FILE)) ?? '';
    const span = findBlockSpan(AGENTS_FILE, agents);
    const agentsText = span === undefined ? agents : agents.slice(0, span.start) + agents.slice(span.end);
    const block = buildAgentsBlock({
        hasOwnTitle: hasTopHeading(agentsText),
        startCommand: session.startRunner.command,
        hooksEnabled: settings.hooks.enabled,
        files: rules,
    });
    generated.blocks.push({ path: AGENTS_FILE, body: block });
}

export function buildGeneratedFiles(session: Session): Generation {
    const { settings } = session;
    const generated: Generation = {
        files: [
            {
                path: GSPOT_PATHS.gitignore,
                content: TOOL_PROJECTS.flatMap(({ folder }) =>
                    folder === undefined ? [] : [`${folder.slice(GSPOT_FOLDER.length + 1)}/\n`],
                ).join(''),
            },
        ],
        blocks: [],
        managedKeys: [],
    };
    const configs = buildConfigs(session);
    const [failure] = configs.failures.values().flatMap((failures) => failures.values());
    if (failure !== undefined) throw failure;
    generated.files.push(...configs.files);
    generated.managedKeys.push(
        ...buildBunScannerEdits(session),
        ...buildPointerFieldEdits(session, generated.files, configs),
    );
    generated.files.push(
        ...(settings.hooks.enabled
            ? buildHookFiles(session.startRunner, listHookNames(session.configuredChecks), {
                  hasLfsFiles: session.repository.attributes
                      .values()
                      .some((attributes) => attributes[FILTER_ATTRIBUTE] === LFS_FILTER),
              })
            : []),
        ...buildToolProjects(session),
    );
    addWorkflow(session, generated);
    const rules = readRuleFiles(session);
    generated.files.push(...rules.map(({ target: path, content }) => ({ path, content })));
    addManagedBlocks(session, rules, generated, configs);
    generated.files = generated.files.toSorted((left, right) => compareText(left.path, right.path));
    const digests = Object.fromEntries(
        generated.files.map(({ path, content }) => [path, `sha256:${hash('sha256', content)}`]),
    );
    generated.files.push({
        path: GSPOT_PATHS.outputs,
        content: `${JSON.stringify(digests, null, DEFAULT_JSON_INDENT)}\n`,
    });
    return generated;
}
