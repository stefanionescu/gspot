export const BROKEN_MDX_FENCE = {
    files: {
        'guide.mdx': `import Panel from "./Panel.jsx";

# Guide

<Panel />

\`\`\`json
{broken
\`\`\`
`,
    },
    findings: [{ file: 'guide.mdx', line: 8, rule: 'syntax' }],
} as const;
export const MARKDOWN_FENCE_CASES = [
    {
        name: 'an omitted argument list beside a broken call',
        markdown: `\`\`\`javascript
send(...);
\`\`\`

\`\`\`javascript
send(;
\`\`\`
`,
        lines: [6],
    },
    {
        name: 'a YAML fence beside one that parses',
        markdown: `\`\`\`yaml
value: [
\`\`\`

\`\`\`yaml
value: accepted
\`\`\`
`,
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
    {
        name: 'unclosed TSX',
        markdown: `\`\`\`tsx
export const panel = <div>Hello;
\`\`\``,
        lines: [2],
    },
    {
        name: 'fixed JSX',
        markdown: `\`\`\`jsx
export const panel = <div>Hello</div>;
\`\`\``,
        lines: [],
    },
    {
        name: 'a Bash fence that does not parse',
        markdown: `\`\`\`bash
if then
\`\`\`
`,
        lines: [2],
    },
    {
        name: 'a Bash fence that parses',
        markdown: `\`\`\`bash
printf "%s\\n" "Hello"
\`\`\`
`,
        lines: [],
    },
    {
        name: 'a Bash fence with placeholder arguments',
        markdown: `\`\`\`bash
cp <source> <target>
\`\`\`
`,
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
