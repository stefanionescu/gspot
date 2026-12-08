import { posix } from 'node:path';
import { GLOB_EXCLUSION } from '#cli/config/system.ts';
import { listRuleFiles } from '#cli/manifests/read.ts';
import type { Configuration, RuleFileReference } from '#cli/types/manifests.ts';
import { SWIFT_TEST_TAG, SWIFT_IMPORT_TAG, SWIFT_TEST_TARGET_TAG } from '#cli/config/parsers/code.ts';
import { GSPOT_PATHS, SHEBANG_TAG, DETECTION_LABELS, DETECTION_TAG_LABELS } from '#cli/config/manifests.ts';

function formatListCondition(kind: keyof typeof DETECTION_LABELS, patterns: readonly string[]): string | undefined {
    const names = patterns
        .filter((name) => !GLOB_EXCLUSION.test(name))
        .map((name) => (name.startsWith(SHEBANG_TAG) ? name.slice(SHEBANG_TAG.length) : name));
    if (names.length === 0) return undefined;
    const excepted = patterns
        .filter((name) => GLOB_EXCLUSION.test(name))
        .map((name) => name.replace(GLOB_EXCLUSION, ''));
    const [one, many] = DETECTION_LABELS[kind];
    const listed = new Intl.ListFormat('en', { type: 'disjunction' }).format(names.map((name) => `\`${name}\``));
    let except = '';
    if (excepted.length > 0) {
        const exceptions = new Intl.ListFormat('en', { type: 'disjunction' }).format(
            excepted.map((name) => `\`${name}\``),
        );
        except = `, except ${exceptions}`;
    }
    return `${names.length === 1 ? one : many} ${listed}${except}`;
}

function formatTag(tag: string): string {
    if (tag === SWIFT_TEST_TAG) return 'a Swift test file';
    if (tag === SWIFT_TEST_TARGET_TAG) return 'a `Package.swift` with a test target';
    if (tag.startsWith(SWIFT_IMPORT_TAG)) return `a Swift file that imports \`${tag.slice(SWIFT_IMPORT_TAG.length)}\``;
    const label = DETECTION_TAG_LABELS[tag];
    if (label === undefined) throw new Error(`No text describes the detection tag ${tag}.`);
    return label;
}

function formatTagConditions(tags: readonly string[]): string[] {
    const shebangs = formatListCondition(
        'tags',
        tags.filter((tag) => tag.startsWith(SHEBANG_TAG)),
    );
    const others = tags.filter((tag) => !tag.startsWith(SHEBANG_TAG)).map((tag) => formatTag(tag));
    return [...(shebangs === undefined ? [] : [shebangs]), ...others];
}

/**
Describe detection evidence and exclusions with the same vocabulary in help and documentation. A negated path pattern
and the absent dependencies read as exceptions, not as evidence.
*/
export function formatDetectionConditions(detect: Configuration['detect']): {
    conditions: string[];
    exclusions: string[];
} {
    const conditions = Object.entries(detect).flatMap(([kind, patterns]) => {
        if (kind === 'absent_dependencies') return [];
        if (kind === 'tags') return formatTagConditions(detect.tags);
        if (Array.isArray(patterns)) {
            const condition = formatListCondition(kind as keyof typeof DETECTION_LABELS, patterns);
            return condition === undefined ? [] : [condition];
        }
        return Object.entries(patterns).map(
            ([path, pattern]) => `a file \`${path}\` whose text matches the regular expression \`${pattern}\``,
        );
    });
    const dependencies = new Intl.ListFormat('en', { type: 'disjunction' }).format(
        detect.absent_dependencies.map((name) => `\`${name}\``),
    );
    const exclusions = detect.absent_dependencies.length === 0 ? [] : [`unless the scope depends on ${dependencies}`];
    return { conditions, exclusions };
}

export function listRuleReferences(configuration: Configuration): RuleFileReference[] {
    const files = listRuleFiles(configuration);
    return files.map(({ path }) => {
        const condition = configuration.rules[path];
        const detection =
            condition === undefined ? { conditions: [], exclusions: [] } : formatDetectionConditions(condition);
        return { path: posix.join(GSPOT_PATHS.rules, path), ...detection };
    });
}
