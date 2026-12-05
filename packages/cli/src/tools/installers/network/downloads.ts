import http from 'node:http';
import { createHash } from 'node:crypto';
import { GspotError } from '#cli/system/errors.ts';
import { MILLISECONDS_PER_SECOND } from '#cli/config/system.ts';
import { readEnvironmentVariable } from '#cli/system/environment.ts';
import type { ArchiveDownload, DownloadSession } from '#cli/types/tools.ts';
import { NETWORK_ADVICE, PROXY_VARIABLES, NODE_PROXY_ADVICE } from '#cli/config/tools/installers.ts';

async function readBoundedBody(
    response: Response,
    { url, name, limit }: Pick<ArchiveDownload, 'url' | 'name' | 'limit'>,
): Promise<Buffer> {
    const reader: ReadableStreamDefaultReader<Uint8Array> | undefined = response.body?.getReader();
    if (reader === undefined) throw new GspotError('install', `${url} sent no content for ${name}.`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) return Buffer.concat(chunks);
            size += value.length;
            if (size > limit) {
                await reader.cancel();
                throw new GspotError('install', `${url} exceeds the size limit for ${name}.`);
            }
            chunks.push(value);
        }
    } finally {
        reader.releaseLock();
    }
}

function readNetworkAdvice(): string {
    const isProxySet = PROXY_VARIABLES.some((name) => readEnvironmentVariable(name) !== undefined);
    return isProxySet && !('setGlobalProxyFromEnv' in http) ? NODE_PROXY_ADVICE : NETWORK_ADVICE;
}

export function prepareProxy(): void {
    if (PROXY_VARIABLES.every((name) => readEnvironmentVariable(name) === undefined)) return;
    if ('setGlobalProxyFromEnv' in http) http.setGlobalProxyFromEnv();
}

/**
Fetch a URL, and read the body of an OK response up to the byte limit of the request. The tool_timeout_seconds setting
and the cancel signal of the session end the fetch and the read. An OK response without a body, or with one past the
limit, throws.
*/
export async function readBoundedResponse(
    session: DownloadSession,
    request: Pick<ArchiveDownload, 'url' | 'name' | 'limit'>,
): Promise<{ ok: true; bytes: Buffer } | { ok: false; status: number }> {
    const signals = [AbortSignal.timeout(session.settings.tool_timeout_seconds * MILLISECONDS_PER_SECOND)];
    if (session.cancelSignal !== undefined) signals.push(session.cancelSignal);
    const response = await fetch(request.url, { signal: AbortSignal.any(signals) });
    if (response.ok) return { ok: true, bytes: await readBoundedBody(response, request) };
    await response.body?.cancel();
    return { ok: false, status: response.status };
}

/**
Download an archive, then check its SHA-256 value. A value that differs from the one the download names throws the
refusal of the download.
*/
export async function downloadArchive(session: DownloadSession, download: ArchiveDownload): Promise<Buffer> {
    prepareProxy();
    let bytes: Buffer;
    try {
        const response = await readBoundedResponse(session, download);
        if (!response.ok)
            throw new GspotError(
                'install',
                `Cannot download ${download.name} ${download.url} (HTTP ${String(response.status)}).`,
            );
        bytes = response.bytes;
    } catch (error) {
        session.cancelSignal?.throwIfAborted();
        if (error instanceof GspotError) throw error;
        throw new GspotError('install', `Cannot download ${download.name} ${download.url}. ${readNetworkAdvice()}`, {
            cause: error,
        });
    }
    if (createHash('sha256').update(bytes).digest('hex') !== download.sha256)
        throw new GspotError('install', download.refusal);
    return bytes;
}
