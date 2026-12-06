import { expect } from 'bun:test';

export async function captureRejection(promise: Promise<unknown>): Promise<Error> {
    try {
        await promise;
    } catch (error) {
        if (error instanceof Error) return error;
        throw new Error(`The promise rejected with a value that is not an error: ${String(error)}`, { cause: error });
    }
    throw new Error('The promise resolved, and a rejection was expected.');
}

/**
Build a matcher from the fields that a test expects. A plain object matches an object that holds at least its fields,
nested objects included. An array matches an array of the same length, element by element. Any other value, a matcher
too, matches as it is. The compiler checks an object against the fields of `T`, and a list against the fields of its
elements. A call that names no type and finds none in its context, as the nested calls, takes any shape.
*/
export function matchFields<T>(
    shape: NoInfer<
        unknown extends T
            ? unknown
            : T extends ReadonlyArray<infer Element>
              ? ReadonlyArray<Partial<Element>>
              : Partial<T>
    >,
): T;
export function matchFields(shape: unknown): unknown {
    if (Array.isArray(shape)) return shape.map((element: unknown) => matchFields(element));
    if (typeof shape !== 'object' || shape === null || Object.getPrototypeOf(shape) !== Object.prototype) return shape;
    const fields = Object.entries(shape).map(([name, value]) => [name, matchFields(value)] as const);
    const matcher: unknown = expect.objectContaining(Object.fromEntries(fields));
    return matcher;
}
