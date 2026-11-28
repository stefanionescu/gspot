import { STRICT_TYPE_FLAGS } from '#tests/config/setup/languages.ts';

// html
export const INLINE_SCRIPT_PAGE = `<!doctype html>
<html lang="en">
<head><title>Shop</title></head>
<body>
<script>window.start();</script>
<button onclick="start()">Start</button>
<script type="application/json">{"name":"shop"}</script>
<script src="app.js"></script>
</body>
</html>
`;
export const SCRIPT_TYPE_CASES = [
    { type: 'text&#x2F;javascript', rules: ['inline-script', 'script-link'] },
    { type: 'text/plain', rules: [] },
    { type: ' Text/JavaScript ', rules: ['inline-script', 'script-link'] },
] as const;
export const URL_MARKUP_CASES = [
    { markup: '<a href="jav&#x61;script&colon;alert(1)">Link</a>', scheme: 'javascript:', columns: [4] },
    { markup: '<a href=" VbScRiPt:msgbox(1)">Link</a>', scheme: 'vbscript:', columns: [4] },
    { markup: '<a href="data:text/html;base64,PHNjcmlwdD4=">Link</a>', scheme: 'data:', columns: [4] },
    { markup: '<object data="data:image/svg+xml,example"></object>', scheme: 'data:', columns: [9] },
    { markup: '<a href="/page" title="javascript: is a scheme">Link</a>', scheme: '', columns: [] },
    { markup: '<img src="data:image/svg+xml,example" alt="Image">', scheme: '', columns: [] },
    { markup: '<a href="data:text/plain,example" download>Download</a>', scheme: '', columns: [] },
] as const;

// markdown
export const MARKDOWN_FENCE_CASES = [
    {
        name: 'a YAML fence beside one that parses',
        markdown: '```yaml\nvalue: [\n```\n\n```yaml\nvalue: accepted\n```\n',
        lines: [2],
    },
    {
        name: 'TSX and JSONC alongside invalid JSON',
        markdown: `\`\`\`tsx
export const panel = <div>Hello</div>;
\`\`\`

\`\`\`jsonc
{ // accepted comment
 "enabled": true,
}
\`\`\`

\`\`\`json
{ // rejected comment
 "enabled": true
}
\`\`\`
`,
        lines: [12],
    },
    {
        name: 'JSON and TOML',
        markdown: `\`\`\`json
{"a": 1}
\`\`\`

\`\`\`toml
key =
\`\`\`

\`\`\`text
not code {
\`\`\`
`,
        lines: [6],
    },
    { name: 'unclosed TSX', markdown: '```tsx\nexport const panel = <div>Hello;\n```', lines: [2] },
    { name: 'fixed JSX', markdown: '```jsx\nexport const panel = <div>Hello</div>;\n```', lines: [] },
    {
        name: 'a Bash fence that does not parse',
        markdown: '```bash\nif then\n```\n',
        lines: [2],
    },
    {
        name: 'a Bash fence that parses',
        markdown: '```bash\nprintf "%s\\n" "Hello"\n```\n',
        lines: [],
    },
    {
        name: 'a Bash fence with placeholder arguments',
        markdown: '```bash\ncp <source> <target>\n```\n',
        lines: [],
    },
    {
        name: 'fragments: elided code, an object member, a call signature, and a type',
        markdown: `\`\`\`ts
const useStore = create((set) => ({
  // ...
\`\`\`

\`\`\`js
increment: () => set((state) => ({ count: state.count + 1 })),
\`\`\`

\`\`\`ts
useShallow<T, U = T>(selectorFn: (state: T) => U): (state: T) => U
\`\`\`

\`\`\`ts
{ count: number; increment: () => void }
\`\`\`

\`\`\`ts
const count = ;
\`\`\`
`,
        lines: [19],
    },
] as const;

