import { STRICT_TYPE_FLAGS } from '#tests/config/setup/languages.ts';

// tsc
export const REFERENCE_BUILD_RESULTS = [
    { scope: '', status: 'passed' as const, findings: [] },
    { scope: 'app', status: 'failed' as const, findings: [{ file: 'app/src/main.ts', rule: 'TS2322' }] },
    { scope: 'neighbor', status: 'failed' as const, findings: [{ file: 'neighbor/source.ts', rule: 'TS18047' }] },
];

// typescript
export const ALL_LEVEL_OPTION_FINDINGS = [
    { file: 'tsconfig.json', rule: 'noImplicitReturns' },
    { file: 'tsconfig.json', rule: 'noPropertyAccessFromIndexSignature' },
] as const;
export const DEFAULT_LEVEL_TSCONFIG = {
    compilerOptions: {
        strict: true,
        noUncheckedIndexedAccess: true,
        exactOptionalPropertyTypes: true,
        noImplicitOverride: true,
        noFallthroughCasesInSwitch: true,
    },
} as const;
export const STRICT_OFF_FINDINGS = [
    {
        file: 'tsconfig.json',
        rule: 'strict',
    },
] as const;
export const STRICT_TSCONFIG_TEXT = JSON.stringify({ compilerOptions: STRICT_TYPE_FLAGS });
