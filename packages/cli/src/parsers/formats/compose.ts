import { composeSchema } from '#cli/schemas/parsers.ts';
import { parseYamlFile } from '#cli/parsers/formats/yaml.ts';
import type { ComposeDeclaration } from '#cli/types/parsers.ts';

/**
List the services that a Compose file declares, each with its name and the path of the file.
*/
export function parseComposeFile(path: string, text: string): ComposeDeclaration[] {
    const document = parseYamlFile(path, text, composeSchema);
    const servicePairs = document.services === undefined ? [] : Object.entries(document.services);
    return servicePairs.map(([name, service]) => ({ name, path, service }));
}
