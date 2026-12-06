// The live variables of the test process. Every other test file reads and sets them here, so this file is the one
// place that names process.env.
export const environment = process.env;

function setEnvironmentVariables(
    environment: Record<string, string | undefined>,
    changes: Readonly<Record<string, string | undefined>>,
): void {
    for (const [name, value] of Object.entries(changes)) {
        if (value === undefined) Reflect.deleteProperty(environment, name);
        else environment[name] = value;
    }
}

export function overrideEnvironment(variables: Record<string, string | undefined>): Disposable {
    const previous = Object.fromEntries(Object.keys(variables).map((name) => [name, process.env[name]]));
    setEnvironmentVariables(process.env, variables);
    return {
        [Symbol.dispose]: () => {
            setEnvironmentVariables(process.env, previous);
        },
    };
}
