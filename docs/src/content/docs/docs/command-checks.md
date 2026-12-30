---
title: Custom checks
description: "A custom check runs your own command and includes its findings in the gspot report."
---

Add a `[[command_check]]` record to `gspot.toml` to tell gspot which files to pass to the command and how to read the result.

## Find old file names

Suppose you renamed `README.txt` to `README.md`. This check finds the old name in notes.
Save this Node.js script as `check-notes.mjs` in the `scripts` folder.

```javascript title="scripts/check-notes.mjs"
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const fix = args[0] === '--fix';
for (const file of fix ? args.slice(1) : args) {
    const text = readFileSync(file, 'utf8');
    if (!text.includes('README.txt')) continue;
    if (fix) {
        writeFileSync(file, text.replaceAll('README.txt', 'README.md'));
        continue;
    }
    for (const [index, line] of text.split(/\r?\n/).entries()) {
        if (!line.includes('README.txt')) continue;
        console.log(`${file}:${index + 1}: Use README.md.`);
        process.exitCode = 1;
    }
}
```

Add this record to `gspot.toml`.

```toml
[[command_check]]
id = "notes"
command = ["node", "scripts/check-notes.mjs", "{files}"]
exit_codes = [1]
paths = ["notes/**/*.txt"]
stage = "commit"
summary = "Finds references to the old README name."
help = "Use README.md in the note."
output = { format = "regex", pattern = '^(?<file>.+):(?<line>\d+): (?<message>.*)$', fixable = 'Use README\.md\.$' }
```

## How the command runs

Create `deploy.txt` in the `notes` folder with the text `See README.txt`. Run `gspot install` and then `gspot check --only notes`.

`paths` selects text files under `notes/`. gspot replaces `{files}` with one argument per file, including paths
with spaces. It starts the command directly. To start a separate process per file, use `{file}`.

## Read the output

```text title="Command output"
notes/deploy.txt:1: Use README.md.
```

The pattern extracts `file`, `line`, and `message`.
The report shows a finding on the first line. `fixable` matches the message that the fix command can correct.

- Exit 0 indicates a successful command. gspot still reports findings that identify a file or line.
- With `exit_codes = [1]`, exit 1 indicates findings. Other nonzero codes indicate a command error.
- If the tool fails or gspot cannot parse a required report, gspot exits with code 2.

A regular expression can also capture `column` and `rule`. A command that returns JSON can map fields by name.
See [output formats](/docs/reference/gspot-toml/#command_check.output.format).

## Add a fix command

The example accepts `--fix`. Add this line to the same `[[command_check]]` record.

```toml
fix = ["node", "scripts/check-notes.mjs", "--fix", "{files}"]
```

Run the fixer and check the diff. The file now says `See README.md` and the check passes.

```shell title="Fix and review the note"
gspot check --fix --only notes
git diff -- notes/deploy.txt
gspot check --only notes
```

The fixer changes the working tree. Stage the result after review.
See the [custom check settings](/docs/reference/gspot-toml/#command_check) for the other options.
