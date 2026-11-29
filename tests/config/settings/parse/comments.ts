export const FIELD_COMMENT_CASES = [
    {
        name: 'first ignore',
        source: '# Root owner\nlevel="all"\n',
        target: `level="all"
[[ignore]]
check="docs/links"
paths=["docs/**"]
reason="Private documentation"
`,
        expected: `# Root owner
level="all"

[[ignore]]
check = "docs/links"
paths = ["docs/**"]
reason = "Private documentation"
`,
    },
    {
        name: 'unowned prose before deleted key',
        source: `level="all"

# Free regional note

# Second regional note

tool_timeout_seconds=600 # Deleted inline

# Hooks owner
[hooks]
enabled=true
`,
        target: `level = "all"

[hooks]
enabled = true
`,
        expected: `level="all"

# Free regional note

# Second regional note


# Hooks owner
[hooks]
enabled=true
`,
    },
    {
        name: 'maps dotted and blank lines',
        source: `# schema note
# Root
level="all" # Level inline
# Dotted hook
hooks.enabled=true

# Z scope
[[scope]]
path="z/app"

# A check
[[command_check]]
id="a/task"
command=["bun","task.ts"]
paths=["src/**"]
stage="manual"
summary="Old task" # Summary inline

# A scope
[[scope]]
path="a/app"
`,
        target: `level="all"
hooks.enabled=true
[[scope]]
path="z/app"
[[scope]]
path="a/app"
[[command_check]]
id="a/task"
command=["bun","task.ts"]
paths=["src/**"]
stage="manual"
summary="Changed task"
`,
        expected: `# schema note
# Root
level="all" # Level inline
# Dotted hook
hooks.enabled=true

# Z scope
[[scope]]
path="z/app"

# A check
[[command_check]]
id="a/task"
command=["bun","task.ts"]
paths=["src/**"]
stage="manual"
summary="Changed task" # Summary inline

# A scope
[[scope]]
path="a/app"
`,
    },
];
