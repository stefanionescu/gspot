import type ts from 'typescript';
import { createRequire } from 'node:module';

/**
Require the TypeScript compiler when a caller first needs it. It takes a large part of the start time, so commands that
parse no TypeScript, JavaScript, or tsconfig file skip it.
*/
export const requireModule: (name: 'typescript') => typeof ts = createRequire(import.meta.url);
