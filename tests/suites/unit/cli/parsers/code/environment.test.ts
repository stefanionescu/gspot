import { test, expect } from 'bun:test';
import { parseSource } from '#cli/parsers/code/grammars.ts';
import { ENVIRONMENT_REFERENCE_LISTERS, listJavascriptEnvironmentReferences } from '#cli/parsers/code/environment.ts';

test('JSX text is not an environment read and destructuring records the original property', async () => {
    const reads = await listJavascriptEnvironmentReferences(
        'App.tsx',
        'const view = <p>process.env.FAKE</p>; const { API_KEY: key, [dynamic]: value, ...rest } = process.env;',
        [],
    );
    expect(reads.map(({ key }) => key)).toStrictEqual(['API_KEY']);
});

test.each(['App.vue', 'App.VUE'])(
    'the JSX script blocks of %s preserve their environment read locations',
    async (path) => {
        const reads = await listJavascriptEnvironmentReferences(
            path,
            '<p>process.env.FAKE</p>\n<script lang="tsx">const x = <p>process.env.TEXT</p>;\nconst y = process.env.ACTUAL;\n</script>',
            [],
        );
        expect(reads.map(({ key, line }) => ({ key, line }))).toStrictEqual([{ key: 'ACTUAL', line: 3 }]);
    },
);

test.each([
    ['process.env.ALPHA', 'ALPHA'],
    ["process.env['BRAVO']", 'BRAVO'],
    ['process.env[`CHARLIE`]', 'CHARLIE'],
    ['Bun.env.DELTA', 'DELTA'],
    ['import.meta.env.ECHO', 'ECHO'],
    ["Deno.env.get('FOXTROT')", 'FOXTROT'],
    ["selectSettingToEdit('GOLF')", 'GOLF'],
    ['const { HOTEL = 1 } = process.env', 'HOTEL'],
    ["const { 'INDIA': india } = process.env", 'INDIA'],
])('%s reads %s', async (source, key) => {
    const reads = await listJavascriptEnvironmentReferences('app.ts', source, ['selectSettingToEdit']);
    expect(reads.map((read) => read.key)).toStrictEqual([key]);
});

test.each(['process.env[name]', 'process.env[`KEY_${suffix}`]'])('%s names no variable', async (source) => {
    expect(await listJavascriptEnvironmentReferences('app.ts', source, [])).toStrictEqual([]);
});

test('Python reads use the preceding import binding and decode literal escapes', async () => {
    using tree = await parseSource(
        'python',
        'import os\nfirst = os.getenv("API\\x5fKEY")\nos = object()\nsecond = os.getenv("IGNORED")\n',
    );
    expect(
        ENVIRONMENT_REFERENCE_LISTERS.python(tree.rootNode, {
            environmentFunctions: [],
            readerVariables: new Set(),
        }).map(({ key }) => key),
    ).toStrictEqual(['API_KEY']);
});

test('Python parameters and unpacked names shadow the imported environment reader only in their scope', async () => {
    using tree = await parseSource(
        'python',
        `from os import getenv

def by_parameter(getenv: object):
    return getenv("PARAMETER")

def by_unpacking():
    other, getenv = inputs
    return getenv("UNPACKED")

def live():
    return getenv("API_KEY")

value = getenv("PORT")
`,
    );
    const reads = ENVIRONMENT_REFERENCE_LISTERS.python(tree.rootNode, {
        environmentFunctions: [],
        readerVariables: new Set(),
    });
    expect(reads.map(({ key, line }) => ({ key, line }))).toStrictEqual([
        { key: 'API_KEY', line: 11 },
        { key: 'PORT', line: 13 },
    ]);
});
