---
title: Restrict imports
description: "Order application layers, check an import in both directions and allow only the dependencies a layer needs."
---

Define which folders can import code from each other.

## Write the rules in order

Start with the code that other layers use. A rule can import its own files and files from earlier rules.
In this example the application uses the core library.

```toml title="gspot.toml"
[[import_rule]]
name = "core"
paths = ["src/core/**"]

[[import_rule]]
name = "app"
paths = ["src/app/**"]
```

The app can use an order from the core library. The library cannot import the app.

```typescript title="src/app/page.ts"
import { order } from '../core/order.ts';
```

Reversing the import breaks the rule.

```typescript title="src/core/order.ts"
import { page } from '../app/page.ts';
```

Run `gspot install` to write the configs and install the ESLint plugin. Check both files from the project root.

```shell title="Check the imports"
gspot check --only javascript/eslint src/core/order.ts src/app/page.ts
```

For Python and Swift, run `gspot check --only structure/import-rules`.

A pattern like `src/app/**` also matches stylesheets. Use `src/app/**/*.{ts,tsx}` to cover only those code files.
Review a change that widens access with [`gspot/weakenings`](/docs/gspot-toml/#changes-that-need-a-reason).

## Every code file belongs to a rule

After you declare import rules, `structure/import-rules` reports code files that no rule covers.
The coverage check skips test files, tool configs, local ESLint plugin modules, mise tasks,
`javascript.script_files`, Node.js scripts with a shebang and files under `.gspot/`.

A file outside the rules can still have other restrictions. At level `all`, only test files can import test files.

## Allow a rule that comes later

Use `can_import` for dependencies that the default order cannot express. It replaces the list of earlier
layers. The layer can still import its own files.

For example, if `plugins` needs `sdk` but no other layer, add this record to a project with an `sdk` rule.

```toml
[[import_rule]]
name = "plugins"
paths = ["src/plugins/**"]
can_import = ["sdk"]
```

## Modules that the host provides

If a host application supplies modules at runtime, list those modules in `externals` and explain why.

```toml
[javascript]
externals = { value = ["../../scripts/app.js"], reason = "ComfyUI serves its frontend modules." }

[python]
externals = { value = ["folder_paths", "comfy"], reason = "ComfyUI provides these modules at run time." }
```

A Python name also covers its submodules. For a JavaScript external, TypeScript still needs a declaration file that
describes its types.

## Python

The check reads `import`, `from ... import` and relative imports.
For packages outside the scope folder or `src/`, set `python.import_folders`.
Imports with no matching local module count as third-party dependencies.

```toml
[[import_rule]]
name = "domain"
paths = ["src/shop/domain/**"]

[[import_rule]]
name = "adapters"
paths = ["src/shop/adapters/**"]
```

With these rules, `from shop.adapters import db` in a file of `domain` gets a finding.

## Swift

Swift imports name modules. gspot reads SwiftPM targets from `Package.swift` and Xcode targets from the
project file. It skips external modules such as `Foundation`.

Files in the same target can use a type without importing it. gspot also checks the first use in each file
of a top-level type that exactly one layer declares.

```toml
[[import_rule]]
name = "models"
paths = ["Sources/Models/**"]

[[import_rule]]
name = "views"
paths = ["Sources/Views/**"]
```

With these rules, a file of `models` that names a `CartView` struct from a file of `views` gets a finding, with or
without an `import` line.

The check matches names. It skips ambiguous declarations, names hidden by a local type or generic parameter,
and types it cannot parse. It can miss inferred types or flag a framework type that shares a local name.
Separate Swift targets let the compiler enforce module boundaries.

## Replace import-linter contracts

List layers in dependency order. To keep layers independent, leave each out of the other's `can_import` list.
For a contract that needs import-linter, run `lint-imports` as a [command check](/docs/command-checks/).

## Keep relative imports inside a folder

At level `all`, `gspot/import-boundaries` checks relative imports in JavaScript and TypeScript.
An import can have permission to cross layers and still need an alias.

For example, make each feature folder a boundary.

```toml
[javascript]
import_boundaries = ["src/features/*"]
```

If `@/*` maps to `src/*`, an account page can import a session through the alias.

```typescript title="src/features/account/page.ts"
// Before the fix
import { session } from '../auth/session.ts';
```

```shell title="Apply the fix"
gspot check --fix src/features/account/page.ts
```

Review the rewritten import.

```typescript title="src/features/account/page.ts"
import { session } from '@/features/auth/session.ts';
```
