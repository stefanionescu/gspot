import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import type { TEST_FRAMEWORKS, EARLY_RETURN_FRAMEWORKS } from '../config/testing.ts';

export type SuiteMember = {
    call: TSESTree.CallExpression;
    index: number;
    kind: TestCall['kind'];
    isAfter: boolean;
};

export type TableCall = TSESTree.CallExpression & { callee: TSESTree.CallExpression };

export type SimilarTest = {
    title: TSESTree.Node;
    body: TSESTree.Statement[];
    literals: Map<number, TSESTree.Literal>;
};

export type TitleScan = {
    source: TSESLint.SourceCode;
    path: Set<TSESTree.Node>;
    report: (node: TSESTree.Node) => void;
};

export type TestFramework = (typeof TEST_FRAMEWORKS)[number]['framework'];

export type SkipFramework = 'cypress' | 'jasmine' | 'jest' | 'vitest' | 'mocha' | 'playwright';

export type EarlyReturnFramework = (typeof EARLY_RETURN_FRAMEWORKS)[number];

export type TestOrigin = { name: string; module: string | undefined };

export type CalleeChain = { base: TSESTree.Identifier; modifiers: string[] };

export type TestCallee = TestOrigin & CalleeChain;

export type TestCall = TestCallee & {
    kind: 'test' | 'suite' | 'hook';
    callback: TSESTree.FunctionExpression | TSESTree.ArrowFunctionExpression | undefined;
};

export type QueryUse = { method: TSESTree.Identifier; isPresence: boolean };

export type UiFrameworks = { hasCypress: boolean; hasPlaywright: boolean };
