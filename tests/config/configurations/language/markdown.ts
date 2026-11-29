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
