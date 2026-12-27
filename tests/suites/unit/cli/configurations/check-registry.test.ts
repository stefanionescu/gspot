import { test, expect } from 'bun:test';
import { readConfigurations } from '#cli/manifests/read.ts';
import { checkGeneratorOutputs } from '#cli/configurations/generator-outputs.ts';
import { CHECK_CODE, selectCheckCode } from '#cli/configurations/check-registry.ts';
import { GENERATOR_OUTPUT_EXPLANATIONS } from '#cli/config/configurations/shared.ts';

test('every shipped check without a command has runnable code', () => {
    const checks = readConfigurations()
        .values()
        .flatMap((configuration) => configuration.checks)
        .toArray();
    const missing = checks.filter(
        (check) =>
            check.command === undefined &&
            selectCheckCode(check)?.check === undefined &&
            selectCheckCode(check)?.run === undefined,
    );
    expect(missing.map((check) => check.id)).toStrictEqual([]);
});

test('every registered check code belongs to a shipped check', () => {
    const shipped = new Set(
        readConfigurations()
            .values()
            .flatMap((configuration) => configuration.checks)
            .map((check) => check.id),
    );
    expect(Object.keys(CHECK_CODE).filter((id) => !shipped.has(id))).toStrictEqual([]);
});

test('the registered implementation takes precedence over generator outputs', () => {
    const id = 'postgres/constraint-names';
    const selected = selectCheckCode({ id, generator_outputs: [{ kind: 'path', path: 'schema.sql' }] });
    expect(selected?.check).toBeFunction();
    expect(selected).toBe(CHECK_CODE[id]);
});

test('a generator without its own check uses the shared check and explanations', () => {
    const check = selectCheckCode({ id: 'custom/schema', generator_outputs: [{ kind: 'path', path: 'generated.ts' }] });
    expect(check?.check).toBe(checkGeneratorOutputs);
    expect(check?.explanations).toBe(GENERATOR_OUTPUT_EXPLANATIONS);
    expect(selectCheckCode({ id: 'another/schema', generator_outputs: [{ kind: 'path', path: 'schema.ts' }] })).toBe(
        check,
    );
});

test('an ordinary command needs no registered check', () => {
    expect(selectCheckCode({ id: 'openapi/spectral' })).toBeUndefined();
});
