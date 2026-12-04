import type { ErrorCode, TextPosition } from '#cli/types/system.ts';

export class GspotError extends Error {
    readonly code: ErrorCode;

    readonly line: number | undefined;

    readonly column: number | undefined;

    constructor(code: ErrorCode, message: string, options?: ErrorOptions & Partial<TextPosition>) {
        super(message, options);
        this.name = 'GspotError';
        this.code = code;
        this.line = options?.line;
        this.column = options?.column;
    }
}

export class CheckStop extends Error {
    readonly status: 'skipped' | 'missing' | 'error';

    readonly skipCause: 'condition' | 'replaced' | undefined;

    constructor(
        status: CheckStop['status'],
        note: string,
        options?: ErrorOptions & { skipCause?: 'condition' | 'replaced' },
    ) {
        super(note, options);
        this.name = 'CheckStop';
        this.status = status;
        this.skipCause = options?.skipCause;
    }
}

export function hasErrorCode(error: unknown, code: string): boolean {
    return error instanceof Error && 'code' in error && error.code === code;
}