// sql checks
// Lines 7 to 10 fill variables or the function result. Column 20 of line 9 sits inside a nested query.
export const FILLING_QUERIES_FUNCTION = `CREATE FUNCTION app.load(p_now timestamptz) RETURNS TABLE (a timestamptz, b timestamptz) LANGUAGE plpgsql AS $$
DECLARE
    v_config app.config;
    v_count integer;
    v_max integer;
BEGIN
    SELECT c.* INTO v_config FROM app.config AS c;
    SELECT count(*), max(x.n) INTO v_count, v_max FROM app.items AS x;
    SELECT (SELECT max(y.n) + 1 FROM app.items AS y) INTO v_max;
    RETURN QUERY SELECT p_now, p_now;
END $$;
`;
// The INTO target in the middle of the query leaves a gap in the copy, at column 16.
export const INTO_GAP_FUNCTION = `CREATE FUNCTION app.find(p_id uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
    v_id uuid;
BEGIN
    SELECT x.id INTO v_id FROM app.items AS x WHERE x.id = p_id;
    RETURN v_id;
END $$;
`;
export const BODY_LINT_COPY_LINE = '    update app.items set seen = true where id = NEW.id;';
export const BODY_LINT_FUNCTION = `CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    update app.items set seen = true where id = NEW.id;
    RETURN NEW;
END $$;
`;
const ROWS_FROM_JOIN_SQL = `SELECT
    o.id,
    r.variant_id
FROM app.orders AS o
LEFT JOIN ROWS FROM (jsonb_to_recordset(o.variants) AS (variant_id UUID)) WITH ORDINALITY AS r (variant_id, n) ON TRUE;`;
// Each case holds the text that SQLFluff read and one finding on it.
export const SQLFLUFF_MISREAD_CASES = [
    {
        name: 'no LT01 at the space between ANY and its bracket',
        text: 'WHERE t.id = ANY (p_ids)',
        finding: { rule: 'LT01', line: 1, column: 17 },
        kept: false,
    },
    {
        name: 'no LT06 at the space between EXISTS and its bracket',
        text: 'SELECT EXISTS (SELECT 1)',
        finding: { rule: 'LT06', line: 1, column: 14 },
        kept: false,
    },
    {
        name: 'LT06 at the space between a function and its bracket',
        text: 'SELECT count (x)',
        finding: { rule: 'LT06', line: 1, column: 13 },
        kept: true,
    },
    {
        name: 'LT01 away from a keyword bracket',
        text: 'WHERE t.id = ANY (p_ids)',
        finding: { rule: 'LT01', line: 1, column: 1 },
        kept: true,
    },
    {
        name: 'no ST05 on a LATERAL subquery that reads the row before it through a nested CTE',
        text: 'SELECT o.id, l.n\nFROM app.orders AS o\nLEFT JOIN LATERAL (\n    WITH x AS (SELECT k.n FROM app.pick(o.id) AS k)\n    SELECT x.n FROM x\n) AS l ON TRUE;',
        finding: { rule: 'ST05', line: 3, column: 11 },
        kept: false,
    },
    {
        name: 'ST05 on a LATERAL subquery that reads only a parameter',
        text: 'SELECT o.id, l.n\nFROM app.orders AS o\nLEFT JOIN LATERAL (SELECT i.n FROM app.items AS i WHERE i.id = p_id) AS l ON TRUE;',
        finding: { rule: 'ST05', line: 3, column: 11 },
        kept: true,
    },
    {
        name: 'no CP02 on the ROWS of a ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'CP02', line: 5, column: 11 },
        kept: false,
    },
    {
        name: 'no AM08 on a join of ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'AM08', line: 5, column: 1 },
        kept: false,
    },
    {
        name: 'no RF01 on a reference to the alias of a ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'RF01', line: 3, column: 5 },
        kept: false,
    },
    {
        name: 'RF01 on a reference to another table of a statement with ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'RF01', line: 2, column: 5 },
        kept: true,
    },
    {
        name: 'CP02 outside the lines of a ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'CP02', line: 4, column: 6 },
        kept: true,
    },
    {
        name: 'ST05 on a subquery that is not LATERAL',
        text: 'SELECT o.id, c.n\nFROM app.orders AS o\nCROSS JOIN (SELECT 1 AS n) AS c;',
        finding: { rule: 'ST05', line: 3, column: 12 },
        kept: true,
    },
] as const;

// tsc
export const REFERENCE_BUILD_RESULTS = [
    { scope: '', status: 'passed' as const, findings: [] },
    { scope: 'app', status: 'failed' as const, findings: [{ file: 'app/src/main.ts', rule: 'TS2322' }] },
    { scope: 'neighbor', status: 'failed' as const, findings: [{ file: 'neighbor/source.ts', rule: 'TS18047' }] },
];

// typescript
export const ALL_LEVEL_OPTION_FINDINGS = [
    { file: 'tsconfig.json', rule: 'noImplicitReturns' },
    { file: 'tsconfig.json', rule: 'noPropertyAccessFromIndexSignature' },
] as const;
export const DEFAULT_LEVEL_TSCONFIG = {
    compilerOptions: {
        strict: true,
        noUncheckedIndexedAccess: true,
        exactOptionalPropertyTypes: true,
        noImplicitOverride: true,
        noFallthroughCasesInSwitch: true,
    },
} as const;
export const STRICT_OFF_FINDINGS = [
    {
        file: 'tsconfig.json',
        rule: 'strict',
    },
] as const;
export const STRICT_TSCONFIG_TEXT = JSON.stringify({ compilerOptions: STRICT_TYPE_FLAGS });
