import { join, posix } from 'node:path';
import type { Session } from '#cli/types/tools.ts';
import { readText } from '#cli/system/files/reads.ts';
import { createCopy } from '#cli/engine/copies/files.ts';
import type { PositionedYaml } from '#cli/types/parsers.ts';
import { restoreCommandPaths } from '#cli/engine/results.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { parseYamlPositions } from '#cli/parsers/formats/yaml.ts';
import { parseBashScript } from '#cli/parsers/code/bash/script.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { PRIVATE_FILE, GIT_METADATA_NAME } from '#cli/config/system.ts';
import type { WorkflowShapeHit } from '#cli/types/configurations/infrastructure.ts';
import type { CheckCode, CheckResult, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { WORKFLOW_SHAPE_EXPLANATIONS } from '#cli/configurations/infrastructure/github-actions/explanations.ts';
import { isMap, isSeq, isAlias, isScalar, type Scalar, type YAMLMap, type Document, parseDocument } from 'yaml';

import {
    ACTION_FILES,
    GITHUB_FOLDER,
    FLOATING_RUNNER,
    TEST_RETRY_FLAGS,
    SECRET_EXPRESSION,
    TEST_RETRY_ACTIONS,
    WORKFLOW_EXPRESSION,
    WORKFLOW_SHAPE_RULES,
    ENCODED_DOLLAR_SUFFIX,
    PULL_REQUEST_TRIGGERS,
    SELF_REFERENCE_PREFIX,
    SELF_REPOSITORY_MARKER,
    UPLOAD_ARTIFACT_ACTION,
    WORKFLOW_SHAPE_MESSAGES,
} from '#cli/config/configurations/github-actions.ts';

function listStepReferences(steps: unknown): unknown[] {
    if (!isSeq(steps)) return [];
    const mappings = steps.items.filter(isMap);
    return mappings.map((step) => step.get('uses', true));
}

function listWorkflowReferences(document: Document): unknown[] {
    const references: unknown[] = [];
    const jobs = document.get('jobs', true);
    if (isMap(jobs)) {
        for (const { value: job } of jobs.items) {
            if (!isMap(job)) continue;
            references.push(job.get('uses', true), ...listStepReferences(job.get('steps', true)));
        }
    }
    references.push(...listStepReferences(document.getIn(['runs', 'steps'], true)));
    return references;
}

function replaceReference(text: string, reference: Scalar): string {
    const token = reference.srcToken;
    if (token === undefined || !('source' in token)) return text;
    const start =
        token.type === 'block-scalar'
            ? Math.max(
                  token.offset,
                  ...token.props.map((prop) => ('source' in prop ? prop.offset + prop.source.length : token.offset)),
              )
            : token.offset;
    const replaced = token.source.replace(
        SELF_REPOSITORY_MARKER,
        (_, prefix: string, marker: string) =>
            prefix + (marker === '$' ? '.' : marker.replace(ENCODED_DOLLAR_SUFFIX, '2e')),
    );
    return text.slice(0, start) + replaced + text.slice(start + token.source.length);
}

function replaceSelfReferences(text: string): string {
    const document = parseDocument(text, { keepSourceTokens: true });
    if (document.errors.length > 0 || !isMap(document.contents)) return text;
    let replaced = text;
    for (const value of listWorkflowReferences(document)) {
        const reference = isAlias(value) ? value.resolve(document) : value;
        if (
            !isScalar(reference) ||
            typeof reference.value !== 'string' ||
            !reference.value.startsWith(SELF_REFERENCE_PREFIX)
        )
            continue;
        replaced = replaceReference(replaced, reference);
    }
    return replaced;
}

function listTriggers(document: Document): string[] {
    const triggers = document.get('on', true);
    if (isScalar(triggers)) return [String(triggers.value)];
    if (isSeq(triggers)) return triggers.items.filter(isScalar).map((trigger) => String(trigger.value));
    return isMap(triggers) ? triggers.items.map((pair) => String(pair.key)) : [];
}

function findKey(map: YAMLMap, name: string): Scalar | undefined {
    return map.items.map((pair) => pair.key).find((key): key is Scalar => isScalar(key) && key.value === name);
}

function listFlagHits(job: YAMLMap): WorkflowShapeHit[] {
    const hits: WorkflowShapeHit[] = [];
    const flag = findKey(job, 'continue-on-error');
    if (flag !== undefined && job.get('continue-on-error') !== false)
        hits.push({ kind: 'continueOnError', node: flag });
    return hits;
}

function listStepHits(step: YAMLMap): WorkflowShapeHit[] {
    const run = step.get('run', true);
    const uses = step.get('uses');
    return [
        ...listFlagHits(step),
        ...(isScalar(run) && String(run.value).includes(WORKFLOW_EXPRESSION)
            ? [{ kind: 'runExpression' as const, node: run }]
            : []),
        ...(typeof uses === 'string' && TEST_RETRY_ACTIONS.some((action) => uses.startsWith(`${action}@`))
            ? [{ kind: 'testRetry' as const, node: findKey(step, 'uses') as Scalar }]
            : []),
        ...(typeof uses === 'string' &&
        uses.startsWith(UPLOAD_ARTIFACT_ACTION) &&
        !step.hasIn(['with', 'retention-days'])
            ? [{ kind: 'retention' as const, node: findKey(step, 'uses') as Scalar }]
            : []),
    ];
}

function listJobHits(name: Scalar, job: YAMLMap): WorkflowShapeHit[] {
    const runner = job.get('runs-on', true);
    const steps = job.get('steps', true);
    return [
        ...(job.has('uses') || job.has('timeout-minutes') ? [] : [{ kind: 'timeout' as const, node: name }]),
        ...(isScalar(runner) && FLOATING_RUNNER.test(String(runner.value))
            ? [{ kind: 'latestRunner' as const, node: runner }]
            : []),
        ...listFlagHits(job),
        ...(isSeq(steps) ? steps.items.filter(isMap).flatMap((step) => listStepHits(step)) : []),
    ];
}

function listSecretHits(document: Document & { contents: YAMLMap }): WorkflowShapeHit[] {
    const environment = document.contents.get('env', true);
    if (!isMap(environment)) return [];
    return environment.items.flatMap(({ value }) =>
        isScalar(value) && SECRET_EXPRESSION.test(String(value.value))
            ? [{ kind: 'workflowSecret' as const, node: value }]
            : [],
    );
}

function listRunScripts(jobs: unknown): Scalar[] {
    if (!isMap(jobs)) return [];
    return jobs.items.flatMap(({ value: job }) => {
        const steps = isMap(job) ? job.get('steps', true) : undefined;
        if (!isSeq(steps)) return [];
        return steps.items.filter(isMap).flatMap((step) => {
            const run = step.get('run', true);
            return isScalar(run) ? [run] : [];
        });
    });
}

function isTestRetry(tokens: Array<string | undefined>): boolean {
    const words = tokens.filter((token) => token !== undefined);
    return words.some((word, index) => {
        const runner = posix.basename(word);
        if (!Object.hasOwn(TEST_RETRY_FLAGS, runner)) return false;
        const flags: readonly string[] = TEST_RETRY_FLAGS[runner as keyof typeof TEST_RETRY_FLAGS];
        return words
            .slice(index + 1)
            .some((argument) => flags.some((flag) => argument === flag || argument.startsWith(`${flag}=`)));
    });
}

/**
Report each `run:` script that pipes a download into a shell or runs a test runner with its retry flag, with the Bash
parser of bash/safety. A block scalar starts its script on the line after `run:`.
*/
async function listRunFindings(
    session: Session,
    path: string,
    runs: Scalar[],
    findPosition: PositionedYaml['findPosition'],
): Promise<CheckFinding[]> {
    const found = await Promise.all(
        runs.map(async (run) => {
            const { forms, commands } = await parseBashScript(String(run.value), session);
            const { line } = findPosition(run.range?.[0]);
            const start = line - (run.type === 'BLOCK_LITERAL' || run.type === 'BLOCK_FOLDED' ? 0 : 1);
            const hits = [
                ...forms
                    .filter(({ form }) => form === 'curl-pipe-shell')
                    .map((form) => ({ kind: 'downloadRun' as const, line: form.line })),
                ...commands
                    .filter((command) => isTestRetry([command.name, ...command.arguments]))
                    .map((command) => ({ kind: 'testRetry' as const, line: command.line })),
            ];
            return hits.map((hit) => ({
                file: path,
                line: start + hit.line,
                rule: WORKFLOW_SHAPE_RULES[hit.kind],
                message: WORKFLOW_SHAPE_MESSAGES[hit.kind],
            }));
        }),
    );
    return found.flat();
}

function listCancelHits(concurrency: unknown): WorkflowShapeHit[] {
    if (!isMap(concurrency)) return [];
    const cancel = concurrency.get('cancel-in-progress', true);
    return isScalar(cancel) && cancel.value === true ? [{ kind: 'cancelOutsidePullRequests', node: cancel }] : [];
}

/**
Report a pull request workflow with no `concurrency` group, and a literal `cancel-in-progress: true`, at the top or in a
job, in a workflow that also runs outside pull requests. An expression can limit the cancel to pull requests, so it
passes.
*/
function listConcurrencyHits(document: Document & { contents: YAMLMap }): WorkflowShapeHit[] {
    const triggers = listTriggers(document);
    const group = findKey(document.contents, 'concurrency');
    const anchor = findKey(document.contents, 'on') ?? (document.contents.items[0]?.key as Scalar);
    const isPullRequestRun = triggers.some((trigger) => PULL_REQUEST_TRIGGERS.has(trigger));
    const isOtherRun = triggers.some((trigger) => !PULL_REQUEST_TRIGGERS.has(trigger));
    const jobs = document.get('jobs', true);
    const groups = [
        document.contents.get('concurrency', true),
        ...(isMap(jobs)
            ? jobs.items.map(({ value }) => (isMap(value) ? value.get('concurrency', true) : undefined))
            : []),
    ];
    return [
        ...(isPullRequestRun && group === undefined ? [{ kind: 'pullRequestConcurrency' as const, node: anchor }] : []),
        ...(isOtherRun ? groups.flatMap((concurrency) => listCancelHits(concurrency)) : []),
    ];
}

/**
Runs actionlint. If a workflow or action uses a $/ reference, checks a copy with that reference changed to ./.
*/
async function checkActionlint(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    const replacements = new Map<string, string>();
    const actionFiles = new Map(
        [
            ...planned.files,
            ...session.repository.files.filter((file) => ACTION_FILES.includes(posix.basename(file.path))),
        ].map((file) => [file.path, file]),
    );
    for (const file of actionFiles.values()) {
        const source = readText(session.cache, file.path);
        const replaced = replaceSelfReferences(source);
        if (replaced !== source) replacements.set(file.path, replaced);
    }
    if (replacements.size === 0) return runCommandCheck(session, planned);
    using scratch = await createCopy(session, [
        ...new Set([
            ...session.repository.files.filter((file) => file.path.startsWith(GITHUB_FOLDER)).map((file) => file.path),
            ...actionFiles.keys(),
        ]),
    ]);
    mkdirSync(join(scratch.path, GIT_METADATA_NAME));
    for (const [path, source] of replacements) {
        const target = join(scratch.path, path);
        chmodSync(target, PRIVATE_FILE);
        writeFileSync(target, source);
    }
    const result = await runCommandCheck({ ...session, root: scratch.path }, planned);
    return restoreCommandPaths(result, scratch.path, session.root);
}

async function checkWorkflowShape(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const findings = await Promise.all(
        planned.files.map(async ({ path }) => {
            const text = readText(session.cache, path);
            const { documents, findPosition } = parseYamlPositions(text);
            const document = documents.length === 1 ? documents[0] : undefined;
            if (document?.errors.length !== 0 || !isMap(document.contents)) return [];
            const source = text.split('\n');
            const jobs = document.get('jobs', true);
            const jobHits = isMap(jobs)
                ? jobs.items.flatMap(({ key, value }) => (isScalar(key) && isMap(value) ? listJobHits(key, value) : []))
                : [];
            const workflow = document as Document & { contents: YAMLMap };
            const runFindings = await listRunFindings(session, path, listRunScripts(jobs), findPosition);
            const shapeFindings = [...listConcurrencyHits(workflow), ...listSecretHits(workflow), ...jobHits].flatMap(
                ({ kind, node }) => {
                    const { line } = findPosition(node.range?.[0]);
                    const previous = source.slice(0, line - 1).at(-1);
                    if (kind === 'continueOnError' && previous?.trimStart().startsWith('#') === true) return [];
                    return [
                        {
                            file: path,
                            line,
                            rule: WORKFLOW_SHAPE_RULES[kind],
                            message: WORKFLOW_SHAPE_MESSAGES[kind],
                        },
                    ];
                },
            );
            return [...shapeFindings, ...runFindings];
        }),
    );
    return findings.flat();
}

export const GITHUB_ACTIONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'github-actions/actionlint': { run: checkActionlint },
    'github-actions/workflow-shape': { check: checkWorkflowShape, explanations: WORKFLOW_SHAPE_EXPLANATIONS },
};
