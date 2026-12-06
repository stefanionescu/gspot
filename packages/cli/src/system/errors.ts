import type { ErrorCode, MissingKind, TextPosition } from '#cli/types/system.ts';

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

    readonly missing: MissingKind | undefined;

    constructor(
        status: CheckStop['status'],
        note: string,
        options?: ErrorOptions & { skipCause?: 'condition' | 'replaced'; missing?: MissingKind | undefined },
    ) {
        super(note, options);
        this.name = 'CheckStop';
        this.status = status;
        this.skipCause = options?.skipCause;
        this.missing = options?.missing;
    }
}
