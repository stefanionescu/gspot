import { buildRunCache } from '#cli/system/cache.ts';
import type { Repository } from '#cli/types/repository.ts';
import { readRepository, listRepositoryFiles } from '#cli/repository/read.ts';

export async function readTestRepository(root: string): Promise<Repository> {
    const cache = buildRunCache(root);
    return readRepository(cache, await listRepositoryFiles(cache), { generatedPaths: [], scopes: [] });
}
