import pLimit from 'p-limit';
import { availableParallelism } from 'node:os';

// Command checks, fixers, and code checks share this pool, so that together they start no more processes at once than
// it allows.
export const limitProcess = pLimit(availableParallelism());
