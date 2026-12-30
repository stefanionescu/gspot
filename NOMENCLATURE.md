# Names in gspot

Use this vocabulary in the CLI, the ESLint plugin, the site, the build tasks, and the tests. Give a value the same
name from its declaration to its last use. A function that receives a `PlannedCheck` calls it `planned`, for example.

- Choose the name of the thing. Add a qualifier when two values play different roles, as in `rootScope` and `scope`.
- Use `before` and `after` for two states of the same value. Use `left` and `right` for a comparison.
- Use singular names for items and plural names for collections. A collection of `path` values is `paths`.
- Keep the spelling a library, file format, or command requires at its boundary. A DOM event listener takes `signal`.
  Pass a cancellation signal through application code as `cancelSignal`.
- Search the [source index](#source-index) before introducing a term. Reuse a function that already does the job.
  When a name changes, update its declaration, type, parameters, callers, tests, examples, and index entry together.
- Apply the same terms to local variables, test data, documentation, and settings. Keep tool names and external
  option names at the boundary. Keep `test_runs` on the settings record. Use `runs` for the list of SQL test runs.

## Files and projects

| Name            | Meaning                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------- |
| `root`          | Absolute path of the folder gspot works in. A staged run can use a temporary copy.            |
| `workTree`      | Original checkout when the run uses a separate copy.                                          |
| `cwd`           | Folder a command runs in.                                                                     |
| `folder`        | Path to a directory.                                                                          |
| `path`          | Location of an entry. A tracked path is relative to `root`.                                   |
| `file`          | One file record. A `TrackedFile` includes its path, kind and tags.                            |
| `fileSystem`    | A `FileSystem` that reads, writes and removes entries under a root.                           |
| `contents`      | A `FileContents` record with bytes, permissions and any link flag.                            |
| `bytes`, `text` | Original bytes and decoded text. An `offset` counts from zero in the indicated unit.          |
| `range`         | Start and end offsets. Include the start and exclude the end.                                 |
| `repository`    | Files, attributes and Git information read from the user's repository.                        |
| `scope`         | Part of the repository with its own selection of configurations and settings.                 |
| `scopePath`     | Path of a scope from the root. The root scope uses the empty string.                          |
| `revision`      | A saved Git state. The index holds staged contents and the working tree includes local edits. |

Use `convertToPosixPath` for native separators. A backslash in a POSIX name stays literal. Use `getParentFolder`
for the folder of a repository path. Use `findLocalPath` when a path outside a folder needs a separate result.

## Settings and tools

| Name                | Meaning                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `configuration`     | One group of checks, rules, tools and files for a subject such as PostgreSQL.                                |
| `manifest`          | Declaration of what a configuration ships.                                                                   |
| `config`            | One `ConfigFile` record from the manifest. A `configuration` can supply many such files.                     |
| `settings`          | Project choices in `gspot.toml`. Use `scopeSettings` for the resolved settings of one scope.                 |
| `table`             | A TOML table. A `key` names one entry. A `keyPath` locates an entry through nested tables and array indexes. |
| `availableSettings` | Settings the selected configurations expose.                                                                 |
| `override`          | Settings for matching files.                                                                                 |
| `schema`            | Runtime description of accepted input.                                                                       |
| `builder`           | Code that constructs generated content. A `writer` emits content in a specific format.                       |
| `tool`              | A program that a check uses. A `pin` specifies the version.                                                  |
| `folders`           | The `root` and `cwd` for running a tool or reading its output.                                               |
| `program`           | Executable name or path. `ProgramPaths` gives the paths found by a search and any failure.                   |
| `search`            | Inputs for locating a tool. An `inspection` records the result, version and availability.                    |
| `install`           | Inputs for installing tools.                                                                                 |
| `command`           | An executable and its arguments. `launchCommand` is the command after program lookup.                        |
| `commandArguments`  | Arguments after the executable name, in order.                                                               |
| `callArguments`     | Values passed to a function or procedure. A call record stores them in `arguments`.                          |

Use `manifestCommand` for the command as written in a manifest and `plannedCommand` for the command after coverage
selection. Pass `planned.check` or `planned` to `getRequiredCommand` to choose which one to read.

## Checks and results

| Name        | Meaning                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| `session`   | Repository, scopes, settings, tools and caches for one invocation.                                      |
| `cache`     | Work that readers reuse in a run. `toolCache` can use the original checkout while `cache` reads a copy. |
| `selection` | Paths and revisions to compare. A trigger can start a check that reads more files.                      |
| `check`     | Definition of one operation that gspot runs by ID. `CheckCode` holds the functions that run or fix it.  |
| `rule`      | One condition a check can report. A tool such as SQLFluff can report many rules.                        |
| `stage`     | When a check runs. A `skip` gives the cause and note when it does not run.                              |
| `planned`   | A `PlannedCheck` with its scope, inputs, command and any skip. Use `plannedChecks` for the collection.  |
| `finding`   | A problem with an optional rule and location. Lines and columns in reports start at one.                |
| `ignore`    | A recorded exception with a reason.                                                                     |
| `edit`      | Replacement text and the range it replaces.                                                             |
| `fixer`     | Code that proposes or applies edits. The `drafts` hold the proposed file contents.                      |
| `result`    | Outcome of one operation. A `CheckResult` belongs to one check.                                         |
| `report`    | Results for the run. A `RunReport` lists them in the public `checks` field.                             |
| `code`      | Exit status of a process. In a JSON report `exitCode` gives the status of the run.                      |

## SQL

| Name               | Meaning                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------- |
| `migration`        | One versioned file. Its `statements` run in source order.                                                     |
| `statement`        | A parsed SQL statement. A `step` pairs it with its source and position in a run.                              |
| `source`           | SQL text with a way to find the position in the file it came from. A single position is an `origin`.          |
| `body`             | The code of a routine or a `DO` block. A `query` is one query or expression inside the body.                  |
| `LintQuery`        | SQL with the file offsets and blank ranges a linter needs.                                                    |
| `PlpgsqlQuery`     | A query inside PL/pgSQL with the branches and loops that control it.                                          |
| `positional`       | A query assigns values by position. A generic record takes the column names from the query.                   |
| `routine`          | A PostgreSQL function or procedure. Its `signature` distinguishes overloads.                                  |
| `operator`         | An operation whose `leftarg` and `rightarg` types select its function. A prefix operator has only `rightarg`. |
| `CreatedTarget`    | A database name and its kind. A `SqlTarget` specifies what a reference can match.                             |
| `parameter`        | An input or output in a routine definition. An `argument` supplies a value at a call.                         |
| `declaration`      | One named database object and its lifetime. Its `id` survives a rename.                                       |
| `caller`           | The routine, job, trigger or statement making a reference. A `target` describes what it needs.                |
| `lookup`           | A target, its origin and the names visible on the search path. A `match` records the result.                  |
| `relation`         | A table or view. A `row` belongs to a relation. A `column` names a value in that row.                         |
| `trigger`          | A trigger on a relation for one event. A `write` can fire that trigger.                                       |
| `triggerArguments` | Strings passed to the trigger function through `TG_ARGV`.                                                     |
| `runtimeRoutines`  | Routines the check revisits at each call because the caller supplies a value or a temporary table.            |
| `state`            | Objects, rights and pending changes visible at a point in the replay.                                         |
| `trace`            | The steps and observations of one replay. A rollback restores the state and keeps earlier observations.       |
| `run`              | One SQL test run. Its `setup` prepares the schema. Each `case` starts from that same schema.                  |

Use `findStandardBody` for `RETURN` and `BEGIN ATOMIC`. Use `findDollarBody` for linting at file offsets.
Use `findQuotedBody` to map a decoded single-quoted or dollar-quoted body back to its source.
Use `listSqlReferences` to classify names for SQLFluff and `listSqlUses` to follow dependencies.
Keep the SQL readers in [parsers/code/sql](packages/cli/src/parsers/code/sql/).
The [dependency checks](packages/cli/src/configurations/database/postgres/checks/dependencies/) apply database rules to those results.

## Names by subject

- Keep `JavaScript` and `TypeScript` together in names such as `JavaScriptBlock` and `isTypeScriptFile`.
  Use the lowercase names `javascript` and `typescript` for the configurations.
- Use `configuration` for what gspot enables and `tool` for what it runs. SQL and TypeScript are languages.
  Astro is a framework. React is a library. PostgreSQL is a database. Cloudflare and Supabase are platforms.
  Docker and GitHub Actions belong under infrastructure.
- Write `PostgreSQL` for the database. Keep `postgres` in configuration names, check IDs, dialects, and paths.
  Keep library names such as `Postgres.js` and the names of external APIs.
- An integration connects gspot to a language, framework, library, database, platform, or infrastructure tool.
  A guide shows how to use it. The reference lists the configuration's settings, tools, and checks.
- Use `blankText` to keep line breaks and offsets when hiding text. Use `maskSqlTokens` when SQL checks need
  to hide the line breaks inside a token too.
- In ESLint, use `context` for the rule context and `source` for the source code. A `node` can be any syntax node.
  A `call` is a call expression. Use `CallNode` when a constructor call also qualifies. A `testCall` describes the
  test framework, modifiers, and callback. Keep the listener names ESLint requires.
- On the site, a `page` has a `route`. A `heading` identifies a section. Its `link` in the contents list names that section.
  Use `gspot` alone for the home page tab and `Page name | gspot` for other tabs. Keep punctuation in `Next.js` and `gspot.toml`.
- In tests, a `sandbox` owns the temporary project. A `sample` holds the input, expected findings, and correction.
  Use `failed` for the failing run, `corrected` for the run after repairing the input, and `fixed` for the result
  of `--fix`.
- Use `runGspot` to test the CLI in process and `spawnGspot` to run it in a child process.
  Use `parseRunResult` to read a CLI report and `parsePassingReport` when every selected check must pass.

## Functions and files

- `get` looks up a value in memory. `read` accesses a file, Git, the environment, a process, or the network.
- `find` searches for one optional match. `list` returns the matches. `select` chooses among options. `detect` infers a fact.
- `parse` turns text into data. `decode` reads encoded input. `serialize` produces file text. `format` produces text for people.
- `build` constructs a value in memory. `create` makes a resource. `write` stores data. `print` sends text to the terminal.
- `validate` returns problems. `assert` throws on invalid input. `check` runs a check that reports findings.
- `open` obtains a resource such as a session. Its owner keeps it open for its users and disposes of it afterwards.
- `run` starts a command or step. `spawn` starts a child process. `apply` changes state using a decision or edit.
- `set` assigns a field. `add` and `remove` change membership in memory. `delete` removes a file or a persisted record.
- `record` keeps an observation for a later check. `report` adds a finding. `replay` applies changes in source order.
- `compare` orders two values. `match` compares data against a pattern or signature and returns the match.
  Use `is` for state, `has` for presence and `can` for capability.
- `prepare` sets up a workflow. `reset` restores its starting state. `refresh` updates a view from its source.
- Keep `create` for resources and callbacks whose API specifies that name, including ESLint's `create(context)`.
  Keep the argument spelling a third-party API requires, including `args` in PostgreSQL parse nodes.
- Name a file for the subject its callers need. Use lower case with hyphens for TypeScript files and PascalCase for Astro components.
  A unit test follows its source path and adds `.test` before the extension.
- In TypeScript use `camelCase` for variables and functions, `PascalCase` for types and `UPPER_SNAKE_CASE` for fixed module data.
  Treat acronyms as words, as in `parseHttpUrl`.

## Source index

- [Command line](#command-line)
- [Package scripts](#package-scripts)
- [ESLint plugin](#eslint-plugin)
- [Website](#website)
- [Test support](#test-support)
- [Test functions](#test-functions)

Paths start at the folder above each list. A dot marks a nested declaration. A question mark indicates an
optional parameter or a default. A method names its owner. Identical signatures in one file share an entry.

The index includes TypeScript, Astro, and JavaScript files. It covers test helpers and settings.
A path on its own has no named function, type, or module value. Search the file for local variables, anonymous
callbacks, and test titles. The root settings files `eslint.config.mjs` and `prettier.config.mjs` have no named
declarations. The plugin entry in `packages/eslint-plugin/plugin.d.ts` declares `plugin`.

The shell entry points are `main()` in `.mise/tasks/build/cli` and `main(suite, shard?, ...arguments)` in
`.mise/tasks/test`. The tasks for `build:eslint-plugin`, `setup`, `docs:audit`, and `docs:deploy` run their commands directly.

## Command line

`packages/cli/src`

```text
bin.ts
    value commandArguments  runtimeError
commands/add.ts
    ADD_COMMAND.parse({ arguments: commandArguments, flags: { scope: scopePath }, cwd })  runAddCommand(options)
commands/check/annotations.ts
    beginCheckReport()  formatAnnotations(json)
commands/check/check.ts
    CHECK_COMMAND.parse({ arguments: commandArguments, flags, cwd })  assertCheckSelection(options, flags)
    assertHookFlags(flags, hook)  assertMessageSelection(options, paths)
    assertReadableMessageFile({ cwd, messageArgument })  assertStagedFlags(options, flags)
    formatMessageArgument(typed, cwd)  runCheckCommand({ root, ...options })
    runCheckSelection(root, options, cancelSignal)  runPushSelection(root, options, cancelSignal)
    selectOnlyStage({ only, hook })
commands/check/fixes.ts
    formatFixes(fixes)  printFailedFixers(fixes, { verbose })
commands/check/push.ts
    buildPushReport(pushed, revisions, cancelSignal, revisionCount)
    checkRevisionTree(root, options, cancelSignal, { revision, cleanHead })  formatUncheckedRefs(pushed, report)
    readCleanHead(root, pushed, cancelSignal)  runPushCheck(root, options, cancelSignal)
    runRevisionCheck(root, options, cancelSignal, checked)
commands/check/report.ts
    formatCheck(result, { verbose })  formatCheckTail(result)  formatComparison(comparison)
    formatFinding(finding, { verbose })  formatFindings(result, { verbose })  formatHelpLines(findings, result)
    formatIgnores(report, { verbose })  formatIncompleteCounts({ checks }, worst)  formatLocation(finding)
    formatMissingChecks(checks)  formatMissingGroup(note, missing)  formatReportLine(result, tail)
    formatRunReport(report, { verbose, canceled = false, startCommand })  formatSummary(report)
    formatUnstagedChanges(report)  formatVerboseLines({ command, stack })  listWorstStatuses(checks)
commands/check/staged.ts
    assertSetupStaged(root, cancelSignal)  runStagedCheck(root, options, cancelSignal)
commands/check/tree.ts
    addMissingToolsNote(report, revision)  assertHookChecks(options, commandChecks?)
    assertNamedChecks(session, options)  buildRunOptions(session, options, run)
    formatLevelNote(id, report, session)  formatTreeReport(session, { report, fixes }, { verbose, canceled })
    listLevelSkippedChecks(session, { only = [] })  listMatchingFiles(session, cwd, path, files)
    readSelection(session, options, cancelSignal)  runTreeCheck(treeFolder, options, cancelSignal, revision?)
    selectArgumentPaths(session, options, changed)  warnMissingHooks(session, revision)
commands/doctor.ts
    value DOCTOR_COMMAND
    formatDoctorReport(report, states)  formatToolVersion(inspection)  formatTools(inspections)
    listCommandPrograms(session)  listDoctorNotes(session, mismatch)  listInstallLines(programs, states)
    listMissingEnvironments(session)  listToolsWithoutMise(session)  readCiState(session)  readCommandTools(session)
    readScopeTools(session)  runDoctorCommand({ root })
commands/edits.ts
    SETUP_INPUT.parse({ flags: { from, configurations, level }, cwd })  assertSettingEditable(key, scopePath)
    buildUnchangedResult(summary, notes?)  formatConfigurationChange({ action, changed, where, unchanged, state })
    hasReleasedSharedKeys(before, after)  listEmptySettingNotes(previous, session)
    listReleasedKeyNotes(previous, session, fileSystem)  readConfigurationEditContext(options, selecting?)
    readEditContext(root, selecting?)  readSettingsEditContext({ root, cwd, scopePath }, selecting?)
    selectSettingToEdit(context, key)  writeSettingsEdit(context, options)
commands/explain/check.ts
    buildCheckExplanation(session, checkId, cwd)  buildCheckFacts(found, session, cwd)
    buildCheckOrigin({ check, configuration }, session)  formatCheckExplanation(facts)  formatCheckIgnore(ignore)
    formatRepositoryUse(facts)  listCheckIgnores(session, checkId, cwd)  listInstalledRuleFiles(check, session)
    listToolSettings(configuration, toolName)
commands/explain/configuration.ts
    buildConfigurationExplanation(session, name)  formatRemovals(removed)  listConfigurationRemovals(session, name)
commands/explain/explain.ts
    EXPLAIN_COMMAND.parse({ arguments: commandArguments, flags: { verbose }, cwd })
    buildSubjectExplanation(session, { subject, cwd })  formatUnknownSubject(session, subject)
    runExplainCommand(input)
commands/explain/path.ts
    buildPathExplanation(session, subject, cwd)  buildPathFacts(session, file, cwd)
    formatPathExplanation(explanation)  formatRemedy(session, file, levelOnChecks, cwd)  formatUncheckedKind(file)
commands/explain/rule.ts
    buildRuleDocFacts(docs, { verbose })  formatLintRuleLines(facts)  formatRuleCommand(check, code, identifier)
    readLintRuleFacts(root, { check, code }, identifier, { verbose, session })
    readRuleExplanation(root, checkId, identifier, options)
commands/explain/setting.ts
    buildSettingExplanation(session, key)  findSessionSetting(session, key)
    formatChangeLines(key, setting, scopeSetting)  formatReasonLines(setting, { shipped, inherited })
    formatReasonOption(setting)  formatSettingScope(key, setting, scopeSetting)  readShippedSetting(key)
commands/ignore.ts
    IGNORE_COMMAND.parse({ arguments: commandArguments, flags: { reason, rule, paths }, cwd })
    assertDocumentedRule(session, { check, rule })  assertNoCheckPaths(context, paths)
    assertSelectorsMatch(context, selectors)  buildIgnorePaths(options, context)
    formatIgnoreSummary(options, paths)  runIgnoreCommand(options)  selectIgnoredRuleCode(check, rule)
commands/init/init.ts
    value INIT_COMMAND
    installInitTools(root, { planned, applied }, cancelSignal)
    runInitCommand({ root, level, template, configurations })
commands/init/report.ts
    formatConflictingConfigs(summary)  formatDetectedTools(summary)  formatDetection(summary)
    formatRow(label, names)  formatUncheckedFiles(summary)
commands/install.ts
    INSTALL_COMMAND.run({ root })  runInstallCommand(root, cancelSignal)
commands/list.ts
    LIST_COMMAND.run({ arguments: commandArguments, root })  buildConfigurationsResult(session)
    buildSettingRows(settings, scopes)  buildSettingsResult(session)  formatCheckStates(checks)
    formatScopeGroup(scopes)  formatValueLines(value)  listCheckStates(session, configuration, plannedChecks)
commands/remove.ts
    REMOVE_COMMAND.parse({ arguments: commandArguments, flags: { reason, scope: scopePath }, cwd })
    assertRemovable(names, kept)  runRemoveCommand(options)
commands/scan/report.ts
    buildCategories(findings)  buildCost({ session, report, toolBytes })  buildScanReport(input)
    canIgnoreRule({ check, rule })  formatExample({ file, line, check, rule, message })  formatRuleRows(rules)
    formatScanText(report)  formatTotals({ totals })  listChecksNotRun({ checks })  listNextSteps(planned, options)
    listPinCommands({ pinPath, session })  listSections(report)  listTopRules(findings)  selectCategory({ check })
commands/scan/scan.ts
    SCAN_COMMAND.run({ root, template, level, configurations })  listCodeRunners(session)
    runScanCommand(root, options, cancelSignal)
commands/set.ts
    SET_COMMAND.parse({ arguments: commandArguments, flags: { reason, scope: scopePath }, cwd })
    assertLintRules(edit, key, change)  assertReason(context)  buildSettingChange(edit, options)
    findToolRulesCheck(edit, key, change)  formatMissingReason({ options, change, previous })
    formatPreviousValue(previous)  formatSettingChange(change, context)  runSetCommand(options)
commands/unignore.ts
    UNIGNORE_COMMAND.parse({ arguments: commandArguments, flags: { rule, paths }, cwd })
    formatIgnoreTarget(options)  listEverywhereNotes(check, everywhere)  runUnignoreCommand(options)
commands/unset.ts
    UNSET_COMMAND.parse({ arguments: commandArguments, flags: { scope: scopePath }, cwd })
    formatUnsetSummary(key, keys, scopePath)  runUnsetCommand(options)
config/commands/check.ts
    value ANNOTATION_ESCAPES  ANNOTATION_MESSAGE_CHARACTERS  ANNOTATION_PROPERTY_CHARACTERS  CANCELED_RUN_MESSAGE
    value CHECK_LIST_SYNTAX  CHECK_STATUS_COLORS  CHECK_STOPPED_MESSAGE  COMMIT_FILE_MESSAGE  EMPTY_CHECKS_MESSAGE
    value EMPTY_PUSH_MESSAGE  FINDINGS_SHOWN  FIXER_ERROR_PREFIX  FIX_LABEL  FIX_SENTENCE  GITHUB_ACTIONS_VARIABLE
    value GITHUB_ANNOTATION_LIMIT  HELP_LABEL  HOOK_REFUSAL_CAUSES  INSTALL_REMINDER  MISSING_HOOKS_MESSAGE
    value NOTE_LABEL  NOTE_STATUSES  NOTHING_STAGED_MESSAGE  NO_PENDING_REFS  PUSH_STDIN_MESSAGE  RERUN_LABEL
    value SENTENCE_END  STAGED_BASE_MESSAGE  STAGED_FIX_MESSAGE  STAGE_SETUP_MESSAGE  STANDARD_INSTALL_HELP
    value STATUS_LABEL_WIDTH  SUMMARY_STATUSES  UNCHANGED_FIX_MESSAGE  UNSTAGED_STATE  UNSTAGED_TOOLS_NOTE
config/commands/edits.ts
    value ADDED_ACTION  ADD_REMOVE_MESSAGE  CHECK_PLACEHOLDER  ENTRY_REASON_MESSAGE  IGNORE_UNIGNORE_MESSAGE
    value MANAGED_KEYS_NOTE  NO_CHECK_IGNORE_TEXTS  PREVIOUS_VALUE_LENGTH  REASON_IGNORE_RULES  REMOVED_ACTION
    value REPAIRED_FILES_MESSAGE  SCOPE_ROOT_MESSAGE  SELECTED_STATE  UNSELECTED_STATE
config/commands/help.ts
    value BASE_OPTION  CHECK_ARGUMENT  CODE_MARK  COMMAND_HELP  CONFIGURATIONS_ARGUMENT  CONFIGURATIONS_OPTION
    value FROM_OPTION  HOOK_OPTION  KEYS_ARGUMENT  LEVEL_OPTION  ONLY_OPTION  PATHS_ARGUMENT  PATHS_OPTION
    value REASON_OPTION  REMOVED_SETTINGS_NOTE  RULE_ARGUMENT  RULE_OPTION  SCOPE_HELP  SCOPE_OPTION
    value SETTING_ARGUMENT  SETUP_OPTION_HELP  SKIP_OPTION  SUBJECT_ARGUMENT  VALUES_ARGUMENT
config/commands/lookup.ts
    value ALL_PATHS_TEXT  AVAILABLE_HEADING  BINARY_ELIGIBLE_MESSAGE  CHECKS_HEADING  CI_FILE_SUFFIXES  CI_OFF_NOTES
    value COVERING_IGNORES  DETECTED_BY  ESLINT_FILES_MESSAGE  EXCLUSIONS_LABEL  FILES_LABEL
    value GENERATED_ELIGIBLE_MESSAGE  IGNORES_HEADING  IGNORE_PATHS_LABEL  IGNORE_REASON_LINE  IGNORE_RULE_LABEL
    value INSTALL_TOOLS_MESSAGE  KEY_GAP  LABEL_WIDTH  LANGUAGE_FILES_MESSAGE  LINT_RULE_LABELS  LIST_ARGUMENT
    value LIST_KINDS  MARK_GENERATED_MESSAGE  MISSING_SETTINGS_MESSAGE  NOT_SET  NO_CI_TEXT  PRETTIER_FILES_MESSAGE
    value REASON_CONDITIONS  REASON_HEADER  REASON_HELP  REASON_OPTION_TEXT  REMOVED_HEADING  REPOSITORY_COMMAND
    value REPOSITORY_IGNORES_HEADING  REPOSITORY_PLACE  REQUIRED_REASON_TEXT  REQUIRES_LABEL  RULE_FILES_LABEL
    value RUN_IN_COPY_MESSAGE  SCOPES_NAMED  SELECTED_HEADING  SELECTED_YES_MESSAGE  SETTINGS_LABEL
    value SHIPPED_VALUES_LINE  TEST_FILES_MESSAGE  TOOL_PINS  TOOL_STATE_COLORS  UNCHECKED_CAUSE  VALUE_WIDTH
    value VENDORED_ELIGIBLE_MESSAGE  VERSION_GAP
config/commands/setup.ts
    value AGENT_FILES_LABEL  ANY_FILE_GLOB  CI_LABEL  DETECTION_GAP_WIDTH  DETECTION_LABEL_WIDTH
    value EMPTY_CONFIGURATIONS_MESSAGE  FILES_CHANGED_MESSAGE  FROM_CONFLICT_MESSAGE  GROUP_LABELS  HOOKS_LABEL
    value INIT_STOPPED_MESSAGE  INSTALLATION_STOPPED_MESSAGE  LEAVES_LABEL  LINT_FOLDERS_LABEL  LINT_SETUP_MESSAGE
    value NEXT_PIN_MESSAGE  NEXT_STEPS_MESSAGE  NOTHING_FOUND  NOT_CHECKED_LABEL  OWN_HOOKS  PROJECT_FILE_NOTE
    value REPLACES_LABEL  SCAN_BUILT_IN_TOOL  SCAN_CARRYOVER_TITLE  SCAN_CATEGORIES  SCAN_CODE_CATEGORY
    value SCAN_COMMANDS_TITLE  SCAN_EXAMPLES_SHOWN  SCAN_FORMATTING_TITLE  SCAN_FORMAT_CHECKS  SCAN_LEFT_OUT_NEEDS
    value SCAN_LEFT_OUT_TITLE  SCAN_NEXT_STEPS  SCAN_NEXT_STEPS_TITLE  SCAN_NOT_RUN_TITLE  SCAN_NO_FILES_MESSAGE
    value SCAN_PLAN_TITLE  SCAN_RULES_SHOWN  SCAN_SETTINGS_MESSAGE  SCAN_STOPPED_MESSAGE  SCOPES_LABEL
    value SETTINGS_EXIST_MESSAGE  TOOLS_CHANGED_MESSAGE  TOOLS_INSTALLED_MESSAGE  TOOLS_MISSING_MESSAGE
    value UNCHECKED_FILES_SHOWN  WROTE_PLAN_MESSAGE
config/configurations/bash/safety.ts
    value ALL_LEVEL_FORMS  BASH_FORM_MESSAGES  BROAD_KILL_COMMANDS  COMMAND_FORMS  GNU_TIMEOUT
    value IGNORED_FAILURE_MESSAGE  RECURSIVE_FLAG  RECURSIVE_REMOVE_MESSAGE  SAFETY_EXPLANATIONS  SAFETY_RULES
config/configurations/bash/scripts.ts
    value BASH_SHEBANGS  BATS_FLAG  BATS_HOOKS  BATS_TAG  EXECUTABLE_BIT_MESSAGE  FUNCTION_SIZE_EXPLANATIONS
    value LIBRARY_COMMAND_FINDINGS  LIBRARY_DECLARATIONS  LIBRARY_EXIT_MESSAGE  LIBRARY_FLOW_MESSAGE
    value LIBRARY_MAIN_CALL_MESSAGE  LIBRARY_MAIN_MESSAGE  LIBRARY_OPTIONS_MESSAGE  MAIN_CALL  MAIN_FUNCTION_MESSAGE
    value NEVER_CALLED_RULE  OPTION_COMMANDS  READS_NO_POSITIONAL  RUNTIME_EMBEDS  RUNTIME_EMBED_RULE
    value SCRIPT_LAYOUT_EXPLANATIONS  SCRIPT_LAYOUT_RULES  SCRIPT_SHEBANG_TAG  SET_COMMAND  SHELLCHECK_ALL_LEVEL_ON
    value SHELLCHECK_DIALECT_FLAG  SHELLCHECK_OPTIONS  STRICT_MODE  UNREAD_ARGUMENTS_RULE  ZSH_TAG
config/configurations/cloudflare.ts
    value FRAME_ANCESTORS  HEADER_EXPLANATIONS  MISSING_HEADER_RULE  REDIRECT_DESTINATION_MESSAGE
    value REDIRECT_DESTINATION_PREFIXES  REDIRECT_FIELDS  REDIRECT_FIELDS_MESSAGE  REDIRECT_SOURCE_MESSAGE
    value REDIRECT_STATUS_CODES  REQUIRED_HEADERS
config/configurations/dependencies.ts
    value DEPENDENCY_RULES  DOWNLOAD_PROTOCOLS  LOCKFILE_EXPLANATIONS  LOCKFILE_KEY_SUFFIX  LOCKFILE_UPDATE_COMMANDS
    value LOCKFILE_WITHOUT_PEERS  NPM_TOOL_PREFIX  OSV_SCANNER_CHECK  OSV_SCANNER_NOTES
    value PACKAGE_MANAGER_PIN_EXPLANATIONS  SCANNER_KEY  UNBUNDLED_PACKAGE_MANAGERS
config/configurations/docker.ts
    value COMPOSE_CHECK  COMPOSE_FILE_FLAG  COMPOSE_OVERRIDE  COPY_FROM_FLAG  DOCKERIGNORE_EXPLANATIONS
    value DOCKERIGNORE_PATTERNS  DOCKER_RULES  DOCKER_SOCKET  EXCLUDE_ALL_LINES  EXEC_FORM_START
    value HADOLINT_FAILURE_THRESHOLD  IGNORE_PATTERN_FORMS  INSTRUCTION_EXPLANATIONS  INSTRUCTION_MESSAGES
    value INSTRUCTION_PATTERNS  INSTRUCTION_RULES  LOCKED_INSTALLS  NGINX_IMAGE  NPM_INSTALL_VERBS
    value PATCH_LEVEL_VERSION  SECOND_INDEX_FLAG  SERVICE_SECURITY_EXPLANATIONS  SERVICE_SECURITY_MESSAGES
    value SERVICE_SECURITY_RULES  TRIVY_CONFIG_FILE  TRIVY_FINDINGS_EXIT_CODE  TRIVY_IMAGE_COMMAND
    value TRIVY_SKIPPED_FOLDERS  UNCONFINED_OPTION
config/configurations/docs.ts
    value BUN_RUN  CHANGELOG_FILE  COMMAND_FENCES  DOCS_RULES  FILE_EXTENSION  LYCHEE_MDX_EXPRESSION  LYCHEE_NOTES
    value LYCHEE_REPOSITORY_LINKS  LYCHEE_ROOT_LINKS  LYCHEE_ROOT_NOTE  LYCHEE_SITE_NOTE  MISE_RUN
    value MISSING_PATH_EXPLANATIONS  PATH_CHARACTERS  PATH_TOKEN_SKIPS  RELATIVE_PATH_PREFIXES  REMOTE_ARGUMENTS
    value RUN_COMMAND  TASK_FILE  TITLE_ATTRIBUTE  TOKEN_SEPARATORS  TRAILING_PUNCTUATION  VERSION_STRING_MESSAGE
config/configurations/framework.ts
    value ASTRO_RULES  ASTRO_RULE_OPTIONS  ASTRO_TYPED_RULES  BLOCK_END_PREFIXES  EXPO_DOCTOR_COMMAND  EXPO_PACKAGE
    value FAILED_CHECK_LINE  FAILED_CHECK_RULE  FINDING_LINE  FOCUSABLE_ROLES  NESTJS_INJECTABLE_FILTER_PATHS
    value NESTJS_RULES  PASSED_CHECKS_LINE  REACT_DOM_PACKAGE  REACT_DOM_RULE_OPTIONS  REACT_PACKAGE
    value REACT_VERSIONS_RULE  SVELTE_CHECK_COMMAND  SVELTE_CHECK_RULE  SVELTE_FILES  SVELTE_RULES
    value SVELTE_TSCONFIG_FLAG  SWAGGER_PACKAGE  TS_PATTERN  VUE_FILES  VUE_RULES  VUE_SCOPE_RULES  VUE_TYPED_RULES
config/configurations/general.ts
    value ABSOLUTE_LINK_HELP  ANY_VERSION  COMMITLINT_ERROR_SEVERITY  COMMITLINT_PARSER_PRESET  COMMIT_SCISSORS
    value EDITORCONFIG_FIXED_SECTIONS  EDITORCONFIG_ROOT_LINE  EMPTY_SCAN_MESSAGE  ENCODING_EXPLANATIONS
    value ENGLISH_LOCALE_GLOBS  EXTEND_EXCLUDE_LINE  LICENSE_EXPLANATIONS  LICENSE_RULES  LOCAL_FILE_EXPLANATIONS
    value LOCKFILE_EXTENSION  LOCKFILE_GLOB  MESSAGE_FILE  MESSAGE_FILES_TITLE  MESSAGE_REFERENCES
    value NESTED_AGENTS_MESSAGE  NESTED_AGENTS_RULE  OSV_FINDINGS_CODE  OSV_LICENSES_FLAG  OSV_LICENSE_COMMAND
    value OSV_LOCKFILE_FLAG  OSV_PYTHON_ECOSYSTEM  OUTWARD_LINK_HELP  PRETTIER_CHECK  PRETTIER_MARKDOWN_OVERRIDE
    value REFERENCE_EXPLANATIONS  REPOSITORY_RULES  SEMGREP_TOOL  SHFMT_EDITORCONFIG_OPTIONS  TYPE_NODES
    value TYPOS_CHECK  TYPOS_FORMAT_GLOBS  TYPOS_IGNORE_PATTERNS  TYPOS_LOCKFILE_GLOBS  UNREPRESENTABLE_SELECTOR
config/configurations/github-actions.ts
    value ACTION_FILES  ENCODED_DOLLAR_SUFFIX  FLOATING_RUNNER  GITHUB_FOLDER  PULL_REQUEST_TRIGGERS
    value SECRET_EXPRESSION  SELF_REFERENCE_PREFIX  SELF_REPOSITORY_MARKER  TEST_RETRY_ACTIONS  TEST_RETRY_FLAGS
    value UPLOAD_ARTIFACT_ACTION  WORKFLOW_EXPRESSION  WORKFLOW_SHAPE_EXPLANATIONS  WORKFLOW_SHAPE_MESSAGES
    value WORKFLOW_SHAPE_RULES
config/configurations/gspot.ts
    value BRACKET_HELP  CONFLICTING_CONFIG_EXPLANATIONS  EVERY_CHECK  FORBIDDEN_SUPPRESSION_HELP
    value GENERATED_FILE_EXPLANATIONS  GENERATED_FILE_FINDINGS  GSPOT_RULES  REASON_ABOVE  REWRITE_HELP
    value SETTINGS_REASON  SHIPPED_ESLINT_RULES  SUPPRESSION_KIND_MESSAGES  UNESCAPED_BRACKET
    value UNMATCHED_PATH_EXPLANATIONS  WEAKENING_ADDED_FILE_NOTE  WEAKENING_EXPLANATIONS  WEAKENING_FIXES
    value WEAKENING_LOCAL_NOTE  WEAKENING_RULES  WEAKENING_TARGETS  WEAKENING_UNCHANGED_NOTE
config/configurations/html.ts
    value ACTIVE_DOCUMENT_TYPES  DOCUMENT_URL_ATTRIBUTES  EVENT_ATTRIBUTE  EXECUTABLE_SCRIPT_TYPES
    value HTML_EXPLANATIONS  HTML_RULES  HTML_VALIDATE_EXTENDS  HTML_VALIDATE_RULES  INLINE_SCRIPT_MESSAGE
    value RELATIVE_URL_BASE  SCRIPT_SCHEMES  SURROUNDING_QUOTES  URL_ATTRIBUTES
config/configurations/infrastructure.ts
    value ANSIBLE_CONFIG_EXTENSION  ANSIBLE_CONFIG_FILE  LEVEL_PROFILES  OWASP_AUTHENTICATION_GROUP
    value OWASP_CREDENTIAL_RULES  OWASP_RULESET
config/configurations/javascript/blocks.ts
    value ALIAS_IMPORT_SELECTORS  ANY_DEPTH_PREFIX  BASE_SELECTORS  BOUNDARIES_FILES_SETTING
    value BOUNDARY_DEPENDENCY_NODES  BOUNDARY_DEPENDENCY_SELECTORS  BOUNDARY_OWNER_TEMPLATE
    value BOUNDARY_SOURCE_TEMPLATE  CLIENT_ENVIRONMENT_RULE  COMMONJS_FILES  COMMONJS_PACKAGE_TYPE
    value COMPONENT_OFF_RULES  DENO_IMPORT_EXTENSION  ENVIRONMENT_LANGUAGES  ENVIRONMENT_SELECTOR
    value ESLINT_BROWSER_CONFIGURATIONS  ESLINT_LIMIT_OPTIONS  EXPO_RULES  EXPRESS_RULES  EXTENSIONLESS_CODE
    value FILE_EXTENSION_RULE  GSPOT_RULE_PREFIX  IMPORT_BOUNDARIES_RULE  IMPORT_BOUNDARY_FOLDERS  IMPORT_EXTENSIONS
    value JEST_GLOBAL_PACKAGE  JEST_RULE_NAMES  JSX_FILES  NODE_RUNTIMES  NODE_SCRIPT_PATTERNS
    value OTHER_BOUNDARY_ELEMENTS  OTHER_BOUNDARY_FILE  PACKAGE_JSON_PATTERN  PACKAGE_JSON_RULE_PREFIX
    value PLUGIN_RULE_BLOCKS  PRESETS_AFTER_CONFIGURATIONS  PRESETS_BEFORE_CONFIGURATIONS  PRIVATE_PIN_OPTIONS
    value REACT_NATIVE_RULES  REACT_RULES  RESTRICTED_SYNTAX_RULE  RUNTIME_GLOBALS  TEMPLATE_OPEN
    value TEMPLATE_OPEN_ESCAPED  TEST_BOUNDARY_CATEGORY  TEST_IMPORT_POLICY  TEST_RULE_NAMES  TRANSLATIONS_RULES
    value TRIVIAL_FILES_RULE  TRIVIAL_FUNCTIONS_RULE  TRPC_SERVER_CATEGORY  TRPC_SERVER_VALUE_POLICY
    value TYPED_LANGUAGES  TYPELESS_JAVASCRIPT_FILES  TYPESCRIPT_EXTENSION_MAP  UNKNOWN_IMPORT_POLICIES  ZOD_RULES
config/configurations/javascript/eslint.ts
    value BOUNDARIES_PLUGIN_PACKAGE  BOUNDARY_FOLDERS_CONSTANT  CONFIGURATION_BLOCKS_SUFFIX  DEFAULT_PROJECT_FILES
    value EMPTY_LIST  ESLINT_CHECK  ESLINT_CONFIG_API  ESLINT_FIXES_FILE  ESLINT_FUNCTIONS_FILE  ESLINT_INDENT
    value ESLINT_NAMED_IMPORTS  ESLINT_PACKAGE_IMPORTERS  ESLINT_PLUGIN_PACKAGES  ESLINT_RULE_DUPLICATES
    value ESLINT_RUNTIMES_CONSTANT  GSPOT_PRESET_LEVELS  IDENTIFIER_SEPARATOR  LEVEL_ALL_PLUGIN_PACKAGE
    value NAME_SEPARATOR  NEGATED_EXTGLOB_SEGMENT  PACKAGE_SCOPE_MARK  SHARED_LIST_MARK  SHARED_LIST_REFERENCE
    value SHARED_LIST_SUFFIX  UNICORN_PLUGIN_PACKAGE
config/configurations/javascript/projects.ts
    value BIOME_TYPESCRIPT_FILES  CODE_LANGUAGES  COMPONENT_CONFIGURATIONS  CONFIG_FOLDER_TEMPLATE  HIDDEN_FILE_GLOB
    value IMPORT_CONDITIONS  JAVASCRIPT_BUNDLED_IMPORTS  JAVASCRIPT_EXTENSIONS  JAVASCRIPT_IGNORED_GLOBS
    value JAVASCRIPT_OPTIONS  JSCONFIG_TSBUILDINFO  KNIP_CHECK  KNIP_ESLINT_CONFIG  KNIP_IGNORED_DEPENDENCIES
    value KNIP_JAVASCRIPT_ENTRY_FILES  MISE_TASKS_GLOB  PACKAGE_RUNNERS  SOURCE_SELECTION_FIELDS
config/configurations/javascript/rules.ts
    value BASE_RULES  CONSOLE_RULES  ENVIRONMENT_RULES  ESLINT_RULES  IMPORT_LAYOUT_RULES  IMPORT_X_RULES
    value JAVASCRIPT_RULES  JSDOC_RULES  NODE_RULES  NON_NODE_RULES  PACKAGE_JSON_RULES  PIN_RANGES_RULE
    value PUBLISHED_PIN_OPTIONS  REGEXP_RULES  ROOT_PACKAGE_JSON_RULES  SCRIPT_NAMES_RULE  SCRIPT_RULES
    value SECURITY_RULES  SORTING_RULES  TEST_RULES  UNICORN_RULES
config/configurations/language.ts
    value CSS_MODULES_OVERRIDE  PATH_SEPARATOR_PATTERN  SCHEMA_CHECK_NOTES  STYLELINT_BASE_RULES
    value STYLELINT_COMPONENTS  SVELTE_STYLELINT_OVERRIDE  TAILWIND_AT_RULES  TAPLO_FORMATTING
    value VUE_STYLELINT_OVERRIDE  YAML_COMMIT_USE  YAML_EXPLANATIONS  YAML_GENERATED_ANCHOR  YAML_LEADING_ZERO
    value YAML_MESSAGES  YAML_REQUIRED_NAMES  YAML_RULES  YAML_TRAILING_ZERO  YAML_TRUTHY  YAML_VERSION_COMMENT
config/configurations/library.ts
    value ARGUMENT_FORMATS  CREATE_STORE_MESSAGE  DRIZZLE_RULES  EMPTY_MESSAGE  PLURAL_FORMAT
    value TESTING_LIBRARY_DEFAULT_PRESET  TESTING_LIBRARY_PRESETS  TESTING_LIBRARY_SCOPE  TESTING_LIBRARY_SETTINGS
    value TRANSLATION_EXPLANATIONS  TRANSLATION_RULES  ZUSTAND_STORE_IMPORTS
config/configurations/markdown.ts
    value ANGLE_PLACEHOLDER  CAMEL_CASE_BOUNDARY  ELLIPSIS_ARGUMENTS  ELLIPSIS_LINE  EMPTY_ARGUMENTS  EXCERPT_FORMS
    value EXPRESSION_FORMS  FENCE_PARSERS  JSON_FENCE_OPTIONS  MARKDOWNLINT_ALL_RULES
    value MARKDOWNLINT_PRETTIER_DISABLED  MARKDOWNLINT_RULES  PLACEHOLDER_VALUE  PRETTIER_STYLE
    value SYNTAX_ERROR_MESSAGE  TYPE_FORMS
config/configurations/naming.ts
    value BANNED_WORD_FORMS  CAMEL_ACRONYM_WORD  CAMEL_WORD  CATEGORY_LABELS  COMPONENT_FACTORY  CONSTANT_NAME
    value CREATE_KIND  CREATE_MODIFIER  CREATE_PREFIX  DECLARATIONS  DIGIT  DIGITS_ONLY  DIGIT_BOUNDARY  DOTTED_NAME
    value EXCEPTION_BASE  IMPLICIT_PARAMETERS  LAST_EXTENSION  LEADING_NAME  LOWER_WORD  MEMBER_PARENTS
    value METHOD_NODES  NAME_QUOTE  NAME_TOKEN  NAMING_RULES  NUMERIC_WORDS  OBJC_ATTRIBUTE  OBJC_CALLBACK_PREFIX
    value PARAMETER_DEPTH  PARAMETER_PREFIX  PASCAL_ACRONYM_WORD  PASCAL_WORD  PATTERN_FIELDS  PATTERN_LISTS
    value PYTHON_PARAMETER_NODES  REST_SEGMENT  RUFF_CATEGORIES  SHARED_NAMING_LANGUAGES  SILENT_E  SPLAT_NODES
    value SQL_SYNTAX_HELP  SWIFTLINT_CATEGORIES  SWIFT_CALLABLE_NODES  SWIFT_FUNCTION_NODES  TABLE_PARAMETERS
    value TEST_WORD_LIST  TRAILING_Y  TYPESCRIPT_CALLABLE_NODES  TYPESCRIPT_FUNCTION_NODES  TYPESCRIPT_NAME_NODES
    value TYPESCRIPT_PARAMETER_NODES  TYPE_ALIAS_ANNOTATION  TYPE_FORMS  TYPE_NAME  UNUSED_RECORD_RULE  UPPER_WORD
    value VOWEL_SUFFIX  WORD_FORM_CONSONANT  WORD_FORM_SUFFIXES  WORD_SEPARATORS
config/configurations/nextjs.ts
    value CI_ENVIRONMENT  NEXT_PACKAGE  NEXT_PAGES_FOLDERS  NEXT_RULES  NEXT_RULE_OPTIONS  NEXT_SERVER_FILES
    value NEXT_TYPEGEN_COMMAND
config/configurations/nginx.ts
    value ADD_HOST_FLAG  CERTIFICATE_ARGUMENTS  CERTIFICATE_DIRECTIVES  DOCKER_RUN_ARGUMENTS  ERROR_LOCATION
    value HOST_PATTERNS  LOCAL_NAMES  LOOPBACK_ADDRESS  MOUNT_FLAG  NGINX_CERTIFICATE_FILE  NGINX_COPY_PREFIX
    value NGINX_DUMP_FILE_LINE  NGINX_EMERGENCY_MARK  NGINX_FOLDER  NGINX_KEY_FILE  NGINX_MAIN_TARGET
    value NGINX_TEST_COMMAND  NGINX_VARIABLE_MARK  OPENSSL_CERTIFICATE_FLAG  OPENSSL_KEY_FLAG  OPENSSL_PROGRAM
config/configurations/postgres/access.ts
    value GRANT_ALL_MESSAGE  GRANT_ALL_RULE  GRANT_EXPLANATIONS  IDENTITY_CALL_MESSAGE  IDENTITY_FUNCTIONS
    value OPEN_POLICY_MESSAGE  POLICY_ACTIONS  POLICY_CLAUSE  POLICY_NAME_EXPLANATIONS  POLICY_NAME_RULE
    value POLICY_NAME_VERB  POLICY_ROLES_MESSAGE  POLICY_ROLE_JOINER  POLICY_ROLE_WORDS  POLICY_RULES
    value POLICY_SUBJECT_PATTERN  PUBLIC_CALL_RULE  ROW_SECURITY_EXPLANATIONS  ROW_SECURITY_RULE
    value SECURITY_INVOKER_MESSAGE  TRIGGER_GRANT_RULE
config/configurations/postgres/builtins.ts
    value BUILT_IN_SIGNATURES  IMPLICIT_CASTS  JSON_PATH_SIGNATURES  PRIVILEGE_SIGNATURES
config/configurations/postgres/dependencies.ts
    value ANONYMOUS_JOB_ARGUMENTS  ARGUMENT_COST  DEPENDENCY_EXPLANATIONS  DEPENDENCY_RULES  EXTENSION_MEMBERS
    value HOOK_EXPLANATIONS  JOB_FIELDS  PGTAP_FUNCTIONS  QUALIFIED_NAME_LENGTH  REQUEST_HOOK  SIMPLE_SQL_NAME
    value SQL_GUARD_WORDS  SQL_INCLUDE  SQL_KINDS  SQL_NAME_COMPONENT  SQL_RUNTIME_PATH  SQL_TEST_RUNS_KEY  SQL_WORD
    value TRIGGER_EVENTS  TRIGGER_FIELD  TRIGGER_TIMING
config/configurations/postgres/functions.ts
    value BLOCK_FRAME_LINE  CAUGHT_ERROR_WORDS  COMPILED_LANGUAGES  CONCATENATION_OPERATOR  COPIED_PATH_MESSAGE
    value COPIED_SEARCH_PATH  DEFINER_FUNCTION_EXPLANATIONS  DEFINER_REASON_MESSAGE  DEFINER_REASON_RULE
    value DEFINER_SEARCH_PATH_RULE  DYNAMIC_SQL_EXPLANATIONS  DYNAMIC_SQL_MESSAGE  DYNAMIC_SQL_RULE  EXPOSED_SCHEMAS
    value FORMAT_FUNCTION  FUNCTION_DECLARATION_EXPLANATIONS  FUNCTION_DECLARATION_RULES  FUNCTION_FINGERPRINT
    value FUNCTION_SHAPE_EXPLANATIONS  FUNCTION_SHAPE_RULES  INLINED_VOLATILITIES  LITERAL_PATTERNS
    value LOST_ERROR_MESSAGE  NESTING_STATEMENTS  OTHERS_CONDITION  POSTGRES_FUNCTION_SIZE_EXPLANATIONS
    value POSTGRES_TRIVIAL_EXPLANATIONS  QUOTED_BODY_MESSAGE  RAISE_EXCEPTION_LEVEL  SAFE_SCHEMAS
    value SCALAR_SELECT_CLAUSES  SECURITY_DEFINER_MESSAGE  STRING_CONSTANT_PATH  STRING_LITERAL_START
    value TRANSACTION_CONTROL_KINDS  TRIVIAL_FUNCTION_RULE  UNQUOTED_FORMAT
config/configurations/postgres/layout.ts
    value BRACKET_SPACING  CALL_ENTRY_SIZE  CLOSING_BRACKETS  COMMENT_GAP  COMMENT_LABEL
    value COMMENT_LAYOUT_EXPLANATIONS  COMMENT_LAYOUT_MESSAGES  COMMENT_LAYOUT_RULES  COMMENT_RULER  COMMENT_TOKENS
    value GRANTS_SECTION  GRANT_GROUPS  GRANT_KIND_GROUPS  GRANT_ORDER_EXPLANATIONS  GRANT_ORDER_RULES
    value GRANT_RUN_MESSAGE  JSON_BUILD_CALL  LIST_JOIN_MESSAGE  LIST_LAYOUT_EXPLANATIONS  LIST_LAYOUT_MESSAGE
    value LIST_LAYOUT_RULE  LIST_MARKER  LIST_PARENTHESES  LIST_PUNCTUATION  LONE_LINE_FEED  MASK_FILLER
    value OPENING_BRACKETS  POSITION_KEYS  POSTGRES_COMMENT_LINE  PRIVILEGE_ORDER  PRIVILEGE_ORDER_MESSAGE  RUN_GAP
    value RUN_TAIL  SQL_SPACE  SQL_SPACE_RUN  TABLE_GRANT_KINDS
config/configurations/postgres/migrations.ts
    value DELETED_MIGRATION_MESSAGE  DEPENDENCY_CHECKS  DOWN_MIGRATION_SUFFIX  DRIFT_GUARD_MESSAGE  DRIFT_GUARD_RULE
    value EDITED_MIGRATIONS_CHECK  EDITED_MIGRATION_EXPLANATIONS  FORMER_MIGRATION_VERSION  FROZEN_EDIT_MESSAGE
    value FROZEN_RULE  HOOK_DEPENDENCIES_CHECK  MIGRATION_DEPENDENCIES_CHECK  MIGRATION_DOWN  MIGRATION_ORDER_CHECK
    value MIGRATION_ORDER_EXPLANATIONS  MIGRATION_RULES  MIGRATION_SKIP  MIGRATION_VERSION  MISSING_VERSION_MESSAGE
    value PRISMA_MIGRATION_FILE  REPLACEMENT_DRIFT_MESSAGE  SQUAWK_ALL_LEVEL_ON  TEST_DEPENDENCIES_CHECK
    value ZERO_VERSION_COMPONENT
config/configurations/postgres/schema.ts
    value AMBIGUOUS_ROUTINE_RULE  BUILT_IN_RELATIONS  BUILT_IN_SCHEMA  BUILT_IN_SCHEMAS  BUILT_IN_TYPES
    value CALL_PRIVILEGE  CASE_COLUMN_NAME  CONSTRAINT_NAME_EXPLANATIONS  CONSTRAINT_NAME_RULE  CONSTRAINT_SUFFIXES
    value DEFAULT_INDEX_SUFFIX  DISABLED_OPTION_VALUES  EXPRESSION_COLUMN_NAME  EXPRESSION_KEYWORDS
    value FOREIGN_KEY_FINGERPRINT  FOREIGN_KEY_INDEX_EXPLANATIONS  FOREIGN_KEY_INDEX_RULE  INDEX_NAME_RULE
    value INDEX_NAME_SUFFIX  KEYWORD_ROLES  KEY_CONSTRAINT_KINDS  MAX_NAME_BYTES  PUBLIC_ROLE  PUBLIC_SCHEMA
    value RELATION_KINDS  ROUTINE_KINDS  ROUTINE_TARGETS  SCHEMA_NAME_INDEX  SEARCH_PATH_SETTING
    value SECURITY_INVOKER_OPTION  TRANSACTION_ENDS  TRANSACTION_STARTS  TRIGGER_RETURN_TYPES
config/configurations/postgres/sections.ts
    value BANNER_LINE_MESSAGE  BANNER_TITLE_MESSAGE  CHECK_FUNCTIONS_SECTION  COMMENT_PREFIX  CRON_SCHEMA
    value DATA_API_CHANNEL  FILE_HEADER_TITLE  FUNCTION_SECTIONS  KIND_SECTIONS  MIGRATION_SECTIONS
    value NO_SECTIONS_MESSAGE  PLACED_SECTIONS  POSTGRES_LINE_BREAK_GAP  PREAMBLE_MESSAGE  PREAMBLE_STATEMENTS
    value ROW_SECURITY_FIRST_MESSAGE  ROW_SECURITY_RUN_MESSAGE  ROW_SECURITY_SECTION  ROW_SECURITY_SUBTYPES
    value SECTION_BANNER_EQUALS  SECTION_BANNER_LINE  SECTION_BANNER_PATTERN  SECTION_EXPLANATIONS  SECTION_ORDER
    value SECTION_RULES  SECTION_TOPIC_SEPARATOR  STATEMENT_SECTIONS  TABLE_ORDER_MESSAGE
config/configurations/postgres/statement-layout.ts
    value CASE_DEPTHS  CHECK_LAYOUT_MESSAGES  CHECK_OPEN  CHECK_STATEMENTS  CONDITION_WORD  FOREIGN_KEY_ACTIONS
    value FOREIGN_KEY_ACTIONS_MESSAGE  FUNCTION_CLAUSE_ORDER  FUNCTION_LAYOUT_MESSAGE  FUNCTION_OPENING_WORD
    value GRANTEE_START  GRANT_LAYOUT_MESSAGES  GRANT_ON  GRANT_TARGET_MESSAGE  POLICY_LAYOUT_MESSAGE
    value REFERENCES_END  REFERENCES_WORD  SECURITY_INVOKER  STATEMENT_CLAUSES  STATEMENT_COMMENT_MESSAGE
    value STATEMENT_LAYOUT_EXPLANATIONS  STATEMENT_LAYOUT_RULES  TABLE_CONSTRAINT_ORDER  TABLE_LAYOUT_MESSAGES
    value TIMESTAMP_COLUMNS  TOP_COMMA  TRIGGER_LAYOUT_MESSAGE  VALUES_LAYOUT_MESSAGE  VALUES_WORD
config/configurations/prose.ts
    value ACRONYMS  ACRONYM_DEFINITION_PATTERN  ACRONYM_MESSAGE  ACRONYM_NAME  ACRONYM_PATTERN  ALL_FILES_SECTION
    value AMBIGUOUS_DATE  BANNED_HEADINGS  BANNED_HEADING_MESSAGE  BLOCK_IGNORES  DATE_RULE  DIGIT_WORD_PATTERN
    value FILE_NAME_PATTERN  HEADING_CASE_STYLE  LENGTH_STYLES  MARKUP_RULES_COMMENT  MIN_ALERT_LINE  NO_OUTPUT
    value NO_STYLES_LINE  PROSE_GRAMMARS  SCRIPT_GRAMMAR  STYLES_PATH_COMMENT  TERMS_MESSAGE  TOKEN_IGNORES
    value VALE_ARGUMENTS  VALE_COMMENT_RULES  VALE_ERROR_LINE  VALE_MARKUP_FILES  VALE_MARKUP_RULES
    value VALE_MESSAGE_RULES  VALE_OFF_RULES  VALE_REGEX_SYMBOLS  VALE_SKIPPED_SCOPES  VOCAB_LINE
config/configurations/python.ts
    value BASEDPYRIGHT_ALL_LEVEL_OPTIONS  BASEDPYRIGHT_CHECK  BASEDPYRIGHT_DEFAULT_OPTIONS  BASEDPYRIGHT_LEVELS
    value BASEDPYRIGHT_OPTIONS  CLASS_DOCSTRING_OPENING  DEPTRY_COMMAND  DEPTRY_EXCLUDE_FLAG
    value DEPTRY_FIRST_PARTY_FLAG  DOCSTRING_STYLES  GOOGLE_DOCSTRING  MINIMUM_PYTHON  NON_WORD_RUN
    value NO_LOCKFILE_NOTE  NO_PYPROJECT_NOTE  NUMPY_DOCSTRING  PIP_INSTALL  PIP_INSTALL_EXPLANATIONS
    value PIP_INSTALL_MESSAGE  PLACEHOLDERS  PROJECT_NAME_SEPARATORS  PYDANTIC_PACKAGE  PYDOCLINT_ALL_LEVEL_OPTIONS
    value PYDOCLINT_COMMAND  PYDOCLINT_DEFAULT_STYLE  PYDOCLINT_STYLE_FLAG  PYDOCLINT_TYPE_OPTIONS  PYTHON_FILES
    value PYTHON_RULES  PYTHON_SOURCE_FOLDER  RAISES_MISMATCH_HELP  RAISES_MISMATCH_RULE  REQUIREMENTS_FILE_MESSAGE
    value REQUIREMENTS_FOLDER_FILE  RUFF_CHECK  RUFF_CONSOLE_RULE  RUFF_ISORT  RUFF_MAIN_PATTERN  RUFF_RUNTIME_TYPES
    value RUFF_TEST_RULE  RUFF_TIDY_IMPORTS  RUFF_UNFIXABLE  UV_RUN_ARGUMENTS  VULTURE_COMMAND  VULTURE_EXPLANATIONS
    value VULTURE_FINDING
config/configurations/secrets.ts
    value ENVIRONMENT_DEFAULT_RULE  ENVIRONMENT_READ_LANGUAGES  ENV_KEY_LINE  GITLEAKS_CONFIG  GITLEAKS_FILES_MODE
    value GITLEAKS_GIT_MODE  GITLEAKS_IGNORE_FILE  GITLEAKS_IGNORE_FINDING  GITLEAKS_LOG_FLAG  GITLEAKS_LOG_OPTIONS
    value GITLEAKS_STAGED_FLAG  GIT_ATTRIBUTE_SOURCE_VARIABLE  MISSING_KEY_RULE  ROOT_PLACEHOLDER  SECRET_KEY_NAME
config/configurations/shared.ts
    value ASTRO_FILES  ASTRO_SCRIPT_FILES  ASTRO_TAG  BASH_SOURCE_COMMANDS  BUCKETS_TABLE  COMPILER_OPTIONS
    value DEFAULT_LEVEL_OPTIONS  DEFAULT_QUOTES  DENO_CONFIG_FILES  ESLINT_SETTINGS_TABLE  EXCLUDE_FLAG
    value GENERATOR_IGNORED_FOLDERS  GENERATOR_OUTPUT_EXPLANATIONS  GENERATOR_OUTPUT_RULES  GRAMMAR_CONFIGURATIONS
    value IGNORE_SECTION_TITLES  IGNORE_SYNTAXES  JAVASCRIPT_TAG  MAIN_FUNCTION  MISSING_MODULE_RULE
    value NESTJS_COMPILER_OPTIONS  NODE_SHEBANG_TAG  PARENT_TSCONFIG_SKIP  POSTGRES_PARSER_DIALECTS
    value PYTHON_PACKAGE_FILE  QUOTED_MODULE  REACT_FILES  SIZE_LIMITS  SQL_EXTENSION  SQL_UNUSED_INPUT
    value SQL_UNUSED_PREFIX  SQL_WORD  STANDALONE_OPTIONS  SVELTE_ESLINT_PARSER  SVELTE_TAG  SYNTAX_EXPLANATIONS
    value SYNTAX_RULE  TSBUILDINFO_FLAG  TSCONFIG_COPY_FOLDER  TSCONFIG_TSBUILDINFO  TSC_BUILD_COMMAND
    value TSC_COMPILER_INPUT_PATHS  TSC_CONFIG_INPUT_PATHS  TSC_PROJECT_COMMAND  TSC_REFERENCE_BUNDLE
    value TSC_REFERENCE_OUTPUT_FOLDER  TSC_UNFORMATTED_OUTPUT  TYPESCRIPT_DEFAULTS  TYPESCRIPT_ESLINT_PARSER
    value TYPESCRIPT_TAG  TYPESCRIPT_TSCONFIG_CHECK  VUE_ESLINT_PARSER
config/configurations/site.ts
    value ALIAS_WILDCARD_SIDES  ASSET_FOLDER  ASSET_GLOB_CALL  ASSET_REFERENCE_PREFIX  ASSET_REFERENCE_SUFFIX
    value BUILD_RULE  BUILD_SCRIPT  CONVENTIONAL_ASSETS  CSS_COMMENT  CSS_EXTENSION  HTML_EXTENSION
    value HTML_VALIDATE_FORMATTER_FLAG  HTML_VALIDATE_OUTPUT  HTML_VALIDATE_TOOL  INDEX_PAGE  LYCHEE_ARGUMENTS
    value LYCHEE_TOOL  PURGECSS_CONTENT  PURGECSS_PROCESS  PURGECSS_TOOL  REMAP_FLAG  ROOT_FOLDER_FLAG
    value SELECTOR_NAME_CHARACTER  SITEMAP_EXPLANATIONS  SITEMAP_EXTENSION  SITEMAP_FILE  SITE_BUILD_FOLDERS
    value SITE_HTML_VALIDATE_RULES  SITE_RULES  STYLE_EXTENSIONS  STYLE_SCOPING  TEXT_EXTENSIONS  UNBUILT_SITE_NOTE
    value UNLISTED_PAGE_MESSAGE  UNUSED_ASSET_EXPLANATIONS  UNUSED_ASSET_MESSAGE  UNUSED_ASSET_RULE
    value VITEPRESS_CONFIG
config/configurations/sql.ts
    value BRACKET_GAPS  BUILT_IN_TYPES  COLUMN_ALIAS  COLUMN_END  JOIN_LEAD  KEYWORD_CALL  KEYWORD_CALL_END
    value KEYWORD_DIALECT_NOTE  KEYWORD_EXPLANATIONS  KEYWORD_MESSAGES  KEYWORD_RULES  LATERAL_WORD
    value OPENING_BRACKET_NEXT  OPERATOR_SCHEMA  PLPGSQL_KEYWORDS  PLPGSQL_SPECIAL_NAMES  POSITIONAL_INSERT
    value POSITIONAL_SET_BRANCH  POSTGRES_OPERATOR  QUALIFIED_OPERATOR  QUALIFIER  ROWS_FROM  ROWS_FROM_ALIAS
    value ROWS_FROM_TABLE_RULES  SAVEPOINT_KINDS  SAVEPOINT_WORDS  SELECT_LIST_END  SELECT_LIST_START  SPECIAL_NAME
    value SQLFLUFF_ALIAS_RULE  SQLFLUFF_BODY_RULES_OFF  SQLFLUFF_CHECK  SQLFLUFF_COLUMN_RULES
    value SQLFLUFF_CONSISTENCY_ARGUMENTS  SQLFLUFF_CONSISTENCY_RULE  SQLFLUFF_EXCLUDE_FLAG
    value SQLFLUFF_IGNORE_PARSING_ARGUMENTS  SQLFLUFF_JOIN_RULE  SQLFLUFF_KEYWORD_CALLS  SQLFLUFF_NAME_RULES
    value SQLFLUFF_OFFSET_RULE  SQLFLUFF_PARSE_RULE  SQLFLUFF_POSTGRES_RULE_OPTIONS  SQLFLUFF_REFERENCE_RULE
    value SQLFLUFF_RULE_OPTIONS  SQLFLUFF_SELECT_RULES  SQLFLUFF_SPACE_RULE  SQLFLUFF_SPACING_RULES
    value SQLFLUFF_SUBQUERY_RULE  SQLFLUFF_TARGETS_RULE  SQLFLUFF_TYPE_RULE  SQL_COPY_WORD  SQL_FILES
    value SQL_FIX_REFUSAL  SQL_LINE_BREAK  SQL_TAG
config/configurations/structure.ts
    value BARE_BLOCK_MESSAGE  BARE_BLOCK_RULE  BARE_NAME_NODES  CAPITALIZED_NAME  CLONE_RULE  COMPANION_SUFFIX
    value CONFIG_PATTERNS  COUNTED_FUNCTION_NODES  DECLARATION_NODES  DEFAULT_EXPORT_NAME  EMPTY_FOLDER_RULE
    value FILE_FOLDER_CLASH_RULE  FILE_LIMIT_NAME  FORWARDING_NODES  FUNCTION_LABEL  FUNCTION_ORDER_RULE
    value GSPOT_FIXED_NAMES  HOOK_FOLDERS  IMPORT_EXPLANATIONS  IMPORT_RULE_CHECK_RULES  IMPORT_RULE_EXTENSIONS
    value INDEX_BASE_NAMES  JSCPD_ARGUMENTS  JSCPD_CHECK  JSCPD_CONFIG_FILE  JSCPD_IGNORED  JSCPD_IMPORT_PATTERNS
    value JSCPD_REPORT_FILE  JSCPD_TOOL  LONE_FILE_RULE  MEMBER_DOT  MISE_HOOKS_PATH  NON_USE_PARENTS
    value NON_WORD_CHARACTERS  OUTPUT_FLAG  OWN_FILES_ONLY  PASS_THROUGH_FOLDER_RULE  PLACEHOLDER_FILES
    value PYTHON_CONTRACT_DECORATOR  PYTHON_EXPORT_LIST  PYTHON_INITIALIZERS  PYTHON_PROTOCOLS  PYTHON_SOURCE_ROOTS
    value PYTHON_TEST_CLASS  PYTHON_TEST_METHOD  READ_OUTSIDE_READER_RULE  SCRIPT_FUNCTION_DECLARATIONS
    value SCRIPT_FUNCTION_VALUES  SHARED_DECISION_NODES  SHARED_PREFIX_RULE  SOURCE_QUERIES  SPEC_SUFFIX
    value SWIFT_ACCESSOR_NODES  SWIFT_ACCESSOR_OWNERS  SWIFT_FUNCTION_LABELS  SWIFT_INITIALIZERS  SWIFT_TEST
    value TEST_CALL_NAMES  TRIVIAL_FILE_MESSAGE  TRIVIAL_FUNCTION_EXPLANATIONS  TRIVIAL_FUNCTION_RULES
    value TYPE_ALIAS_NODES  TYPE_FILE_CASE  TYPE_REFERENCE_NODES  UNCOVERED_FILE_MESSAGE  UNNAMED_VARIABLE_LABEL
    value USE_NODES
config/configurations/supabase.ts
    value BUCKET_COLUMN  BUCKET_FINGERPRINT  DENO_CHECK_COMMAND  DENO_CHECK_EXPLANATIONS  DENO_ERROR_LINE
    value DENO_IMPORT_MAP_FLAG  DENO_LINT_COMMAND  DENO_LINT_NAME  DENO_LOCATION  ESCAPED_BUCKETS_TABLE
    value FILE_URL_PREFIX  FUNCTION_ENTRYPOINT  HOOK_ADDRESS  HOOK_ROLE  HOOK_TYPE  SERVICE_ROLE_KEY_MESSAGE
    value SERVICE_ROLE_KEY_NAMES  SHARED_PREFIX  STORAGE_POLICY_EXPLANATIONS  STORAGE_POLICY_TABLE
    value SUPABASE_CHECK_RULES  SUPABASE_DATABASE_ERROR  SUPABASE_DATABASE_MEMBERS  SUPABASE_DATABASE_NOTE
    value SUPABASE_PROJECT_FILE  SUPABASE_RULES  VERIFY_JWT_KEY  VERIFY_JWT_MESSAGE
config/configurations/swift/build.ts
    value BUILD_LEVELS  BUILD_LOCK  BUILD_LOCK_WAIT_MILLISECONDS  BUILD_LOG  BUILD_SOURCE_FOLDER  CODE_SIGNING_OFF
    value COMPILER_RULE  DERIVED_DATA_FLAG  DERIVED_DATA_FOLDER  MACOS_PRIVATE_PREFIX  MESSAGE_LINE
    value NO_SWIFT_PROJECT_NOTE  PACKAGE_INDEX_STORE  PACKAGE_SCRATCH_FOLDER  REPORTED_LEVELS  RESPONSE_FILE
    value ROOT_BUILD_FOLDER  RULE_SUFFIX  SCOPE_FOLDER_PREFIX  SCRATCH_PATH_FLAG  SWIFTC_CALL  SWIFT_BUILD_COMMANDS
    value SWIFT_BUILD_FOLDER  SWIFT_BUILD_NAME  SWIFT_PROGRAM  SWIFT_TEST_COMMAND  WARNING_LEVELS
    value XCODEBUILD_PROGRAM  XCODE_CLEAN_ACTION  XCODE_DESTINATION_FLAG  XCODE_INDEX_STORE  XCODE_PROJECT_FLAG
    value XCODE_SCHEME_FLAG  XCODE_SCHEME_MESSAGE  XCODE_TEST_ACTION  XCODE_WARNINGS_MARKER  XCODE_WORKSPACE_FLAG
    value XCODE_WORKSPACE_SUFFIX
config/configurations/swift/linters.ts
    value ANALYZER_RULE  COMPILER_LOG_FLAG  PERIPHERY_COMMAND  PERIPHERY_INDEX_STORE_FLAG  PERIPHERY_RETAIN
    value PERIPHERY_TOOL  SWIFTFORMAT_ALL_LEVEL_ON  SWIFTFORMAT_COMMAS  SWIFTFORMAT_OFF_REASONS  SWIFTFORMAT_OPTIONS
    value SWIFTLINT_ANALYZER  SWIFTLINT_ANALYZE_COMMAND  SWIFTLINT_COMMENTS  SWIFTLINT_FUNCTION_NESTING
    value SWIFTLINT_LEVEL_NOTE  SWIFTLINT_OPT_IN  SWIFTLINT_TOOL  SWIFT_FILES  SWIFT_TOOLS_VERSION  UNUSED_RULE
config/configurations/swift/security.ts
    value LOG_FUNCTIONS  LOG_METHODS  PLIST_READ_EXPRESSION  PRIVACY_LABEL  PUBLIC_PRIVACY  SECRET_PLIST_KEY
    value SECRET_VALUE  SECRET_WORD  SQLITE_FUNCTIONS  SQL_INTERPOLATION_FINDING  SWIFT_SECRET_FINDINGS
    value SWIFT_SECURITY_EXPLANATIONS  SWIFT_SECURITY_RULES  UNSAFE_SWIFT_NAMES  USER_DEFAULTS_DECLARATION
    value USER_DEFAULTS_RECEIVER  WEAK_HASH
config/configurations/swift/tests.ts
    value APP_TARGET_SUFFIX  COVERAGE_BUNDLE  COVERAGE_RULE  DISABLED_TEST_MESSAGE  DISABLED_TEST_RULE
    value FAILED_BUILD_NOTE  FAILED_TEST_RULE  MISSING_COVERAGE_MESSAGE  REASON_COMMENT_LINE  REASON_GROUP_INDEX
    value SKIP_REASON_ARGUMENT  SWIFT_CODECOV_COMMAND  SWIFT_DESCRIBE_COMMAND  SWIFT_PACKAGE_NAME
    value SWIFT_STRING_LITERAL  SWIFT_TARGET_MODULE  SWIFT_TESTING_FAILURE_LINE  SWIFT_TESTS_MESSAGE
    value SWIFT_TEST_EXPLANATIONS  SWIFT_TEST_NAME  TEST_RUNNER_MESSAGE  TEST_TARGET_TYPE  XCCOV_COMMAND
    value XCODE_COVERAGE_FLAGS  XCTEST_FAILURE_LINE  XCTEST_PREFIX
config/configurations/testing.ts
    value COPIES_EXCLUDE_GLOB  COVERAGE_ALL_OFF_FLAG  COVERAGE_ANY_CHARACTER  COVERAGE_BRACE_LIST
    value COVERAGE_CONFIG_FLAG  COVERAGE_ESCAPE  COVERAGE_ESCAPED_BRACKETS  COVERAGE_FOLDER_BRACKETS
    value COVERAGE_INI_FILES  COVERAGE_INI_SECTION  COVERAGE_RC_FILE  COVERAGE_WILDCARD_START
    value NON_PYTHON_TEST_PATTERNS  PARAMETRIZED_TEST_PATH  PYTEST_FOLDER_ARGUMENT  VAGUE_TEST_TITLE_WORDS
config/configurations/typescript.ts
    value DEFAULT_PROJECT_FILE_LIMIT  DEFAULT_PROJECT_LIMIT_OPTION  MISSING_TSCONFIG_HELP  MISSING_TSCONFIG_MESSAGE
    value MISSING_TSCONFIG_RULE  OPTION_HELP  STRICT_FAMILY_OPTIONS  TSCONFIG_EXPLANATIONS  TSCONFIG_NAME
    value TYPESCRIPT_RULES  TYPESCRIPT_TEST_RULES  UNREADABLE_TSCONFIG_HELP  UNREADABLE_TSCONFIG_RULE
config/configurations/xcode.ts
    value ASSET_CONTENTS  ASSET_EXPLANATIONS  ASSET_KIND_SUFFIX  ASSET_REFERENCE_ENDINGS  BUILD_SETTING_EXPLANATIONS
    value DEFAULT_SOURCE_LANGUAGE  EMPTY_SET_MESSAGE  IMAGE_SET  INSECURE_TRANSPORT_MESSAGE
    value INSECURE_TRANSPORT_SETTING  LINT_SCRIPT  NAMED_SETS  PLIST_KEY  UNTARGETED_FILE_MESSAGE  WORD_SEPARATOR
    value XCODE_RULES  XCSTRINGS_EXPLANATIONS
config/engine.ts
    value BASE_FLAG  BATCH_FILE  BROKEN_TOOL_ADVICE  CANCELED_CHECK_NOTE  CHECK_STATUSES  COMMAND_PLACEHOLDER
    value COMMENT_BLIND_ARGUMENTS  COMPARED_CONTENTS  CONFIG_BOUND_RUNNERS  CONFIG_PLACEHOLDER  COPY_FOLDER_NAME
    value COPY_FOLDER_TRIES  COPY_IGNORE_TEXT  COPY_ROOT  COPY_ROOT_FILES  COVERAGE_DIMENSIONS
    value DECLARATION_CONFIG_EXTENSIONS  DEPENDENCY_FILES  DEPENDENCY_REVISION_NOTE  DOCKER_DAEMON_NOTE
    value DOCKER_MISSING_MESSAGE  DOCKER_TOOL  EACH_PLACEHOLDER  EMPTY_FINDING_MESSAGE  ESCAPED_COPIES_FOLDER
    value FAILED_STATUSES  FILES_BETWEEN_PAUSES  FILES_PLACEHOLDER  FILE_GROUP  FILE_LINK  FILE_PLACEHOLDER
    value FIX_CANCELED_MESSAGE  FIX_FLAG  FIX_ROUNDS  FORMATTER_CHECKS  GSPOT_CHECK_PREFIX  HOOK_FLAG
    value IGNORED_PATHS_MESSAGE  INCOMPLETE_STATUSES  INVALID_FINDING_MESSAGE  JSON_PREVIEW_LENGTH  JSON_START
    value KNIP_ISSUE_MESSAGES  LEADING_DOT_SLASH  LOCAL_RULES_SETTING  LOCAL_RULE_EXTENSION
    value MISSING_GENERATED_FILE_MESSAGE  MISSING_RULE_HELP  MISSING_RULE_MESSAGE  MODULE_FAILURE
    value NO_ERROR_OUTPUT_MESSAGE  NO_FILES_MESSAGE  NO_OUTPUT_MESSAGE  ONLY_FLAG  OUT_OF_MEMORY
    value OUT_OF_MEMORY_MESSAGE  PASSED_RESULT  PATH_PLACEHOLDER  POINTER_PLACEHOLDER  PROCESS_KILLED_LINE
    value PROCESS_PLACEHOLDER_LIMIT  PROGRESS_INTERVAL_MILLISECONDS  RAN_STATUSES  REPORTED_SKIP_CAUSES  RULE_GROUP
    value RUNNING_CHECKS_SHOWN  SEMGREP_PARSE_ERRORS  SEMGREP_PARSE_EXIT  SEMGREP_PARSE_RULE
    value SEMGREP_UNMATCHED_SUPPRESSION  SETTING_ONLY_PLACEHOLDER  SHORT_HASH_LENGTH  SKIP_CAUSES  STAGED_FILES
    value STAGED_FLAG  STAGE_FILTERS  STALE_IGNORE_EXPLANATION  STALE_IGNORE_RULE  TAPLO_OUTPUTS
    value TOOL_ARGUMENTS_MESSAGE  UNIX_COMMAND_LIMIT  UNSAFE_FIXES  WINDOWS_ARGUMENT_OVERHEAD  WINDOWS_COMMAND_LIMIT
    value WINDOWS_ESCAPE_EXPANSION  WINDOWS_PROCESS_LIMIT  WINDOWS_QUOTES_LENGTH  WORKING_TREE
    value WORKSPACE_PLACEHOLDER
config/generation/builders.ts
    value ALL_LEVEL_MARKER  BIN_FOLDER_START  BLANK_LINE  CHECKOUT_OPTIONS  CI_BASE_ARGUMENTS  CI_BASE_VARIABLE
    value CI_DIFF_LINES  CI_DIFF_MESSAGE  CI_EXAMPLE_TEST_CHECKS  CI_FILES  CI_JOB_NAME  CI_PINS  CI_STEP_NAMES
    value CI_TIMEOUT_MINUTES  COMMANDS_HEADING  COMMIT_MESSAGE_PATH_LINES  FOLDER_RULE_LINE  GENERATED_FILES_LINE
    value GENERATED_HEADER_TEXT  GITHUB_BASE_EXPRESSION  GITHUB_CONCURRENCY  GITHUB_EVENTS  GITHUB_EVENT_BASES
    value GITHUB_EXPRESSION_MESSAGE  GITHUB_PUSH_CONDITION  GITHUB_WORKFLOW  GITLAB_BASE_LINE  GITLAB_CACHE
    value GITLAB_CACHE_FOLDER  GITLAB_EVENT_BASES  GITLAB_MISE_FOLDER  GITLAB_MISE_IMAGE  GITLAB_RULES
    value GITLAB_VARIABLES  GITLAB_WORKFLOW  HOOK_PROGRAM_MISSING  HOOK_REPORT_SENTENCE  LFS_MISSING_GUARD
    value MARKDOWN_HEADING  PUSH_CHECK_SENTENCE  PUSH_INPUT_REPLAY  PUSH_INPUT_SAVE  PYRIGHT_CONFIG_FILE
    value RULES_HEADING  RULE_FIT_LINE  RULE_OPENING_PREFIX  RULE_PRECEDENCE_LINE  SETTINGS_EDIT_LINES
    value SLASH_COMMENT_EXTENSIONS  SLASH_COMMENT_FILES  STAGED_CHECK_SENTENCE  TEST_CHECK_NAME  YARN_PNP_FILE
config/generation/files.ts
    value BUILD_OUTPUT_FOLDERS  BUILD_OUTPUT_PATTERNS  CHANGE_LABEL_WIDTH  CONFIG_SCOPES_FOLDER  DIFF_CONTEXT_LINES
    value GSPOT_FOLDER_PATTERNS  HOOKS_CHANGED_NOTE  LEADING_PATH_SEGMENTS  ON_DISK_LABEL  OVERRIDES_PLACEHOLDER
    value STALE_LOCKFILE_NOTE  TARGET_MODULE_PLACEHOLDER  TARGET_PLACEHOLDER  TOOLS_CHANGED_NOTE  TS_EXTENSION
config/generation/setup.ts
    value ADDS_BLOCK_NOTE  ALWAYS_SELECTED_NOUN  ATTRIBUTES_ROW  CARRIED_TOOLS  CARRYOVER_GROUPS  CARRYOVER_HEADING
    value CARRYOVER_ROW_START  CHANGE_LATER_MESSAGE  CI_FILE_NOTE  CI_FILE_NOTES  CI_OFF_MESSAGE  COLUMN_GAP
    value COMMITLINT_CHECK  CONFIGURATION_WIDTH  DELETED_RULES_NOTE  DETECTED_SETTINGS  DROPPED_LINE_SETTINGS
    value DROPPED_LINE_SETTINGS_NOTE  EDITORCONFIG_FILE  EDITORCONFIG_WORDS  EMPTY_CARRYOVER  FIRST_NUMBER
    value FOREIGN_HOOK_NOTE  FORMATTER_DEFAULTS  GENERATED_FILE_NOUN  GSPOT_FOLDER_NOTE  GSPOT_PIN_NOTE
    value IGNORE_FILES  IGNORE_FILE_NAME  IGNORE_REASON_START  INSTALL_LOCKFILE_NOTE  LEADING_COMMENTS  LIMIT_RULE
    value LINT_COMMANDS_HEADING  LINT_FOLDERS_HEADING  LINT_FOLDER_MESSAGE  LOCAL_RECORDS  MARKDOWNLINT_ALIASES
    value MARKDOWNLINT_CHECK  MARKDOWNLINT_RETIRED_RULES  MARKDOWNLINT_RUNNER_FILE  NOT_COMPARED_MESSAGE
    value NPM_PIN_NOUN  ORIGIN_WIDTH  OTHER_CONFIG_MESSAGE  PRETTIER_DEFAULTS  PRETTIER_EXCLUDE_KEY
    value PRETTIER_FILE_FORMATS  PRETTIER_OVERRIDES_KEY  PRETTIER_PACKAGE_KEY  PRETTIER_SCRIPT_NAME
    value PRETTIER_SCRIPT_NOTE  PRINTED_RULE_TOOLS  PRINT_TIMEOUT_SECONDS  PROSE_TAGS  PYRIGHT_CHECKED_FILES
    value PYRIGHT_TABLES  PYTHON_PIN_NOUN  PYTHON_TAG  RENORMALIZE_NOTE  REPLACED_CONFIG_NOTE  REPLACING_FILE_NOTE
    value RUFF_ALL_SELECTOR  RUFF_ANY_PREFIX  RUFF_CHECK_IDS  RUFF_FORMAT_KEYS  RUFF_STYLE_KEYS  RULE_PRINT_FLAG
    value SCAN_FIRST_MESSAGE  SCRIPT_CONFIG_FILE  SCRIPT_EXTENSIONS  SCRIPT_FILES  SETTINGS_NOTE  TAB_STEP
    value TEMPLATE_SETTINGS_NOTE  TOOL_PIN_NOUN  UNREADABLE_CONFIG_MESSAGE  UNREAD_CONFIG_MESSAGE
    value UNREAD_SETTING_NOTE  UNREAD_SUBMODULE_MESSAGE  UNREAD_TYPOS_MESSAGE
config/main.ts
    value ALLOWED_CHOICES  COMMANDER_ERROR_PREFIX  COMMANDS_HELP_MESSAGE  COMMAND_SUGGESTION  DASH_VALUE_HELP
    value FATAL_ERROR_EVENTS  GLOBAL_OPTIONS  HELP_ERROR_CODE  HELP_FLAG  HELP_MIN_WRAP_WIDTH  HELP_WIDTH
    value INVALID_VALUE  NAME_LIST_SEPARATOR  PROCESS_ARGUMENTS_START  PROGRAM_EXIT_CODES  PROGRAM_HELP_FOOTER
    value UNKNOWN_COMMAND_ERROR_CODE  UNKNOWN_COMMAND_NAME  UNKNOWN_OPTION_ERROR_CODE  USAGE_LINE  YARN_BERRY_NOTE
    value YARN_CLASSIC_NOTE
config/manifests.ts
    value CASE_NAMES  CHECK_CWD_VALUES  CHECK_INPUT_HOOKS  CHECK_NEEDS  CHECK_RUNS  CHECK_STAGES  COMMIT_STAGE
    value CONFIGURATIONS_FOLDER  DEFAULT_FILE_PATTERN  DEFAULT_GROUPED_PATTERN  DEFAULT_OUTPUT_FORMAT
    value DEFAULT_PATTERN  DETECTION_LABELS  DETECTION_TAG_LABELS  DOCS_PATHS  DOCS_ROUTES  EXTENSION_PATTERN
    value FILE_KINDS  GROUPS  GSPOT_ADD  GSPOT_CHECK  GSPOT_IGNORE  GSPOT_INIT  GSPOT_INSTALL  GSPOT_PATHS
    value GSPOT_REMOVE  GSPOT_SCAN  HOOK_COMMANDS  INSTALLED_HOOKS  INSTALLER_VERSION_MESSAGE  LEVELS  MANIFEST_FILE
    value MAX_EXIT_CODE  MESSAGE_HOOK  MESSAGE_STAGE  MINIMUM_VERSION_PATTERN  MISE_CONFIG_FILE  MISE_LOCKFILE
    value NAMED_CATEGORIES  NAME_PATTERN  NUMERIC_MINIMUM_MESSAGE  POSTGRES_MIGRATIONS_PATH  PUSH_HOOK  PUSH_STAGE
    value ROOT_RUNS  RULES_FOLDER  RULE_FILE_PATTERN  RULE_PLACEHOLDER  SETTING_LANGUAGES  SHEBANG_TAG
    value SHIPPED_CHECKSUM_PATTERN  SHIPPED_FILES_FOLDER  SOURCE_FILE_GROUPS  STAGES  TOOL_KINDS
    value VALID_UNICODE_MESSAGE
config/parsers/code.ts
    value ALL_POSITIONAL_PARAMETERS  ASTRO_EXTENSION  ASTRO_FRONT_MATTER  BASH_BRANCH_NODES  BASH_COMMAND_NODES
    value BASH_COMPOUND_NODES  BASH_TOKEN_FORMS  BLOCK_COMMENT_END  COMMENT_EXPRESSION  COMMENT_NODES
    value COMPONENT_EXTENSION  COMPONENT_GRAMMARS  DELEGATING_COMMANDS  DOCSTRING_PREFIXES  DOWNLOAD_COMMANDS
    value EMPTY_ASSIGNMENT  END_OF_OPTIONS  EXPANSION_NODES  FENCE_GRAMMARS  FLAG_PREFIX  FORWARDED_ARGUMENTS
    value FOR_HEADER_FIELDS  GETOPTS_COMMAND  GLOBAL_DECLARATION_FLAG  GRAMMARS_FOLDER  GRAMMAR_EXTENSIONS
    value GRAMMAR_FILE_EXTENSION  GRAMMAR_NAMES  HTML_ALTERNATE_COMMENT_END  HTML_COMMENT  HTML_COMMENT_END
    value HTML_EMPTY_COMMENT  IFS_VARIABLE  INTERPRETER_COMMANDS  JAVASCRIPT_DEFAULT_OPERATORS
    value JAVASCRIPT_ENVIRONMENT_FIELDS  JAVASCRIPT_ENVIRONMENT_GETTERS  JAVASCRIPT_LITERAL_NODES
    value JAVASCRIPT_PROPERTY_NODES  LOCAL_DECLARATION_WORDS  MARKUP_TEXT_NODES  MAXIMUM_CODE_POINT  MDX_ESM
    value OS_ENVIRONMENT_MEMBERS  OS_MODULE  PARSES_BETWEEN_TURNS  POSITIONAL_PARAMETER  PRIVATE_SWIFT_VISIBILITIES
    value PROGRAM_PREFIX_ARGUMENT  PYTHON_DECLARATION_NODES  PYTHON_DEFINITION_NODES  PYTHON_EXTENSION
    value PYTHON_EXTENSIONS  PYTHON_FROM_STATEMENT  PYTHON_FUNCTION_NODES  PYTHON_IMPORT_NODES
    value PYTHON_IMPORT_STATEMENT  PYTHON_LITERAL_NODES  PYTHON_MODULE_SUFFIXES  PYTHON_RAW_STRING_PREFIX
    value PYTHON_SCOPE_NODES  PYTHON_STRING_ESCAPE  PYTHON_STRING_ESCAPES  QUOTED_VALUE_NODES  RELATIVE_IMPORT
    value REMOVE_FILE_COMMAND  SAVED_IFS  SCRIPT_LANGUAGE_ATTRIBUTE  SEQUENCE_COMMAND  SHIFT_COMMAND
    value STRING_EXPANSION_NODES  STYLE_LINE_COMMENT  SWIFT_ATTRIBUTE_NODE  SWIFT_CALL_NODE  SWIFT_ENVIRONMENT
    value SWIFT_EXTENSION  SWIFT_IDENTIFIER_NODE  SWIFT_IMPORT_NODE  SWIFT_IMPORT_TAG  SWIFT_TAG_WORDS
    value SWIFT_TEST_ATTRIBUTES  SWIFT_TEST_MODULES  SWIFT_TEST_TAG  SWIFT_TEST_TARGET_CALLS  SWIFT_TEST_TARGET_TAG
    value SWIFT_TYPE_NODE  SWIFT_WASM_FLAGS  TAG_GRAMMARS  TEMPORARY_FILE_COMMAND  TEMPORARY_VALUE_NODES
    value TRAP_COMMAND  TRAP_SOURCE_ROWS  TRAP_STRING_ESCAPES  TSX_LANGUAGES  VARIABLE_NAME  YAML_SCALAR_TOKENS
config/parsers/formats.ts
    value AGENTS_FILE  BLOCK_PATH_MESSAGE  BLOCK_STYLES  CONFIG_TOML_FORMAT  DEFAULT_JSON_INDENT  DETACH_PREFIX
    value DOCKER_INSTRUCTION  EDGE_SLASHES  EDITED_TOML_FORMAT  EDITORCONFIG_COMMENT  EDITORCONFIG_SECTION
    value ESCAPED_CHARACTER  ESCAPE_LENGTH  GITATTRIBUTES_FILE  HEADER_WITHOUT_PATH_MESSAGE  HTTP_HEADER_LINE
    value INDENTED_LINE  INI_EXTENSIONS  JSONC_EXTENSION  JSONC_OPTIONS  JSON_EXTENSION  JSON_INDENT_PATTERN
    value LEADING_NEWLINE  MALFORMED_HEADER_MESSAGE  MARKERS  MISSING_RANGE_MESSAGE  NGINX_ESCAPES
    value NGINX_PUNCTUATION  PATH_PREFIXES  QUOTED_ARGUMENT  SETTINGS_TOML_FORMAT  SITEMAP_LOCATION
    value TABLE_PROPERTY_FLAGS  TOML_EXTENSION  TOML_KINDS  TOOL_PROJECT_TOML_FORMAT  WHITESPACE_CHARACTER
    value WORD_START_STOPS  WORD_STOPS  YAML_EXTENSIONS  YAML_FORMAT  YAML_OPTIONS  YAML_POSITION_OPTIONS
config/parsers/projects.ts
    value BUN_LOCKFILE  GIT_SUFFIX  GROUP_CYCLE_MESSAGE  IMPORTER_LOCKFILES  INLINE_COMMENT
    value INSTALLED_DEPENDENCY_SECTIONS  INVALID_STRING_MESSAGE  JAVASCRIPT_LOCKFILES  JAVASCRIPT_RUNTIMES
    value JSCONFIG_FILE  LINE_CONTINUATION  LOCKFILES  LOCKFILE_ROOT_IMPORTERS  LOCKFILE_ROWS  LOCKFILE_URL_FIELDS
    value LOCKFILE_WORKSPACE_KEYS  MISSING_EXTENDED_CONFIG  MISSING_FILE_REF_MESSAGE  MISSING_MAIN_GROUP_MESSAGE
    value MISSING_ROOT_MESSAGE  NPM_PACKAGE_FOLDER  OCTAL_ESCAPE_START  PACKAGE_JSON  PACKAGE_SWIFT
    value PATHS_BASE_OPTION  PBXPROJ_FILE  PBXPROJ_SUFFIX  PIPFILE  PNPM_PEER_START  PNPM_ROOT_IMPORTER
    value PROJECT_ESCAPE  PROJECT_ESCAPES  PROJECT_PUNCTUATION  PROJECT_TOKENS  PYPROJECT_TOML  PYTEST_TABLE
    value PYTHON_LOCKFILES  PYTHON_NAME_SEPARATORS  REQUIREMENTS_TXT  REQUIREMENT_NAME  REQUIREMENT_NAME_END
    value RUNTIME_COMMAND  RUNTIME_TAG  SETTING_REFERENCE  STRICT_CONCURRENCY  SWIFTPM_TARGET_FOLDERS
    value SWIFT_SIX_PREFIX  TRAILING_TEXT_MESSAGE  TSCONFIG_FILE  TS_EMPTY_FILES_CODE  TS_NO_FILES_CODE
    value TS_UNKNOWN_VALUE_CODE  UV_LOCKFILE  YARN_CLASSIC_HEADER  YARN_CLASSIC_PROPERTY  YARN_LOCKFILE
config/parsers/sql.ts
    value ARRAY_DECLARATION  ARRAY_PARSE_ERRORS  ARRAY_RETURN  ASSIGNMENT_TARGET  ATOMIC_FRAME  BODY_RETURN
    value CALL_NODES  DISCARDED_QUERY_SHIFT  DOLLAR_TAG_BLOCKER  EXPRESSION_SELECT  IDENTIFIER_START  LIST_COMMA
    value NOT_WHITE_SPACE  PARSE_MODES  PLPGSQL_CASE_LABEL  PLPGSQL_DYNAMIC_FIELDS  PLPGSQL_IMPLICIT_VARIABLES
    value PLPGSQL_NUMBERED_READS  PLPGSQL_POSITIONAL_KINDS  PLPGSQL_QUERY_FIELDS  PLPGSQL_STATEMENT_PREFIX
    value PLPGSQL_VARIABLE_KINDS  POSTGRES_WORD  QUERY_SPACE_RUN  RANGE_CHILDREN  RECORD_TYPE_NAME  RELATION_NODES
    value SQL_ESCAPES  SQL_FORMAT_FIELD  SQL_QUOTE_FUNCTIONS  TOKEN_INSIDE  TYPE_NODES  WORD_CHARACTER  WRITE_EVENTS
config/repository/files.ts
    value ANY_FOLDER_PREFIX  ATTRIBUTE_ASSIGNMENT_SIDES  ATTRIBUTE_FIELDS  ATTRIBUTE_GLOB_CHARACTERS  ATTRIBUTE_LINE
    value ATTRIBUTE_QUOTED_CHARACTERS  BANNER_BYTES  BINARY_EXTENSIONS  BINARY_TAG  BUILD_LAUNCHERS
    value CONFIGURATION_ORIGINS  CONFLICT_END  CONFLICT_SEPARATOR  CONFLICT_START  DEFAULT_DIALECT  DIFF_ATTRIBUTE
    value DOCKERFILE_EXTENSION  DOCKERFILE_FILENAME  DOCKERFILE_NAME  DOCKERIGNORE  DOTENV_PREFIX  EMPTY_JSON_TEXT
    value ENV_EXECUTABLE_SUFFIX  ENV_SPLIT_FLAG  EVERY_REPOSITORY_EVIDENCE  EXTENSION_TAGS  FILENAME_TAGS
    value FILE_PREFIX_BYTES  FILTER_ATTRIBUTE  GENERATED_ATTRIBUTE  GENERATED_HEADER_LINE  GENERATED_HEADER_MARK
    value GENERATOR_OUTPUT_BANNERS  GITIGNORE_FILE  GITLINK_MODE  GIT_ATTRIBUTES_BLOCK
    value GIT_CHECK_ATTRIBUTES_ARGUMENTS  GIT_CHECK_IGNORE_ARGUMENTS  GIT_FILE_MODES  GIT_INDEX_FILES_ARGUMENTS
    value GIT_MODES  GIT_UNTRACKED_FILES_ARGUMENTS  HEADER_LINES_CHECKED  IGNORED_ATTRIBUTE_LINE
    value IGNORED_ATTRIBUTE_PATTERN  IGNORE_COMMENT_START  IGNORE_NEGATION_START  INTERPRETER_DIALECTS  KIND_ORIGINS
    value LFS_FILTER  LICENSE_FILE  LICENSE_TAGS  MARKDOWN_EXTENSION  MISE_CONFIG_GLOB  MISE_FILES
    value MISE_SHARED_FILES  NEEDS_GIT_MESSAGE  NOTICE_FILE  NO_EMPTY_FOLDERS_FLAG  QUOTED_ATTRIBUTE_PATTERN
    value ROOT_SCOPE  SCRIPT_TAG  SETTINGS_FILE  SETTING_PLACEHOLDER  SET_STATE  SET_VALUES  SHEBANG_INTERPRETERS
    value SHEBANG_PREFIX  SHEBANG_TAGS  SOURCE_KIND  SYMLINK_MODE  SYMLINK_TAG  TEXT_ATTRIBUTE  TEXT_TAG
    value TOML_BARE_KEY  TRAILING_BLANK_LINE  TRAILING_VERSION  UNSET_STATE  UNTRACKED_FOLDERS_ARGUMENTS
    value VENDORED_ATTRIBUTE  VENDORED_FOLDERS
config/repository/git.ts
    value BLOB_HEADER  COPIES_FOLDER  FIRST_NON_PRINTABLE_BYTE  FIRST_PRINTABLE_BYTE  GIT_COMMAND_CONFIGURATION
    value GIT_CREATION_COMMANDS  GIT_FLAG_ARGUMENTS  GIT_FOLDER_VARIABLE  GIT_LOCALE  GIT_LOCAL_VARIABLES_ARGUMENTS
    value GIT_NONLOCAL_ENVIRONMENT_NAME  GIT_PATH_ARGUMENTS  GIT_PATH_VARIABLES  GIT_SETTING_ARGUMENTS
    value GIT_TOP_LEVEL_ARGUMENTS  GIT_VARIABLE_PREFIX  GIT_WORK_TREE_VARIABLE  HASH_PATTERN  HASH_SOURCE
    value HOOKS_PATH_FAILURE_MESSAGE  HOOKS_PATH_SETTING  INDEX_LINE  INVALID_GIT_STREAM_MESSAGE  LINE_FEED
    value NOT_REPOSITORY_CODE  NOT_REPOSITORY_MESSAGE  OCTAL_BYTE_WIDTH  OCTAL_PATH_BYTE  PATH_ESCAPES
    value QUOTED_PATH_CHUNKS  SET_HOOKS_PATH_ARGUMENTS  SIZE_GROUP  SPARSE_CHECKOUT_MESSAGE  SPARSE_CHECKOUT_SETTING
    value TRAILING_NEWLINE  TREE_LINE  UNSET_HOOKS_PATH_ARGUMENTS  UNSUPPORTED_GIT_FILE_MESSAGE
config/repository/projects.ts
    value FROZEN_INSTALLS  GSPOT_MISE_OPTIONS  GSPOT_MISE_TOOL  GSPOT_PACKAGES  GSPOT_PROGRAM  HOOK_PACKAGES
    value LERNA_DEFAULT_PACKAGES  LERNA_FILE  MISE_NODE_PIN_COMMAND  PACKAGE_MANAGERS  PACKAGE_MANAGER_HASH_SUFFIX
    value PACKAGE_MANAGER_LABELS  PACKAGE_MANAGER_RUNNERS  PNPM_WORKSPACE_FILE  PNPM_WORKSPACE_INSTALL
    value REQUIREMENTS_FILE  RUSH_FILE  SETUP_NODE  SETUP_NODE_VERSION  WORKSPACE_IGNORED_GLOBS  YARN_BERRY_INSTALL
    value YARN_BERRY_MAJOR  YARN_BERRY_VERSION
config/repository/revisions.ts
    value ABSENT_HASH  BRANCHES_PREFIX  COMMITTED_ENCODING_MESSAGE  COMMIT_FIELD_END  COMMIT_RECORD_END
    value COMMIT_SUFFIX  CRLF_INDEX_LINE  DEFAULT_BRANCHES  DELETED_REF_CAUSE  FORCE_PUSH_MESSAGE
    value GIT_ALTERNATES_PATH  GIT_BLOBS_ARGUMENTS  GIT_CHANGED_COMMITS_ARGUMENTS  GIT_CHANGED_PATHS_ARGUMENTS
    value GIT_CHECKOUT_ARGUMENTS  GIT_COMMITTED_PATHS_ARGUMENTS  GIT_COMMIT_MESSAGE_ARGUMENTS
    value GIT_DIFF_NAMES_ARGUMENTS  GIT_EMPTY_INDEX_ARGUMENTS  GIT_EMPTY_TREE_ARGUMENTS  GIT_HASH_ARGUMENTS
    value GIT_HASH_EXISTS_ARGUMENTS  GIT_HASH_FORMAT_ARGUMENTS  GIT_HEAD_ARGUMENTS  GIT_HEAD_SETTINGS_ARGUMENTS
    value GIT_INIT_ARGUMENTS  GIT_IS_ANCESTOR_ARGUMENTS  GIT_LINE_ENDINGS_ARGUMENTS  GIT_LOCAL_BRANCHES_ARGUMENTS
    value GIT_LOG_ARGUMENTS  GIT_LS_TREE_ARGUMENTS  GIT_MERGE_BASE_ARGUMENTS  GIT_NO_OPTIONAL_LOCKS
    value GIT_PEEL_ARGUMENTS  GIT_RAW_ATTRIBUTES_PATH  GIT_REF_NAME_ARGUMENTS  GIT_REMOTE_ARGUMENTS
    value GIT_REMOTE_HEADS_ARGUMENTS  GIT_REV_LIST_ARGUMENTS  GIT_ROOT_COMMITS_ARGUMENTS  GIT_SETUP_FILES_ARGUMENTS
    value GIT_SET_HEAD_ARGUMENTS  GIT_SHALLOW_ARGUMENTS  GIT_SHALLOW_PATH  GIT_STAGED_SETTINGS_ARGUMENTS
    value GIT_STATUS_ARGUMENTS  GIT_SYMBOLIC_HEAD_ARGUMENTS  GIT_TREE_ARGUMENTS  GIT_TREE_NAMES_ARGUMENTS
    value GIT_UNBORN_HEAD_ARGUMENTS  GIT_UPDATE_INDEX_ARGUMENTS  GIT_UPSTREAM_ARGUMENTS  GIT_VERIFY_COMMIT_ARGUMENTS
    value GIT_WRITE_TREE_ARGUMENTS  INVALID_PUSH_INPUT_MESSAGE  MISSING_PUSH_REVISION_MESSAGE  NAME_ONLY_FLAG
    value NON_COMMIT_CAUSE  NOT_FLAG  NO_CHANGES_CAUSE  NO_SETTINGS_CAUSE  ORIGIN_REMOTE  PEEL_FAILURE_MESSAGE
    value PEEL_SUFFIX  PRIVATE_INDEX_FILE  PUSH_INPUT_MESSAGE  PUSH_SKIP_CAUSES  RAW_BLOB_ATTRIBUTES  REMOTES_FLAG
    value REMOTES_PREFIX  REMOTE_HEAD  REMOTE_HEAD_FIELD_COUNT  REMOTE_HEAD_HELP  SETUP_PATHS  SHALLOW_CLONE_HELP
    value STATUS_PATH_START  TREE_SUFFIX  UNCHANGED_STATUS  UNFETCHED_PUSH_MESSAGE  UNREADABLE_BLOBS_MESSAGE
    value UNREADABLE_ENTRIES_MESSAGE  UNREADABLE_HISTORY_MESSAGE  UNREADABLE_MESSAGES_MESSAGE  UNTRACKED_STATUS
config/repository/setup.ts
    value AGENT_FILES  ALL_FILES_GLOB  BIN_FOLDER_PREFIX  CI_PROVIDERS  COMMAND_FILES  COMMAND_KEYS
    value COMMAND_SEPARATORS  DEFAULT_TASK_SUFFIX  EVERY_FILE_GLOBS  FOREIGN_CI_FILES  FOREIGN_HOOK_FOLDERS
    value FORMAT_SCRIPT  GITHUB_WORKFLOWS_FOLDER  GITLAB_CI_FILE  GITLAB_CI_FOLDER  HOOK_FOLDER_PATH
    value HOOK_ID_SEPARATOR  HOOK_SHEBANG  HUSKY_PATH  KEPT_DOT_FILE  LEFTHOOK_EXTENSIONS  LEFTHOOK_NAMES
    value LEFTHOOK_PREFIXES  LFS_GUARD_PREFIX  LFS_HOOKS  LFS_PUSH_CALLS  LINT_COMMAND_FIXES  LINT_COMMAND_NAMES
    value LINT_FOLDERS  LINT_PACKAGE  LINT_STAGED_KEY  MISE_TASKS_KEY  MISE_TASK_FOLDER  MISE_TASK_FOLDERS
    value ORIGIN_URL_SETTING  OTHER_FORMATTER_MESSAGE  OVERLAPPING_TOOLS  PRE_COMMIT_FILE  PRE_COMMIT_TOOL
    value PYGREP_LANGUAGE  QUOTE_MARK  REMOTE_URL_SCHEME  REMOTE_URL_USER  ROOT_SCOPE_MARK  RULE_FOLDERS
    value RUNNER_NAMES  RUN_WORD  SAMPLE_HOOK_SUFFIX  SIMPLE_GIT_HOOKS_KEY  SLASH_COMMENT_LINE  TASK_AFTER_RUN
    value TASK_NAME_SEPARATOR  UNQUOTED_COMMENT
config/settings/detected.ts
    value ASTRO_CONFIGURATION  BASH_CONFIGURATION  BUNDLER_PACKAGES  CLOUDFLARE_CONFIGURATION  FASTAPI_CONFIGURATION
    value FORMAT_CONFIGURATION  IMPORT_EXTENSION_SETTING  JAVASCRIPT_CONFIGURATION  MESSAGES_FOLDER
    value MESSAGE_FILE_SUFFIX  NESTJS_CONFIGURATION  NEXTJS_CONFIGURATION  OPENAPI_CONFIGURATION  OPENNEXT_PACKAGE
    value OPENNEXT_TYPE_DEFAULTS  PYTHON_CONFIGURATION  REACT_NATIVE_CONFIGURATION  SITE_CONFIGURATION
    value SWIFT_CONFIGURATION  TRANSLATIONS_CONFIGURATION  TRPC_CONFIGURATION  TS_SUFFIX_IMPORT
    value TYPESCRIPT_CONFIGURATION  XCODE_DESTINATIONS
config/settings/fields.ts
    value ARROW_PARENS  FORMAT_INDENT_STYLES  FORMAT_OVERRIDE_MIN_FIELDS  INDENT_DEFAULT  INDENT_MAX
    value LIMIT_DEFINITIONS  MAX_PERCENTAGE  PATH_ROLES  PRINT_WIDTH_DEFAULT  PRINT_WIDTH_MAX  PRINT_WIDTH_MIN
    value PROSE_WRAPS  QUOTE_STYLES  REASON_DESCRIPTIONS  RELATIVE_PATH_PATTERN  REMOVAL_REASON_DESCRIPTION
    value SETTING_ORIGIN_KINDS  SETTING_TYPES  TRAILING_COMMAS
config/settings/file.ts
    value ALL_LEVEL_SUMMARY  COMMAND_CHECK_HELP  COMMAND_CHECK_ID  COMMAND_CHECK_WHY  DEVICE_NAME
    value ESCAPED_GLOB_CHARACTERS  FIRST_TABLES  GSPOT_FOLDER_PATH  HIDDEN_FACT_KEYS  JSON_SCHEMA_DIALECT
    value LAST_TABLES  LEFT_OUT_NOTES  LEVEL_SUMMARY  NO_CHECK_PATHS_MESSAGE  NO_CHECK_RULE_MESSAGE
    value NO_ROOT_SCOPE_MESSAGE  NO_SETTINGS_MESSAGE  REASON_PLACEHOLDER  RECORD_PATHS_MESSAGE  ROOT_KEYS
    value SCHEMA_DESCRIPTION  SCOPE_PATH_MESSAGES  SETTINGS_ENCODING_MESSAGE  SETTINGS_EXAMPLES
    value SETTINGS_PAGE_SENTENCE  SETTINGS_PREFACE  SETTINGS_PREFACE_LINES  SETTING_NAME_PLACEHOLDER
    value TABLE_DESCRIPTIONS  TOML_FILES  TOOL_TIMEOUT_SECONDS_DEFAULT  UNSAFE_CHARACTERS  UNSAFE_PATH_END
    value WEAKENINGS_CHECK  WEAKENINGS_IGNORE_MESSAGE  WINDOWS_SELECTOR_SEPARATOR
config/settings/tables.ts
    value ALLOWED_WORD  BIOME_COMPLEXITY_MAX  COMMITS_DEFINITIONS  COVERAGE_DEFINITIONS  DEPENDENCIES_DEFINITIONS
    value DOCKER_DEFINITIONS  DOCSTRING_CONVENTIONS  DOCS_DEFINITIONS  DOTTED_VERSION  ESLINT_PLUGIN_MODULE
    value ESLINT_PLUGIN_NAME  ESLINT_SEVERITIES  FROZEN_ALL  FROZEN_NONE  FROZEN_VERSION  IMPORT_EXTENSION_STYLES
    value JAVASCRIPT_DEFINITIONS  KNIP_PACKAGE_NAME  LICENSES_DEFINITIONS  MARKDOWNLINT_RULE_ID
    value MARKDOWNLINT_RULE_ID_REFUSAL  MATCHING_PROPERTY_NAME  NAMING_CATEGORY_DEFINITIONS  NAMING_LANGUAGES
    value NAMING_LANGUAGE_CATEGORIES  NAMING_TABLE_CATEGORIES  NAMING_TERM  NPM_PACKAGE_NAME  PLUGIN_SOURCE_REFUSAL
    value PROSE_DEFINITIONS  PYTHON_DEFINITIONS  REEXPORT_MODES  REPOSITORY_DEFINITIONS  RUFF_IMPORT_ORDER_SELECTOR
    value RUFF_RULE_PREFIX  RUFF_SELECTOR  RULE_CONDITIONS  RULE_TABLES  SITE_DEFINITIONS  SPELLING_LOCALES
    value SQLFLUFF_DIALECTS  STRUCTURE_DEFINITIONS  TRIVY_SEVERITIES  VENDOR_PREFIX_RULE  VERSION_COMPONENTS
    value ZUSTAND_DEFINITIONS
config/settings/validation.ts
    value ADD_REASON_MESSAGE  AT_TOP_LEVEL  COVERAGE_LINES_SETTING  EMPTY_REASON  FIRST_READ  MISSING_REASON_MESSAGE
    value REASONED_TABLE_FORM  REASON_WORDS_MIN  REMOVAL_REASON_SUGGESTION  REMOVED_CONFIGURATIONS  SETTING_RULES
    value SWIFT_TARGET_MESSAGE  TABLE_KEY_SEGMENTS  TRAILING_PERIOD  UNDER_TABLE
config/settings/values.ts
    value BOOLEAN_WORDS  CATEGORY_KEY_SEGMENTS  CATEGORY_PARENTS  GLOB_EXPRESSION  GLOB_WILDCARD
    value LANGUAGE_GROUP_TABLES  NAMING_KEY_LENGTH  NUMBER_TEXT  OVERRIDING_GROUPS  REASONED_VALUE_KEY
    value RECORD_PATHS_KEY  SHIPPED_DEFAULT_ORIGIN  SHIPPED_DEFAULT_OWNER  TOML_COMPOUND_START  TOML_QUOTES
config/system.ts
    value BYTES_PER_KILOBYTE  BYTES_PER_MEGABYTE  CACHE_FOLDER_MESSAGE  CACHE_FOLDER_NAME  CANCELED_START_MESSAGE
    value CLI_PACKAGE_JSON  DECLARATION_EXTENSIONS  DRIVE_LETTER  EMPTY_COMMAND_MESSAGE  ERROR_CODES
    value ESCAPE_CODE_POINT  EXECUTABLE_BITS  EXECUTABLE_FILE  EXECUTABLE_LAYOUTS  EXIT_CLEANUP_MILLISECONDS
    value EXIT_ERROR  EXIT_FINDINGS  FAILED_CODE  FILE_ENCODING_MESSAGE  FOLDER_CONTENTS  GIT_METADATA_NAME
    value GIT_PROGRAM  GLOB_EXCLUDE  GLOB_EXCLUSION  GLOB_SPECIAL_CHARACTERS  GSPOT_FOLDER  HEXADECIMAL_RADIX
    value INSTALLED_DEPENDENCY_FOLDERS  JSON_FLAG  LEADING_SLASH  LINE_BREAK  LINE_TEXT  LINK_REFUSAL  LIST_LIMIT
    value LOCAL_PATH_PREFIX  MESSAGE_END  MILLISECONDS_PER_DAY  MILLISECONDS_PER_SECOND  MINUTES_PER_DAY
    value MISE_PROGRAM  MISSING_CODE  MISSING_KINDS  MISSING_PATH_CODES  MISSING_TRACKED_FILE_MESSAGE  MODE_BITS
    value NODE_MODULES  NODE_PROGRAM  NPM_PROGRAM  OCTAL_RADIX  OPERATING_SYSTEMS  OUTPUT_CLOSE_MILLISECONDS
    value OUTPUT_LIMIT  OUTPUT_POLL_MILLISECONDS  OUTSIDE_PROGRAMS  OVER_LIMIT_COMPLETION  OWNER_WRITABLE_FILE
    value OWNER_WRITE_BIT  PARENT_SEGMENT  PATHEXT_DEFAULT  PATH_SEPARATORS  PERMISSION_BITS  PRIVATE_FILE
    value PRIVATE_FOLDER  PROCESS_CLEANUP_MESSAGE  PROGRESS_CLEAR  PYTHON_ENVIRONMENT_FOLDER  READ_ONLY_FILE
    value REGEXP_SYNTAX_CHARACTERS  RESERVED_SEGMENTS  RESULT_JSON_INDENT  SECONDS_PER_DAY  SECONDS_PER_MINUTE
    value SIGNAL_EXIT_CODES  SIMILAR_NAME_LIMIT  STACK_FRAME_LINE  STOP_GRACE_MILLISECONDS  STOP_POLL_MILLISECONDS
    value TAIL_LINES  TASKKILL_FLAGS  TASKKILL_GONE_CODE  TASKKILL_MISSING_MESSAGE  TASKKILL_PID_FLAG
    value TASKKILL_PROGRAM  TEMPORARY_FILE_NAME  TEMPORARY_FILE_PREFIX  TEMPORARY_FILE_SUFFIX
    value TEMPORARY_REMOVAL_OPTIONS  TERMINAL_COLOR_SEQUENCE  TERMINAL_CONTROL_CHARACTERS  TRAILING_SLASH
    value TYPO_FRACTION  TYPO_MIN  UNQUOTED_ARGUMENT  UNREADABLE_FILE_CODES  UNSAFE_PATH_MESSAGE
    value UNSTARTED_COMPLETION  UNSTOPPED  UV_PROGRAM  VERBOSE_FLAG  WHITESPACE_RUN  WRITABLE_FILE
    value WRITE_FAILURE_CODES
config/tools/installers.ts
    value BUNFIG_FILE  CERTIFICATE_KEYS  CONFIGURATION_GRAMMARS  CONNECTION_KEYS  CONNECTION_URL_KEY  CREDENTIAL_KEY
    value DELETED_LOCKFILE_MESSAGE  EMPTY_OUTPUT_MESSAGE  ENCODED_CREDENTIAL_KEY  GRAMMAR_ARCHIVE_LIMIT
    value GRAMMAR_RELEASES  GRAMMAR_TOOL_NOUN  HASH_COMMENT_LINE  HOOK_FOLDER_KINDS  HOOK_PROGRAM  INDEX_SETTINGS
    value INSTALL_FAILURE  INTEGRITY  LOCKFILE_CREDENTIAL_MESSAGE  LOCKFILE_FAILURE  LOCKFILE_URL_PASSWORD
    value NETWORK_ADVICE  NODE_MISSING_MESSAGE  NODE_PROXY_ADVICE  NOT_FOUND_STATUS  NOT_INSTALLED_STATUS
    value NPMRC_FILE  NPMRC_SETTINGS_MESSAGE  NPM_CONFIG_FOLDER_VARIABLE  NPM_DEFAULT_REGISTRY
    value NPM_LOCKFILE_CREDENTIAL_MESSAGE  NPM_SCOPE_REGISTRY_KEY  NPM_SETTING_PREFIX  NPM_SETTING_VARIABLE_PREFIX
    value NPM_TOOL_NOUN  NPM_TOOL_PROJECT  NPM_USER_CONFIG_VARIABLE  PACKAGE_MANAGER_ARGUMENTS
    value PACKAGE_MANAGER_SETTINGS_NAME  PACKAGE_MANAGER_UPGRADES  PROXY_VARIABLES  PYTHON_DEFAULT_INDEX_ORIGIN
    value PYTHON_PACKAGE_ORIGINS  PYTHON_TOOL_NOUN  PYTHON_TOOL_PROJECT  PYTHON_VERSION  READ_REGISTRY_MESSAGE
    value REDACTED  REGISTRY_AUTH_KEY  REGISTRY_URL_MESSAGE  RELEASE_AGE_VERSIONS  RELEASE_PAGE_LIMIT
    value REQUIREMENT_PACKAGE_NAME  TOOL_NODE  TOOL_PROJECTS  UNSET_HOOKS_NOTE  URL_CREDENTIALS  URL_SCHEME
    value UV_CHECK_FLAG  UV_FLAGS  UV_INSTALL_ARGUMENTS  UV_LOCKFILE_ARGUMENTS  UV_LOCKFILE_CREDENTIAL_MESSAGE
    value UV_PROJECT_ENVIRONMENT  UV_PROJECT_INSTALL_ARGUMENTS  UV_REINSTALL_FLAG  UV_SETTINGS_FILE
    value UV_STALE_LOCKFILE
config/tools/mise.ts
    value CHECKSUM_MISMATCH_MESSAGE  GITHUB_RATE_LIMIT  GITHUB_TOKEN_MESSAGE  MISE_BIN_PATHS_COMMAND
    value MISE_CEILING_PATHS_VARIABLE  MISE_CHECKSUM_MISMATCH  MISE_CHECKSUM_PATTERN  MISE_CONFIG_NAMES
    value MISE_CONFIG_PREFIXES  MISE_FORCE_FLAG  MISE_INSTALL_COMMAND  MISE_LAUNCHER_FOLDER  MISE_LOCKED_ENVIRONMENT
    value MISE_LOCK_COMMAND  MISE_LOCK_ENVIRONMENT  MISE_PLATFORMS  MISE_PLATFORM_PREFIX  MISE_PROJECT_FILES
    value MISE_PROJECT_MESSAGE  MISE_RELEASE_HOSTS  MISE_RELEASE_PROTOCOL  MISE_STALE_PROJECT_MESSAGE
    value MISE_TOOL_NOUN  MISE_TOOL_SOURCE_ARGUMENTS  MISE_TRUSTED_PATHS_VARIABLE  MISE_WHICH
    value RECOMMENDED_MISE_VERSION
config/tools/programs.ts
    value ACTIVE_ENVIRONMENT_VARIABLE  AVAILABLE_TOOL_STATES  BIN_FOLDER_NAME  CONFIG_FLAG  DISTRIBUTION_SUFFIX
    value INSTALL_HELP  JSON_INDENT  MISE_INSTALL_URL  NO_VERSION  NPM_BIN_FOLDER  PROJECT_DEPENDENCIES_MESSAGE
    value PROJECT_ENVIRONMENT_MESSAGE  PYTHON_EXECUTABLE  PYTHON_LIBRARY_FOLDERS  PYTHON_PACKAGES_FOLDER
    value RAISE_TIMEOUT_MESSAGE  ROOT_FOLDER_NAME  TOOL_ENVIRONMENT  TOOL_STATES  TYPESCRIPT_ESLINT_TOOL
    value TYPESCRIPT_PACKAGE  VERSION_FLAG
config/tools/rules.ts
    value BIOME_MANIFEST_TOOL  BIOME_RULE_PREFIX  ESLINT_BUILTIN_RULES  ESLINT_MANIFEST_TOOL
    value INSTALL_FOR_RULES_MESSAGE  MARKDOWNLINT_RULE_DESCRIPTION  MARKDOWNLINT_RULE_SCHEMA  RUFF_SUMMARY_FIELD
    value SHELLCHECK_RULE_IDENTIFIER  STYLELINT_MANIFEST_TOOL  STYLELINT_SYNTAX_RULE  SWIFTLINT_RULE_ARGUMENTS
    value SWIFTLINT_RULE_IDENTIFIER  SWIFTLINT_UNKNOWN_RULE  UNDEFINED_NAME_FIX
config/tools/vale.ts
    value VALE_ARCHIVE_LIMIT  VALE_BUILTIN_RULE_PREFIX  VALE_DOWNLOAD_NAME  VALE_INSTALL_ARGUMENTS
    value VALE_INSTALL_PREFIX  VALE_INSTALL_STEP  VALE_PACKAGES  VALE_PACKAGES_MESSAGE  VALE_PACKAGE_FOLDERS
    value VALE_PACKAGE_RELEASES  VALE_PACKAGE_REPOSITORY  VALE_RULE_IDENTIFIER  VALE_STYLES_PATH
    value VALE_TEMPORARY_NAME  VALE_TOOL
configurations/check-registry.ts
    value CHECK_CODE  GENERATOR_OUTPUT_CODE
    selectCheckCode(check)
configurations/database/postgres/checks/access/grants.ts
    POSTGRES_GRANTS_CHECKS['postgres/grants'].check(session, planned)  listCallerFindings({ functions }, level)
    listGrantAllFindings(migrations, planned)  listPublicFindings(key, routine, level)
configurations/database/postgres/checks/access/policy-names.ts
    value POSTGRES_POLICY_NAMES_CHECKS
    checkPolicyNames(session, planned)  findPolicyNameMessage(policy)  listRoleSpellings(policy)
configurations/database/postgres/checks/access/row-level-security.ts
    value ROW_LEVEL_SECURITY_CHECKS
    checkRowLevelSecurity(session, planned)  findUnexplainedClause({ migration, statement }, location, cache)
    listIdentityCalls(node)  listOpenClauses(policy, cache)  listPolicyFindings(policy, cache)
configurations/database/postgres/checks/constraint-names.ts
    value POSTGRES_CONSTRAINT_NAMES_CHECKS
    CHECKED_NAME_LISTERS.AlterTableStmt({ fields })  CHECKED_NAME_LISTERS.CreateStmt({ fields })
    CHECKED_NAME_LISTERS.IndexStmt({ fields: { idxname = '', unique, relation } })
    buildIndexName(table, { name, unique })  checkConstraintNames(session, planned)
    findConstraintNameMessage(named, written)  findWrittenName(name, text)
    isFittingName({ name, template }, written)  listCheckedNames(relation, constraints)
    listConstraintNames(table, kind, name, location?)  listRenamedNames(renamed)
configurations/database/postgres/checks/dependencies/bodies.ts
    buildRoutineQuery(body, procedural)  buildRoutineQuery.command.origin()  buildRoutineQuery.command.origin(index)
    checkDynamicCommand(context, expression, query)  checkRoutineQueries(context, body)
    checkRoutineQuery(context, query)  checkSqlCommand(context, query)  getDependencyStep(source, statement)
    getExceptionEffect(block)  getExceptionSnapshot(context, block, query)  getExpression(statement)
    getProtectedBlock(query, body)  getReturnExpression(statements, query)  getRoutineContext(context, routine)
    getUsingRows(context, query)  isCommandDeferred(context, query, node)  isRoutineInput(query, routine, name)
    parseRoutineBody(source, block, cache)  reportUnknownCommand(context, expression)
    setReturnExpression(context, query, source, statements)  setVariable(context, expression, target)
    visitQuery(context, step, procedural?)
configurations/database/postgres/checks/dependencies/calls.ts
    addBuiltIns(overloads, key, target)  canCast(type, expected)  getArgumentType(node, context)
    getArgumentValue(context, node)  getArgumentValues(context, parameters, callArguments)
    getArrayType(elements, context)  getCallResults(context, node)  getConstantType(literal)
    getExpressionType(node, context)  getInputPosition(parameters, index, argument)  getReturnType(call, context)
    getReturnedText(context, call)  hasUnknownElement(value)  isPolymorphicMatch(type, expected)
    listCallArguments(call, context)  listOverloads(lookup, state)  matchIdentity(parameters, callArguments)
    matchRoutineCall(lookup, state)  scoreArgument(type, expected)  scoreArguments(parameters, callArguments, mode)
    scoreBuiltIn(types, callArguments, mode)  scoreInput(parameter, argument, use)
    scoreRoutine(declaration, target)  scoreVariadic(parameter, argument)  selectOverload(viable, target)
configurations/database/postgres/checks/dependencies/conditions.ts
    applyBranch(context, guard, expressions, branch)  compareValues(context, operator, lexpr, rexpr)
    evaluateBoolean(node, context)  evaluateComparison(expression, context)  evaluateGuard(node, context)
    evaluateMembership(left, right, operator, context)  getBranch(query, context)
    getComparison(node, firstAlias, secondAlias)  getLoopArray(context, expressions)
    getLoopRange(context, expressions)  getTransition(node, trigger)
    getTransitionColumns(trigger, join, whereClause)  getTransitionJoin(select)  getTransitionSelect(expression)
    hasEarlyReturn(context, statement)  hasMatchingWord(text, words)  isConditionSkipped(query, context)
    listColumnNames(node)  listComparedColumns(node, left, right)  listInactiveFields(statement, context)
    listInactiveOperands(node, context)  listLoopIndices(context, expressions)  listLoopIndices.origin()
    listLoopValues(guards, context)  listRowColumns(node, alias)  listTransitionChanges(expression, trigger)
    matchWords(left, right, context)  recordChanges(context, expression, target)
    recordCondition(context, expression, query)
configurations/database/postgres/checks/dependencies/cycles.ts
    buildGraph(trace, names)  buildGraph.add(edge)  checkCycles(trace)  findComponent(reverse, seen, id)
    findReturnPath(graph, group, start, policy)  getCycle(end, parents)  listComponents(graph)
    listFinishOrder(graph)  listLiveNames(state)  listNeighbors(graph, node, group, policy)
    recordCycle(trace, names, cycle)  reverseGraph(graph)  selectShortestCycle(graph, group)
configurations/database/postgres/checks/dependencies/declarations.ts
    alterRoutine(context, origin, { func, objtype, actions })  canReplace(context, step, previous)
    changeDeclarations(context, step)  changeNames(context, { statement, origin })  connectCalls(state, declaration)
    declareSql(context, step, body?)  dropDeclaration(context, declaration, origin)
    findPrevious(state, target, parameters)  getExtensionSchema(fields, search)
    getRoutinePath(options, search, previous?)  getRoutineProperties(statement, context, schema, previous)
    installExtension(context, step, declaration)  moveTarget(context, statement, origin, kind)
    recordDeclaration(context, declaration)  removeDeclaration(state, declaration, origin)
    removeDependents(state, declaration)  renameDeclaration(context, declaration, next, origin)
    renameSchema(context, origin, previous, name)
configurations/database/postgres/checks/dependencies/fields.ts
    addRowTypes(variables, row, alias, scope)  checkColumn(context, origin, table, column)
    checkJsonField(context, use)  checkJsonKey(context, use, row, key)
    checkQualifiedField(context, { name, column }, use, origin)  checkRowField(context, origin, row, field)
    checkTriggerArguments(context)  checkTriggerField(context, use)  checkTriggerHeader(context, statement)
    checkTriggerReads(trace, trigger)  findQualifier(context, use, column)  findRow(context, scope, alias, origin)
    getCallContext(context, scope, origin)  getFieldOrigin(context, use)  getJsonRow(context, expression)
    getRowName(expression)  hasRow(trigger, row)  listArgumentRows(context, scope, callArguments)
    listRowAliases(callArguments, scope)  setRowAlias(context, expression, target)
configurations/database/postgres/checks/dependencies/lookup.ts
    buildLookup(target, origin, search)  buildTriggerCaller(trigger)
    canSupplyTarget({ declaration, extension }, target)  checkLookup(context, lookup, rule?)
    findExternal(state, name, target)  findLaterSite(trace, observation)  findPlatformMember(name, target)
    formatDeclaration(declaration)  formatDependency(trace, observation)
    formatSite({ file, text, offset, via = [] })  getNodeTarget(context, node, kind)
    getRoutineTarget(context, routine, kind?)  getRoutineType(context, type)  getTargetLabel(target)
    getTargetName(node, kind)  isBuiltIn(name, target)  listDependencyFindings(trace)
    listParameters(context, nodes)  matchDependency(lookup, state)  matchNamedDeclaration({ names, target }, state)
    reportDependency(context, origin, rule, issue)  requestEvidence(context, origin, detail)
configurations/database/postgres/checks/dependencies/migrations.ts
    value ANALYSES  POSTGRES_DEPENDENCY_CHECKS
    buildDependencyAnalysis(session, scope, migrations)  checkMigrationDependencies(session, planned)
    getReplayIssue(session, active, scopePath, analysis)  listTestRunOwners(session)
configurations/database/postgres/checks/dependencies/privileges.ts
    applyAccessChange(context, step)  applyGrant(context, step, grant)  canChangeInheritance(grant)
    changeDefaultAccess(state, { action, options })  changeInheritance(state, role, options)
    changeMembership(state, grant)  changeOwner(context, step)  findGrantTarget(context, step, target)
    getGrantee(state, role)  getInheritance(options)  getRoutineAccess(state, schema)
    hasDatabaseAccess(state, declaration, role)  hasGrant(declaration, roles)  hasUsageGrant(grant)
    listGrantTargets(context, step, grant)  listInheritedRoles(state, role)  listSchemaRoutines(state, grant)
configurations/database/postgres/checks/dependencies/registrations.ts
    applyJobCall(call, context, origin)  buildJobCaller(origin, name)  checkJobOrder(trace)
    checkRequestHook(context, setting, step)  getHookName(setting, step)  getJobArguments(call, name, context)
    registerJob(context, origin, name)  registerSchedule(call, name, context, origin)
    removeJob(call, context, origin)
configurations/database/postgres/checks/dependencies/replay.ts
    applySchemaChange(context, step, declaration)  applySetting(context, fields)  applyStatement(context, step)
    changeRole(context, fields)  changeSettings(context, step)  checkMigrations(session, scope, migrations)
    checkMigrations.source.origin(offset)  checkTestScript(session, base, steps, mode)  finishTrace(trace)
    getContext(trace, step)  inspectBeforeChange(trace, step)  inspectRoutine(context, step, declaration)
    replay(trace, steps, policy)  replay.apply(step)  replay.flush()  replay.stop(step, message)
    startTrace(session, base)  visitStatement(context, step)
configurations/database/postgres/checks/dependencies/statements.ts
    addCall(context, call, match)  checkArguments(context, declaration, callArguments, body)
    checkCall(context, use, origin)  checkOperator(context, fields)  checkRecursion(context, lookup)
    checkRelation(context, use, origin)  checkRoutineCall(context, declaration, callArguments, scope)
    checkStatementUses(context, statement, routine?)  checkType(context, type, origin)  checkUse(context, use)
    deferTable(context, lookup)  getUseContext(context, routine, use)  getWriter(context)  hasExit(context)
    isRelationRequired(statement)  isTransitionTable(context, use)  isUseInScope(context, statement, use)
    recordCall(context, lookup, match)
configurations/database/postgres/checks/dependencies/tables.ts
    addForeignAction(context, table, key, columns)  canChange(write, column)  changeColumns(state, table, commands)
    changeRelation(context, statement)  changeTable(context, step, declaration)  getColumnTypes(nodes)
    getForeignAction(write, action)  getReferentialWrite(write, action)  getTableColumns(statement)
    renameColumn(state, table, from, to)  renameColumn.rename(columns)  renameTableMember(state, table, statement)
    renameTriggerColumn(trigger, from, to)  setColumn(fields, command)
configurations/database/postgres/checks/dependencies/test-runs.ts
    value POSTGRES_TEST_DEPENDENCIES_CHECKS
    addRunFindings(reader, run, findings)  checkOwner(reader, entry, planned, active)
    checkTestDependencies(session, planned, options)  checkTestRun(reader, run, application)
    getIncludePath(reader, site, stack)  isReadableInclude(reader, text, path)  listIncludes(source)
    listReadablePaths(session, planned)  listUnmatchedSelectors(session, active)
    readTestStatements(reader, file, stack)  readTestStatements.origin(offset)
    reportInclude(reader, origin, rule, detail)  reportSelector(reader, run, selectorPath, path)
    selectMigrationFiles(planned, scope, scopes)  selectRun(reader, settings, keyPath)
configurations/database/postgres/checks/dependencies/transactions.ts
    beginTransaction(trace, start)  buildDependencyState(scope)  changeTransaction(trace, fields, flush)
    copyDependencyState(state)  endTransaction(trace, end)  finishTransaction(trace, policy, last, actions)
    forgetBody(state, id)  replaceDeclaration(state, declaration)  replayStep(trace, step, actions)
    replayTransaction(trace, steps, policy, actions)  visitSavepoint(trace, fields)
configurations/database/postgres/checks/dependencies/triggers.ts
    checkTrigger(context, step)  checkTriggerBody(context, trigger, routine)
    checkTriggerReplacement(context, routine)  dropTriggers(context, step)  getTransitionTables(fields)
    getTriggerContext(context, trigger, routine)  getTriggerContext.origin()  getTriggerNames(node)
    getTriggerRelation(context, step, fields)  listTriggerArguments(step, fields)  listTriggerArguments.origin()
    listTriggerEvents(context, step, routine, relation)  removeTriggers(state, relation, name)
configurations/database/postgres/checks/dependencies/writes.ts
    canFire(trigger, write)  evaluatePredicate(condition, write)  firePendingTriggers(trace, names)
    flushEffects(trace, inspect, setting?)  getChangeGuard(write, guards)  getTriggerGuard(trigger, write)
    isDeferred(state, trigger)  isRowComparison(expression, write)  listEdgesForWrite(trace, guards, from, change)
    listWriteEdges(trace)  listWriteEffects(state, start)  listWriteGuards(state)  queueEffects(trace, source)
    queueRoutineEffects(trace, id, queue)  setConstraintMode(state, setting, names)
configurations/database/postgres/checks/edited-migrations.ts
    value POSTGRES_EDITED_MIGRATIONS_CHECKS
    checkEditedMigrations(session, planned)  hasDriftGuard(statement)
configurations/database/postgres/checks/foreign-key-indexes.ts
    value FOREIGN_KEY_INDEXES_CHECKS
    checkForeignKeyIndexes(session, planned)
configurations/database/postgres/checks/functions/bodies.ts
    value FUNCTION_BODIES
    countBodyStatements(entry, session)  countFrameLines(body)  listBodies(session, migrations)
    readFunctionBodies(session, planned, { includeFrozen })
configurations/database/postgres/checks/functions/declarations.ts
    value FUNCTION_DECLARATIONS_CHECKS
    checkFunctionDeclarations(session, planned)  formatSearchPathIssue(key, { routine, definition }, cache)
    hasTransactionControl({ migration, statement }, cache)  isInlined(routine, definition, cache)
    isScalarSelect(select)  isSearchPathRequired(routine, definition, cache)
    listFunctionFindings(key, routine, cache)  parseInlineSelect({ migration, statement }, cache)
configurations/database/postgres/checks/functions/definer-search-path.ts
    value DEFINER_SEARCH_PATH_CHECKS
    checkDefinerSearchPath(session, planned)  formatPathIssue(settings)
configurations/database/postgres/checks/functions/dynamic-sql.ts
    value POSTGRES_DYNAMIC_SQL_CHECKS
    checkDynamicSql(session, planned)  getFormatPattern(fields)  hasJoinedText(expression, session)
    isJoinedText(key, fields)  listStrings(value)
configurations/database/postgres/checks/functions/search-path.ts
    detectSearchPath(settings)  formatSearchPath(settings)
configurations/database/postgres/checks/functions/shape.ts
    value POSTGRES_FUNCTION_SHAPE_CHECKS
    checkFunctionShape(session, planned)  countReads(texts, name)  isErrorKept(caught)
    listAssignmentFindings(context, statement, next)  listCopiedParameterFindings(context, variable, writes)
    listImmediateReturnFindings(context)  listLiteralVariableFindings(context, variable, writes, reads)
    listLostErrorFindings(context)  listQuotedBodyFindings({ migration, statement, language = '', body })
    listShapeFindings(entry)  listUnusedParameterFindings(context)  listVariableFindings(context)
    listVariableUseFindings(context, variable, writes)  maskLiterals(text)  walkBlocks(statements)
configurations/database/postgres/checks/functions/size.ts
    value POSTGRES_FUNCTION_SIZE_CHECKS
    checkFunctionSize(session, planned)  measureNesting(statements)
configurations/database/postgres/checks/functions/trivial.ts
    value POSTGRES_TRIVIAL_FUNCTIONS_CHECKS
    checkTrivialFunctions(session, planned)
configurations/database/postgres/checks/layout/banners.ts
    buildMigrationLayout(migration)  buildSection(banner)  groupOuterComments(text, lines)
    listGroupBanners(text, group, firstStatement)  listOuterComments(migration)
configurations/database/postgres/checks/layout/check-constraints.ts
    listCheckConstraints(text, statement)  listCheckEdits(text, statement, format)
    listConstraintEdits(text, constraint, format)  splitConditions(condition)
configurations/database/postgres/checks/layout/clause-lines.ts
    buildClauseLine(text, clause, indent)  buildClauseLines(text, statement, starts)  findTargetList(top)
    listClauseEdits(text, statement, format)  listClauseStarts(top, starters)
    listGrantEdits(text, statement, format)  listGrantStarts(top)  listTargetRanges(top, list)
    parseGrantTargets(source, top, list)  parseSplitGrant(source, statement)  splitGrantTargets(text, statement)
configurations/database/postgres/checks/layout/comment-layout.ts
    POSTGRES_COMMENT_LAYOUT_CHECKS['postgres/comment-layout'].check(session, planned)
    POSTGRES_COMMENT_LAYOUT_CHECKS['postgres/comment-layout'].fix(session, planned)
    isContinuation(paragraph, comment)  listCommentEdits(migration, width)  listCommentStarts(migration, tokens)
    listCommentedLines(tokens, lines)  listEmptyLineEdits(comments)  listParagraphs(comments)  listSourceLines(text)
    listSpaceEdits(comments)  listSpacingEdits(migration, comments, commented)  listWidthEdits(comments, width)
    parseCommentLines(migration, tokens, lines)  refillParagraph(paragraph, first, width)
configurations/database/postgres/checks/layout/function-headers.ts
    listFunctionHeaderEdits(migration, statement)  parseFunctionHeader(migration, statement)
configurations/database/postgres/checks/layout/grant-order.ts
    POSTGRES_GRANT_ORDER_CHECKS['postgres/grant-order'].fix(session, planned)  checkGrantOrder(session, planned)
    isColumnOrderBroken(statement, order)  isPrivilegeOrderBroken(statement, reached)
    listColumnFindings(migration, statements, columns)  listGrantLengthFindings(migration, statements)
    listGrantRunEdits(migration)  listGrantStatements(migration)  listGroupFindings(migration, statements)
    listPrivilegeFindings(migration, statements)  listPrivilegeRanks(statement)  selectFunctionGrantGroup(statement)
    selectGroup(statement)
configurations/database/postgres/checks/layout/list-layout.ts
    POSTGRES_LIST_LAYOUT_CHECKS['postgres/list-layout'].check(session, planned)
    POSTGRES_LIST_LAYOUT_CHECKS['postgres/list-layout'].fix(session, planned)
    buildForm(text, lines, span, standing)  buildListEdits(text, lists, format)
    buildListLines(text, lists, broken, unit)  buildListLines.buildList(list)  buildListLines.buildRange(start, end)
    buildSearchedText(text, range)  dropSplitLists(text, found)  findListsStart(source, statement)
    listBodyLists(text, statement, cache)  listBracketedLists(searched, brackets, size)  listCallLists(searched)
    listEntryEdits(migration, format, cache)  listStatementLists(statement, searched)
    selectBrokenLists(text, lists, format)
configurations/database/postgres/checks/layout/masked-text.ts
    value COMMENTED_LINES
    canChangeLayout(source)  collapseOutsideBrackets(source)  hasCommentAbove(text, start, cache)
    joinSqlText(source)  listTopParentheses(masked)  maskNestedText(source)
    replaceContinuationIndent(text, before, after)  splitEntries(source, masked, open, close)
configurations/database/postgres/checks/layout/rewrite.ts
    findBodyNode(statement)  fixLayoutEdits(session, planned, passes, compare)
    hasSameStatements(before, after, compare)  listBodyTexts(statements)  parseLayoutText(text, cache)
    readLayoutInput(session, planned)  reportLayoutEdits(session, planned, listFindings)
    rewriteMigration(session, { migration, source }, edit, compare)  serializeStatements(statements, compare)
    serializeStatements.replaceValue(key, value)
configurations/database/postgres/checks/layout/runs.ts
    listRunEdits(text, runs, rule, message)  listRuns(text, statements, selectKey)
    listShorterStatements(text, runs)
configurations/database/postgres/checks/layout/sections.ts
    POSTGRES_SECTIONS_CHECKS['postgres/sections'].fix(session, planned)
    SECTION_SELECTORS.AlterObjectSchemaStmt({ fields })  SECTION_SELECTORS.AlterRoleSetStmt({ fields })
    SECTION_SELECTORS.AlterTableStmt({ fields })  SECTION_SELECTORS.CreateFunctionStmt({ fields })
    SECTION_SELECTORS.CreateTableAsStmt({ fields })  SECTION_SELECTORS.DeleteStmt({ fields })
    SECTION_SELECTORS.DropStmt({ fields })  SECTION_SELECTORS.InsertStmt({ fields })
    SECTION_SELECTORS.NotifyStmt({ fields })  SECTION_SELECTORS.RenameStmt({ fields })
    SECTION_SELECTORS.SelectStmt({ fields })  SECTION_SELECTORS.UpdateStmt({ fields })
    checkSections(session, planned)  formatOrderMessage(section, previous, furthest, seen)
    formatTitleMessage(title)  listBannerFindings(migration, layout)  listEmptyFindings(migration, sections)
    listOrderFindings(migration, sections)  listPlacementFindings(migration, layout)
configurations/database/postgres/checks/layout/statement-layout.ts
    POSTGRES_STATEMENT_LAYOUT_CHECKS['postgres/statement-layout'].check(session, planned)
    POSTGRES_STATEMENT_LAYOUT_CHECKS['postgres/statement-layout'].fix(session, planned)
    listCommentFindings(migration)  listLayoutEdits(migration, format)  listSplitEdits(migration)
configurations/database/postgres/checks/layout/statements.ts
    isFunctionCalled(text, caller, callee)  listAlterationFindings(migration, created)
    listCheckFunctionFindings(migration, layout)  listCheckFunctions(layout)
    listRequiredFunctions(migration, functions)  listRowSecurityEdits(migration)
    listRowSecurityFindings(migration, statements, order)  listRowSecurityStatements(layout)
    listSecurityLengthFindings(migration, statements)  listSecurityMessages(statement, state)
    listStatementFindings(migration, layout)  listTableCalls(migration)  selectRowSecuritySubtype(statement)
configurations/database/postgres/checks/layout/tables.ts
    listForeignKeyFindings(source, statement)  listTableEdits(migration, statement)
    listTableEntries(source, statement)  listTableFaults(migration, statement)  listTableFindings(migration)
configurations/database/postgres/checks/layout/value-rows.ts
    buildValueRows(text, statement, inserted, format)  listRowBrackets(masked, at)
    listValuesEdits(text, statement, format)  parseInsertedRows(source, statement)
configurations/database/postgres/checks/migration-order.ts
    value POSTGRES_MIGRATION_ORDER_CHECKS
    checkMigrationOrder(session, planned)
configurations/database/postgres/checks/migrations.ts
    value COMMITTED_MIGRATIONS  MIGRATIONS
    compareMigrationVersions(first, second)  getForwardText(text)  getMigrationIssue(read, active, path, id)
    guardMigrationChecks(checks)  guardMigrationChecks.check(session, planned, options)
    listProtectedMigrations(session, planned)  listUnfrozenMigrations(migrations, planned)
    listVersionFindings(migrations)  listVersionNumbers(version)  parseMigrationName(path)
    parseMigrations(session, paths)  readCommittedMigrations(session, planned)  readMigrations(session, planned)
    readOrderedMigrations(session, planned, paths)  readParsedMigrations(session, planned)
    selectFrozenMigrations(paths, through)  selectMigrationReporter(active, scopePath, issue)
configurations/database/postgres/checks/schema/build.ts
    value SCHEMA
    ALTERATIONS.AT_AddConstraint(state, at, command)  ALTERATIONS.AT_DisableRowSecurity(state, at)
    ALTERATIONS.AT_EnableRowSecurity(state, at)  ALTERATIONS.AT_SetRelOptions(state, at, command)
    DROP_APPLIERS.OBJECT_INDEX(state, name)  DROP_APPLIERS.OBJECT_POLICY(state, _name, names)
    DROP_APPLIERS.OBJECT_TABLE(state, name)  DROP_APPLIERS.OBJECT_VIEW(state, view)
    STATEMENT_APPLIERS.ViewStmt(statement, state, migration)  applyAlterTable(statement, state, migration)
    applyDrop(statement, state, migration)  applyRename(statement, state, migration)
    applySetSchema(statement, state, migration)  buildDatabaseSchema(migrations, cache)  replaySchema(migrations)
configurations/database/postgres/checks/schema/constraints.ts
    addConstraint(state, location, node, column?)  dropConstraint(state, at, command)  listConstraints(nodes)
    listKeyColumns(node, column?)  renameConstraint(state, source, previous, name)
    setConstraintKind(state, table, name, kind)
configurations/database/postgres/checks/schema/foreign-keys.ts
    addForeignKey(state, location, node, columns)  dropForeignKeys(state, isDropped)
configurations/database/postgres/checks/schema/functions.ts
    applyAlterFunction(statement, state, migration)  applyCreateFunction(statement, state, migration)
    applyDefaultFunctionPrivileges(statement, state)  applyFunctionGrant(statement, state, migration)
    applyGrantee(routine, grantee, { isGrant, ...location })  buildFunctionEntry(names, types, source)
    isCallGrant(grant)  isTriggerType(type)  listGrantedFunctions(grant, state, at)  listInputTypes(statement)
    setFunctionCalls(routine, action)  setFunctionContext(routine, action)
    setFunctionSetting(settings, { kind, name = '', args })
configurations/database/postgres/checks/schema/indexes.ts
    adoptIndex(state, table, node)  applyCreateIndex(statement, state)  getExpressionName(expression)
    getKeywordName(expression)  getOwnName(expression)  renameIndex(state, previous, name, source)
    unwrapExpression(expression)
configurations/database/postgres/checks/schema/names.ts
    buildConstraintName(table, node, keys)  buildDefaultName(table, columns, label)  clipName(name, bytes)
    findNameOrigin(step, name)  getCreatedRelation(statement)  getCreatedTarget(statement)
    getCreatedType(statement)  getDeclarationName(target, search)
    getRelationName({ schemaname, relname = '', relpersistence })  getRelationTarget(relation, kind?)
    getSearchPath(setting, search)  getSqlName(nodes)  getTypeName(type)  isCompatibleKind(kind, expected)
    listIdentifiers(name)  listVisibleNames(name, search, kind)  qualifyNameList(names)  qualifyRelation(relation)
    quoteIdentifier(name)
configurations/database/postgres/checks/schema/policies.ts
    applyAlterPolicy(statement, state, migration)  applyCreatePolicy(statement, state, migration)
    renamePolicy(state, source, previous, name)  setPolicyClause(policy, clause, value, source)
configurations/database/postgres/checks/schema/relations.ts
    addColumn(state, at, command)  applyCreateTable(statement, state, migration)
    applyViewOptions(state, view, options, source?)  dropColumn(state, at, command)  dropTables(state, isDropped)
    renameColumn(state, table, previous, name)  renameRelation(state, table, renamed)
configurations/database/postgres/checks/schema/roles.ts
    applyRole({ fields }, state)  applyRoleTransaction({ fields }, state)
    getAssignedRole({ name, kind, args }, session)  getCreatedAccess(state, key, schema)  getRole(state, role)
    listDefaultTargets(options, name)  setDefaultAccess(state, { options, action })
configurations/database/postgres/checks/schema/routines.ts
    applyDropFunction(statement, state, migration)  dropFunctions(state, isDropped)
    findRoutineKey(state, routine, kind, { migration, statement })  isRoutineKind(routine, kind?)
    listArgumentTypes(parameters)  moveFunctions(state, { object: declaration, newname, newschema }, kind, at)
configurations/database/postgres/checks/schema/schemas.ts
    dropSchema(statement, state)
configurations/database/postgres/checks/schema/state.ts
    applySavepoint({ kind, savepoint_name: name }, { savepoints }, changes)
    applyTransaction(fields, changes, transaction)  listSchemaChanges(migrations)  moveEntry(entries, name, renamed)
    recordRename(state, { migration, statement }, declaration)
configurations/database/postgres/generate.ts
    value POSTGRES_CONFIG_BUILDERS
    buildSquawkFile(planned)
configurations/framework/astro/generate.ts
    value ASTRO_BLOCK_BUILDERS
    buildAstroBlocks(scope)
configurations/framework/expo/checks.ts
    value EXPO_CHECKS
    checkExpoDoctor(session, planned)  parseExpoDoctor(stdout)
configurations/framework/nestjs/generate.ts
    NESTJS_BLOCK_BUILDERS.nestjs(scope)
configurations/framework/nextjs/checks.ts
    value NEXTJS_CHECKS
    checkNextjsTsc(session, planned)
configurations/framework/nextjs/generate.ts
    value NEXTJS_BLOCK_BUILDERS
    buildNextjsBlocks(scope)
configurations/framework/react-dom/checks.ts
    value REACT_DOM_CHECKS
    canRangesMeet(react, reactDom)  checkReactVersions(session, planned)
configurations/framework/react-dom/generate.ts
    value REACT_DOM_BLOCK_BUILDERS
    buildReactDomBlocks(scope)
configurations/framework/site/checks/build.ts
    value BUILT_FILES  SITE_BUILDS  SITE_BUILD_CHECKS
    checkSiteBuild(session, planned)  hasBuildFolder(copyRoot, folder)  listBuiltFiles(folder)
    readSiteBuild(session, planned)  readSuccessfulBuild(session, planned)  runSiteBuild(session, planned, copyRoot)
configurations/framework/site/checks/html-validate.ts
    value SITE_HTML_VALIDATE_CHECKS
    checkHtmlValidate(session, planned)
configurations/framework/site/checks/lychee.ts
    value SITE_LYCHEE_CHECKS
    checkLychee(session, planned)
configurations/framework/site/checks/purgecss.ts
    value SITE_PURGECSS_CHECKS
    checkPurgecss(session, planned)  hasSelector(styles, selector)  readScopeStyles(session, planned)
configurations/framework/site/checks/selector-process.ts
    value api  executable  options  request  results
configurations/framework/site/checks/sitemap.ts
    value SITE_SITEMAP_CHECKS
    checkSitemap(session, planned)  listPossiblePages(pathname)  readSitemapLocations(folder, file, planned)
    readSitemapTree(file, tree)  readSitemapUrls(folder, files, planned)
configurations/framework/site/checks/unused-assets.ts
    value SITE_UNUSED_ASSETS_CHECKS
    buildAssetPattern(pattern, importer, scopePath)  checkSiteUnusedAssets(session, planned)  getGlobPatterns(node)
    listAliasSpecifiers(path, aliases)  readAssetSource(path, text, session, scopePath)
    readAssetSource.matches(file)  readGlobImports(source, session)
configurations/framework/site/files/purgecss.ts
    value safelist
    defaultExtractor(content)
configurations/framework/site/generate.ts
    value SITE_TABLE_BUILDERS
    SITE_CONFIG_BUILDERS['site/html-validate.json'](planned)
    SITE_CONFIG_BUILDERS['site/purgecss-safelist.json'](planned)  buildSiteTable(selection, { repository, scopes })
configurations/framework/svelte/checks.ts
    value SVELTE_CHECKS
    checkSvelteCheck(session, planned)  parseSvelteCheckFindings(planned, stdout)
configurations/framework/svelte/generate.ts
    SVELTE_BLOCK_BUILDERS.svelte(scope)
configurations/framework/vue/generate.ts
    VUE_BLOCK_BUILDERS.vue(scope)
configurations/general/agents/checks.ts
    value AGENTS_CHECKS
    checkNestedAgentsFiles(_session, planned)
configurations/general/commits/checks.ts
    value COMMENT_CHARACTER  COMMITS_CHECKS
    checkCommitlintPushed(session, planned)  checkReferences(session)  readCommitMessage(session, messageFile)
configurations/general/commits/generate.ts
    value COMMITS_CONFIG_BUILDERS
    buildCommitlintFile(planned)
configurations/general/dependencies/bunfig.ts
    buildBunScannerEdits(session)  hasReleasedScanner(before, after, fileSystem)
configurations/general/dependencies/checks.ts
    value DEPENDENCIES_CHECKS
    checkLockfiles(session, planned)  checkPackageManagerPin(session, planned)  checkStaleLockfile(session, planned)
    compareSpecifiers(specifiers, locked, lockfilePath)  findUrlOffset(text, url, start)
    listForeignLockfileFindings(files)  listMissingPinFindings(session, planned)  listSpecifiers(sections, lockfile)
    readComparedPin(session, packageJsonPath)  readLockedSpecifiers(session, found, folder)
    readScopeMisePin(session, planned, tool)  validateLockfileHosts(session, path, hosts)  validateUrl(url, hosts)
configurations/general/dependencies/osv-scanner.ts
    value DEPENDENCIES_CONFIG_BUILDERS
    buildOsvScannerFile(planned)
configurations/general/docs/checks/missing-paths.ts
    value DOCS_MISSING_PATHS_CHECKS
    checkMissingPaths(session, planned)  isCausedByChange(finding, narrowed, session)
    isCommandFence(language, written)  isMissing(token, file, index)  listGeneratorPaths(session)
    listMiseTaskNames(session, ancestors)  listPackageBinaries(session, folders)  listPathTokens(line)
    listRepositoryPaths(session, planned)  readTaskNames(session, scopePath)  validateProseLine(file, prose, index)
configurations/general/docs/checks/version-strings.ts
    value DOCS_VERSION_STRINGS_CHECKS
    checkVersionStrings(session, planned)  listScopeVersions(session, scopePath)
configurations/general/docs/generate.ts
    value DOCS_CONFIG_BUILDERS
    buildLycheeFile(planned)
configurations/general/format/generate.ts
    value FORMAT_CONFIG_BUILDERS
    buildEditorconfigFile(planned)  buildPluginsOption(plugins)  buildPrettierFile(planned)
    buildPrettierignoreFile(planned)  buildSectionPath(pattern, scopePath)  listFormatOverrides(settings)
    listScopeFormats(settings)
configurations/general/gspot/checks/conflicting-configs.ts
    value GSPOT_CONFLICTING_CONFIGS_CHECKS
    checkConflictingConfigs(session)
configurations/general/gspot/checks/detected-configurations.ts
    value DETECTED_CONFIGURATIONS_CHECKS
    checkDetectedConfigurations(session, planned)  formatDetectedConfiguration({ name, checks })
configurations/general/gspot/checks/generated-files.ts
    GSPOT_GENERATED_FILES_CHECKS['gspot/generated-files'].fix(session)
    checkGeneratedFiles(session, _planned, options)
configurations/general/gspot/checks/suppressions.ts
    value GSPOT_SUPPRESSIONS_CHECKS
    checkSuppressions(session, planned)  detectSuppressionKind(syntax, text, preceding)
    findReasonAbove(previous, comment)  listReasonReferenceFindings(reason, place)
    listSuppressionSyntaxes(scope, scopeFiles)  listSuppressionSyntaxes.parseReason(text)
    parseSuppressionRules(syntax, text)  validateSuppressionComment(syntax, comment, preceding)
configurations/general/gspot/checks/unmatched-paths.ts
    value GSPOT_UNMATCHED_PATHS_CHECKS
    checkUnmatchedPaths(session)  formatScopeHelp(pattern, scopePath, repositoryPaths)
    formatSettingKey({ table, keyPath }, names)  listEmptyRuleFindings(session, syntax, trackedPaths)
    listPathSources(entry, unselected)  listPathSources.visit(pattern, location, role)
    listUnmatchedPathSources(session)  listUnmatchedPathSources.isUnmatched({ selector, role, isRule })
configurations/general/gspot/checks/weakenings.ts
    value GSPOT_WEAKENINGS_CHECKS
    assertSettingsChanged({ root, cancelSignal, selection }, commit)  checkWeakenings(session)
    formatWeakeningHelp(rule, fingerprint)  listChangedOptionKeys(shippedTable, option)
    listConfigurationWeakenings(base, head, tracked)  listIgnoreWeakenings(base, head)
    listImportRuleWeakenings(base, head, tracked)  listMovedOptionKeys(shipped, options)
    listRuleOptionWeakenings(base, head)  listScopeTablePairs(settings, other)  listSettingMoves(base, head)
    listSwitchWeakenings(base, head)  readBaseSettingsText(session)
configurations/general/licenses/checks.ts
    value LICENSES_CHECKS
    checkAllowed(session, planned)  isPackageAllowed(record, { name, version, isPython })
    listUnmatchedIgnoreFindings(session, { check }, syntax)  readLockedPackages(session, planned)
configurations/general/naming/checks/allowed-names.ts
    value NAMING_ALLOWED_NAMES_CHECKS
    checkAllowedNames(session, planned)  listExceptionNames(exception, files, folders)
    readSourceNames(session, planned)
configurations/general/naming/checks/identifiers.ts
    value NAMING_IDENTIFIERS_CHECKS
    checkIdentifiers(session, planned)
configurations/general/naming/checks/languages/bash.ts
    addAssignments(found, syntaxRoot)  addDeclarations(found, syntaxRoot, assigned)  addFunctions(found, syntaxRoot)
    listBashIdentifiers(syntaxRoot, file)
configurations/general/naming/checks/languages/identifier.ts
    addIdentifier(found, node, category, name?)
configurations/general/naming/checks/languages/python.ts
    addAssignment(found, node)  addAssignments(found, syntaxRoot)  addClasses(found, syntaxRoot)
    addFunctions(found, syntaxRoot)  addParameters(found, definition)  detectNameCategory(node, name)
    findHolderType(node)  findParameterName(parameter)  isTypeAlias(node)  isTypeForm(node)  isTypeOperand(operand)
    listPythonIdentifiers(syntaxRoot, file)
configurations/general/naming/checks/languages/sql.ts
    NAME_EXTRACTORS.CreatePolicyStmt({ fields })  NAME_EXTRACTORS.CreateSchemaStmt({ fields })
    NAME_EXTRACTORS.CreateStmt({ fields })  NAME_EXTRACTORS.CreateTrigStmt({ fields })
    NAME_EXTRACTORS.IndexStmt({ fields })  NAME_EXTRACTORS.ViewStmt({ fields })
    buildSqlIdentifier(sqlName, location)  findFunctionName(statement, source)
    findIdentifierOffset(named, located, source, offset)  findLastNameOffset(source, start)
    findNamedToken(source, name, offset)  listAddedColumns({ fields })  listColumnNames(nodes)
    listFunctionNames(statement, source)  listParameterSpans(source, open)  listSqlIdentifiers(file, source, cache)
    listStatementIdentifiers({ file, source, statement, parsed, lexicalSource })  matchQualifiedName(text)
    parseParameterSpans(source, start)  scanParameterList(source, start)  skipCreateWords(source, start)
configurations/general/naming/checks/languages/swift.ts
    addCases(found, syntaxRoot)  addFunctionName(found, declaration, name)  addFunctions(found, syntaxRoot)
    addNames(found, syntaxRoot)  addParameters(found, declaration)  addTypes(found, syntaxRoot)
    detectNameCategory(node)  isObjcDeclaration(declaration)  listSwiftIdentifiers(syntaxRoot, file)
configurations/general/naming/checks/languages/typescript.ts
    addDeclarations(found, syntaxRoot)  addDeclarator(found, declarator)  addEnumCases(found, syntaxRoot)
    addParameter(found, parameter)  addParameters(found, node)  addPattern(found, node, category)
    isModuleImport(node)  listTypeScriptIdentifiers(syntaxRoot, file, language)
configurations/general/naming/checks/paths.ts
    value NAMING_PATHS_CHECKS
    buildFileIdentifier(path, language, containers)  buildFolderIdentifiers(path, language, containers)
    checkPaths(session, planned)  parseSegmentName(segment, containers)
configurations/general/naming/checks/settings.ts
    buildLimitLookup(scopeSettings)  compileBannedWords(words, origin)  compileException(exception)
    getNamingLimits(scopeSettings, language, category)  readNamingSettings(settings, scope)
configurations/general/naming/checks/source-names.ts
    value IDENTIFIERS
    listNamedFiles(planned)  parseIdentifiers(file, text, language, session)
configurations/general/naming/checks/validation.ts
    CASE_TESTS.camel(name)  CASE_TESTS.kebab(name)  CASE_TESTS.pascal(name)  CASE_TESTS.snake(name)
    CASE_TESTS['camel-acronym'](name)  CASE_TESTS['pascal-acronym'](name)  CASE_TESTS['pascal-extension'](name)
    CASE_TESTS['upper-snake'](name)  buildIdentifierLimits(settings, identifier, exceptions)
    findRepeatedWord(words)  hasTerm(words, term)  isInflectedForm(word, base)  isPhraseAt(words, index, phrase)
    isSnakeMigration(name)  isWordForm(word, term)  removeAllowedPhrases(sourceWords, phrases)
    removePhrase(words, phrase)  selectExceptions(settings, identifier)  stripPrefixes(identifier, exceptions)
    validateBannedWords(checked, nameWords)  validateCase(checked, name, limits)
    validateDigits(checked, words, exceptions)  validateIdentifier(identifier, naming)
    validateLength(checked, name, limits)  validateRepeatedWords(checked, words, exceptions)
    validateWordCount(checked, words, limits)
configurations/general/naming/explanations.ts
    value IDENTIFIER_EXPLANATIONS  NAMING_EXPLANATIONS  SHIPPED_WORD_LISTS
configurations/general/naming/words.ts
    splitWords(name)
configurations/general/prose/checks.ts
    value PROSE_CHECKS
    assertValeRan(result)  checkCommitMessage(session, planned)  checkDates(session, planned)
    checkVale(session, planned)  listFileDateFindings(session, file)  listRouteBatches(files)
    runVale(session, planned, command, run)  runValeOnPaths(session, planned, { routes, command, folder })
    runValeOnStdin(session, planned, { route, command, folder })  selectRoute(file)
configurations/general/prose/generate.ts
    PROSE_CONFIG_BUILDERS['prose/commit-message.ini'](planned)
    PROSE_CONFIG_BUILDERS['prose/styles/gspot/heading-case.yml'](planned)
    PROSE_CONFIG_BUILDERS['prose/styles/gspot/item-length.yml'](planned)
    PROSE_CONFIG_BUILDERS['prose/styles/gspot/paragraph-length.yml'](planned)
    PROSE_CONFIG_BUILDERS['prose/styles/gspot/sentence-length.yml'](planned)  buildAcceptedWordsFile(planned)
    buildAcronymsStyle(planned)  buildBannedHeadingsStyle(planned)  buildLengthStyle(planned, name)
    buildTermsStyle(planned)  buildValeIniFile(planned)  listAllowedWords(session)  listExceptions(words)
configurations/general/repository/checks.ts
    value REPOSITORY_CHECKS
    checkConflictMarkers(session, planned)  checkEncoding(session, planned)  checkLargeFiles(session, planned)
    checkLocalFiles(session, planned)  findLinkTarget(source, link)  listInvalidLinkFindings(session, narrowedLinks)
    listLinkFindings(root, path)
configurations/general/secrets/checks.ts
    value ENVIRONMENT_REFERENCES_KEY  SECRETS_CHECKS
    addGitleaksIgnoreFinding(session, result)  checkEnvironmentDefaults(session, planned)
    checkEnvironmentExamples(session, planned)  checkGitleaksPushed(session, planned)
    checkGitleaksStaged(session, planned, options)  listEnvironmentSources(planned)
    listFileEnvironmentReferences(session, planned)
    listMissingKeyFindings(path, environmentReferences, exampleKeys)
    readEnvironmentReferences(session, path, environmentFunctions)  runGitleaksGitScan(session, planned, options)
    scanWorkingFiles(session, planned, options)
configurations/general/security/checks.ts
    value SECURITY_CHECKS
    checkSemgrep(session, planned)  listSemgrepRuleFiles(session, planned)
configurations/general/spelling/generate.ts
    value SPELLING_CONFIG_BUILDERS
    buildTyposFile(planned)  buildTyposSections(planned)  listMessageSections({ scope })
    serializeIgnoredGlobs(sections)
configurations/general/structure/checks/allowed-imports.ts
    formatImportRuleName(name, use?)  formatRefusedImport(allowed, imported, owner)
    listAllowedImportRules(rules, index)
configurations/general/structure/checks/bare-blocks.ts
    value STRUCTURE_BARE_BLOCKS_CHECKS
    checkBareBlocks(session, planned)
configurations/general/structure/checks/empty-folders.ts
    STRUCTURE_EMPTY_FOLDERS_CHECKS['structure/empty-folders'].check(session)
    listEmptyFolderFindings({ workTree, cancelSignal })  listPlaceholderFolderFindings({ repository, selection })
configurations/general/structure/checks/environment-readers.ts
    value ENVIRONMENT_READERS_CHECKS
    checkEnvironmentReaders(session, planned)  listReaderVariables(session, planned)
configurations/general/structure/checks/file-folder-clashes.ts
    value FILE_FOLDER_CLASHES_CHECKS
    checkFileFolderClashes(_session, planned)
configurations/general/structure/checks/folder-tree.ts
    buildFolderTree(files)  buildFolderTree.addChild(folder, name, kind)
configurations/general/structure/checks/function-order.ts
    value STRUCTURE_FUNCTION_ORDER_CHECKS
    checkFunctionOrder(session, planned)  findCallee(call)  findScriptFunctionName(node)
    getPythonFunction(statement)  getScriptFunction(statement, listed)  getSwiftFunction(statement)
    getTopLevelFunction(statement, grammar, listed)  isTestCall(statement)  listExportedNames(rootNode)
    listFunctionOrderFindings(source, { isTest })
configurations/general/structure/checks/import-rules.ts
    value STRUCTURE_IMPORT_RULES_CHECKS
    buildExemption(planned)  buildPythonSearch(session, planned)  checkImportRules(session, planned)
    findRefusedImportOwner(lookup, from, owners)  listSwiftImports(syntaxRoot, path, modules, lookup)
    listUncoveredFileFindings(planned, lookup)  validateFileImports(session, lookup, source, listImports)
    validatePythonImports(session, planned, lookup)  validateSwiftImports(session, planned, lookup)
configurations/general/structure/checks/jscpd.ts
    value STRUCTURE_JSCPD_CHECKS
    checkJscpd(session, planned)  countImportLines(source, clone)
configurations/general/structure/checks/lone-files.ts
    value STRUCTURE_LONE_FILES_CHECKS
    checkLoneFiles(_session, planned)
configurations/general/structure/checks/long-files.ts
    value STRUCTURE_LONG_FILES_CHECKS
    checkLongFiles(session, planned)
configurations/general/structure/checks/parsed-sources.ts
    visitQueriedSources(session, planned, visit)
configurations/general/structure/checks/pass-through-folders.ts
    value PASS_THROUGH_FOLDERS_CHECKS
    checkPassThroughFolders(session, planned)
configurations/general/structure/checks/refused-types.ts
    findRefusedTypeOwner(name, allowed, declarations)  isTypeUse(node)
    listRefusedTypeFindings(session, planned, lookup)
    listRefusedUseFindings({ path, rootNode }, lookup, declarations)  listRuleSwiftFiles(files, lookup)
    readDeclarations(session, planned, lookup)
configurations/general/structure/checks/rule-lookup.ts
    buildRuleLookup(rules)  buildRuleLookup.findOwner(path)
configurations/general/structure/checks/shared-prefixes.ts
    value STRUCTURE_SHARED_PREFIXES_CHECKS
    buildPrefixGroups(children, isGrouped)  checkSharedPrefixes(session, planned)  hasKindSuffix(name, kinds)
    listComparedFiles(planned)  listTypeNamedFiles(session, planned)
configurations/general/structure/checks/swift-modules.ts
    listSwiftModules(session)  listXcodeModules(session, path, swiftFiles)
configurations/general/structure/checks/trivial-functions.ts
    value STRUCTURE_TRIVIAL_FUNCTIONS_CHECKS
    LANGUAGE_FORWARDING.bash(node)  LANGUAGE_FORWARDING.swift()  STATEMENT_COUNTS.bash(node)
    STATEMENT_COUNTS.python(node)  STATEMENT_COUNTS.swift(node)  checkTrivialFunctions(session, planned)
    countExecutableStatements(nodes, language)  countNodeStatements(node, language)  formatAccessorName(node, label)
    hasPythonContract(declaration, name)  isBashStatement(node)  isClassEntry(owner, name, { isTestMethod })
    isForwarding(node, language)  isProtocol(owner)  isPythonAlias(node)  isPythonEntry(node, name, { isTest })
    isSwiftEntry(node)  isTrivialFile(syntaxRoot, language)  listBodyStatements(node, language)
    listSharedDecisions(source, functions)  listTrivialFunctions(planned, source, isTestFile)
configurations/general/structure/generate.ts
    value STRUCTURE_CONFIG_BUILDERS
    buildJscpdFile(planned)
configurations/generator-outputs.ts
    checkGeneratorOutputs(session, planned)  listGeneratorOutputs(session, scope, outputs)
    listMissingOutputFindings(session, outputs, commandText)
    listUntrackedOutputFindings(session, planned, named, ignored)  planGeneratorRun(session, planned)
    readOutputContents({ root, scopePath, patterns, targets, ignored })  stripScopePrefix(path, scopePath)
configurations/ignores.ts
    convertIgnoreSections(sections, syntax)  keepFirstPatterns(sections)
    listCheckIgnoreSections(scopeSettings, checkId)
configurations/infrastructure/ansible/checks.ts
    value ANSIBLE_CHECKS
    checkAnsibleLint(session, planned)  lintProject(session, planned, folder, folders)
configurations/infrastructure/ansible/generate.ts
    ANSIBLE_CONFIG_BUILDERS['ansible/ansible-lint.yml'](planned)
configurations/infrastructure/docker/checks/compose.ts
    value DOCKER_COMPOSE_CHECKS
    checkCompose(session, planned)  findComposeBase(file, files)  listBuildContexts(declarations, folder)
    listComposeFiles(planned)  readComposeDocuments(session, planned)
configurations/infrastructure/docker/checks/dockerignore.ts
    value DOCKER_DOCKERIGNORE_CHECKS
    checkDockerignore(session, planned)  findIgnoreFile(session, paths)  isIgnoredPath(path, ignored)
    isPatternExcluded(pattern, lines)  listIgnoredSources(instructions, ignored)
    listMissingPatterns(required, ignored)
configurations/infrastructure/docker/checks/instructions.ts
    value DOCKER_INSTRUCTIONS_CHECKS
    checkInstructions(session, planned)  hasFloatingNginxTag(text)  isUnlockedInstall(command)
    listRunMatches(session, text)  listStaticMatches({ name, text })
configurations/infrastructure/docker/checks/service-security.ts
    value DOCKER_SERVICE_SECURITY_CHECKS
    checkServiceSecurity(session, planned)  listServiceMatches(service)  listVolumeMatches(volumes)
configurations/infrastructure/docker/checks/trivy-image.ts
    value DOCKER_TRIVY_IMAGE_CHECKS
    checkTrivyImage(session, planned)  scanImage(session, planned, image)
configurations/infrastructure/docker/generate.ts
    DOCKER_CONFIG_BUILDERS['docker/trivy.yml'](planned)  buildHadolintFile(planned)
configurations/infrastructure/github-actions/checks.ts
    value GITHUB_ACTIONS_CHECKS
    checkActionlint(session, planned)  checkWorkflowShape(session, planned)  findKey(map, name)  isTestRetry(tokens)
    listCancelMatches(concurrency)  listConcurrencyMatches(document)  listFlagMatches(job)
    listJobMatches(name, job)  listRunFindings(session, path, runs, findPosition)  listRunScripts(jobs)
    listSecretMatches(document)  listStepMatches(step)  listStepReferences(steps)  listTriggers(document)
    listWorkflowReferences(document)  replaceReference(text, reference)  replaceSelfReferences(text)
configurations/infrastructure/nginx/checks.ts
    value NGINX_CHECKS
    buildNginxTestArguments(text, mounts, image)  buildSyntaxResult(path, copies, message)
    checkSyntax(session, planned)  copyNginxFiles(session, planned, path, workFolder)
    listIncludedFiles(planned, text, base)  testNginxFile(session, planned, path, workFolder)
configurations/infrastructure/nginx/generate.ts
    NGINX_CONFIG_BUILDERS['nginx/gixy.cfg'](planned)
configurations/infrastructure/openapi/generate.ts
    value OPENAPI_CONFIG_BUILDERS  OPENAPI_TABLE_BUILDERS
    buildOpenApiTable(selection, { repository, scopes })  buildSpectralFile(planned)
configurations/infrastructure/xcode/checks.ts
    value XCODE_CHECKS
    checkAppTransportSecurity(session, planned)  checkAssets(session, planned)  checkBuildSettings(session, planned)
    checkEntitlements(session, planned)  checkFilesWithoutTarget(session, planned)
    checkXcodeUnusedAssets(session, planned)  checkXcstrings(session, planned)  getAssetSetName(path)
configurations/language/bash/checks/function-size.ts
    value BASH_FUNCTION_SIZE_CHECKS
    checkBashFunctionSize(session, planned)
configurations/language/bash/checks/inline-scripts.ts
    value BASH_INLINE_SCRIPTS_CHECKS
    checkBashInlineScripts(session, planned)
configurations/language/bash/checks/safety.ts
    value BASH_SAFETY_CHECKS
    checkSafety(session, planned)  findCommandForm(command, { isAll })  listCommandFindings(file, command, level)
configurations/language/bash/checks/script-layout.ts
    value BASH_SCRIPT_LAYOUT_CHECKS
    checkScriptLayout(session, planned)  validateLibraryScript(file, codeLines)
    validateLibraryStatement(statement, file)  validateMainFunction(file, codeLines)  validateScriptFile(file)
    validateStrictMode(codeLines)
configurations/language/bash/checks/scripts.ts
    value PARSED_SCRIPTS
    readScript(session, file)  readScripts(session, planned)
configurations/language/bash/checks/shellcheck.ts
    value BASH_SHELLCHECK_CHECKS
    checkShellcheck(session, planned)
configurations/language/bash/checks/unread-arguments.ts
    value BASH_UNREAD_ARGUMENTS_CHECKS
    checkUnreadArguments(session, planned)  formatUnreadPositions(width, highest)
    isChanged(name, file, { scripts, narrowed })  listFunctionCalls(scripts, target, name)
configurations/language/bash/checks/unused-functions.ts
    value BASH_UNUSED_FUNCTIONS_CHECKS
    checkUnusedFunctions(session, planned)
configurations/language/bash/generate.ts
    value BASH_CONFIG_BUILDERS
    buildShellcheckFile(planned)
configurations/language/css/generate.ts
    value CSS_CONFIG_BUILDERS
    buildComponentOverrides(tailwindFunctions, picked, offRules)
    buildCssModulesOverrides(planned, tailwindAtRules, picked, offRules)  buildStylelintFile(planned)
configurations/language/html/checks.ts
    value HTML_CHECKS
    checkHtmlInlineScripts(session, planned)  findScriptScheme(attribute, scriptType)
    isActiveResource(attribute, url, scriptType)  listElementAttributes(element)  validateInlineScripts(source)
    validateScriptAttributes(source)
configurations/language/html/generate.ts
    HTML_CONFIG_BUILDERS['html/html-validate.json'](planned)  buildHtmlValidateFile(planned, rules)
configurations/language/javascript/aliases.ts
    findImportTarget(target)  readPackageAliases(root, prefix)  readScopeAliases(root, scopePath, cache)
configurations/language/javascript/biome.ts
    BIOME_CONFIG_BUILDERS['javascript/biome.json'](planned)
configurations/language/javascript/checks.ts
    JAVASCRIPT_CHECKS['javascript/knip'].run(session, planned)
    buildScopeCompilerProject(session, scopePath, config)  checkJavaScriptBiome(session, planned)
    checkJavaScriptTsc(session, planned)
configurations/language/javascript/eslint/blocks/base.ts
    buildClosingBlocks(planned)  buildConsoleBlocks(planned)
    buildOpeningBlocks(planned, plugins, boundaryBlocks, ignoredGlobs)  buildProjectBlocks(planned, boundaryBlocks)
    buildRootBlock(planned, plugins, boundaryBlocks, ignoredGlobs)  listDuplicateRules({ session, blockWriter })
configurations/language/javascript/eslint/blocks/boundaries.ts
    buildBoundaryBlocks(planned)
    buildBoundarySettings({ importRules, enforceTests, hasFixedPolicies, tests, serverFiles })
    buildDependencyPolicies({ importRules, enforceTests, hasFixedPolicies, trpcPaths, externals })
configurations/language/javascript/eslint/blocks/configurations.ts
    value CONFIGURATION_BUILDERS
    buildConfigurationBlocks(builder, scope, planned)  buildPluginRuleBlocks(scope, declaration)
    buildScopeConfigurationBlocks(configurations, planned)  listConfigurationBlocks(planned)
    listMatchingScopes(scopeBlocks, scopes)
configurations/language/javascript/eslint/blocks/imports.ts
    buildImportBoundariesRule(scopes, aliases)  buildImportIgnores(globs)
    buildImportStyleBlocks(scopes, nodeFiles, denoFolders)
    buildImportStyleBlocks.build({ scope: { path }, value, ignores })
    buildImportStyleBlocks.get({ path, settings })  buildNodeScriptBlocks(planned)
    buildRestrictedImportBlocks(planned)  buildRestrictedImportBlocks.build({ scope, parent, value, ignores })
    buildRestrictedImportBlocks.get({ settings })  buildScopeImportBlocks(planned)
    listImportBoundaryFolders(scopes)
configurations/language/javascript/eslint/blocks/limits.ts
    buildLimitRuleBlocks(planned)  buildLimitRuleBlocks.scopeBlocks.build({ scope, parent, value })
    buildLimitRuleBlocks.scopeBlocks.get({ settings })  buildScopeLimitRules(scopeSettings)
    buildScopeLimitRules.buildLanguageRules(language)  getRuleLimit(scopeSettings, rule, language)
configurations/language/javascript/eslint/blocks/local-plugins.ts
    buildLocalPluginBlocks(scopes, codeFiles)  listLocalPlugins(scopes, targetPath, shipped)
    listScopePlugins(scopes)  listScopePlugins.build({ scope, parent, value })  listScopePlugins.get({ settings })
configurations/language/javascript/eslint/blocks/manifests.ts
    buildManifestRuleBlocks(scopes, dependencyFiles)  listManifestRuleBlocks(scope, excluded, dependencyNames)
configurations/language/javascript/eslint/blocks/package-json.ts
    buildPackageJsonBlocks(planned)
configurations/language/javascript/eslint/blocks/runtimes.ts
    buildFrameworkRuntime(scope, escaped)  buildPackageRuntime(scope, escaped, packageType)
    buildRuntimeBlocks(eslintFiles, runtimeBlocks)  buildRuntimes(scopes, dependencyFiles)
    isRuntimeRoot(scopePath, scopes)  listRootRuntimes(scope, scopes, escaped)
    selectFrameworkRuntime(configurations)
configurations/language/javascript/eslint/blocks/selectors.ts
    buildSelectorBlocks(scopes, level, dependencyFiles)  listSettingSelectors(scope, level)
configurations/language/javascript/eslint/blocks/settings.ts
    buildSettingsBlocks(planned)  splitSettingsBlocks(planned)
configurations/language/javascript/eslint/blocks/structure.ts
    buildEnvironmentRuleBlocks(planned)  buildEnvironmentRuleBlocks.build({ scope, value, ignores })
    buildEnvironmentRuleBlocks.get(scope)  buildTrivialRuleBlocks(planned)
    buildTrivialRuleBlocks.build({ scope, parent })  buildTrivialRuleBlocks.get(scope)
    buildTrivialRules(scope, language, reexports)  groupTrivialRules(scope, parent, reexports)
configurations/language/javascript/eslint/files.ts
    buildExtensionGlob(...languages)  buildFilePatterns(groups)  buildNodePatterns(paths, scopePath)
    buildScopeFiles(files, scopePath, paths)  buildTestFiles(tests, code)  convertToMinimatchGlob(glob)
    splitGlobs(patterns)
configurations/language/javascript/eslint/generate.ts
    value ESLINT_CONFIG_BUILDERS
    buildConfigurationFiles(planned, blocks, writer)  buildEslintFile(planned)  serializeExport(blockTexts, writer)
    serializeImports({ functions, packages, modules, constants }, shippedFolder)
configurations/language/javascript/eslint/plan.ts
    buildPlannedEslintFile(planned)  buildRuleOptions(settings, scopes)
    listContributingConfigurations(scopes, scope, config)  listDefaultProjectFiles(session, projects)
configurations/language/javascript/eslint/scopes.ts
    buildScopeOverrideBlocks(scopes, override)  listNestedScopeGlobs(scopes, scopePath)
configurations/language/javascript/eslint/serialize.ts
    value COMPILED_GLOBS
    CALL_BODIES.addPlugins(block, [plugins = 'undefined'])
    CALL_BODIES.setBoundaryLookup(block, [projects = 'undefined'], writer)
    CALL_BODIES.setComponentParser(block, [parser = 'undefined', typescriptParser])
    CALL_BODIES.setJestGlobals(block, [plugin = 'undefined'])
    CALL_BODIES.setScriptParser(block, [parser = 'undefined'])  buildBlockCalls(writer, block)
    buildBlockLists(writer, groups)  buildImportName(name)  buildScopeFields(writer, block)
    countList(counts, list, key)  countLists(value, key, counts)  isSameBlock(left, right)
    nameRepeatedLists(writer, blocks)  placeBlocks(writer, blocks)  serializeArgument(writer, argument)
    serializeBlockCall(writer, { name, arguments: callArguments }, value)  serializeExtends(writer, block)
    serializeFields(writer, block)  serializeFilePattern(writer, value)
    serializeReference(writer, { package: name, path })  serializeRuntimes({ runtimes, constants, cache })
    serializeRuntimes.compileGlobs(globs)  serializeValue(writer, value, constantList?)
configurations/language/javascript/files/eslint-fixes.ts
    changeReports(rule, change)  changeReports.create(context)  changeReports.create.changed.get(target, key)
    changeReports.create.changed.report(finding)  dropPrefixedRename(report, context)  limitUnicornFixes()
    trimBlankLines(report)  trimBlankLines.fix(fixer)
configurations/language/javascript/files/eslint-functions.ts
    value componentParserOptions  importLookups  root
    buildComponentMatcher(parser, typescriptParser?)  buildRuleOptionBlocks(block, options)
    buildRuntimeMatcher(index, runtimes)  dropProjectService(languageOptions)  importAstroPlugin()
    importSvelteParser()  importSvelteParser.parseForESLint(code, options)  keepCycleFields(block)
    listScriptLanguages(parsed)  mergePresetRules(block, preset)  mergeRuleOptions(block, options)
    setImportLookup(block, createImportLookup, projects)  setLevelRules(block, plugin, config)
    setRootFolder(block, keys, scopePath?)  setRuleLevel(value, level)  setRuleOptions(blocks, ruleOptions, level)
    setRuntime(block, globals, names, sourceType)  stripRuntimeGlobals(preset, globalsByRuntime)
configurations/language/javascript/files/eslint-import-cycles.ts
    value blocks  eslint  functions
configurations/language/javascript/generate.ts
    value JAVASCRIPT_TABLE_BUILDERS
    buildImportExtensionTable(selection, { repository }, cache)  detectCompilerStyle(options)
    detectImportExtension(repository, scopePath, cache)  hasTsImports(repository, scopePath, cache)
configurations/language/javascript/jsconfig.ts
    value JSCONFIG_CONFIG_BUILDERS
    buildExtendedExclude(planned, paths, authored)  buildJsconfigFile(planned)
    findGeneratedPrefixes(target, scopePath)  hasExtensionlessSources(planned, importStyle)
    isAuthoredSelection(authored, jsconfig)  listTrackedDeclarationFiles(planned, authored)
configurations/language/javascript/knip.ts
    value KNIP_CONFIG_BUILDERS
    buildKnipFile(planned)  buildWorkspaces(cache, scopes)  findRunPackage(words, index)
    listFileTaskPackages(planned, dependencyNames)  listRunPackages(text)  selectEntryFiles(scopes, scopePath)
configurations/language/javascript/sources.ts
    listCodePatterns(patterns)  listScriptPatterns(scope)
configurations/language/json/generate.ts
    value JSON_CONFIG_BUILDERS
    buildV8rFile(planned)
configurations/language/markdown/checks.ts
    value MARKDOWN_CHECKS
    FORMAT_FENCE_VALIDATORS.json(body)  FORMAT_FENCE_VALIDATORS.jsonc(body)  checkFences(session, planned)
    findFenceSyntaxError(fence, parser, cache)  findJsonSyntaxError(body, options)  findTomlSyntaxError(body)
    findTreeSyntaxError(grammar, body, cache)  findYamlSyntaxError(body)  validateCodeFences(text, cache)
configurations/language/markdown/files/markdownlint-cli2.ts
    value rulesFile
configurations/language/markdown/generate.ts
    value MARKDOWN_CONFIG_BUILDERS
    buildMarkdownlintFile(planned)
configurations/language/python/checks/deptry.ts
    value PYTHON_DEPTRY_CHECKS
    buildUvRunCommand(scope, scopeRoot, command)  checkDeptry(session, planned)
    listFirstPartyPackages(session, planned, project)
configurations/language/python/checks/function-size.ts
    value PYTHON_FUNCTION_SIZE_CHECKS
    checkPythonFunctionSize(session, planned)
configurations/language/python/checks/pip-installs.ts
    value PYTHON_PIP_INSTALLS_CHECKS
    checkPipInstalls(session, planned)
configurations/language/python/checks/placeholder-docstrings.ts
    value PLACEHOLDER_DOCSTRINGS_CHECKS
    checkPlaceholderDocstrings(session, planned)
configurations/language/python/checks/pydoclint.ts
    value PYTHON_PYDOCLINT_CHECKS
    checkPydoclint(session, planned)  detectDocstringStyle(session, path)
    groupByDocstringStyle(session, files, configured)  readPydoclintOptions(cache, scopePath, convention, level)
configurations/language/python/checks/vulture.ts
    value PYTHON_VULTURE_CHECKS
    checkVulture(session, planned)  parseVultureFinding(line, selected)
configurations/language/python/generate.ts
    value PYTHON_CONFIG_BUILDERS
    buildBasedpyrightFile(planned)  buildPerFileIgnores(planned, root)  buildPerFileIgnores.ignore(path, rule)
    buildRuffFile(planned)  buildRuntimeTypeOptions(planned)  listConsoleModules(planned)
    listIgnoredGlobs(planned, checkId, root)  listPythonTestPatterns({ scope, session })  readMinimumPython(planned)
    readProjectTable(planned)
configurations/language/sql/checks.ts
    value SQL_CHECKS
    checkSqlfluff(session, planned)  listKeywordFiles(session, planned, plannedChecks)
    listWritableSql(session, planned)
configurations/language/sql/fix.ts
    fixSqlfluff(session, planned, fileSystem, run)  getSqlSignature(text, parsed)  getTokenPosition(tokens, at)
    listFindingKeys(text, findings, cache)  listUnsafeFiles(session, planned, before, after)
    readCorrections(state, paths)  restoreSql(text, copy, written, cache)  restoreWords(copy, written)
    writeCopies(fileSystem, paths, cache)
configurations/language/sql/format.ts
    selectSqlFormat(session, scope)
configurations/language/sql/generate.ts
    value SQL_CONFIG_BUILDERS
    buildSqlfluffFile(planned)
configurations/language/sql/keywords.ts
    buildEdit(rule, start, written, form)  checkKeywords(session, planned)  fixKeywords(session, planned)
    listBodyEdits(body, queries, names)  listCodeEdits(masked, offset)  listFileEdits(text, cache)
configurations/language/sql/lint.ts
    buildBodyCommand(session, planned)  buildBodyCopy(text, statements)
    lintCopies(session, planned, sources, bodies?)  listBodyCopies(session, planned, texts)
    mapSqlFindings(result, sources, bodies?)  runSqlFiles(session, planned, texts)
    writeReferenceCopies(fileSystem, files, sources, result)
configurations/language/sql/misreads.ts
    value COPY_MISREADS  MISREADS
    buildSqlfluffSource(text)  findTopWord(masked, pattern, from)  getLevelBefore(masked, offset)
    isCopyFindingKept(finding, lines, bodies)  isCorrelatedLateral({ masked }, offset)
    isPositionalSelect({ masked }, offset)  isSqlfluffFindingKept(finding, source)  listRowsFromClauses({ masked })
    listSelectRanges(query)  listTopRanges(masked, range)
configurations/language/sql/sqlfluff-input.ts
    buildFixWord(kind, word, text, forms)  buildSqlfluffInput(text, cache, purpose, body?)
    buildWord(kind, word, slot)  findLimitClause(node, word, { tokens, positions })  findOperatorEnd(tokens, index)
    isUnbounded(count, offset)  listOperatorRanges({ tokens, at })  listPostgresRanges(text, cache, source, body?)
    listReferences(body, names, { tokens, positions, source, at })  listSavepointCommands(tokens)
    listSavepoints(text, { tokens, at }, cache)  mapSqlfluffFinding(finding, input)
    markOffsetSyntax({ at, source, tokens }, offset, limit)  markOffsets(parsed, region)
    replaceWords(text, ranges, purpose, ends)
configurations/language/swift/checks/build.ts
    value SWIFT_BUILD_CHECKS
    checkSwiftBuild(session, planned)
configurations/language/swift/checks/cache.ts
    acquireBuildLock(folder, cancelSignal)  createBuildLock(path)  createBuildLock[Symbol.dispose]()
    deleteStaleSources(folder, fileSystem, wantedFiles)  openBuildCache(folder)  planSwiftBuild(session, planned)
    prepareBuild(root, files, folder)  readBuildSources(root, paths)  readRepositoryCacheFolder(root)
configurations/language/swift/checks/periphery.ts
    value SWIFT_PERIPHERY_CHECKS
    checkPeriphery(session, planned)
configurations/language/swift/checks/runners.ts
    value SWIFT_BUILD_OUTPUTS
    expandResponseFiles(line, folder, fileSystem)  parseOutputFindings(session, output, { levels, defaultRule })
    restoreSourcePaths(output, source, root)  runCopiedTool(session, planned, run)
    runSwiftBuild(session, planned, plan, { clean })
configurations/language/swift/checks/security.ts
    value SWIFT_SECURITY_CHECKS
    checkSwiftSecurity(session, planned)  getMethodCall(call)  isExposed(interpolation)
    isSecretDefault(call, defaults)  isSecretLog(call)  listInterpolatedQueries(syntaxRoot)
    listSecretNodes(syntaxRoot, source)
configurations/language/swift/checks/skip-reasons.ts
    value SWIFT_SKIP_REASONS_CHECKS
    checkSkipReasons(session, planned)  findSkipReason(call, position)  hasReason(reason)
    listUnexplainedSkips(syntaxRoot, lines)
configurations/language/swift/checks/swiftlint-analyze.ts
    value SWIFT_SWIFTLINT_ANALYZE_CHECKS
    checkSwiftlintAnalyze(session, planned)
configurations/language/swift/checks/tests.ts
    value SWIFT_TESTS_CHECKS
    checkSwiftTests(session, planned)  findFailureFile(planned, file, { root, cwd })
    listCoverageShortfalls(output, settings)  measureCoverage(session, planned)
    measurePackageCoverage(session, planned, { plan, fileSystem, folders })
    measureXcodeCoverage(session, planned, plan, folders)  parseFailedTests(planned, tested, run)
    parseFailureLine(planned, line, folders)  parseSwiftCoverage(text, packageText, folder)
configurations/language/swift/generate.ts
    value SWIFT_TABLE_BUILDERS
    buildSwiftTable(selection, { repository, scopes }, cache)
configurations/language/swift/periphery.ts
    PERIPHERY_CONFIG_BUILDERS['swift/periphery.yml'](planned)
configurations/language/swift/swiftformat.ts
    value SWIFTFORMAT_CONFIG_BUILDERS
    buildSwiftformatFile(planned)  readSwiftVersion(cache, scopePath, projectPath)
configurations/language/swift/swiftlint.ts
    value SWIFTLINT_CONFIG_BUILDERS
    buildSwiftlintFile(planned)  buildSwiftlintOptions(planned, offSet)
configurations/language/toml/generate.ts
    TOML_CONFIG_BUILDERS['toml/taplo.toml'](planned)
configurations/language/typescript/checks.ts
    value TYPESCRIPT_CHECKS
    checkTsconfig(session, planned)  claimOwnedProjects(session, planned, { projects, required })
    listTsconfigPaths(files, scopeTsconfig)  listUnreadableTsconfigFindings(session, scopePath, files)
configurations/language/typescript/generate.ts
    value TYPESCRIPT_BLOCK_BUILDERS
    buildTypeScriptBlocks(scope)
configurations/language/yaml/checks.ts
    value YAML_CHECKS
    checkYaml(session, planned)  findAnchorOffset(node, anchors)  listAnchorFindings(document, tokens)
    listCommentFindings(text, tokens)  listDocumentFindings(text, document)  listScalarFindings(node, { isKey })
    listSourceAnnotations(token)  listTokenAnnotations(token)
configurations/library/drizzle/generate.ts
    value DRIZZLE_BLOCK_BUILDERS
    buildDrizzleBlocks(scope)
configurations/library/testing-library/generate.ts
    value TESTING_LIBRARY_BLOCK_BUILDERS
    buildTestingLibraryBlocks(scope)
configurations/library/translations/checks.ts
    value TRANSLATIONS_CHECKS
    checkMessages(session, planned)  compareMessageArguments(elements, baseElements, base)
    compareMessages(base, path, messages, baseMessages)  formatChoiceArguments(element, enclosing)
    listArgumentNames(elements, enclosing?)  listLocalMessageFindings(base, path, messages, baseMessages)
    parseMessage(text, line)  readMessageFiles(session, files, messageFiles)  selectBaseFile(path, messageFiles)
configurations/library/translations/generate.ts
    value TRANSLATIONS_TABLE_BUILDERS
    buildTranslationsTable(selection, { repository })
configurations/library/zustand/generate.ts
    value ZUSTAND_BLOCK_BUILDERS
    buildZustandBlocks(scope)
configurations/limits.ts
    listLimitFindings(planned, language, { name, counts })
configurations/platform/cloudflare/checks.ts
    value CLOUDFLARE_CHECKS
    checkHeaders(session, planned)  checkRedirects(session, planned)  listMissingHeaders(blocks)
    validateRedirectLine(text)  validateRedirects(text)
configurations/platform/cloudflare/generate.ts
    CLOUDFLARE_TABLE_BUILDERS[CLOUDFLARE_CONFIGURATION](selection, { repository })
configurations/platform/supabase/checks/deno/check.ts
    value SUPABASE_DENO_CHECK_CHECKS
    checkDenoCheck(session, planned)  parseDenoCheckFindings(session, entrypoint, stderr)
configurations/platform/supabase/checks/deno/edge-functions.ts
    addConfiguredFunctions(planned, functions, entrypoints)  buildDenoJsonArguments(root, folder, importMap)
    listDefaultEntrypoints(planned)  listFunctionEntrypoints(planned, project)  normalizeDenoPath(root, locator)
    runDenoFunction(session, planned, run)
configurations/platform/supabase/checks/deno/lint.ts
    value SUPABASE_DENO_LINT_CHECKS
    checkDenoLint(session, planned)  parseDenoLintFindings(root, stdout)
configurations/platform/supabase/checks/hook-dependencies.ts
    value SUPABASE_HOOK_DEPENDENCIES_CHECKS
    checkDatabaseHook(state, hook, file)  checkHookAccess(state, routine, hook, file)
    checkHookDependencies(session, planned, options)  formatAccessSite(declaration)
    getHookLocation(syntax, name, key)  listDatabaseHooks(project, syntax)  matchHookSignature(state, name)
    parseHookAddress(value)
configurations/platform/supabase/checks/project-file.ts
    readSupabaseProjectFile(session, planned)
configurations/platform/supabase/checks/service-role-key.ts
    value SERVICE_ROLE_KEY_CHECKS
    checkServiceRoleKey(session, planned)
configurations/platform/supabase/checks/stale-types.ts
    value SUPABASE_STALE_TYPES_CHECKS
    checkStaleTypes(session, planned)
configurations/platform/supabase/checks/storage-policies.ts
    value SUPABASE_STORAGE_POLICIES_CHECKS
    checkStoragePolicies(session, planned)  findComparedBucket(column, value)  listBucketConditions(node)
    listEqualityBuckets(expression)  listMemberValues({ kind, rexpr })  listMembershipBuckets(expression)
configurations/platform/supabase/checks/verify-jwt.ts
    value SUPABASE_VERIFY_JWT_CHECKS
    checkVerifyJwt(session, planned)
configurations/platform/supabase/generate.ts
    value SUPABASE_BLOCK_BUILDERS
    buildSupabaseBlocks(scope)
configurations/rule-options.ts
    assertRunningRuleOptions({ configured, running, allLevelRules, level })  splitDisabledRules(planned)
configurations/syntax.ts
    parseCheckedFile(path, parse)  selectGrammar(file, language)
configurations/testing/jest/checks.ts
    value JEST_CHECKS
    checkJest(session, planned, options)
configurations/testing/pytest/checks.ts
    value PYTEST_CHECKS
    checkPytestTests(session, planned, options)  findScopeText(session, scopePath, name)
    hasProjectCoverage(session, scopePath)  hasPyprojectCoverage(session, scopePath)
configurations/testing/pytest/generate.ts
    value PYTEST_CONFIG_BUILDERS
    buildCoverageFile(planned)  expandBraces(pattern)
configurations/testing/vitest/checks.ts
    value VITEST_CHECKS
    checkVitest(session, planned, options)
configurations/tsc/check.ts
    value TSC_CHECKS
    addUnbuiltPackageNote(session, result)  checkTsc(session, planned)
    removeChildScopeFindings(session, planned, result)
configurations/tsc/compiler.ts
    value CHECKED_PROJECTS
    addTsbuildinfoFlag(command, options, folder, name)  claimProjectCheck(cache, projectCheck)
    runTsc(session, planned, tsbuildinfoFolder, project)
configurations/tsc/options.ts
    buildEnforcedTsconfigOptions(level, scope)  buildRequiredTsconfigOptions(level, configurations)
configurations/tsc/references.ts
    buildCopyPaths(options, copy)  buildReferenceTsconfig(copy)  convertToCopyPath(value, copy)
    listCompilerFiles(session, projects)  writeReferenceProjects(copy)
configurations/tsc/scope-tsconfig.ts
    buildStandaloneTsconfig(session, scope, folder, typeRoots)  buildTsconfig(session, scope, file, authored)
    isTypeScriptFile(file)  listTypeRoots(session, folder)  listTypeRoots.roots.getCurrentDirectory()
    readAuthoredTypes(authored, folder)  writeScopeTsconfig(session, scope, folder, project)
engine/copies/dependencies.ts
    copyDependencies(plan)  copyDependencies.filter()  hasInstalledDependencies(root, folder)
    isLinkedEntry(folder, entry)  linkEnvironments(root, target, scopes)  linkInstalledDependency(plan, child)
    linkInstalledPackages(plan, path)  listCheckedTsconfigs(indexFiles, checkedPaths)
    listDependencyFolders(root, projects)  listUntrackedDeclarations(root, tracked, paths)
    readDeclarationDependencies(root, { indexFiles, unchangedPaths, paths: checkedPaths }, cancelSignal?)
    readDependencyTarget(plan, installed)  readMatchingTsconfig(cache, path, unchangedPaths)
engine/copies/files.ts
    createCheckCopy(session, planned, includedPaths?)  createCopy(session, paths, dependencies?, scopePath?)
    selectCopyPaths(root, paths, scopes)  writeCopyFile(fileSystem, copyRoot, file)  writeCopyFiles(plan)
engine/copies/folders.ts
    value heldRoots
    createCopyFolder(root)  createCopyFolder.copy[Symbol.dispose]()  createOwnedCopy(fileSystem)
    deleteCopiesFolder(root)  deleteCopyFolder(path)  holdCopyFolder(root)  holdCopyFolder[Symbol.dispose]()
engine/copies/revision.ts
    copyRevision(root, source, cancelSignal?)  copyValePackages(root, copyRoot)
    listUntrackedInstalls(copyRoot, folders)
    readRevisionDependencies(root, copyRoot, { indexFiles, paths }, cancelSignal?)
engine/outputs/formats.ts
    OUTPUT_FORMATS.grouped.canNameFiles(output)  OUTPUT_FORMATS.grouped.canNameRules(output)
    OUTPUT_FORMATS.grouped.parse(output)  OUTPUT_FORMATS.json.canNameFiles(output)
    OUTPUT_FORMATS.json.canNameRules(output)  OUTPUT_FORMATS.knip.canNameFiles()  OUTPUT_FORMATS.knip.canNameRules()
    OUTPUT_FORMATS.none.canNameFiles()  OUTPUT_FORMATS.none.canNameRules()  OUTPUT_FORMATS.none.parse()
    OUTPUT_FORMATS.regex.canNameFiles(output)  OUTPUT_FORMATS.regex.canNameRules(output)
    OUTPUT_FORMATS.semgrep.canNameFiles()  OUTPUT_FORMATS.semgrep.canNameRules()
    OUTPUT_FORMATS.taplo.canNameFiles()  OUTPUT_FORMATS.taplo.canNameRules()  OUTPUT_FORMATS.taplo.parse(output)
    OUTPUT_FORMATS.typos.canNameFiles()  OUTPUT_FORMATS.typos.canNameRules()  OUTPUT_FORMATS.vale.canNameFiles()
    OUTPUT_FORMATS.vale.canNameRules()  OUTPUT_FORMATS['osv-scanner'].canNameFiles()
    OUTPUT_FORMATS['osv-scanner'].canNameRules()  buildToolOutput(check, stdout, stderr, folders)
    normalizeToolFindings(check, findings, folders)  parseGroupedRun(check, result, folders)
engine/outputs/json.ts
    assertReportArray(value, path)  buildJsonFinding(output, sources)  buildJsonFinding.getField(name)
    buildJsonFinding.getFieldValues(name)  buildJsonSyntaxError(stdout, cause?)  listChains(chain, keys)
    parseJsonFindings(output)  setPosition(finding, base, line, column)
engine/outputs/knip.ts
    parseKnipFindings(output)
engine/outputs/osv-scanner.ts
    formatVulnerability(reported, [rule, ...aliases])  listAdvisoryGroups({ groups, vulnerabilities })
    parseOsvScannerFindings(output)  parseOsvScannerPackages(stdout, source, folders)
engine/outputs/paths.ts
    buildRootRelativePath(path, cwd, posixRoot)  listRootForms(root)  listRootPrefixes(root)  stripRoot(root, file)
    stripRootPrefixes(text, prefixes)
engine/outputs/semgrep.ts
    parseSemgrepFindings(output)
engine/outputs/text.ts
    isLinkInRoot(message, root)  parseGroupedFindings(output)  parseRegexFindings(output)
    setMatchedFields(finding, groups)  splitOutsideLinks(findings, root)
engine/outputs/typos.ts
    buildTypoFinding(output, typo, path, position)  findTypoPosition(root, path, typo, cache)
    parseTyposFindings(output)  readSourceLines(root, path, cache)
engine/outputs/vale.ts
    parseValeFindings(output)
engine/plan/checks.ts
    buildCheckState(planned, selection?)  buildNarrowedPaths(options)  isActive(planned, selection?)
    listEnabledChecks(scopes, settings)  listKeptScopeChecks(settings, scopes, isKept)
    listScopeChecks(settings, scope, rootScope)  planCheck(context, scopeCheck)  planChecks(session, options)
    planScopes(session, options)  skipReplacedChecks(plannedChecks, selection)
engine/plan/coverage.ts
    hasCoverageArguments(command, coverageArguments)  selectCheckCommand(scopeCheck)
engine/plan/files.ts
    addNarrowedLinks({ narrowedPaths, session }, check, selection)  buildCheckedFileMatcher(planned, options?)
    buildPlanInventory(files, narrowedPaths, selection)  countCheckedFiles(planned)  getCheckInput(check)
    getInputPatterns({ check, configuration }, options?)  hasFilesToCheck(files, { scope, check, configuration })
    isReadableFile(session, check, file)  listCheckedFiles(planned)
    listDeletedTriggers(context, scopeCheck, scopePath)  listExcludedFolders({ check, configuration, children })
    listRunFiles(context, scopeCheck, scopePath)  listScopeFiles(context, scopePath, runs)
    listToolFiles(context, scopeCheck, { files, scopePath })  listUnreadFiles(session, planned)
    selectCheckFiles(context, scopeCheck)  stripIgnoredFiles(files, check, scope)
engine/plan/skips.ts
    findConditionSkip(planned, repository)  findConfigurationSkip(scope, check, scopes?)
    findDependencySkip(dependencies, scopePath, dependencyFiles)  findEmptySetting(settings, scope, check)
    findFirstSkip(planned, context)  findIgnoreSkip(scope, check)  findLocalRulesSkip(settings, scope, check)
    findSettingsSkip(settings, scope, check, scopes?)  findSourceFileSkip({ scopePath, files }, isAccepted, note)
    findSystemSkip(check, tool)  formatUnreadNote(settings, scope, key)  listLimitReaders(scope, key)
    listLocalRuleConfigs(scope, level, tool)  listReaderSkips(settings, scope, key)
    listSettingReaders(settings, scope, key)
engine/plan/test-scopes.ts
    value TEST_CONFIG_FOLDERS
    isChildLeftOut(session, scopePath, configuration)  isRunElsewhere(session, scopePath, configuration)
    listTestConfigFolders(session, configuration)
engine/plan/tools.ts
    addPeerPackages(names, configurations)  isToolUsed(scopes, conditions)  listCheckTools(scopeCheck)
    listHostCheckTools({ configuredChecks, repository })  listPrettierPlugins(configurations)
    listSecondaryTools(scope, check, command)  selectToolConfigurations(session, checks)
engine/reference.ts
    buildCheckDescription(check, configurations, explanations)  findCheckSuppression(check, tool)
    formatRuleIgnore(check, explanations)  listCheckSystems(check, tool)
engine/results.ts
    value WRITTEN_FILES
    addStaleIgnoreFindings(run, active, results)  buildRerunCommands(run, result)
    buildWrittenPathMatcher(run, planned, result)  findFixCommand(run, result)
    finishResult(run, planned, initialResult)  formatRerunCommand(checkId, scopeArgument, options)
    keepListedFindings(session, result)  listSelectionArguments(selection)
    listStaleIgnoreFindings(run, planned, results)  measureSpan(start)  mergeCheckResults(merged, next)
    normalizeResultPaths(session, result)  removeIgnoredFindings(run, planned, result)
    removeOutsideFindings(result, run)  restoreCommandPaths(result, copyRoot, sourceRoot)
engine/rules.ts
    buildRuleExplanationOptions(check, session)  findRuleNaming(check, code)
    formatExplainCommand(finding, check, code)  hasRuleExplanations(check, code, rule)
    readCheckRuleExplanation(root, { check, code }, identifier, session?)
    readListedRuleExplanation(root, { check, code }, rule, session?)
    rethrowForUnselectedCheck(error, check, session)
engine/run/checks.ts
    buildErrorResult(name, error, { isVerbose })  findPrerequisiteFailure(session, planned)
    planAfterFixes(session, options)  runActiveChecks(run, plannedChecks)
    runBuiltInCheck(builtInCheck, session, planned, options)  runCheckCode(session, planned, code, options)
    runCheckPlan(session, options)  runEveryActiveCheck(run, plannedChecks)  runPlannedCheck(run, planned, active)
    runPlannedChecks(plan, options, started)
engine/run/fixes.ts
    applyFixes(session, checks, paths)  assertUnchanged(fileSystem, path, before)
    buildFixResult(session, planned, changed)  findIdleFix(session, planned)  fixSourceFiles(session, sources, edit)
    isBrokenByFix(file, before, after)  listBrokenFiles(changed, before, after)  listPendingFixes(jobs, drafts)
    mergeFixResults(first, next)  refuseFiles(results, paths, note)  runBuiltInFix(session, planned, fix)
    runBuiltInFixes(session, plannedChecks, codes)  runFixer(session, planned, drafts)
    runFixerRound(session, pending, drafts)  runFixerRounds(session, checks, drafts)
    runFixers(session, plannedChecks, codes)  stoppedFix(session, check, error)
    writeFixes(fileSystem, drafts, before, results)
engine/run/prerequisites.ts
    value DOCKER_AVAILABILITY
    findMissingDependencies(session, planned)  findMissingDocker(session, planned)
    findMissingEnvironment(session, planned)
engine/run/progress.ts
    formatCheckedContent(comparison)  formatRunningChecks(running)  printProgress(progress)
engine/run/report.ts
    addFindingExplanations(result, { check, code })  buildEmptyRunReport(stage, started, notes)  buildRunReport(run)
    isIncomplete(session, results, fixes)  listFailedChecks(results, fixes)
engine/run/tool-runs/batches.ts
    buildCommandLines(planned, expansion)  selectCommandLimit(platform, { isBatchFile })
    splitFileArguments(files, fixed, platform)  splitFileArguments.measure(argument)
engine/run/tool-runs/check.ts
    getRequiredCommand(source)  runCheckCommands(planned, { session, verbose, tool, launch, base })
    runCommandBatches(session, planned, batches)  runCommandCheck(session, planned, options?)
engine/run/tool-runs/configs.ts
    getConfigPath(session, planned, name)  listCommandConfigs(session, planned, command)
    listCopyFiles(session, planned, command)  selectPointerPath(session, scopePath, name)
engine/run/tool-runs/failures.ts
    addInstallAdvice(text, result)  assertToolFindings(result, findings, toolName)
    buildUnexplainedFailure(check, tool, result, file)  formatCrash(planned, result, options)
    formatToolOutput(result, emptyOutputText?, options?)  isReportedCrash(check, tool, result)
engine/run/tool-runs/fix.ts
    copyFixFiles(session, planned, paths)  findFixFailure(planned, result)
    listCreatedFiles(session, planned, fileSystem, drafts)  listFixPaths(checks)
    readFixResult(check, fileSystem, drafts, { paths, refusal })  runFixCommand(session, planned, drafts)
    runFixCommand.runFixCommands()  writeDrafts(fileSystem, paths, drafts)
engine/run/tool-runs/launch.ts
    addToolFolders(variables, folders)  buildCommandLaunch(planned, expansion)
    buildCommandSetup(session, planned, { root, cwd })  buildCommandSubstitutions(session, root, planned, cwd)
    createCommandLaunch(session, planned, request)  createCommandLaunch[Symbol.dispose]()
    findExitFailure(result, { name, exitCodes })  findLaunchTools(session, { tool, secondaryTools, cwd })
    findMissingConfig(session, planned, { command, root })
    findProcessFailure(result, { name, timeoutSeconds, exitCodes })  prepareCommandLaunch(session, planned, request)
    runPooledToolProcess(session, command, options)  selectCommandFolder(cache, root, planned)
engine/run/tool-runs/output.ts
    addCommandLine(planned, tool, output, commandRun)  buildCheckResult({ check, configuration }, completion)
    buildExitFinding(planned, tool, { result, commandLine }, file)
    formatReportRefusal(planned, result, refusal, options)  isFindingExit(planned, result)  isOnDisk(file, roots)
    isSilentCrash(planned, result, parsed, folders)  parseCommandFindings(planned, result, folders, options)
    setFindingFiles(parsed, file)
engine/run/tool-runs/placeholders.ts
    assertArgumentList(value, name)  buildFileCommandLines(command, files)
    buildFormattedExtensions({ scope: { configurations } })  buildPlaceholderValues(session, planned, substitutions)
    buildPlaceholderValues.config_file(name)  buildPlaceholderValues.formatted_extensions()
    buildPlaceholderValues.message_file()  buildPlaceholderValues.pointer(name)  buildPlaceholderValues.processes()
    buildPlaceholderValues.root()  buildPlaceholderValues.scope()  buildPlaceholderValues.setting(name)
    expandArgument(session, planned, argument, substitutions)
    expandCommand(session, planned, command, substitutions)  expandEachPlaceholder(session, planned, argument)
    getScalarSetting(session, scope, name)  getScopeSetting(session, scope, name)
    isPackageFolderRun(cache, planned)  replacePlaceholders(session, planned, argument, substitutions)
engine/run/tool-runs/pool.ts
    value limitProcess
engine/run/tool-runs/tool.ts
    runCheckTool(session, planned, command, options)
engine/session.ts
    addRootOnlySettings(availableSettings, everySelected, level)  buildScopes(settings, repository)
    openSession(root, options?)  openSession.listHostTools()  openSession[Symbol.dispose]()
    readSessionRepository(cache, settings, options)  selectPackageManagers(base, toolConfigurations, paths)
generation/builders/agents.ts
    buildAgentsBlock({ files, startCommand, hasOwnTitle, hooksEnabled })  formatRuleIndex(files)
    hasTopHeading(text)  listIndexLines(files)
generation/builders/ci/github.ts
    buildActionPin({ name, sha, version })  buildGithubWorkflow(pipeline)
    buildGithubWorkflowExample(setup, commands)  formatGithubWorkflow(jobs)  listSetupSteps(pipeline, tools)
    spaceWorkflowGroups(workflow)
generation/builders/ci/gitlab.ts
    buildGitlabWorkflow(pipeline)  formatGitlabJob({ tools, install, checks, stage, cache })
generation/builders/ci/installs.ts
    formatPackageManagerLine(packageManager, commandArguments, { scopePath, node })
    listProjectInstallLines(session, node)  listScopeInstalls(session)
    readProjectPackageManager(session, scopePath, name)
generation/builders/ci/jobs.ts
    buildGspotTools(pipeline)  buildJobCommands(testChecks, gspotCheck)  listCheckLines(pipeline, tools)
    listTestChecks(session)
generation/builders/ci/reference.ts
    buildCiReference(setups)
generation/builders/header.ts
    formatHeader(path, notes?)
generation/builders/hooks.ts
    buildHookFiles(runner, names, options)  buildHookScript(name, runner, lfsHooks)  buildInstallGuard(name)
generation/builders/rule-files.ts
    buildLevelCut(text, section, marker, level)  buildLevelRuleText(text, level)
    fillRuleSettings(text, path, scope)  listScopeRuleFiles(scope, session)  parseHeadingSections(text)
    readRuleFiles(session)
generation/configs/build.ts
    value CONFIGS  CONFIG_BUILDERS
    addConfigFailures(generated, owners, error)  addPointerFiles(selected, configs, generated)
    addSourceFiles(configs, generated)  addToolConfig(target, group, index, generated)
    buildConfigFile(owned, targetPath, generated)  buildConfigs(session)
    buildOwnedConfigs(owned, ownedFiles, generated)  buildScopeConfigs(session)
    listPointerTargets(selected, configs, generated)  listTargetPointers(configs, selected)
    listToolConfigs(ownedFiles, generated)  replaceReferences(content, config, targetPath, targets)
generation/configs/ignores.ts
    buildGspotSection(session, generated)  buildIgnoreSections(session, generated)
    buildOutputSection(files, folders)
generation/configs/owned.ts
    value OWNED_CONFIGS
    hasCheckedFiles(config, configuration, { scope, checks, ownFiles })  isConfigWritten(session, config, usedNames)
    listOwnedConfigs(session)  listScopeConfigs(session, scope, { usedNames, ownFiles })
generation/configs/paths.ts
    listOutsideTargets(config)  listOwnablePaths(session)  listWrittenPaths(session, generated)
generation/configs/pointers.ts
    buildPointerFieldEdits(session, generated, configs)  buildPointerFiles(owner, config, targets)
    buildPointerLocation(config, target, scopePath, scopes)  fillTarget(body, pointerPath, targetPath)
    isPointerInherited(owned, generated)
    listPointerFieldTargets({ scope, configuration, tool, consumed, paths, configs, scopes })
    listPointerFieldTools(session)  listPointerPaths(owner, config)
generation/generate.ts
    addManagedBlocks(session, rules, generated, configs)  addWorkflow(session, generated)
    buildGeneratedFiles(session)  formatAttributePath(path)
generation/report.ts
    formatApplyReport(report)  listGeneratedChangeLines(report)  listInstallNotes(session, generated, report)
generation/setup/carryover/ignore-files.ts
    convertIgnoreFile(path, text, tracked)  convertIgnorePattern(pattern, folder, tracked)
    readIgnoreFiles({ repository, tools, conflictingConfigs })
generation/setup/carryover/installed-rules.ts
    compareInstalledRules(root, reads)  compareInstalledRules.compared.compared.lookup(rule)  readUserRules(planned)
generation/setup/carryover/pyright.ts
    listExcludedPaths(exclude, tracked)  readProjectPyrightOptions(root)
    readPyrightCarryover({ repository, tools, repositoryPaths })  readPyrightOptions(root)
generation/setup/carryover/read.ts
    listPrettierRows(input)  listUncomparedRows({ conflictingConfigs, tools })  listUnreadRows(input, rows)
    readCarryover(input)  renameEditorconfigKeys(row)
generation/setup/carryover/ruff.ts
    buildRuffCarryover(input)  compareRuffRules(input)
generation/setup/carryover/rules.ts
    buildToolCarryover(input)  compareRules(input)  convertRule(value, { hasSeverity })
    detectRuleGroup(rule, state, shipped)  findConfigTarget(session, scopePath, name)
    isWeakerRule(rule, user, shipped)  parseGeneratedConfig(session, name)  readCommitlintCarryover(input)
    readCommitlintCarryover.compared.lookup(rule)  readMarkdownlintCarryover(input)
    readMarkdownlintCarryover.compared.lookup(rule)  readMarkdownlintFile(root, path)  readPrintedRules(input)
    splitMarkdownlintTable(path, table)
generation/setup/carryover/sections.ts
    nameSharedSections(rows, configs)
generation/setup/conflicts.ts
    addConflictingConfig(file, conflicts, formatSources)  assertFilesCommitted(root, paths)
    deleteConflictingConfigs(fileSystem, deleted, reviewed)  isEditedInPlace(config, fileEdits)
    readConflictingConfigs(root, repositorySetup, { tools, managedKeys, formatSources })
generation/setup/defaults.ts
    isInheritedValueChanged({ name, key, segments }, { writtenTable, tables, settings })  stripDefaults(settings)
    stripFieldValue(name, value, written, segments)  stripTableDefaults(table, written, path?)
generation/setup/file-plan.ts
    buildAttributesRow(crlfPaths)  buildConfigurationRows({ everySelected, configurations, scopes }, { level })
    buildGeneratedRow(path, conflicts)  buildGeneratedRows(generated, conflicts, tracked)
    buildToolProjectRows(configurations)  listOutermostScopes(name, scopes)
    planInitFiles(scan, { settings, requirements, generated })
generation/setup/format/editorconfig.ts
    listLineSettings(files, fields)  parseEditorSection(files, fields)  parseEditorWidths(fields)
    readEditorconfig(folder)
generation/setup/format/overrides.ts
    buildFormatterOverrides(fields, repository, { repositoryPaths, formatSources }, teamWidth)
    convertRuffFormat(options)  detectScriptIndent(repository)  getFormatterDefaults(sources, teamWidth)
    listDifferingOverrides(paths, format, { fields, repositoryPaths })  listIndentSteps(text)
    readRuffFile(root, path)  readRuffSource(root, conflictingConfigs)
generation/setup/format/prettier.ts
    buildFormatTable(fields, overrides)  buildPrettierOverrides(options, scopePath, repositoryPaths)
    convertPrettierFormat(options)  convertQuotes({ singleQuote })  getFormatOptions(scopePath, draft, repository)
    getRootStyle(style, repository, draft)  hasNonProseSource(repository)
    isUnreadablePrettierConfig(path, text, formatSources)  parsePrettierFile(path, text, scripts)
    readFormatSources(root, scopes, scripts, conflictingConfigs)
    readPrettierFile({ root, scopePath, scripts }, name)  readPrettierOptions(search, replaced)
    readPrettierScripts(root, files, scopes)  readScopeFormat({ scopePath, configurations }, draft, repository)
generation/setup/planner.ts
    assertConfigurations(session)  planInit(root, options, rerun, cancelSignal?)
    planSettings(root, options, rerun, cancelSignal?)  selectPin(root, repository)  writeInitFiles(root, planned)
generation/setup/report.ts
    formatCheckCounts(rows, level)  formatConfigurationSection(rows, level)  formatFileSection(title, rows)
    formatInitPlan(plan, settingsText)  listCarryoverRows(rows)
generation/setup/settings.ts
    value DETECTED_TABLE_BUILDERS
    buildDetectedTables(selections, detected)  buildInitSettings(draft, repository)
    buildSettingsDraft(configurations, options, { prettierScripts, formatSources, repositoryPaths })
    buildSettingsTable(draft, repository)
generation/setup/template.ts
    findIgnoreNote(ignore, commandChecks)  findSettingNote(key)  hasPathRole(node)
    leaveOutUnreadSettings(template, configurations)  listLocalRecords(written)  listSettingValues(value, prefix)
    readTemplate(file, cwd)  readTemplateBytes(file, cwd)  splitIgnores(records, commandChecks)
    splitSettings(settings)  splitTemplate(written)
generation/stale.ts
    CHECK_GENERATION.listStaleFiles(session, flags)  CHECK_GENERATION.listWrittenGlobs(session)
    CHECK_GENERATION.writeStaleFiles(session)  buildPlanDiff({ path, after }, onDisk)
    buildStaleWrite(fileSystem, plan, options)  listStaleFiles(session, generated, options?)
generation/write.ts
    deleteUnusedInstallations(session, fileSystem, plans)  deleteUnusedToolFolders(fileSystem, paths)
    isTemporaryPath(path)  listExpectedPaths(session, generated)
    listStrayPaths(session, expected, ownablePaths, previous)
    planGeneratedWrites(session, generated, fileSystem, reviewed?)  writeEveryGeneratedFile(session, fileSystem)
    writeGeneratedFiles(session, generated, fileSystem, options?)
main.ts
    value COMMAND_DEFINITIONS
    addCommandDefinition(program, definition, helpWidth)  addCommandDefinition.styleDescriptionText(text)
    buildArgument({ term, choices, defaultValue }, description)
    buildOption({ flags, choices, required, list, repeats }, description)  buildProgram(onAction)
    buildProgram.formatHelp()  buildProgram.writeErr()  formatArgumentError(error, program, command)
    formatArgumentTerm(argument)  formatCommanderSentence(error, command)  formatExitCodes(rows, layout)
    formatInvalidValue(message, command)  formatProgramHelp(program)  isVersionRun(program, name)
    listOptionWords(program, commandArguments)  printFailure(error, program, options)
    runProgram(commandArguments, cwd)
manifests/checks.ts
    value shipped
    assertCheckExists(checkId, commandChecks)  findCheck(checkId, commandChecks)
    isRootOnlyCheck(configuration, check)  listChecksById(configurations)
manifests/configs.ts
    getConfigName(file)  getConfigTarget(scopePath, config, configs)  getPointerPath(config, scopePath, folder)
    listNamedConfigs(configurations, name)
manifests/limits.ts
    value LIMIT_CHECKS  LIMIT_RULES_BY_CHECK  LIMIT_SETTING_RULES  checks
manifests/read.ts
    value shipped
    buildConfigurations(manifests)  listRuleFiles(configuration)  parseConfigurations(manifests)
    parseManifest(text, folder)  readConfigurations()  readNamingDefaults()
manifests/reference.ts
    formatDetectionConditions(detect)  formatListCondition(kind, patterns)  formatTag(tag)
    formatTagConditions(tags)  listRuleReferences(configuration)
manifests/select.ts
    addRequiredConfigurations(walk, name)  assertConfigurationsEditable(names)  assertConfigurationsExist(names)
    expandSuggestions(names, detected)  findRequirementChain(required, from, seen)  listAlwaysSelected()
    listSourceConfigurations(configurations)  listUnknownConfigurations(written)  selectConfigurations(names)
manifests/tools.ts
    value host  hostPlatform
    findCheckTool(configurations, check)  findMissingBuild(tool)  findTool(configurations, name)
    getCommandTool(configurations, name)  getTool(configurations, name)  listDistinctTools(configurations)
    listToolNames(configurations)
parsers/code/bash/commands.ts
    buildCommandCalls(commands, sourceRows?)  decodeTrapBody(body)  findSourceLine(node, sourceRows?)
    findSwallowingCommand(list)  getLiteralArgument(argument)  getLiteralPiece(piece)
    listScriptCommands(commands, traps)  listSwallowedLines(syntaxRoot, traps)
    parseTrapScripts(commands, cache, resources)
parsers/code/bash/forms.ts
    isInterpreterRun(command)  isScriptLevel(node)  listDownloadRuns(syntaxRoot)  listIfsWrites(syntaxRoot)
    listScriptForms(syntaxRoot)  listSequenceLoops(syntaxRoot)
parsers/code/bash/functions.ts
    findFunctionNode(node)  findHighestParameter(node)  parseBashFunctions(syntaxRoot)
parsers/code/bash/script.ts
    listCodeLines(lines)  parseBashScript(text, cache?)
parsers/code/bash/temporary-paths.ts
    addDirectRemovals(commands, temporaryPaths)  addRemovals(removals, cleanup)
    buildScriptTemporaryPaths(syntaxRoot)  findTemporaryPath(argument, owner, temporaryPaths)
    findVariableName(child)  hasOneAllocation(writes, assignment)  isTemporaryValue(assignment)
    listLocalNames(syntaxRoot)  listRemovedPaths(command)  listTemporaryPaths(syntaxRoot, commands, traps)
parsers/code/comments.ts
    value COMMENT_PARSERS
    buildComment(text, start, end, line)  buildMarkdownHtmlSource(text)  countCodeLines(piece, grammar, cache)
    countFileCodeLines(file, text, language, cache)  countLinesOutside(text, ranges)
    countNodeCodeLines(node, grammar)  dropOverlappingComments(comments)  listDocstrings(owner)
    listExpressionComments(text, source?)  parseComments(path, text, tags, cache)
    parseComponentComments(text, path, cache?)  parseGrammarComments(grammar, text, { source = text, cache })
    parseMdxComments(text, cache?)  parseSqlComments(text)  parseSqlFileComments(text, _path, cache)
    parseStyleComments({ grammar, source }, cache?)  parseTomlComments(text, path)  parseYamlComments(text)
    stripCommentEnd(text)
parsers/code/components.ts
    parseComponentSources(path, text, cache?)  selectScriptGrammar(element)
parsers/code/environment.ts
    ENVIRONMENT_REFERENCE_LISTERS.bash(syntaxRoot, { readerVariables })
    ENVIRONMENT_REFERENCE_LISTERS.python(syntaxRoot, { environmentFunctions })  decodePythonKey(literal)
    expandEnvironmentExpression(node)  findBoundProperty(element)  findDeclarationBlock(node)
    findEnvironmentKeyNode(node)  findEnvironmentKind(node, name, scopeNames)  findReceiver(node)
    getCallKey(node, getters)  getMemberKey(node)  getPropertyKey(property)  hasLiteralDefault(node)
    hasPythonDefault(keyNode)  isPythonEnvironmentReference(node, names, accessIds)
    listBashReferences(syntaxRoot, readerVariables)  listBoundNames(node)  listDeclarationReferences(node)
    listEnvironmentImports(node)  listJavaScriptReferences(path, text, environmentFunctions, cache?)
    listPythonNames(syntaxRoot)  listPythonReferences(syntaxRoot, environmentFunctions)
    listSwiftReferences(syntaxRoot)  listTreeReferences(syntaxRoot, getters)
parsers/code/grammars.ts
    value PARSED_TREES  grammars
    buildParser(grammar)  detectGrammar(file)  getParser(grammar)  parseSource(grammar, text, cache?)
    parseSource.tree[Symbol.dispose]()  parseSource[Symbol.dispose]()  readGrammar(grammar)  readLanguage(grammar)
    visitParsedSources(sources, visit)
parsers/code/javascript.ts
    getStringLiteral(node)  listJavaScriptSources(path, text)
parsers/code/python.ts
    value PARSED_PYTHON_FILES
    findAbsoluteModule(dotted, search)  findDocstring(owner)  findModuleFile(folder, dotted, files)
    isDocstring(node, siblings)  listAbsoluteImports(node, module, search)  listFromImports(node, file, search)
    listFunctions(module)  listImportedNames(node)  listModuleImports(node, search)
    listPythonImports(syntaxRoot, file, search)  listRelativeImports(node, prefix, file, search)
    parsePythonModule(path, text, cache)  readPythonFiles(sources)
parsers/code/sql/bodies.ts
    findBodyLiteral(statement)  findDollarBody(text, statement)  findQuotedBody(source, statement)
    findStandardBody(file, statement)  getFunctionLanguage(statement)  listInputNames(statement)
parsers/code/sql/plpgsql.ts
    value PARSED_PLPGSQL
    addExpression(statement, expression, line)  buildArraySource(text)  buildStatement(kind, fields, names)
    getExpression(value)  getNodeEntry(value)  getStatementNode(value)  getVariable(datum)
    listCatches(value, names)  listChildNodes(value)  listDatumNames(value)  listNumberedReads(fields, names)
    listStatements(value, names)  listStatusTargets(fields, names)  listTargets(kind, fields, names)
    listVariables(datums, body)  parseBlock(text)  parsePlpgsql(text, cache)
    parseStatement({ kind, fields }, names)  replaceArrayTypes(text, pattern)
    visitFields(value, statement, names, line)  walkStatements(statements)
parsers/code/sql/queries.ts
    appendLintQuery(text, queries, previous, query)  findExpressionStart({ text, body, masked }, from, expression)
    findLintQuery(body, from, source)  findQuery(body, from, source)
    findStatementQuery({ text, body, masked }, from, source)  getQueryBranches(parsed)
    getQueryBranches.visit(statements, parents)  getWrittenSource(source)
    groupQuerySources({ variables, body, records, names }, purpose)  groupQuerySources.visit(statements, scope)
    listBlankedRanges(text, start, query)  listBodyStatements(text, statement, body, cache)
    listLintQueries(text, statement, body, cache)  listPlpgsqlLintQueries(bodyText, parsed)
    listPlpgsqlQueries(text, body, parsed)  maskFunctionBody(text, body)  matchQuery(text, start, search)
parsers/code/sql/references.ts
    addAlias(names, value, sources?)  addRelations(names, value, sources?)
    classifyColumn(node, parameters, visible)  getAssignments(fields)  getChildScope(key, child, scope)
    getColumnUse({ fields, location }, scope)  getParameterField({ arg, indirection }, scope)
    getQueryScope(node, scope)  getRelationAlias(relation)  getRelationUse(node, parent, scope)
    getSqlUse(node, scope, parent)  getWrite(parent)  isDefinition(kind, parent)  isUnchangedColumn(target, alias)
    listSqlReferences(body, parameters)  listSqlUses(statement)  markSyntax(kind, node, references)
    walkQueryScopes(body, inspect)  walkQueryScopes.visit(kind, value, scope, parent?)
    walkQueryScopes.visitChildren(node, scope)  walkQueryScopes.visitCtes(entries, scope, parent)
    walkQueryScopes.visitJoin(join, scope)  walkQueryScopes.visitList(kind, nodes, scope, parent?)
parsers/code/sql/statements.ts
    value PARSED_SQL_FILES
    buildReplacement(kind, text)  listNodeFields(nodes, kind)  listSqlStatements(source, statements)
    listTextOffsets(text, locations)  parsePostgres(text)  parseSqlFile(text, cache)  replacePsqlSyntax(text)
    walkSqlFields(table)  walkSqlNodes(value)
parsers/code/sql/tokens.ts
    TOKEN_MATCHERS.E(text, offset)  TOKEN_MATCHERS["'"](text, at)  TOKEN_MATCHERS['"'](text, at)
    TOKEN_MATCHERS['-'](text, at)  TOKEN_MATCHERS['/'](text, at)  TOKEN_MATCHERS['\\'](text, at)
    findBlockCommentEnd(text, offset)  findClosingBracket(masked, open)  findDoubledQuoteEnd(text, offset, quote)
    findEscapedStringEnd(text, offset)  findIdentifierEnd(text, offset)  findLineEnd(text, offset, stops)
    findTokenEnd(text, offset, token)  findVariableEnd(text, offset)  listPostgresTokens(text)
    listPostgresTokens.append(start, end)  listSqlTokens(text)  maskSqlTokens(text, filler?, tokens?)
    matchColonToken(text, offset, brackets)  matchDollarTag(text, offset)
parsers/code/sql/values.ts
    decodeSqlLiteral(command, start, text)  decodeSqlLiteral.origin(at)  findUnknownValue(expression, values)
    formatSql(call, source, values)  getArrayElement(node, values)  getArrayIndex(node, values)
    getBuiltInName(call)  getCommandParameter(expression)  getConstant(literal, source)  getConstant.origin()
    getEscapeLength(text, cursor)  getExpressionOrigin(expression, source)  getExpressionValue(node, source, values)
    getFormatValue(value, type, origin)  getFunctionValue(call, source, values)
    getIndexSum({ lexpr, rexpr, name }, values)  getLiteralStart(text, start)
    getSqlArgument(argument, source, values)  getSqlValue(node, source, values)  getVariableIndex(node, values)
    getVariableValue(node, values)  joinSql(pieces)  joinSql.origin(offset)  mapSqlSource(command, parsed)
    mapSqlSource.offset(location)  mapSqlSource.offset(location?)  quoteSql(value, quote)  quoteSql.origin(index)
    sliceSql(command, start, end?)  sliceSql.origin(at)  unwrapArgument(argument)
parsers/code/swift.ts
    value SWIFT_MEMBER_CALLS
    detectSwiftTags(path, text)  getSwiftStringLiteral(node)  isPrivateSwiftDeclaration(declaration)
    listSwiftCallArguments(call)  listSwiftMemberCalls(cache, text)
parsers/formats/cloudflare.ts
    addHeader(block, line)  parseHeadersFile(text)  splitContentLines(text)
parsers/formats/compose.ts
    parseComposeFile(path, text)
parsers/formats/dockerfile.ts
    readDockerInstructions(cache, path)
parsers/formats/dockerignore.ts
    listDockerignorePatterns(text)
parsers/formats/ini.ts
    parseEditorconfigSections(text)
parsers/formats/json.ts
    findInsertionIndex(properties, name)  openJsonFile(path, text)  openJsonFile.getText()
    openJsonFile.getValue(keyPath)  openJsonFile.set(keyPath, value)
    openJsonFile.set.edits.getInsertionIndex(properties)  parseJsonFile(path, text, schema?)
    parseJsonPositions(text)
parsers/formats/managed-blocks.ts
    addBlock(text, body, placement)  findBlockBody(path, text)  findBlockSpan(path, text)
    replaceBlock(path, text, block)
parsers/formats/markdown.ts
    getMarkdownRange(node)  listCodeFences(text)  listMarkdownTexts(text)  listProseLines(text, isCommandFence)
    listProseLines.addLines(value, position, { isFenced })
parsers/formats/nginx.ts
    findProtectedUnitEnd(text, offset)  findQuotedEnd(text, start)  findUnitEnd(text, offset, stops)
    findWordEnd(text, offset)  parseNginxDirectives(text)  scanComment(text, offset)  scanToken(text, offset)
    splitTokens(text)
parsers/formats/shared-files.ts
    parseSharedFile(path, text, extension)
parsers/formats/sitemap.ts
    listSitemapLocations(text)  parseSitemapUrl(value)
parsers/formats/toml/edit.ts
    buildPatchedToml(previous, values, format)  findCommentAnchor(syntax, comment)  findTomlTable(document, options)
    insertTomlComments(comments, kind, keyPath)  listAnchoredComments(syntax)  openTomlFile(path, text)
    openTomlFile.getText()  openTomlFile.getValue(keyPath)  openTomlFile.set(keyPath, value)
    pairChangedComments(previous, reparsed)  setTomlValue({ document, path, keyPath, value })
parsers/formats/toml/parse.ts
    parseTomlFile(path, text, schema?)
parsers/formats/toml/syntax.ts
    addTomlRanges(node, lineStarts)  buildTablePath(node, positions)  getTomlRange(node)
    listNestedNodes(node, keyPath)  parseTomlDocument(source)  parseTomlSyntax(source, parsed)
parsers/formats/tool-output.ts
    parseToolOutput(tool, text, schema?)
parsers/formats/translations.ts
    flattenMessages(value, prefix?)  parseTranslationFile(path, text)
parsers/formats/yaml.ts
    parseYamlDocuments(path, text)  parseYamlFile(path, text, schema?)  parseYamlPositions(text)
    parseYamlPositions.findPosition(offset?)
parsers/projects/dependencies.ts
    value DEPENDENCY_FILE_PARSERS
    convertPythonDependencies(maps)  detectPackageRuntimes(path, packageJson)  listInstalledDependencies(manifest)
    listPythonDependencies(path, parsed)  listPythonRequirements(path, parsed)  parsePipfile(path, text)
    parsePyproject(path, text)  parseRequirementName(requirement)  parseRequirements(path, text)
    parseSwiftPackage(path, text, cache)  readPackageJson(source, path, label?)
parsers/projects/lockfiles.ts
    SPECIFIER_PARSERS['bun.lock'](path, text)  SPECIFIER_PARSERS['package-lock.json'](path, text)
    SPECIFIER_PARSERS['pnpm-lock.yaml'](path, text)  findLockedPackageLine(text, name, version)
    findNearestLockfile(cache, folder, lockfiles)  listBunUrls(document)  listDownloadFields(value)
    listLockfileUrls(path, text)  listUrlChildren(value)  parseBunVersions(path, text, folder)
    parseLockfileDocument(path, text)  parseNpmVersions(path, text, folder)  parsePnpmProjectLock(path, text)
    parsePnpmVersions(path, text, folder)  parseSpecifier([name, value])  parseYarnLockfile(path, text)
    parseYarnVersions(path, text, specifiers)  readBunIdentity(record)  readLockedVersions(cache, folder, found)
    readLockedVersions.parsers['yarn.lock'](path, text)  readRootLockedVersion(cache, tracked, name)
parsers/projects/pyproject.ts
    readPyproject(source, path, schema?)
parsers/projects/swift-package.ts
    listPackageModules(cache, path, swiftFiles)  selectDefaultFolder(folders, packageFolder, swiftFiles)
parsers/projects/tool-lockfiles.ts
    isPinLocked(packageManager, document, [name, version])  listBunTarballs(packages)
    listLockedTarballs(packageManager, document)  listNpmTarballs(packages)  listPnpmTarballs(packages)
    listPythonPackageAddresses(lockfile)  parseBunPackage(value)  parseBunPackageName(key)
    parseDevelopmentDependencies(packageManager, workspace)  parseRootDependencies(packageManager, document)
    parseToolLockfile(path, text, packageManager)  parseUvLockfile(path, text)
    readSpecifiers(packageManager, dependencies)
parsers/projects/tsconfig.ts
    value PARSED_TSCONFIGS
    buildCompilerHost(root, scopePath, cache, options)  buildTsconfigError(path, error)  getPathsBase(options)
    listSourceFiles(root, scopePath, cache, config)  parseTsconfig(path, text, host)
    parseTsconfig.parsed.readFile(file)  readCompilerFile(root, path, cache)
    readLoadableTsconfig(root, path, cache)  readReferencedProjects(root, path, cache)
    readTsconfig(root, path, cache)  readTsconfig.readFile(file)  readTsconfigProject(root, scopePath, files, cache)
parsers/projects/xcode/document.ts
    value PARSED_PBXPROJ_FILES
    assertProjectToken(tokens, expected)  buildProjectParseError(path, error)  getElement(project, id)
    matchProjectToken(text, offset)  parsePbxproj(path, text, cache)  parseProjectArray(tokens)
    parseProjectDictionary(tokens)  parseProjectDocument(text)  parseProjectString(token)  parseProjectValue(tokens)
parsers/projects/xcode/sources.ts
    buildElementPath(project, id)  buildGroupFolder(project, id)  buildParentGroups(elements)
    buildTreeFolder(project, id, tree)  listTargetFolders(project, id, target)  listTargetSources(project, target)
    parseProjectSources(path, text, cache)
parsers/projects/xcode/targets.ts
    isStrictConfiguration(project, list)  listConfigurations(project, list)  parseBuildSettings(path, text, cache)
    parseBuildTargets(path, text, cache)
parsers/validation.ts
    formatZodIssue(issue)  parseFileFields(path, value, schema)  tryParseFile(parse)
reference.ts
    value CLI_REFERENCE
    buildCommandReference(command)  buildConfigurationsReference(shipped)  buildReferenceRuleIndex(files)
    listCloneInstalls()  listJsonFields(schema)  listToolSuppressions(configurations)  readCliReference()
    selectReferenceConfigurations(names)
repository/detection/configurations.ts
    value EVIDENCE_FINDERS
    buildScopeContents(files, dependencyFiles, scopePath)  detectConditions(conditions, files, dependencyFiles)
    detectConfigurations(repository, scopePath?)  findConfigurationEvidence(root, configuration, contents)
    findContentEvidence(root, detect, contents)  findDependencyEvidence(detect, contents)
    findExtensionEvidence(detect, contents)  findFilenameEvidence(detect, contents)
    findPathEvidence(detect, contents)  findProjectEvidence(detect, contents)  findRuntimeEvidence(detect, contents)
    findTagEvidence(detect, contents)
repository/detection/proposals.ts
    getConfigurationOrigin(name, sources)  hasSourceOutsideScopes(request, configuration, scopeFolders)
    listDetectedAdditions(session)  selectProposedConfigurations(request)
    selectRootConfigurations(request, detected, rootDetected)
    selectScopeConfigurations(request, evidence, rootNames)
repository/detection/scopes.ts
    detectScopeFolders(files, dependencyFiles)  findProjectFolder(path, pattern)
    listProjectFolders(paths, configurations)
repository/files/classify.ts
    buildGeneratedPathRule(scopePath, configuration)  buildTrackedFile(root, file, attributes)
    detectFileKind(file, attributes)  detectManagedDocument(root, file)  findAttributeKind(attributes)
    findGeneratedKind(path, prefix)  hasOnlyManagedBlock(path, text)  isLicenseFile(path)  listGeneratedPaths(files)
    markGeneratedFiles(files, scopes)
repository/files/conflicts.ts
    listConflictMarkerLines(text)  listConflictedPaths(root, paths)
repository/files/gitignore.ts
    anchorPattern(pattern, folder)  buildGitignoreMatcher(cache, trackedPaths)  convertToGlob(pattern, folder)
    convertToIgnorePattern(glob)  isIgnored(path, ignores)  listGitignorePatterns(cache, trackedPaths)
    listIgnoreLines(text)  readIgnoredPaths(root, paths, cancelSignal?)
repository/files/ownership.ts
    hasGeneratedFileHeader(fileSystem, path)  hasGeneratedHeader(text)
    isGspotOwned(path, fileSystem, generatedPatterns)
repository/files/selection.ts
    addPluginExtensions(table, configurations)  buildFileMatcher(table)
    buildSelectedFileMatcher(table, scope, excluded?)
    buildSelectionMatcher(table, { configurations, path: scopePath, settings })  fillSettingGlobs(glob, valuesByKey)
    listSelectedFiles(table, files, scope)  listSourcePaths(files, endings)
repository/files/tags.ts
    isDockerfileName(base)  listPathTags(path)  listShebangTags(firstLine)  listTaggedExtensions(...tags)
    parseShebang(firstLine)  tagFile(file)  tagTextFile(tags, firstLine)
repository/files/tracked.ts
    listProjectPaths({ index, files })  listSubmodulePaths(indexFiles)  listTrackedFiles(root, index, untracked)
    readListedFile(root, path, { executables, tracked })  readSymlinkFile(root, path, { isTracked })
    statLinkTarget(link, target)
repository/files/writes.ts
    assertWritablePlans(plans)  openManagedKeysFile(path, onDisk, keys)  planBlock(fileSystem, path, body)
    planBlockRemoval(path, onDisk)  planManagedKeys(fileSystem, path, keys)
    planRemovals(fileSystem, paths, previous?)  planReplacements(fileSystem, requests)
    writePlans(fileSystem, plans)
repository/git/attributes.ts
    buildAttributePattern(match, line, folder)  decodeQuotedPattern(pattern)  listSetPatterns(text, folder, names)
    mergeAttributes(tokens)  parseAttributePatterns(text, folder)  parsePathAttributes(text)
    readAuthoredLinguistPatterns(cache, paths)  readGspotGeneratedPatterns(fileSystem)
repository/git/environment.ts
    value inheritedRepositories  localVariableReads
    buildGitEnvironment(cwd, command, explicit)  readInheritedGitEnvironment(origin)
    readWorkTreeVariables(cwd, origin, isolated)
repository/git/output.ts
    decodeGitPath(record, unreadablePaths?)  decodeGitPaths(output, unreadablePaths?)  formatUnreadablePath(record)
    parseBlobSize(header, hash)  parseGitBlobs(chunks, requestedIds)  parseListingLine(match, schema)
    readBlobLine(stream)  readNextChunk(stream)  readStreamBytes(stream, size)  stripIndexStages(indexFiles)
repository/git/run.ts
    buildGitError(commandArguments, result, advice?)  readGitFlag(cwd, key)
    readGitLines(cwd, commandArguments, options)  readGitPaths(cwd, commandArguments, options, unreadablePaths?)
    readGitSetting(cwd, key)  readGitText(cwd, commandArguments, options)
    runGit(cwd, commandArguments, options, readStdout?)  runGitBytes(cwd, commandArguments, options)
    writeHooksPath(root, path, cancelSignal?)
repository/projects/dependencies.ts
    findNearestPackageJson(dependencyFiles, scopePath)  listNpmToolNames()  listToolOnlyPackages(dependencyFiles)
    listUnparsedDependencyFiles(files, dependencyFiles)  readDependencyFile(cache, file)
    readDependencyFiles(cache, files)
repository/projects/package-manager.ts
    buildPackageManagerField({ name, version, field, written })  detectPackageManager(root, trackedPaths, files)
    findWrittenPackageManager(packageJson)  parsePackageManagerField(written)
    readFirstPackageManager(root, trackedPaths, files)
repository/projects/pin.ts
    assertGspotPin(root, tracked?)  buildPinKeys(root, pinPath)  compareGspotPins(root, paths, installed, misePin)
    findMiseFilePin(files, names)  getMiseToolVersion(entry)  listMiseFiles(folder, paths, names?)
    readGspotPin(root, tracked?)  readRootMiseFiles(root, names)
repository/projects/runner.ts
    buildInstallCommand(template, name, version?)  buildStartRunner(name, root)
    selectStartRunner(root, trackedPaths)
repository/projects/workspaces.ts
    value WORKSPACE_MEMBERS  WORKSPACE_SOURCES
    expandWorkspaceGlobs(root, workspaceFolder, file, globs)  listPackageFiles(root, packageJsonPaths)
    listWorkspaceImportFolders(cache, folder, ordered)  listWorkspaceMembers(cache, workspaceFolder?)
    listWorkspacePackages(root, workspaceFolder)  listWorkspacePackages.sources.isRoot()
    listWorkspacePackages.sources.list()  listWorkspaceSources(cache, scopePath, files)
    readWorkspaceFile(file, read)
repository/read.ts
    listEmptyUntrackedFolders(root, cancelSignal?)  listRepositoryFiles(cache, untracked?)
    readAttributes(root, paths)  readRepository(cache, listing, scopes?, canUseSwift?)  readRepositoryRoot(start)
    readSwiftSource(cache, file)
repository/reference.ts
    buildSetupReference()
repository/revisions/changes.ts
    findRemoteDefaultBranch(remoteRefs, remote)  listRemoteRefs(root, cancelSignal?)
    readChangedPaths(root, compared, cancelSignal?)  readDefaultRef(root, ref, cancelSignal?, remoteRefs?)
    readInvalidBase(root, compared, cancelSignal?)  readMergeBase(root, compared, head, cancelSignal?)
    readTreeStatus(root, cancelSignal?)  readTreeStatus.listPaths(column)
repository/revisions/copy.ts
    checkOutRawFiles(copyRoot, cancelSignal)  checkOutRevision(root, copyRoot, revision, cancelSignal?)
    copyGitFolderHooks(root, copyRoot)  createCopyRepository(root, copyRoot, source, cancelSignal)
    listUnchangedDependencies(root, fileSystem, files, cancelSignal?)  prepareScanCopy(root, copyRoot, cancelSignal)
    writeCopyIndex(copyRoot, files, cancelSignal)
repository/revisions/files.ts
    listCommittedPaths(root, paths, head, cancelSignal?)  listCrlfIndexPaths(root, cancelSignal?)
    listRevisionFiles(root, source, cancelSignal?, unreadablePaths?)  listUnstagedSetupPaths(root, cancelSignal)
    readCommittedTexts(root, isSelected, commit, cancelSignal?)  readHead(root, cancelSignal?)
    writeIndexTree(root, cancelSignal?)
repository/revisions/push.ts
    addPushLine(search, pushed, line)  addRevision(pushed, revision)  assertCommitPresent(commits, hash)
    assertFastForward(search, line)  assertFastForward.fill(message)  buildRevision(search, line, hash)
    findPushSkipCause(root, revision, cancelSignal)  listDefaultBranches(remoteRefs, remote)  parsePushLine(line)
    readCommitMessages(root, commits, cancelSignal?)  readComparison(search, line, hash)
    readPeeledCommits(root, lines, cancelSignal?)  readPushBase(root, { ref, hash, cancelSignal, remoteRefs })
    readPushInput(cancelSignal)  readPushedRange(root, cancelSignal?)
    readPushedRevisions(root, input, remote?, cancelSignal?)  readSelectedCommits(root, commits, cancelSignal?)
    readShallowBoundaries(root, cancelSignal?)
repository/scopes.ts
    value scopeFolderSets
    compareScopeDepth(left, right)  isScopeCovered(paths, scopePath)  listNestedScopePaths(scopes, scopePath)
    selectScope(path, scopes)  selectScopePath(path, scopes)
repository/setup/command-words.ts
    listCommandWords(command)
repository/setup/conflicts.ts
    hasTablePath(value, segments)  hasToolSection(text, path, selector)
    listConfigurationConflicts(root, configuration, files)  listConflictingConfigs(root, files, configurations)
    listReplacementConflicts(root, paths, replacement)
repository/setup/lint-commands.ts
    buildRow(commandFile, command, search, words?)  findCalledTool(command, search, seen?)
    findLine(text, needle, from?)  listDocumentCommands(value, keys)  listLintCommands(input)
    listMiseRunCommands(commandFile)  listMiseTasks(commandFiles)  listOtherFormatScripts(input)
    listPackageRows({ commandFile, manifest }, search)  listUnparsedCiFiles(input)
    parseCommandDocuments({ path: file, text })  parseDocumentRows(commandFile, search)
    parseLineRows(commandFile, search)  parsePreCommitRows(commandFile, search)  readDependencyRows({ root, pins })
    readOverlappingToolRows({ root, files, tools })  readRootPackage(root)
repository/setup/mise-tasks.ts
    listFileTaskNames(path)
repository/setup/read.ts
    detectCiProvider(root, paths)  detectHookFolder(root, folder, hooksPath)  isCiFile(path)
    isLfsHookScript(folder, name)  listFolder(root, folder)  listGitFolderHooks(root, folder)
    listHookFolders(root, hooksPath, folder)  listHookTools(root)  readCommandFiles({ root, files })
    readHooks(repository)  readHooksPathSetup(hooksPath, folder)  readRepositorySetup(cache, repository)
schemas/commands/lookup.ts
    value checkExplanationSchema  checkIgnoreSchema  ciStateSchema  configurationExplanationSchema
    value configurationsListSchema  doctorReportSchema  doctorToolSchema  ignoreFieldsSchema
    value lintRuleExplanationSchema  listedCheckSchema  listedCheckShape  onCheckSchema  pathCheckShape
    value pathExplanationSchema  reasonRequirementSchema  settingExplanationSchema  settingsListSchema
    value skippedCheckSchema
schemas/commands/reports.ts
    value commandJsonSchemas  initReportSchema  installReportSchema  pushReportSchema  scanCategorySchema
    value scanReportSchema  settingsEditReportSchema  toolTimeSchema
schemas/configurations.ts
    value assetContentsSchema  authHookSchema  authSchema  cloneLocationSchema  denoLintOutputSchema  deptrySchema
    value docstringStyleSchema  edgeFunctionSchema  fileSchema  jscpdOutputSchema  linesSchema  lintSchema
    value localizableStringSchema  miseTasksSchema  packageDescriptionSchema  purgecssOutputSchema  pydoclintSchema
    value pydocstyleSchema  ruffSchema  secretSchema  startSchema  storageSchema  stringsFileSchema  summarySchema
    value supabaseProjectFileSchema  svelteFindingSchema  swiftCoverageSchema  taskSchema  taskValueSchema
    value toolDeptrySchema  toolSchema  trivyImageOutputSchema  vulnerabilitySchema  xccovSchema
schemas/engine.ts
    value checkStateSchema  errorSchema  errorTypeSchema  findingSchema  fixReportSchema  fixResultSchema
    value fixedFilesFields  knipOutputSchema  knipSymbolSchema  messageSchema  osvAdvisorySchema  osvAffectedSchema
    value osvEventSchema  osvGroupSchema  osvPackageSchema  osvRangeSchema  osvScannerReportSchema
    value osvScannerResultSchema  osvSourceSchema  ownersSchema  positionSchema  reportedCheckSchema
    value reportedTypoSchema  runReportSchema  semgrepOutputSchema  skipCauseSchema  spanSchema  valeAlertSchema
    value valeOutputSchema
schemas/generation.ts
    value carryoverRowSchema  format  generatedFilesSchema  initFileRowSchema  initPlanSchema  leftOutSettingSchema
    value overridesSchema  prettierFields  prettierOptionsSchema  prettierSettingsSchema  printedRulesSchema
    value pyrightProjectSchema  pyrightScopeSchema  ruffOptionsSchema  ruffProjectSchema  ruffRuleFields
    buildCarriedSchema(shape)
schemas/manifests/checks.ts
    value checkFieldsSchema  checkFilesSchema  checkSchema  checkStageSchema  commandCheckFields  commandSchema
    value findingExitCodesSchema  generatorOutputSchema  outputFieldsSchema  outputSchema
schemas/manifests/fields.ts
    value conditionSchema  fileKindSchema  filesSchema  identifierCategorySchema  levelSchema  namingExceptionSchema
    value nonemptyStringSchema  operatingSystemSchema  regexSchema  sourcePathSchema  stringsSchema
    value writtenNamingExceptionSchema
schemas/manifests/manifest.ts
    value allLevelRulesSchema  categoryCasesSchema  clientEnvironmentSchema  commitlintTableSchema  configFileSchema
    value consumerNamesSchema  detectionSchema  forwardingFilesSchema  languageSchema  manifestSchema
    value namingTableSchema  pathContainerSchema  pointerSchema  rulesOffSchema  selectorSchema  semgrepRulesSchema
    value wordListSchema
schemas/manifests/tools.ts
    value installerDefinitionSchema  installerFields  installerOptionsSchema  installerSchema  manifestToolSchema
    value minimumVersionSchema  miseInstallerSchema  overrideSchema  replacementKeySchema  replacementSchema
    value toolConditionSchema  toolSchema
schemas/parsers.ts
    value buildSchema  buildSettingsSchema  bunLockfileSchema  bunPackageSchema  composeSchema  configTableSchema
    value dependencyGroupSchema  dependencyGroupsSchema  dependencySectionsSchema  devEngineSchema  devEnginesSchema
    value groupIncludeSchema  importerSectionsSchema  miseLockfileSchema  miseVersionSchema  npmLockfileSchema
    value npmPackageSchema  npmToolLockSchemas  npmToolPackageSchema  packageJsonSchema  pbxRecordSchema
    value pbxprojSchema  pipfileSchema  plpgsqlFunctionSchema  plpgsqlResultSchema  pnpmLockfileSchema
    value pnpmToolPackageSchema  poetryGroupSchema  poetryToolSchema  projectTableSchema  pyprojectSchema
    value pythonDependenciesSchema  serviceSchema  stringListSchema  stringRecordSchema  stringValuesSchema
    value stringsSchema  toolSettingsSchema  tsconfigSchema  uvArchiveSchema  uvLockfileSchema  uvMetadataSchema
    value uvRequirementSchema  uvSourceSchema  workspacePackagesSchema  yarnPackageSchema
    buildDependencySections(section)
schemas/repository.ts
    value exactVersionSchema  gitFileSchema  gitIndexFileSchema  lintCommandSchema  lintCommandSourceSchema
    value miseToolsSchema  packageManagerPinSchema  packageManagerSchema  preCommitConfigSchema
    value preCommitHooksSchema  preCommitReposSchema  pushSkipSchema  workspaceGlobsSchema
schemas/settings/configurations.ts
    value configurationTableSchemas  configurationTables  tableSettingSchemas  tableValuesSchema  toolTableSchemas
    setConfigurationTableDescriptions(tables)
schemas/settings/fields.ts
    type FormatFields
    value configurationNameSchema  destinationPathSchema  filePathSchema  formatFieldsSchema  formatOverrideFields
    value formatOverrideSchema  formatSchema  globSchema  namingCategorySchema  nonemptyPathsSchema
    value nonemptyStringsSchema  nonnegativeIntegerSchema  percentageSchema  relativePathSchema
    value removedConfigurationSchema  removedConfigurationsSchema  settingOriginSchema
    buildReasonedFields(schemas, definitions)
schemas/settings/file.ts
    value commandCheckSchema  ignoreSchema  prose  rootBody  rootJson  rootSettingSchemas  rootStructure  scopeBody
    value scopeSchema  scopeTables  settingsSchema
    setTableDescriptions(shape)
schemas/settings/general.ts
    value generalTableSchemas  hooksSchema
schemas/settings/limits.ts
    value languageLimitFieldsSchema  languageLimits  limitFields  limitsSchema
    addLimitLanguages(fields)
schemas/settings/rules.ts
    value commitlintRulesSchema  commitlintSchema  commitlintValuesSchema  commitsSchema  eslintOptionsSchema
    value eslintPluginsSchema  eslintRulesSchema  firstEslintOptionSchema  pluginSourceSchema
    value stylelintOptionsSchema  stylelintPluginsSchema  stylelintRulesSchema  stylelintTupleSchema
    value stylelintValueSchema
    buildRuleTableSchema(schema, checkId)  formatRuleHelp(issue, checkId)
schemas/settings/tables.ts
    value allowedPackageSchema  ciSchema  importRuleSchema  importRulesSchema  languageSchema  languageSchemas
    value licensesSchema  lists  namingSchema  pythonSchema  ruleFilesSchema  sqlTestRunSchema  sqlTestRunsSchema
    validateImportRules(rules)
schemas/settings/tools.ts
    value eslintTableSchema  javascriptFields  javascriptSchema  markdownlintOptionsSchema  markdownlintRulesSchema
    value markdownlintSchema  ruffSchema  toolConfigurationSchemas  toolTables  toolsSchema  validationTargetSchema
schemas/tools.ts
    value installResultSchema  installedRuleSchema  installedRulesSchema  miseToolSourcesSchema  npmReleaseSchema
    value pypiReleaseSchema  ruffRuleListSchema  ruffRuleSchema  ruleDocumentationSchema  ruleExplanationSchema
    value toolInspectionSchema  uvIndexSchema  uvProjectSettingsSchema  uvSettingsSchema  valeRuleSchema
settings/available.ts
    value ROOT_SETTINGS  SETTINGS_BY_CONFIGURATION
    addConfigurationSettings(availableSettings, configuration, level)
    addDefault(availableSettings, configuration, setting)
    addLanguageDefaults(availableSettings, configuration, settings)
    addSchemaSettings(settingsByConfiguration, schema, name)  buildAvailableSettings(configurations, level)
    buildSettingsByConfiguration()  buildSettingsByConfiguration.addSettings(schema, name)
    listConfigurationsOffering(setting)
settings/ignores.ts
    formatArgumentSelector(root, cwd, selector)  formatIgnoreCommand(verb, record, location?)
    listSelectorArguments(record, location)  mergeIgnore(table, ignore)  removeIgnores(table, options)
    removeRecordPaths(records, paths)  removeUnselectedIgnores(table, scopes)  selectStoredPaths(matching, paths)
settings/lookup.ts
    value RECORD_FIELDS
    findChildSchema(schema, segment)  findNamingParent(key)  findSchemaAt(keyPath, root?)  getSettingType(schema)
    getSettingValueType(schema, { isPath })  isRootOnlySetting(name)  unwrapFieldSchema(schema)
    unwrapSchemaPipes(schema)  unwrapSetting(schema)
settings/parse.ts
    buildSettings(parsed, written)  parseAcceptedSettings(text)  parseInlineValue(text)
    parseScalarWord(word, setting)  parseSettingValue(values, setting)  parseSettings(text, root, selecting?)
    parseWords(values, setting)  removeRefusedPath(written, path)  removeRefusedPaths(written, issues)
    safeParseSettings(text, root, selecting?)
settings/reference.ts
    buildAcceptedAlternatives(schema)  buildAcceptedValues(schema)  buildJsonSchema()
    buildJsonSchema.converted.override({ zodSchema, jsonSchema })  buildSettingNode(key, schema, variants)
    buildSettingsReference(configurations)  childSchemas(schema)  copySchemaExamples(zodSchema, jsonSchema)
    listSettingVariants(configurations)  normalizeSchemaNode(zodSchema, jsonSchema)
settings/rules.ts
    formatRuleSettingRefusal(rule, settings)  listRuleSettings(checkId, rule)
settings/scopes.ts
    assertCheckSelected(session, checkId)  findParentScope(scopes, path)  findUnselectedOwner(scopes, checkId)
    formatMissingScope(settings, checkId, owner)  formatUnselectedCheck({ scopes, settings }, checkId)
    getRootScope(scopes)  isConfigurationSelected(scopes, name)  listRemovedConfigurations(settings)
    listSelectedConfigurations(scopes)  listUnselectedIgnores(scopes, ignores)  listWrittenScopes(settings)
    selectConfigurationsForScope(selected, scopePath)
settings/tables.ts
    value NAMING_VARIANT_KEYS
    buildPathIgnores(scopeSettings, check)
    buildScopeSettings(availableSettings, settings, configurations, scopePath)  fillTableValues(tables, rows)
    getLimit(scopeSettings, key, language?)  getTable(scopeSettings, name)
    listApplicableIgnores(scopeSettings, check)  listIgnoredRules(scope, checkId)
    listLimitVariantKeys(availableSettings)  selectFormat(format, files, scopePath)
settings/toml/edit.ts
    addScopeTable(table, scopePath)  buildEditedSettings(root, edit)  deleteEmptyTables(tables, path)
    findWrittenTable(scopeTable, key)  overlayFieldTable(target, key, value)  overlayTable(target, source)
    removeFromList(table, key, values)  removeKey(table, key)  removeTableKeys(scopeTable, key, names)
    removeUnknownKeys(table, written, availableSettings)  removeUnreadSettings(table, scopePath, sessionScopePaths)
    removeWrittenValues(parent, name, values)  setKey(table, key, value)
    setSetting(scopeTable, change, setting, options)  setSettingValue(scopeTable, change, setting, key)
settings/toml/file.ts
    readSettingsFile(root)  readSettingsText(root)
settings/toml/text.ts
    value SETTINGS_SYNTAX
    addAfterLine(text, written, block)  addRootKey(text, written, place)  addSection(text, written, place)
    addTopLevelSetting(text, setting, order)  buildSettingsText(template, written)
    findLineStart(text, blocks, block)  findSettingLine(syntax, keyPath)  formatTaploRow(text, value, layout)
    formatTaploValue(node, text)  formatTaploValues(text, previous, layout)  getTaploLayout(written)
    readSettingsSyntax(cache, written)  sortTable(table)
settings/validation/files.ts
    listFilePaths(settingsTable)  listFilePaths.visit(value, location, role)  listWrittenPlugins(table, keyPath)
    readPathStats(fileSystem, path)  validatePluginVersions(settings)  validateRuleExcludes(exclude)
    validateRuleFilePaths(root, settings)  validateScopePaths(root, settings)
settings/validation/keys.ts
    formatFieldSuggestions(prefix, near, keys)  formatUnknownField(key, availableKeys)
    formatUnknownLimitSetting(key, settings)  formatUnknownSetting(key, { available: availableKeys, offered })
    formatUnknownTable(key, availableKeys)  formatWeakeningError(key, written, { setting, shipped })
    listUnsettledConflicts(availableSettings, settings, scopeAvailable)
    validateKeys(availableSettings, settings, scopeAvailable, alwaysAccepted)
    validateWrittenKey(key, table, { availableSettings, settings, scopePath, offered })
    validateWrittenReason(key, written, weakening)
settings/validation/messages.ts
    formatEmptyPath(issue, keyPath, syntax)  formatFileValueError(schema, issue, value)  formatNumberAdvice(schema)
    formatSettingValueError(value, setting, validation)  formatSettingsErrors(errors, syntax, file)
    formatSettingsIssue(issue, syntax)  formatUnknownKey(keyPath, key)  formatValueAdvice(schema, setting, error)
    listSchemaKeys(keyPath)
settings/validation/reasons.ts
    isReasonAccepted(reason)  validateFieldReasons({ field, key, child, keyPath })
    validateReason(where, reason, suggestion?)  validateReasonTable(table, keyPath)
    validateReasonValue(reason, settingPath, suggestion?, keyPath?)  validateSettingReasons(schema, value, keyPath)
    validateSwiftTargets(settings, availableSettings)
settings/validation/settings.ts
    listRuleTables({ table, keyPath })  validateCheckIds(settings)  validateRemovedConfigurations(settings)
    validateSettingRules(settings)  validateSettings(settings, root, selecting?)  validateUniqueIgnores(settings)
settings/values/inherit.ts
    findCategorySetting(availableSettings, language, category, name)
    findLanguageSetting(availableSettings, table, language, name)  findSetting(availableSettings, key)
    findSettingDefault(availableSettings, settings, match, scopePath)
    findVariantSetting(availableSettings, table, language, rest)  formatSettingSource({ kind, name }, writtenAs?)
    getBaseline(shipped)  getSettingFolder(availableSettings, settings, setting, scopePath)
    getSettingKeys(availableSettings, match, key)  getSettingValue(availableSettings, settings, key, scopePath)
    isAddingWeakening(value, shipped)  isAppendableList(setting)  isLimitWeakening(direction, value, shipped)
    isWeakening(setting, value, shipped)  listInheritedSettings(availableSettings, settings, scopePath)
    mergeTable(inherited, table, { setting, key, possibleKeys, folder })  mergeValue(setting, inherited, found)
settings/values/paths.ts
    buildArgumentPaths(root, cwd, paths, options?)  buildScopePattern(pattern, scopePath)
    buildSelectorPath(root, cwd, path)  escapeLiteralPath(root, path, files)
    joinScopeSelector(path, scopePath, role)  joinSettingPaths(key, value, scopePath)
    mapNestedPaths(schema, value, visit, location)  mapSettingPaths(schema, value, visit, location)
    mapTablePaths(schema, value, visit, location)  visitWrittenPaths({ table, scopePath }, visit)
settings/values/written.ts
    findWrittenSetting(settings, key)  isKeyGroup(availableSettings, key, value)  isSettingEmpty(value)
    listApplicableTables(settings, scopePath)  listWrittenKeys(settings, availableSettings)
system/cache.ts
    openRunCache(folder)  remember(cache, key, id, compute)
system/environment.ts
    value environment
    buildSpawnEnvironment(overrides?)  readCacheFolder()  readSystemCacheFolder()
system/errors.ts
    type CheckStop  GspotError
    CheckStop.constructor(status, note, options?)  GspotError.constructor(code, message, options?)
system/files/bounded.ts
    buildBoundedPath(root, path, statParent?)  buildWriteError(path, error)  createFolder(folder)
    createTemporaryFile(target, contents)  isSameContents(found, expected)  normalizeFileMode(file)
    prepareParentFolder(folder)  preparePath(root, path)  prepareReadOnlyTarget(target)  readBoundedFile(root, path)
    readBoundedKeepingLinks(root, path)  readRegularFile(absolutePath, stat, path)
    replaceBoundedFile(root, path, contents)
system/files/folders.ts
    hasSymlinkPrefix(folder, pattern)  listMatchingPaths(folder, patterns, ignored)  measureFolder(path)
system/files/open.ts
    createBoundedFolder(root, path)  deleteBoundedFile(root, path)  deleteEmptyFolders(fileSystem, path)
    listBoundedFolder(root, path)  openFileSystem(root)  openFileSystem.fileSystem.deleteFolder(path)
    openFileSystem.fileSystem.deleteTree(path)  openFileSystem.fileSystem.list(path)
    openFileSystem.fileSystem.read(path)  openFileSystem.fileSystem.readCanonicalPath(path)
    openFileSystem.fileSystem.readKeepingLinks(path)  openFileSystem.fileSystem.readStats(path)
    walkFiles(fileSystem, start, canEnter)
system/files/reads.ts
    value UTF8_FILES
    decodeCachedText(source, bytes, label)  decodeUtf8File(path, bytes, message?)  readBytes(source, path, options?)
    readContainedPath(root, path)  readContents(sourceRoot, paths)  readFilePrefix(path, limit)
    readOptionalBytes(source, path, label)  readRequiredContainedPath(root, path)  readTrackedText(source, path)
system/files/temporary.ts
    createTemporaryFolder()  createTemporaryFolder[Symbol.dispose]()
    deleteStaleTemporaryPaths(fileSystem, folder, pattern)
system/package/assets.ts
    value packageFolder
    listAssets(prefix)
system/package/runtime.ts
    value MINIMUM_NODE_VERSION
    getMinimumNodeVersion()  validateRuntimeVersion(versions)
system/package/typescript.ts
    value requireModule
system/paths.ts
    buildArgumentPath(root, cwd, subject, argument?)  buildModuleSpecifier(path, targetPath)
    convertToPosixPath(path)  findEnclosingFolder(path, folders)  findLocalPath(folder, path)  getBaseName(path)
    getExtension(path)  getParentFolder(path)  includeParentFolders(paths)  isInFolder(path, folder, excluded?)
    isOutsideRoot(path)  listEnclosingFolders(folder)  readCanonicalPath(path)  readUnlessMissing(read)
    splitSystemPath(path)  stripTrailingSlashes(path)
system/patterns.ts
    value matcherCache
    buildFilenameMatcher(names)  buildIgnoreMatcher(paths)  buildPathMatcher(patterns, { dot = true }?)
    buildPathMatcher.isMatch(path)  escapeGlobLiteral(text)  includeFolderContents(patterns)
system/processes/programs.ts
    value executableLayout  programPaths
    findProgramCommand(command, env)  findRepositoryRoot()  listExecutableNames(name)
    listProgramPaths(name, searchPath?)
system/processes/run.ts
    buildExecaOptions(options, executable)  buildSpawnResult(result, started, stop)
    findMissingExecutable(command, launchCommand, options, started)
    findUnstartedProcess(command, launchCommand, options, started)
    finishProcess(child, supervision, started, completion)  formatOutputTail(result, emptyOutputText, options?)
    isExecutableFilePresent(executable, cwd)  readOutputFiles(child, supervision, paths)
    readProcessOutput(child, options, readStdout)  readProcessOutput[Symbol.asyncIterator]()
    selectProcessEnd(stop, completion)  spawnProcess(command, options)  streamProcess(command, options, readStdout)
system/processes/signals.ts
    runCancelableCommand(runCommand, canceledMessage)  runCancelableCommand.cancellations.onSignal()
system/processes/stop.ts
    askGroupToStop(child, pid)  findSignalRefusal(pid)  isGoneGroupCode(error, { hasExited })
    isGroupGone(error, child)  isGroupStillRunning(child)  isProcessRunning(pid)  killProcessTree(pid)
    killTrackedTree(child, termination)  stopProcessTree(child, pid, termination)  trackProcessTree(child, options)
    trackProcessTree.release(processFailure)  trackProcessTree.startExitCleanup()  trackProcessTree.stopOnAbort()
    trackProcessTree.stopTree()
system/tables.ts
    findValueAt(value, keys)  getRequired(map, key, label)  isTable(value)  joinTables(tables)
    normalizeTables(value)
system/terminal.ts
    value options
    formatUnexpectedError(subject)  muteOutput()  muteOutput[Symbol.dispose]()  print(text)  printError(failure)
    printResult(result)  printUnexpectedError(error)  printWarning(text)  rewriteProgress(text)
    setOutputFromArguments(commandArguments)  writePrintableLine(stream, text)  writeProgress(text)
system/text/messages.ts
    formatCodeList(names)  formatCommandLine(words)  measureEditDistance(from, to)  quoteArgument(argument)
    selectSimilarNames(name, names)
system/text/order.ts
    compareText(left, right)
system/text/positions.ts
    applyEdits(text, edits)  blankText(text, ranges?)  getLineIndent(text, offset?)  getPosition(text, offset)
    listLineStarts(text, start?, end?)  replaceRanges(base, overlay, ranges)
tools/installers/credentials.ts
    assertCredentialFreeLockfile(lockfile, credentials, message)  listUrlPasswords(url)
    redactInstallOutput(result, credentials)  redactInstallOutput.redact(stream)
tools/installers/grammars.ts
    downloadGrammar(grammar, session, rerun)  installGrammars(install)  isGrammarInstalled(grammar)
    listRepositoryGrammars(install)
tools/installers/hooks.ts
    formatForeignHooks(hooks, session)  formatHookLines(hooks, names)  formatLefthookEntry(name)
    formatPreCommitLines(names)  hasHookCommand(root, hook, name)  installHooks(session, steps)
    listBrokenHooks(root, names)  listHookNames(checks)  planHooks(session)  readHookRunnerStatus(session)
    readHookStatus(session, repository)
tools/installers/install.ts
    buildToolInstall(session, input)  installMissingTools(install)  installTools(session, input)
    isEveryToolInstalled(install)  listBrokenTools(install, tools, miseBinPaths)
    repairTools(install, tools, miseBinPaths)
tools/installers/mise.ts
    buildChecksummedLockfile(lockfile, pins, rerun)  fillPlatformChecksum(platform, system, pin)
    fillVersionChecksums(version, pin)  getMiseProject(install)  installMiseTools(install)
    isLockedRelease(pin, locked)  isMiseLockfileFresh(pins, lockfile)  isReleaseAddress(address)
    reinstallMiseTools(install, pins)  runMiseInstall(install, command)  runMiseInstall.selectAdvice(result)
    runMiseLock(install, folder)  selectInstallAdvice(result, rerun)  selectMiseTools(install)
    writeMiseLockfile(install, project)
tools/installers/network/downloads.ts
    downloadArchive(session, download)  prepareProxy()  readBoundedBody(response, { url, name, limit })
    readBoundedResponse(session, request)  readNetworkAdvice()
tools/installers/network/releases.ts
    listNpmReleases(pins, environment)  listPythonReleases(pins)  parseReleasePage(release, text)
    readReleaseAgeHold(install, output, releases)  readReleasePage(install, release)
    readReleaseState(install, release)
tools/installers/npm/lockfiles.ts
    findPackageRegistry(name, environment)  hasStandardNpmOrigins(packageManager, document, environment)
    isStandardTarball(tarball, environment)  selectLockfileName(packageManager)
    stripBunRegistryUrls(lockfile, environment)
tools/installers/npm/package-manager.ts
    assertPackageManagerVersion(install)  buildPackageManagerCommand({ name, version }, commandArguments)
    formatVersionFailure(result, name, pin)  readToolPackageManager(session, steps)
    readVersionThroughMise(install, packageManager)
tools/installers/npm/project.ts
    assertSettingsFree(install)  createNpmLockfile(install, toolProjectFile)  installNpmTools(install)
    installUnlockedNpmTools(install)  isNpmLockfileFresh(install)  planNpmLockfile(install, toolProjectFile)
    runPackageManager(install, request)
tools/installers/npm/registry.ts
    assertRegistryUrls(merged)  buildSettingVariable(root, [key, value])  listRegistryCredentials(environment)
    mergeRegistrySettings(config)  readNpmPath()  readRegistryEnvironment(root)  readRegistrySettings(root)
    writeNpmrc(settingsFolder, environment)
tools/installers/npm/release-age.ts
    buildReleaseAgeCommand(command, packageManager, days)  writeBunReleaseAge(folder, days)
tools/installers/projects.ts
    findStaleMiseLockfile(fileSystem, configurations)  findStaleNpmLockfile(fileSystem, packageManager, session)
    findStalePythonLockfile(fileSystem, configurations)  findUvPath(install, miseBinPaths)
    installNpmProject(install, lockfiles)  installNpmToolProject(install)
    installPythonToolProjects(install, miseBinPaths)  isEveryEnvironmentReady(install, miseBinPaths)
    isEveryLockfileFresh(install)  isPythonLockfileFresh(install)  listStaleLockfiles(session, generated)
    repairToolProjects(install, miseBinPaths, tools)
tools/installers/python/indexes.ts
    readPythonIndexSettings(root)
tools/installers/python/lockfiles.ts
    hasAllowedPythonOrigins(lockfile, indexes, minimumReleaseAge)  hasLockedPythonPins(project, lockfile)
    isEveryAddressAllowed(lockfile, indexes)  parseExactRequirements(lockedPackage)
tools/installers/python/project.ts
    installPythonProjects(install, executable)  installPythonProjects.selectAdvice(result)
    installPythonTools(install, executable, flags?)  listInterpreterArguments(install, cwd)
    listLockedPythonProjects(session)  planPythonLockfile(install, toolProjectFile, executable)
    runUv(install, { runFolder, commandArguments, executable, config = join(runFolder, UV_SETTINGS_FILE) })
tools/installers/steps.ts
    runInstallStep(install, command, options)  runRequiredInstallStep(install, command, options)
tools/installers/vale.ts
    downloadValePackages(install, folder)  hasValePackages(root)  installValePackages(install, miseBinPaths)
tools/pins.ts
    findMisePin(tool)  findPackagePin(tool)  getUvPin()  listMisePins(configurations)  listNpmProjectPins(session)
    listPackagePins(configurations)
tools/programs/inspect.ts
    value TOOL_LOOKUPS
    buildInspectedTool(search, tool)  buildInstallHelp(tool, inspection, toolCache, folders?)
    buildOutdatedInstallHelp(tool, inspection, folders)  buildPackageInspection(inspected, path, found)
    buildProjectInstallHelp(folders, name)  buildSystemInstallHelp(tool, inspection, folders)
    buildToolAvailability(tool, inspection, toolCache)  findToolFolders(search)
    formatMissingProgram(tool, inspection, toolCache)  formatUnavailableNote(tool, inspection, toolCache)
    isProjectDependency(folders, name)  readExecutableInspection(inspected)
    readExecutablePathInspection(inspected, path)  readPackageCommandInspection(inspected, command)
    readPackageInspection(inspected)  readProjectExecutableInspection(inspected)
    readToolInspection(session, tool, cwd)  readUncachedToolInspection(search, tool)
    selectSearchInspection(inspected, found, failure)
tools/programs/locate.ts
    isExecutablePresent(fileSystem, root, path)  listExecutablePaths(root, name, options)
    listRepositoryExecutablePaths(root, name, options)  listSearchFolders(root, options)
    listSystemExecutablePaths(root, name, options)
tools/programs/mise.ts
    value MISE_BIN_PATHS  MISE_PRESENCE
    buildMiseTrust(root, project, rerun)  findPythonSource(spawn)  findRepositoryPython(root, cwd, options)
    formatMiseFailure(subcommand, result)  isMiseOnPath(toolCache)  readMiseBinPaths(root, toolNames, options)
    readToolBinPaths(session)
tools/programs/packages.ts
    findInstalledDependency(root, packageJsonPath, name)  readToolCommandPrefix(root, tool, path)
    readToolProjectPackage(root, path)
tools/programs/versions.ts
    detectVersionState(found, want, minimum)  findRunFailure(result, tool, text)
    findVersionAbove(root, start, name, read)  findVersionFailure(result, tool, text, version)
    isBelowMinimum(found, minimum)  parseVersion(text, tool)  parseVersionOutput(tool, result, metadataVersion)
    readDistributionVersion(root, tool)  readMetadataVersion(inspected, path)  readPackageVersion(root, path, name)
    readToolVersion(inspected, path)  runVersionCommand(inspected, path)
tools/project-files.ts
    buildMiseProject(configurations)  buildToolProjects(session)
tools/python-environment.ts
    buildCopyPythonEnvironment(roots, scopePath)  findActiveEnvironment()
    listCopyPythonArguments(tool, environment)
tools/replaced-tools.ts
    listReplacedTools(configurations)
tools/rules/explanations.ts
    value RULE_READERS
    canReadRuleExplanations(tool, rule)
    readLintRuleExplanation(root, tool, identifier, { timeoutSeconds = rootSettingSchemas.tool_timeout_seconds.parse(undefined), readMiseBinPaths, help })
    readManifestRuleExplanation(tool, identifier)  readRuffRule(root, identifier, { timeoutSeconds, help })
    readRuffRuleCodes(root, timeoutSeconds)  readSwiftlintRule(root, identifier, options)
    readValeRule(root, identifier)  runRuffRule(root, selection, timeoutSeconds)
tools/rules/packages.ts
    assertInstalledPath(root, specifier, path)  findImportEntry(root, name)
    findInstalledToolPath(root, specifier, subpath?)  getRuleMetadata(rule, page)
    importInstalledTool(root, specifier)  readEslintPluginRule(root, identifier)
    readInstalledMarkdownlintRules(root)  readInstalledRule(root, tool, identifier)
    readMarkdownlintRule(root, identifier)  readPackageRule(root, tool, identifier)
    readStylelintRule(installed, identifier)
tools/rules/pages.ts
    findRulePage(tool, rule)  findRulePrefix(rule)  isUnlistedRule(tool, rule)
tools/run.ts
    runTool(command, options)
tools/typescript-pin.ts
    pinProjectTypeScript(configurations, session)  readLockedTypeScript(session)  readProjectTypeScript(session)
types/commands.ts
    type AnyCommandDefinition  ArgumentDefinition  CheckCommandJson  CheckExplanation  CheckFlags  CheckHook
    type CheckIgnore  CheckOptions  CiState  CleanHead  CommandDefinition  ConfigurationChange
    type ConfigurationExplanation  ConfigurationsListJson  ConfigurationsOptions  DoctorReport  DoctorStates
    type DoctorTool  EditContext  ExplainOptions  ExplainedSetting  Explanation  IgnoreFlags  IgnoreOptions
    type IgnoreTarget  InitFlags  InitJson  InstallCommandJson  LintRuleExplanation  OptionDefinition
    type PathExplanation  PushInput  PushReport  RawInput  ReasonFlags  RemoveOptions  ReportOptions  RevisionCheck
    type RevisionCheckResult  RevisionSource  ScanCategory  ScanInput  ScanReport  ScanSection  ScopeFlags
    type SetOptions  SettingExplanation  SettingReasonContext  SettingScope  SettingsEditContext
    type SettingsEditOptions  SettingsEditReport  SettingsListJson  UnsetOptions
types/configurations/framework.ts
    type AssetGlobImport  AssetSource  PurgecssConstructor  PurgecssRequest  SiteBuild  SitemapUrls
types/configurations/general.ts
    type AllowedPackage  CommitMessage  FindingPlace  FormatOverride  FormatSettings  LockedPackage  PathIndex
    type ProseRoute  ProseRouteBatch  ScopeFormat  SuppressionSyntax  TaskNames  Weakening  WrittenFormat
types/configurations/infrastructure.ts
    type ComposeDocuments  ComposeFiles  ComposeMatch  DockerIgnoredSource  ImageFinding  Mount  NginxMounts
    type WorkflowShapeMatch
types/configurations/javascript.ts
    type BlockWriter  CodeLanguage  ComponentElement  ComponentParser  ConfigurationBlocks  ConfigurationScopeBlocks
    type EslintBlock  EslintBlockBuilder  EslintBlockFields  EslintBoundaryFile  EslintBoundaryPolicy  EslintCall
    type EslintCallArgument  EslintFileGroups  EslintFileMatcher  EslintFileWriter  EslintFiles  EslintGlobals
    type EslintLanguageRules  EslintPlugins  EslintPresetSource  EslintReference  EslintRuleBlock  EslintRuleContext
    type EslintRuleModule  EslintRuleOptionBlock  EslintRuleOptions  EslintRuleReport  EslintRuntime  EslintScope
    type EslintSettings  EslintUnicornPlugin  JavaScriptBlock  ListCounts  ListedPlugins  PathExpressions
    type PlannedEslintBlock  PlannedEslintFile  PluginRuleBlock  ScopeBoundaries  ScopeEslintSettings  ScopeOverride
    type SelectorBlock  SelectorPaths  SvelteAttribute  VueAttribute
types/configurations/language.ts
    type BashCommandForm  BodyCopy  CopiedBodies  CoverageOutput  CoverageRun  DeptryProject  FenceParser
    type FenceSyntaxError  FormatFenceParser  GrammarFenceParser  LayoutFinding  LimitClause
    type MarkdownlintFormatterInput  MarkupAttribute  PostgresRange  PydoclintOptions  PythonDocstringStyle
    type RowsFromClause  ScriptFile  SqlRegion  SqlReplacement  SqlfluffFindingPlace  SqlfluffInput  SqlfluffSource
    type StylelintComponent  SwiftBuildOutput  SwiftBuildPaths  SwiftBuildPlan  SwiftBuildSetup  TsconfigProject
    type YamlAnchorToken  YamlFinding
types/configurations/library.ts
    type MessageFiles  ParsedMessage
types/configurations/naming.ts
    type BannedWord  CategoryLimits  CheckedIdentifier  CompiledException  FileIdentifiers  FileNames  FileNaming
    type Identifier  IdentifierRead  NamedCategory  NamedFile  NamingCase  NamingException  NamingSettings
    type ParsedNamingLanguageFields  PathContainer  SqlName
types/configurations/platform.ts
    type DatabaseHook  FunctionEntrypoint  SupabaseProjectFile
types/configurations/postgres/dependencies.ts
    type CreatedTarget  DeclarationSite  DependencyAnalysis  DependencyEdge  DependencyGraph  DependencyState
    type DependencyStep  DependencyTrace  DependencyTransaction  ForeignAction  GuardResult  IncludeSite
    type QueryContext  RoutineBody  RoutineCall  RoutineQuery  RowTrigger  ScoredRoutine  ScriptReader  ScriptRun
    type SqlArgument  SqlCaller  SqlDeclaration  SqlKind  SqlLookup  SqlMatch  SqlObservation  SqlParameter
    type SqlTarget  SqlTestRun  TableWrite  TransactionSettings  TransactionSteps  WriteGuard
types/configurations/postgres/layout.ts
    type CheckConstraint  CheckFunction  CommentLine  FunctionClause  FunctionHeader  InsertedRows  LayoutFormat
    type MigrationBanner  MigrationLayout  MigrationSection  MigrationSectionName  OuterComment  Paragraph
    type PostgresLayoutFinding  RewriteCompare  SearchedText  Sections  SecurityOrder  SourceLine  SplitGrant
    type SqlList  StatementClauses  TableCalls  TableEntry  WrittenLists
types/configurations/postgres/schema.ts
    type CheckedName  DatabaseFunction  DatabasePolicy  DatabaseRole  ForeignKey  FunctionBody  FunctionDefinition
    type FunctionGrant  FunctionMove  Location  Migration  MigrationCheck  MigrationIssue  MigrationRead
    type MigrationSession  MigrationSnapshot  MigrationStatement  MigrationTransaction  MutableSchema
    type PublicCallDefaults  RenamedDeclaration  Schema  SchemaAlterations  SchemaState  SearchPathKind
    type ShapeContext  StatementApplier  TableIndex  UnwrappedExpression  WrittenConstraint
types/configurations/shared.ts
    type ConfigBuilder  ConfigOwner  ConfigText  DetectedTableBuilder  GeneratorOutput  GeneratorRun  IgnoreSection
    type IgnoreSyntax  LayoutEdit  PlannedConfig  RuleOptionsRun  SourcedConfig  SqlStatementVisitors
    type TypeScriptReferenceCopy
types/configurations/structure.ts
    type FolderChild  ImportOwners  ImportRuleLookup  ParsedSource  SwiftDeclarations  TopLevelFunction
types/engine.ts
    type BuiltInCheck  BuiltInCheckResult  BuiltInFix  CheckCode  CheckDescription  CheckFinding  CheckGeneration
    type CheckProgress  CheckResult  CheckRun  CheckRunOptions  CheckSession  CheckState  CheckStatus
    type CheckToolOptions  CommandArgument  CommandBatch  CommandCheckOptions  CommandFix  CommandLaunch
    type CommandLine  CommandLineOutput  CommandRun  CommandSetup  ConfigGeneration  CopyPaths  CopyPlan
    type DeclarationDependencies  Finding  FinishedRun  FixFiles  FixJob  FixReport  FixResult  FixRun
    type FixerPlannedCheck  OsvPackage  OutputCheck  OutputParser  ParsedFindings  ParsingCheck  PendingFix
    type PlanAfterFixes  PlanInventory  PlanOptions  PlannedCheck  PrerequisiteFailure  PrettierPlugin  ReportedTypo
    type RevisionCopy  RevisionDependencies  Run  RunOptions  RunReport  RunResult  RunSelection  ScopePlanContext
    type SessionOptions  SettingReader  ShippedPlannedCheck  Skip  SkipCause  StageFilter  StaleFile  Substitutions
    type ToolOutput  ToolProcessResult
types/generation.ts
    type ActionPin  AgentsBlockContent  BuiltConfig  Carryover  CarryoverInput  CarryoverRow  CarryoverSection
    type CiReference  ComparedRules  ConfigBuildState  ConflictSearch  ConflictingConfigs  DetectionSummary
    type FormatSearch  FormatSources  FrozenLockfile  GeneratedFilesReport  GeneratedWritePlans  GitlabJob
    type InitFileRow  InitOptions  InitPlan  InitScan  JobCommand  LeftOutSetting  MarkdownlintConfig  OwnedConfig
    type OwnedSourceFile  Pipeline  PlannedInit  PlannedPointerField  PrettierOptions  PrettierScripts
    type PrettierStyle  PrintedRules  RuffOptions  RuffRuleInput  RuffRules  RuleComparison  RuleFile
    type RuleFileSection  RuleRead  RuleState  RuleTable  SettingsDraft  Template  ToolCarryoverInput  UsedNames
    type WrittenTable  WrittenTables
types/global.d.ts
    type GlobalMeta
types/main.ts
    type CheckReference  CliReference  CommandHelp  CommandReference  ConfigurationReference  InvalidValue
    type JsonField
types/manifests.ts
    type Check  CheckOutput  ConfigFile  ConfigTargets  Configuration  ConfigurationCheck  Group  InstallerPin
    type LimitCheck  ManifestSource  MiseInstaller  ParsedManifest  RequirementWalk  RuleFileReference
    type ShippedRuleFile  Tool  ToolInstallers  VersionedInstaller  WrittenConfiguration
types/npmcli.d.ts
    type Config
types/parsers/code.ts
    type BashForm  CommandCall  CommentParser  ComponentBlock  EnvironmentImports  EnvironmentKind  EnvironmentNames
    type EnvironmentReference  GrammarName  GrammarSourceFiles  LocatedImport  ParseCache  ParsedLanguage
    type ParserGrammars  PythonFiles  PythonFunction  PythonModule  PythonSearch  ReaderNames  Removal
    type ScriptFunction  ScriptSyntax  ScriptTemporaryPaths  SourceComment  SourceFiles  SourceTree  SwiftMemberCall
    type SwiftModule  TemporaryPath  TrapCleanup  TrapScript
types/parsers/formats.ts
    type CodeFence  ComposeDeclaration  DirectiveScan  DockerInstruction  DockerignorePattern  EditableFile
    type EditorconfigSection  HeaderBlock  KeyPath  MarkdownNode  NumberedLine  Parsed  ParsedHeadersFile
    type PositionedYaml  ProseLine  SitemapLocation  SourceRange  TomlAnchoredComment  TomlBlock  TomlComment
    type TomlCommentMove  TomlCommentNode  TomlComments  TomlDocument  TomlKeyValue  TomlKind  TomlLocation
    type TomlPathNode  TomlSyntax  TomlTableOptions  TomlTablePositions  TomlTextChunk  TomlValue
    type TranslationMessage
types/parsers/projects.ts
    type Dependencies  DependencyFile  DependencyFileParser  DependencySections  FoundLockfile  LockedTarball
    type LockfileName  PackageJson  ParsedPbxproj  ParsedTsconfig  PbxElement  ProjectBuildSettings
    type ProjectBuildTarget  ProjectSources  ProjectTokens  Pyproject  PythonDependency  TargetFolder
    type TypeScriptProject  UvLockfile  XcodeProject
types/parsers/sql.ts
    type BlankedSql  CodeBlock  LintQuery  MaskedBody  MatchedToken  PlpgsqlCatch  PlpgsqlFunction  PlpgsqlQuery
    type PlpgsqlSource  PlpgsqlStatement  PlpgsqlVariable  PostgresToken  QueryNode  QuerySource  QueryVisitor
    type RelationScope  RelationSources  SqlCommand  SqlEvent  SqlFile  SqlNodeFields  SqlOrigin  SqlReference
    type SqlScalar  SqlSource  SqlStatement  SqlText  SqlToken  SqlUse  SqlValue  SqlValues  SqlWrite  StandardBody
    type StatementNode
types/repository.ts
    type AttributePattern  ChangedPaths  CiProvider  CommandSearch  Comparison  ConfigurationChoices
    type ConfigurationEvidence  ConfigurationOrigin  ConfigurationRequest  ConfigurationSelection  ConflictingConfig
    type DetectionEvidence  FileClassification  FileKind  FileTags  GeneratedPathRule  GitEnvironment  GitFile
    type GitIndexFile  GitLookup  GitStream  GitignoreMatcher  JsonValue  LintCommand  LintCommandFile
    type LintCommandPackage  LintCommandSearch  ListedFile  ManagedKeys  MergeBase  MiseFile  MisePin
    type PackageManager  PackageManagerCommand  PackageManagerField  PackageManagerPin  ProposedConfigurations
    type PushBaseSearch  PushLine  PushRevision  PushSearch  PushedRevisions  ReplacementRequest  Repository
    type RepositoryHooks  RepositoryListing  RepositorySetup  Revision  ScopeContents  ScopeFolder  SelectionScope
    type SetupReference  StartRunner  ToolPackageManagerName  TrackedFile  TreeStatus  UntrackedFiles  WritePlan
    type WrittenPackageManager
types/settings.ts
    type AcceptedSettingValues  AvailableSettings  CommandCheck  Defined  DetectedScopes  EditedSettings
    type IgnoreRecord  IgnoreRemoval  IgnoreSelector  ImportExtensionStyle  ImportRule  InheritedSetting
    type InheritedValue  LanguageLimitField  LanguageLimitSchemas  Level  NamingCategory  ParsedSettingValue
    type ParsedSettings  ParsedTools  PathVisitor  ReasonRequirement  ReasonedFieldDefinition
    type ReasonedFieldDefinitions  ReasonedFields  ReasonedValue  RemovedConfiguration  Scope  ScopeConfigurations
    type ScopeSettings  SelectedConfigurations  Setting  SettingDefault  SettingLanguage  SettingLocation
    type SettingMatch  SettingOrigin  SettingReference  SettingVariant  Settings  SettingsError  SettingsFailure
    type SettingsFile  SettingsTable  StructureSettings  TableSettings  TableValues  TaploLayout  TomlTable
    type ToolTableSchemas  UnselectedIgnore  WrittenKeyLookup  WrittenScopeTable  WrittenSetting  WrittenSettings
types/spdx.d.ts
types/system.ts
    type CancelableSpawnOptions  CanceledCommandJson  CommandFailureJson  CommandJson  CommandResult  ErrorCode
    type FileContents  FileSystem  MissingKind  OutputState  PathBytes  ProcessEnd  ProcessTermination
    type ProcessTreeControl  ProcessTreeState  RunCache  RunningProcess  SpawnCompletion  SpawnOptions  SpawnResult
    type StdoutReader  TemporaryFolder  TextEdit  TextPosition  TextRange
types/tools.ts
    type ArchiveDownload  BrokenTool  DownloadSession  ExecutableSearch  GeneratedFile  Generation  HookName
    type HookPlan  HookStatus  InspectedTool  InstallResult  InstalledDependency  Lockfile  ManagedBlock
    type MiseInstall  MiseToolPin  MiseTrust  NpmToolInstall  PackageManagerRequest  PackageManagerRun  PackagePin
    type PackagePins  ParsedToolVersion  ProcessFailure  ProgramPaths  PythonIndexSettings  PythonToolProject
    type RuleExplanation  RuleExplanationOptions  RuleExplanations  RuleToolSearch  ScopeCheck  Session  SessionBase
    type StaleLockfile  ToolAvailability  ToolFolderKind  ToolFolders  ToolInspection  ToolInstall
    type ToolLookupSession  ToolPackageManager  ToolProjectLockfileName  ToolProjectsInstall  ToolRelease
    type ToolRunOptions  ToolSearch  UvCommand
```

## Package scripts

`packages/cli/scripts`

```text
notices.ts
    type Manifest
    value LICENSE_FILE  PACKAGE_FOLDER  folders  inputs  metafilePath  notices  outputPath  sections
    formatAttribution({ author, repository })  formatNotice(folder)  readLicenseName(manifest)  readPackage(folder)
publication.ts
    type Action  Package  PackageStatus  PublicationMode  Run
    value CLI_TAG  LOOKUP_BATCH  PACKAGES  commitSchema  publishTimeSchema  releaseSchema  releasesSchema
    value stagedPackagesSchema  timesSchema  versionSchema  versionsSchema
    assertTagReuse(run, status, target, head)  checkPackage(run, { name, version, folder, tag }, head, action)
    checkPinAges(run, now)  checkTree(run)  checkWorkflows(run, commit)  createRelease(run, head, packages, notes)
    findRemoteTag(run, ref, tag)  findTag(run, tag)  parseReply(text, schema, source)
    publishPackages(run, head, packages, mode)  readNotes(changelog, version)  readPublishTime(run, name, version)
    runRelease(action, run)
release.ts
    value BREAKING_PARAGRAPH  CHANGES  COMMAND_TIMEOUT  COMMIT_FIELDS  COMPARE_URL  MAX_COMMAND_BYTES  SUBJECT
    value VERSION_PATTERN  action  ref  runFile
    formatCommits(log)  listBreakingChanges(commits)  parseCommits(log)  printChangelog(version)  readRange(version)
    runCommand(program, ...commandArguments)
```

## ESLint plugin

`packages/eslint-plugin/src`

```text
config/accessibility.ts
    value HEADER_SEPARATOR  HTML_ELEMENTS  LAYOUT_ROLES  MAXIMUM_COLUMN_SPAN  MAXIMUM_ROW_SPAN  TABLE_CELLS
    value TABLE_SECTIONS
config/assertions/evidence.ts
    value ASSERTION_CALLBACKS  ASSERTION_CALLEE  ASSERTION_DEPTHS  CHAI_TERMINALS  CHECKED_TEST_FRAMEWORKS
    value CHECKED_TEST_MODIFIERS  CHECKED_TEST_NAMES  CYPRESS_QUERIES  DONE_CALLBACKS  EVIDENCE_FRAMEWORKS
    value EXPECT_SETUP  GLOBAL_EXPECTS  GLOBAL_EXPECT_FRAMEWORKS  HTTP_EXPECTATIONS  HTTP_TESTING_MODULE
    value LITERAL_KINDS  NODE_TEST_NAME  PLAYWRIGHT_EXPECT  RUNNER_ASSERTION  SAFE_OPERANDS  SCRIPT_ASSERTIONS
    value SELECTOR_TEXT  STATEMENT_LINKS  STRING_CALLS  THEN_CALLBACK  TYPE_ASSERTION
config/assertions/matchers.ts
    value ASSERT_MESSAGE_INDEX  BARE_RECEIVERS  DEEP_MATCHERS  FRESH_PREDICATES  FRESH_VALUES  IDENTITY_STYLES
    value INVERTED_OPERATORS  JASMINE_SIZE_VERSION  JASMINE_VERSION_PACKAGES  LOCATOR_REFINEMENTS  LOCATOR_STATES
    value LOCATOR_VALUES  MATCHER_FAMILIES  MATCHER_TEMPLATES  NULLISH_KINDS  NUMERIC_MATCHERS  NUMERIC_NAME
    value OPEN_CATEGORIES  OPERAND_KINDS  STRICT_EQUALITY_OPERATORS  TEMPLATE_FIELD  TEXT_RECEIVER  THROW_EXPECTS
    value TYPE_CATEGORIES  VALUE_KINDS
config/assertions/styles.ts
    value ASSERTION_METHODS  ASSERTION_ROOTS  ASSERTION_WORDS  ASSERT_FUNCTION  CHAI_ASSERTION  CHAI_ASSERT_CHECKS
    value CHAI_COMPARISONS  CHAI_FRAMEWORKS  CHAI_PREDICATES  CYPRESS_ASSERTIONS  EXPECT_COMPARISONS
    value EXPECT_PREDICATES  EXPECT_ROOTS  EXPECT_STATIC_METHODS  EXPECT_STYLES  NODE_ASSERTION  NODE_ASSERT_CHECKS
    value ORDERED_ASSERTIONS  ORDERED_EXPECT_METHODS  UNCERTAIN_CHAI_PAIRS
config/aws.ts
    value ACCESS_CONTROL_PREFIX  ADDRESS_PEERS  ADD_METHOD  ADD_RESOURCE  ADMIN_PORTS  ALLOW_FROM
    value ALLOW_FROM_ANY_IPV4  ALL_PORTS  ALL_PROTOCOLS  ANY_PEERS  ANY_PRINCIPAL  ANY_PRINCIPALS  ARN_PRINCIPAL
    value BLOCK_ACLS_ONLY  BLOCK_PUBLIC_ACCESS  BLOCK_PUBLIC_ACCESS_KEYS  CDK_PROPS_POSITION  COMPUTE_INSTANCE
    value CONNECTION_OWNERS  DEFAULT_PORT_ANYWHERE  DEFAULT_PORT_FROM  EBS_VOLUME_CHECKS  EFS_CHECKS
    value ESCALATION_ACTIONS  ESCALATION_RESOURCE  GRANT_PUBLIC_ACCESS  INGRESS_RULE  JSON_PRINCIPAL_KEY  KMS_KEYS
    value METHOD_CHECKS  NO_AUTHORIZATION  OPEN_ADDRESSES  POLICY_CONSTRUCT_KEYS  POLICY_DOCUMENT_FROM_JSON
    value POLICY_FROM_JSON  POLICY_JSON_KEYS  POLICY_STATEMENT  POLICY_STATEMENTS_KEY  PORT_CONSTRUCT  PORT_RANGE
    value PRIVATE_SUBNETS  PUBLIC_ACCESS_CONTROLS  PUBLIC_NETWORK_CHECKS  PUBLIC_SUBNET  RDS_INSTANCE
    value RDS_KEYED_STORAGES  RDS_STORAGES  RESOURCE_CHAIN  RESOURCE_METHODS  REST_API  ROOT_RESOURCE  S3_BUCKET
    value S3_DEPLOYMENT  S3_TRANSPORT_CHECKS  S3_VERSIONING_CHECKS  SAGEMAKER_NOTEBOOK_CHECKS  SEARCH_DOMAINS
    value SEARCH_ENGINES  SECURITY_GROUP  SECURITY_GROUP_INGRESS  SINGLE_PORT  SNS_TOPIC_CHECKS  SQS_QUEUE_CHECKS
    value SUBNET_SELECTION_METHOD  TCP_PROTOCOLS  TCP_PROTOCOL_NAMES
config/collections.ts
    value ARRAY_CALLBACK_METHODS  ARRAY_FROM_METHOD  ARRAY_NAME  ARRAY_PROTOTYPE_NAMES  ARRAY_TYPE_NAMES
    value COLLECTION_TYPE_NAMES  ELEMENT_WRITE_OPERATORS  INDEX_OF_METHOD  KEY_WRITE_ARGUMENTS
    value READING_COLLECTION_METHODS  REDUCE_METHOD  VOID_TYPE  WRITING_COLLECTION_METHODS
config/comments.ts
    value BLANK  COMMENT_CODE  COMMENT_CODE_PATTERNS  COMMENT_DIRECTIVES  COMMENT_DOCUMENTATION
    value COMMENT_JSX_ATTRIBUTE  COMMENT_PARSER_OPTIONS  COMMENT_PARSE_ERRORS  DOCUMENTED_NODES
    value ESLINT_BLOCK_DIRECTIVE  ESLINT_LINE_DIRECTIVE  LEADING_COMMENT_LINE_BREAKS  LEADING_STAR  LINE_BREAK_GAP
    value STANDALONE_DOC_TAG  TOOL_DIRECTIVE_PREFIXES  TYPESCRIPT_DIRECTIVE
config/control-flow.ts
    value COMPLEX_TRY_STATEMENTS  DEFAULT_SWITCH_CASES  ERROR_CONSTRUCTOR_SUFFIX  INCREMENT_OPERATORS  LABEL_OWNERS
    value NEVER_TYPE  SMALL_SWITCH_CASES  SPLICE_METHOD  STEP_OPERATORS  SWITCH_CASES_OPTIONS_SCHEMA
config/cryptography.ts
    value CIPHER_FUNCTION  DIGEST_METHOD  HASH_FUNCTIONS  INSECURE_MODES  INSECURE_RANDOM_GENERATOR  JWT_FUNCTIONS
    value JWT_OPTIONS_ARGUMENT  KEY_PAIR_SELECTOR  MINIMUM_KEY_LENGTHS  MNEMONIC_FUNCTIONS  MODELESS_CIPHERS
    value NO_ALGORITHM  PLACEHOLDER_SECRET  PLACEHOLDER_SECRET_LENGTH  SECRET_ARGUMENTS  SECRET_PROPERTIES
    value SUBTLE_DIGEST  TRUNCATION_METHODS  WALLET_MODULES  WEAK_CIPHER_PREFIXES  WEAK_CURVES
config/functions.ts
    value ANY_TYPE  BARE_RETURN_BRANCH  BOOLEAN_UNION_MEMBERS  BOXED_STRING_NAME  BOXED_TYPE_NAMES  BRANCH_KEYS
    value CALL_NODES  CATCH_METHOD  CHAINED_USES  COMPARATOR_ARITY  CONSTRUCTOR_BODY_DEPTH  CRYPTO_ROUND_NAME
    value CRYPTO_STATE_SIZE  DECISION_NODES  DECISION_OPERATORS  DECLARATION_FILE  DEFAULT_FUNCTION_NESTING
    value DEFAULT_IDENTICAL_LINES  DIRECTIONAL_KEY  EARLY_EXIT_METHODS  EFFECT_CHILD_KEYS  EFFECT_ONLY_BRANCH
    value EFFECT_RETURN_BRANCH  EMPTY_RETURN_TYPES  EVENT_LISTENER_KEY  EXECUTABLE_DECLARATIONS
    value FUNCTION_NESTING_OPTIONS_SCHEMA  FUNCTION_TYPE_TEXT  HANDLING_PARENTS  IDENTICAL_FUNCTIONS_OPTIONS_SCHEMA
    value MINIMUM_DECISION_CALLS  MINIMUM_RETURNS  NAMED_ARGUMENT_MINIMUM  NAMED_FUNCTION_SELECTOR
    value NON_EXECUTABLE_STATEMENTS  ONE_STATEMENT  PROMISE_NAME  PURE_METHODS  PURE_RECEIVER_SYMBOLS
    value REPLACE_METHOD  RETURN_DOC_TAGS  ROUTE_EXPORTS  ROUTE_MODULE  SANITATION_MEMBERS  SETTLE_ACTIONS
    value SETTLE_METHOD  SIDE_EFFECT_NODES  TEST_STRUCTURE_CALLS  TRANSPARENT_EXPRESSIONS
    value TRIVIAL_FUNCTION_OPTIONS_SCHEMA  TRIVIAL_FUNCTION_STATEMENTS  TRUE_TYPE  TYPED_VALUE_PARENTS
    value TYPE_DECLARATIONS  UNKNOWN_TYPE_NAMES  UNUSED_CALL_PARENTS  VALUE_CONTAINERS
config/logic.ts
    value BIGINT_ZERO  BINARY_FACTOR  BITWISE_JOINS  BITWISE_OPERATORS  COMPARISON_OPERATORS  CONDITION_PARENTS
    value DECIMAL_FACTOR  DECIMAL_LITERAL  EQUALITY_OPERATORS  FLOAT_ARITHMETIC_OPERATORS  FRACTION_MARKER
    value LOOSE_EQUALITY_OPERATORS  RANGE_OPERATORS  REPEATED_OPERATORS  UNIT_SHIFT_VALUES
config/networks.ts
    value ACCEPTED_RESULTS  ADDRESS_LITERAL_SELECTOR  ALLOWED_IP_ADDRESSES  ALLOWED_IP_PREFIXES  APPLICATION_HTTP
    value AUTHORITY_END  CERTIFICATES_CHECK  CLEAR_TEXT_CALL_CHECKS  CLEAR_TEXT_CONSTRUCT_CHECKS
    value CLEAR_TEXT_LISTENERS  CLEAR_TEXT_MESSAGES  EXEMPT_HOSTS  FTP_MODULE  HEXADECIMAL_OCTET  HEXADECIMAL_RADIX
    value IPV4_OCTETS  MAIL_SECURE_OPTIONS  MAIL_TRANSPORT  MAPPED_IPV4_PREFIX  NAMESPACE_HOSTS  NAMESPACE_PATHS
    value NETMASK_SUFFIX  OCTAL_OCTET  PROTOCOL_SEPARATOR  REQUIRED_TLS_FLAGS  SECURE_MAIL_PORT  SECURE_PROTOCOLS
    value SECURE_PROTOCOL_ALTERNATIVES  SENSITIVE_PORT_CHECK  TELNET_IMPORT  TELNET_REQUIRE  TLS_CHECKS
    value TLS_CONSTANTS_MODULES  TLS_OPTION_ARGUMENTS  TLS_VERSION_OPTIONS  WEAK_SSL_OPTION_ARGUMENTS
    value WEAK_TLS_VERSIONS
config/plugin.ts
    value BOOLEAN_TEXTS  DECIMAL_RADIX  DEPENDENCY_FIELDS  DRIVE_LETTER  FUNCTION_NODES  IMPORT_EQUALS_SELECTOR
    value IMPORT_SELECTOR  INEQUALITY_OPERATORS  MODULE_DECLARATION_NODES  MODULE_SEPARATOR  NODE_PREFIX
    value NUMERIC_SIGNS  NUMERIC_VALUE_TYPES  OCTAL_RADIX  PACKAGE_MANIFEST  PLUGIN_PREFIX  REPOSITORY_MARKER
    value REQUIRE_SELECTOR  TERMINATING_STATEMENTS  TRAILING_SLASH  TYPE_ASSERTION_NODES  UNBOUNDED_VERSIONS
    value UNDEFINED_NAME  UNTYPED_TYPES  UNWRAPPABLE_NODES  VERSION_ALTERNATIVES  VERSION_NUMBER  VERSION_OPERATORS
    value VERSION_PATTERN  VERSION_SIZE  VERSION_SPACES  VERSION_WILDCARD  VOLATILE_CALLS
config/react.ts
    value CACHING_HOOK  CLASS_OUTPUT_METHOD  COMPONENT_DECLARATION  COMPONENT_NAME  JSX_NODE_PREFIX  LEAKING_TYPES
    value NATIVE_LEAKING_TYPES  REACT_CLASS  REACT_REF_HOOK  REACT_STATE_HOOK  READONLY_MAPPED  READONLY_MEMBER
    value READONLY_UTILITY  REF_GUARD  SPACES  STATEFUL_FUNCTION_NAME  TIMER_FUNCTION  TIMER_WORDS
config/regex.ts
    value ANCHOR_KINDS  ANCHOR_PAIR  CHOICE_BASE  DEFAULT_REGEX_COMPLEXITY  DISTINCT_SUBJECTS  EMPTY_STRING_TEXTS
    value ENDING_PAIR  EXEC_METHOD  GROUPS_PROPERTY  INDICES_PROPERTY  LOOKAROUND_KINDS  LOOP_STATEMENTS
    value MATCH_METHODS  REGEXP_CONSTRUCTOR  REGEX_COMPLEXITY_OPTIONS_SCHEMA  STATEFUL_REGEX_METHODS
    value STRING_PATTERN_METHODS
config/security.ts
    value CHMOD_METHODS  ESCAPING_CALLS  ESCAPING_CONSTRUCTIONS  EVAL_FUNCTIONS  EXPLICIT_COMMAND
    value FILE_MODE_CONSTANTS  FILE_MODE_MODULE  MUSTACHE_ESCAPE  MUSTACHE_GLOBAL  OTHERS_MASK  PATH_COMMAND_METHODS
    value PUBLIC_TEMPORARY_FOLDERS  SCRIPT_URL  SQL_BUILDING_METHODS  SQL_FUNCTIONS  TEMPLATE_FUNCTIONS
    value TEMPORARY_ENVIRONMENT_VARIABLES  UMASK_FUNCTION  WINDOWS_TEMPORARY_FOLDERS  XML_PARSERS
config/servers.ts
    value ALLOW_ORIGIN_HEADER  AUTHENTICATE_FUNCTION  BODY_LIMIT_OPTIONS  BODY_PARSER_MODULE  BODY_SCHEMA_PARSERS
    value COMMAND_FUNCTION  COMMAND_INTERPRETERS  COOKIE_SECURITY_FLAGS  COOKIE_SESSION_MODULE
    value COOKIE_SET_OPTIONS_POSITION  CROSS_ORIGIN_MODULE  CSRF_CHANGING_METHODS  CSRF_MODULE  CSRF_SAFE_METHODS
    value DEBUG_MIDDLEWARE  DISABLED_SECURITY_HEADERS  EXPRESS_MODULE  EXPRESS_ROUTE_METHODS  FILE_FUNCTION
    value FILE_METHODS  FORMIDABLE_MODULE  INJECTED_APPLICATION  JSON_BODY_READ  MIDDLEWARE_METHOD
    value MIDDLEWARE_SELECTOR  MINIMUM_HSTS_AGE  MULTER_MODULE  NUMBER_CONVERTERS  OUTBOUND_FUNCTIONS
    value POWERED_BY_ARGUMENT_COUNT  POWERED_BY_FACTORIES  POWERED_BY_HEADER  POWERED_BY_MIDDLEWARE
    value REGENERATE_METHOD  REQUEST_FIELDS  REQUEST_NAMES  REQUEST_READERS  RESPONSE_CALL_ARGUMENT_COUNT
    value RESPONSE_NAMES  RESPONSE_TARGETS  ROUTE_CALLBACK_POSITION  SCHEMA_PARSERS  SERVER_FUNCTION
    value SESSION_MIDDLEWARES  SIZE_DEFAULTS  SIZE_LIMITS  SIZE_TEXT  SIZE_UNITS  SQL_METHODS  STATIC_MIDDLEWARE
    value UNSAFE_REFERRER_POLICIES  UPLOAD_MESSAGES
config/structure.ts
    value BARREL_DECLARATIONS  DECLARING_DEFAULT_EXPORTS  DEFAULT_BOUNDARY_FOLDERS  IMPORT_BOUNDARY_OPTIONS_SCHEMA
    value INDEX_BASENAMES  INDEX_EXPORTS  LOCAL_PREFIXES  MODULE_MOCK_METHODS  PACKAGE_NAME  PUBLISHED_PATH_FIELDS
    value REEXPORT_MODES  RELATIVE_SPECIFIER  RESOURCE_QUERY  RESTRICTED_SYNTAX_OPTIONS_SCHEMA
    value TRIVIAL_FILE_OPTIONS_SCHEMA  WORKSPACE_PROTOCOL
config/testing.ts
    value ALL_QUERY_METHOD  ASYNC_SUITE_FRAMEWORKS  ASYNC_SUITE_MODIFIERS  CALL_STEP  CONCRETE_TEST_MODIFIERS
    value CYPRESS_ACTIONS  DEBUG_METHODS  EARLY_RETURN_FRAMEWORKS  EARLY_RETURN_GUARD  EARLY_RETURN_MODIFIERS
    value EARLY_RETURN_OFF_FRAMEWORKS  EXCLUSIVE_TEST_NAMES  EXPLANATION_LETTER  JASMINE_PACKAGES
    value MARKED_TEST_MODIFIERS  MAXIMUM_TIMER_DELAY  MOCHA_CONSTRUCTS  MOCHA_SKIPPED_CALLS  PLAYWRIGHT_ACTIONS
    value PLAYWRIGHT_LOCATOR  PLAYWRIGHT_SUITE_MODES  PLAYWRIGHT_TEST_MODIFIERS  PRESENCE_MATCHERS  QUERY_ASSERTION
    value QUERY_METHOD  REMOVAL_CALLBACK  RUNNING_TEST_MODIFIERS  SIMILAR_TEST_FRAMEWORKS  SIMILAR_TEST_LIMITS
    value SIMILAR_TEST_NAMES  SKIPPED_TEST_CALLS  SKIP_FRAMEWORKS  TABLE_CALL  TABLE_FRAMEWORKS  TABLE_TEST_NAMES
    value TESTING_LIBRARY_DEBUGGERS  TESTING_LIBRARY_MODULES  TEST_AFTER_HOOK_NAMES  TEST_CALL_FRAMEWORKS
    value TEST_DECLARATIONS  TEST_FILE_EXTENSIONS  TEST_FILE_MARKERS  TEST_FILE_PATTERN  TEST_FOLDERS
    value TEST_FRAMEWORKS  TEST_KINDS  TITLED_TEST_DECLARATIONS  VITEST_MOCK_RECEIVERS
config/types.ts
    value ABSORBING_TYPES  ALIAS_MEMBER_LIMIT  ALIAS_USE_LIMIT  BOOLEAN_NAME  EMPTY_TYPE_NAMES
    value INTERFACE_DECLARATION  LIBRARY_PATH  LITERAL_UNION_MEMBERS  LITERAL_UNION_SIZE  NULLISH_TYPE_KEYWORDS
    value READONLY_STATIC_FILES  REDUNDANT_TYPE_KEYWORDS
config/utilities.ts
    value AXIOS_CANCEL_TOKEN  AXIOS_CONFIG_POSITIONS  AXIOS_DEPRECATIONS  CALLBACK_METHODS  CLONE_ADVICE
    value DEEP_CLONE_NAMES  JQUERY_GLOBALS  JQUERY_METHODS  JQUERY_ORIGINS  LIBRARY_NAMES  MEMOIZE_FUNCTIONS
    value METHOD_NAMES  MUTATING_CALL  NATIVE_REPLACEMENTS  NESTED_MEMBER_DEPTH  PATTERN_TEXT  SEARCH_METHODS
    value SHALLOW_CLONE_NAMES  SHORTHAND_ITERATEES  STRING_INCLUDES  STRUCTURED_CLONE_NAME  UTILITY_LIBRARIES
config/variables.ts
    value ARGUMENTS_NAME  BUILTIN_GLOBALS  IMMEDIATE_RETURN_DECLARATION  LOOP_BODY_PARENTS
    value MAGIC_NUMBER_OPTIONS_SCHEMA  RESERVED_DECLARATION_NAMES  SHADOWING_EXCEPTIONS  TABLE_CONSTRUCTORS
    value TRANSPOSED_UNARY_OPERATORS  UPSTREAM_RULE
config/vue.ts
    value GUARD_TESTS  VUE_CLASS_BASE  VUE_CLASS_DECORATORS  VUE_DEFINE_COMPONENT  VUE_ON_UPDATED
    value VUE_OPTION_PROPERTIES  VUE_PACKAGE  VUE_PROPERTY_DECORATORS  VUE_REACTIVE  VUE_REF  VUE_THREE
config/web.ts
    value ADD_LISTENER_SELECTOR  ALIASED_PATH  ALLOWED_ENVIRONMENT_NAMES  ANY_TARGET_ORIGIN  CLIENT_DIRECTIVE
    value CLIENT_ENVIRONMENT_OPTIONS_SCHEMA  COMPARED_EVENT_DEPTH  COMPARED_ORIGIN_DEPTH  CREATE_SCRIPT_SELECTOR
    value DANGEROUS_TAGS  DANGEROUS_URI_ATTRIBUTES  DOM_LIBRARY_FILE  ENVIRONMENT_GETTER  ENVIRONMENT_HOSTS
    value ENVIRONMENT_PROPERTY  EVENT_LISTENER_ATTRIBUTE  JQUERY_EVENT_MEMBER  LIST_FORMAT  MESSAGE_EVENT
    value MESSAGE_LISTENER_PROPERTY  NO_OPENER_FEATURE  ON_MESSAGE_SELECTOR  ORIGIN_MEMBER  POST_MESSAGE_SELECTOR
    value PUBLIC_PREFIXES  REMOTE_PREFIXES  SANITIZER_BYPASS_METHODS  SANITIZE_BOOLEAN_OPTIONS
    value SANITIZE_CONFIG_ARGUMENT  SANITIZE_FUNCTIONS  SANITIZE_LIST_OPTIONS  SCRIPT_TYPE  SERVER_DIRECTIVE
    value SERVER_ONLY_MODULE  URI_PATTERN_OPTION  VERSIONED_PATH  VITE_ENVIRONMENT_NAMES  WEB_URL
    value WINDOW_FEATURES_ARGUMENT  WINDOW_MEMBERS  WINDOW_OPEN_SELECTOR  WINDOW_RECEIVERS  WINDOW_TOKEN
language/checker.ts
    getTypeCategory(types, type)  getTypes(context)  getTypes.get(node)  isThenable(types, node)
language/expressions.ts
    getExpressionValue(node, source, seen?)  getLiteralValue(node, source)  getOptionProperties(node, source, seen?)
    getOptionValue(options, key, source)  getStaticString(node, source)  isDynamicString(node)
    listArgumentValues(values, source, seen?)  listInitialElements(node)
    listOptionLiterals(call, source, positions)
language/functions.ts
    findFunction(node, source)  getFunctionNode(node)  getLocalFunction(node, source)
    listFunctionAncestors(node, source)  listReturnedValues(node, source)
language/html-tables.ts
    buildCell(cell, block, rowSpan)  buildTableGrid(table)  fillColumns(row, columns)  getCellName(child)
    getSpan(cell, name, maximum)  getTableChild(child, block)  getTableElement(child, block)  isLayoutTable(element)
    listRowCells(row, block)  listSpannedCells(cell, block)  listTableRows(container, block)  placeRow(row, columns)
    placeRows(rows)
language/jsx.ts
    getAttribute(element, name)  getAttributeValue(value)  getElementName(name)  normalizeLiteral(value)
language/modules.ts
    value importCache
    buildSourceVisitors(checkSource)  buildSourceVisitors[IMPORT_EQUALS_SELECTOR]({ expression })
    buildSourceVisitors[IMPORT_SELECTOR]({ source })  buildSourceVisitors[REQUIRE_SELECTOR](call)
    getBoundModule(identifier, source, seen)  getCalledModule(call, source, seen)
    getDestructuredName(identifier, module)  getImportSpecifier(node, module)  getImportedName(node, source, seen)
    getInnerModule(value, source, seen)  getMemberModule(node, source, seen)  getMemberProperty(node, source)
    getModuleName(node, source, seen?)  getQualifiedName(node, source)  getRequiredModule(node)
    listImportedModules(source)
language/packages.ts
    value manifestCache
    listManifestFolders(context)  listManifestPaths(context)  readManifest(path)  readManifestDependencies(path)
    readPackageFacts(context)
language/paths.ts
    findPathInFolder(folder, path)  getRootFolder(context)
language/regex.ts
    buildRegexVisitors(check, source)  buildRegexVisitors.inspect(node)  getConstructorSource(call, source)
    getRegex(node, source)
language/syntax.ts
    value isModuleDeclaration  isUnwrappable
    getMemberRoot(node)  getNextStatement(node)  hasSameTokens(first, second, source)  isTypeAlias(node)
    listBodyNodes(root, source)  listChildren(node, visitorKeys)  listCounterUpdates(update)
    listSiblingStatements(statement)  unwrapExpression(node)
language/variables.ts
    findAssignedVariable(node, source)  findMemberAssignment(assignment, source)  getAssignedValue(variable)
    getOutermostMember(node)  getStoredValue(reference, source)  isAlias(node, scope)
    isGlobalName(node, name, source)  isMemberWrite(member)  listLocalVariables(source)
language/versions.ts
    buildCeiling(numbers, kind)  bumpVersion(numbers, kind)  compareVersions(left, right)  getCeiling(comparator)
    isVersionAllowed(range, minimum)  isVersionRequired(range, minimum)  parseComparator(comparator)
libraries/assertions.ts
    value styleCache
    detectAssertionKind(call, context)  getAssertChecks(name, styles)  getAssertReceiver(callee)
    getAssertion(node, context)  getAssertionStyles(context)  getChaiCall(call, styles)  getChaiChain(node)
    getChaiPredicate(member)  getCheckedCall(call, checks, report, values)  getCypressCall(call, styles, source)
    getCypressChecks(chainer)  getExpectAssertion(call, style)  getExpectCall(node)
    getParameterOwner(identifier, source)  getReceivedValue(node)  isGlobalExpect(call, source)
    isNodeTestAssertion(call, source)  isRunnerAssertion(call, name, styles, source)
libraries/aws.ts
    buildCdkTableVisitor(context, table, messageIds)  buildCdkTableVisitor.NewExpression(node)
    checkCdkValue(source, target, check)  getCdkArgument(source, result, position)  getCdkName(source, node)
    getCdkProperty(source, result, key)  getCdkPropertyTarget(source, child, key)  getCdkResult(source, node)
    getPathStep(source, child, path, check)  isAllowed(source, policy)  isEmptyValue(node)
    isInvalidLiteral(value, check)  isInvalidName(source, value, check)  isUnresolved(source, node)
    listAllowStatements(source, call)  listCdkIssues(source, call, check)  listCdkStrings(source, result)
    listCdkTableIssues(source, call, table)  listChildTargets(source, value, target)
    listDocumentStatements(source, document)  listLiteralTargets(source, target, seen?)
    listPathTargets(source, target, path, check)
libraries/cryptography.ts
    getCallText(call, source)
libraries/react.ts
    getOwnerName(node)  getStateDeclaration(node, source)  getStateHook(identifier, source)
    isNamedFunction(node, pattern)
libraries/testing.ts
    getCalleeChain(callee)  getCalleeName(callee, source)  getImportedOrigin(definition)
    getMarkedTestCall(node, source)  getOrigin(base, source)  getRequiredOrigin(definition)
    getTestCall(call, source)  getTestTable(call, context)  hasEnclosingTestCall(node, source, isMatch)
    isCypressChain(node, source)  isFrameworkImported(context, frameworks)  isFrameworkListed(context, frameworks)
    isFrameworkModule(module, frameworks)  isLibraryName(node, name, source)  isPlaywrightSuite(node)
    isTableTest(testCall, context)  isTestRelatedPath(path)  listCalleeSteps(callee)
    selectFramework(context, frameworks)
libraries/vue.ts
    isVueThreeUsed(context)
plugin.ts
    value configPlugins  plugin  rules
    selectLevelRules(levels)
registry/language-topics.ts
    value LANGUAGE_TOPICS
registry/topics.ts
    value TOPICS
    indexRules(rules)
rule.ts
    value createRule
rules/accessibility/embed-alternative-text.ts
    embedAlternativeText.create(context)  embedAlternativeText.create.JSXElement(node)  hasVisibleChildren(children)
    isHiddenElement(element)
rules/accessibility/no-table-as-layout.ts
    noTableAsLayout.create(context)  noTableAsLayout.create.JSXOpeningElement(node)
rules/accessibility/table-header-reference.ts
    listBlocks(grid)  listHeaderIds(cells)  listHeaderIssues(grid)  tableHeaderReference.create(context)
    tableHeaderReference.create.JSXElement(node)
rules/accessibility/table-header.ts
    hasHeaderLine(grid)  isSkippedTable(table)  tableHeader.create(context)  tableHeader.create.JSXElement(node)
rules/assertions/no-constant-assertions.ts
    getComparisonFinding(assertion, source)  getIdentityFinding(assertion, source)
    getPredicateFinding(assertion, source)  getValue(node, source)  isEqualValue(left, right, assertion)
    isPredicateMet(assertion, value)  noConstantAssertions.create(context)
    noConstantAssertions.create['CallExpression, MemberExpression'](node)
rules/assertions/no-cypress-then-assertions.ts
    getAssertionUse(expression, scope, source)  getCallKind(call, kinds)
    getDeclarationUse(statement, scope, source)  getLeafKind(node, kinds)  getSafeKind(node, kinds)
    getThenCall(body)  hasYieldedReference(node, yielded, source)  isAssertionBody(body, parameter, source)
    isQueryChain(node, source)  isReference(identifier)  isRetriedQuery(call, source)
    isSafeArgument(argument, { isSelector, source })  listChain(node)  noCypressThenAssertions.create(context)
    noCypressThenAssertions.create[THEN_CALLBACK](body)
    noCypressThenAssertions.create[THEN_CALLBACK].suggest.fix(fixer)
rules/assertions/no-incomplete-assertions.ts
    getIncompleteAssertion(node)  getNext(node)  isAssertionChain(node, roots)  isAssertionRoot(node, roots)
    isExpectCall(node)  isExpectStatic(node)  listIncompleteAssertions(node)  noIncompleteAssertions.create(context)
    noIncompleteAssertions.create.ExpressionStatement({ expression })
rules/assertions/no-inverted-assertions.ts
    getAssertArguments(call)  getExpectArguments(call)  noInvertedAssertions.create(context)
    noInvertedAssertions.create.CallExpression(node)  noInvertedAssertions.create.CallExpression.suggest.fix(fixer)
rules/assertions/no-mismatched-assertion-types.ts
    getCategories(types, type)  getIncompatibility(types, received, expected)
    isStable(node, types, patched, source)  noMismatchedAssertionTypes.create(context)
    noMismatchedAssertionTypes.create.CallExpression(node)
    noMismatchedAssertionTypes.create['AssignmentExpression[operator="="][left.type="MemberExpression"][right.type=/^(?:Arrow)?FunctionExpression$/]'](node)
rules/assertions/no-misplaced-assertions.ts
    getPlacement(node, source)  getStatement(call)  isStatementLink(parent, child)
    noMisplacedAssertions.create(context)  noMisplacedAssertions.create.CallExpression(node)
    noMisplacedAssertions.create['Program:exit']()  trackAssertion(call, context, state)
rules/assertions/no-self-comparing-assertions.ts
    getChain(node)  listAssertArguments(node)  listChainArguments(node)  noSelfComparingAssertions.create(context)
    noSelfComparingAssertions.create.ExpressionStatement({ expression })
rules/assertions/no-uncertain-chai-assertions.ts
    hasValues(link, pair)  listChainLinks(expression)  listUncertainPairs(links)
    noUncertainChaiAssertions.create(context)  noUncertainChaiAssertions.create.ExpressionStatement({ expression })
rules/assertions/prefer-matcher-assertions.ts
    canUseJasmineSize(context)  getBinarySuggestion(node, { isPositive, source })
    getEqualitySuggestion(left, right, { isNegated, source })  getFamily(assertion)
    getFields(assertion, suggestion, family, source)  getIncludesSuggestion(node, { isPositive, source })
    getLocatorGetter(assertion, source)  getLocatorMatcher(name, assertion, source)
    getLocatorSuggestion(assertion, source)  getMatcherText(assertion, suggestion, { source, canUseSize })
    getMessage(assertion, family, source)  getOperandKind(node, source)  getSuggestion(assertion, source)
    getTemplateKey(assertion, { kind, family, canUseSize })  isLocator(node, source, seen)
    isNumericOperand(node, source)  preferMatcherAssertions.create(context)
    preferMatcherAssertions.create.CallExpression(node)
    preferMatcherAssertions.create.CallExpression.suggest.fix(fixer)
rules/assertions/require-error-checks.ts
    requireErrorChecks.create(context)
    requireErrorChecks.create['CallExpression[callee.type="MemberExpression"][callee.property.name="throw"]'](call)
    requireErrorChecks.create['CatchClause[param.type="Identifier"]'](node)
rules/assertions/require-test-assertions.ts
    getChainEnd(member)  getCheckedTestCallback(call)  getDoneUses(callback, source, doneUses)
    hasAssertion(node, search)  hasCalleeAssertion(call, search)  hasImportedAssertion(call, types)
    hasImportedAssertion.visit(node)  isChaiPropertyAssertion(node)  isEvidence(node, search)
    isHttpExpectation(call, types)  listBranchNodes(node, source)  listLogicalOperands(node, source)
    listLoopNodes(node, source)  listReachableNodes(node, source)  requireTestAssertions.create(context)
    requireTestAssertions.create['CallExpression:exit'](call)
    requireTestAssertions.create[DONE_CALLBACKS](identifier)
rules/assertions/valid-throw-assertions.ts
    checkThrowAssertion(context, call, types)  getRejectionFix(assertion, call, source)  getRejectionFix.fix(fixer)
    getThrowAssertion(call, source)  getThrowExpect(callee, source)  getWrapFix(assertion, types, source)
    getWrapFix.fix(fixer)  isAsyncTest(node, source)  isNonCallable(types, node)
    validThrowAssertions.create(context)
    validThrowAssertions.create['CallExpression[callee.type="MemberExpression"][callee.property.name=/^toThrow(?:Error)?$/]'](call)
rules/aws/aws-apigateway-public-api.ts
    awsApigatewayPublicApi.create(context)  awsApigatewayPublicApi.create.NewExpression(node)
    awsApigatewayPublicApi.create.checkMethod(call)  awsApigatewayPublicApi.create.findDefault(callee)
    awsApigatewayPublicApi.create['CallExpression:exit'](call)
    findAuthorizationIssue(source, call, authorization, inherited)  findDefaultAuthorization(source, call, position)
    getResourceMethod(name)  stepResource(resource)
rules/aws/aws-efs-unencrypted.ts
    awsEfsUnencrypted.create(context)
rules/aws/aws-iam-all-privileges.ts
    awsIamAllPrivileges.create(context)  awsIamAllPrivileges.create['NewExpression, CallExpression'](call)
rules/aws/aws-iam-privilege-escalation.ts
    awsIamPrivilegeEscalation.create(context)
    awsIamPrivilegeEscalation.create['NewExpression, CallExpression'](call)
    findEscalation(source, { statement, keys })
rules/aws/aws-iam-public-access.ts
    awsIamPublicAccess.create(context)  awsIamPublicAccess.create['NewExpression, CallExpression'](call)
    findPublicPrincipal(source, policy)
rules/aws/aws-insecure-bucket-transport.ts
    awsInsecureBucketTransport.create(context)
rules/aws/aws-open-admin-ports.ts
    awsOpenAdminPorts.create(context)  awsOpenAdminPorts.create['CallExpression, NewExpression'](call)
    isAdminPort(source, node)  isAdminPortCall(source, node, name)  isAdminPortOptions(source, node)
    isOpenPeer(source, node)  listAdminAccess(source, call)  listDefaultPortAccess(source, call, name)
    listGroupIngress(source, node)  listOpenIngress(source, node)  listOpenRanges(source, call)
rules/aws/aws-opensearchservice-domain.ts
    awsOpensearchserviceDomain.create(context)  awsOpensearchserviceDomain.create.NewExpression(node)
    detectEngine(source, version, domain)
rules/aws/aws-public-bucket-grants.ts
    awsPublicBucketGrants.create(context)  awsPublicBucketGrants.create.NewExpression(node)
    awsPublicBucketGrants.create[`CallExpression > MemberExpression.callee[computed=false][property.name="${GRANT_PUBLIC_ACCESS}"]`](member)
    getAccessLevel(source, control)  listAccessGrants(source, props, name)  listReadGrants(source, props, name)
rules/aws/aws-public-instances.ts
    awsPublicInstances.create(context)  awsPublicInstances.create.NewExpression(node)
    findPublicDatabase(source, options)  findPublicInterface(source, options)
    findSubnetSelection(source, networkInterface)  getCdkLiteral(result)
    isPrivateInterface(source, networkInterface)  listPublicNodes(source, node)
rules/aws/aws-rds-unencrypted-databases.ts
    awsRdsUnencryptedDatabases.create(context)  awsRdsUnencryptedDatabases.create.NewExpression(node)
    findUnencryptedStorage(source, props)  hasKmsKey(source, props)  isUnreadable(source, value)
    listStorageIssues(source, node)
rules/aws/aws-s3-bucket-versioning.ts
    awsS3BucketVersioning.create(context)
rules/aws/aws-sns-unencrypted-topics.ts
    awsSnsUnencryptedTopics.create(context)
rules/aws/aws-sqs-unencrypted-queue.ts
    awsSqsUnencryptedQueue.create(context)
rules/aws/aws-unblocked-public-buckets.ts
    awsUnblockedPublicBuckets.create(context)  awsUnblockedPublicBuckets.create.NewExpression(node)
    listBucketIssues(source, node)  listUnblockedSettings(source, block)
rules/aws/aws-unencrypted-notebooks.ts
    awsUnencryptedNotebooks.create(context)
rules/aws/aws-unencrypted-volumes.ts
    awsUnencryptedVolumes.create(context)
rules/collections/no-element-overwrite.ts
    getCollectionWrite({ callee, arguments: values })  getIndexWrite(expression, source)  getKey(node)
    getKeyWrite(statement, source)  hasTokens(value, expression, source)  listOverwrites(statements, source)
    noElementOverwrite.create(context)  noElementOverwrite.create.SwitchCase(node)
    noElementOverwrite.create['Program, BlockStatement'](node)
rules/collections/no-empty-collection.ts
    isCollectionRead({ identifier }, source)  isElementWrite(member, source)  isMemberRead(member, source)
    listEmptyReads(variable, source)  noEmptyCollection.create(context)  noEmptyCollection.create['Program:exit']()
rules/collections/no-in-misuse.ts
    noInMisuse.create(context)  noInMisuse.create.BinaryExpression(node)
rules/collections/no-positive-index-check.ts
    getSearchedArray({ left, right, operator })  noPositiveIndexCheck.create(context)
    noPositiveIndexCheck.create.BinaryExpression(node)
rules/collections/no-unused-collection.ts
    isContentRead({ identifier }, source)  isWriteOnlyCollection(variable, source)
    isWriteStatement(expression, identifier)  noUnusedCollection.create(context)
    noUnusedCollection.create['Program:exit']()
rules/collections/no-void-array-callback.ts
    getCallback(call, types)  getCallbackLocation(callback, source)  getCallbackLocation.arrow.filter({ value })
    isArrayFrom(callee)  isVoidCallback(callback, types)  noVoidArrayCallback.create(context)
    noVoidArrayCallback.create.CallExpression(call)
rules/collections/require-reduce-initial-value.ts
    requireReduceInitialValue.create(context)  requireReduceInitialValue.create.CallExpression(node)
    requireReduceInitialValue.create.isArray(node)
rules/comments/no-commented-code.ts
    balanceBraces(text)  groupComments(comments)  isCommentedCode(parser, text)  isParsedAsCode(parser, text)
    isParser(value)  listCodeLocations(parser, { first, last, comments })  noCommentedCode.create(context)
    noCommentedCode.create['Program:exit']()
rules/comments/no-comments-in-imports.ts
    buildCommentFix(source, comment, { first, last })  buildRemovalRange(source, text, comment)
    getStatementOffset(node)  isImportLike(node, sourceType)  isLeading(text, comment, node, comments)
    isRequireStatement(node)  isToolDirective(comment)  listImportBlocks(body, sourceType)
    listMisplacedComments({ first, last }, body, text, comments)  mergeCommentLines(source, text)
    noCommentsInImports.create(context)  noCommentsInImports.create.Program(node)
rules/comments/no-detached-doc-comments.ts
    findBlankRange(source, comment)  isDocumented(source, token)  noDetachedDocComments.create(context)
    noDetachedDocComments.create.Program()  noDetachedDocComments.create.Program.fix(fixer)
rules/control-flow/max-switch-cases.ts
    maxSwitchCases.create(context, [maximum])  maxSwitchCases.create.SwitchStatement(node)
rules/control-flow/no-compound-case.ts
    hasCompoundCase(node)  noCompoundCase.create(context)  noCompoundCase.create.SwitchCase(node)
rules/control-flow/no-duplicated-branches.ts
    isMultiline(statements, source)  isUniform(branches, source)  listBranchIssues(node, source)
    listIfBranches(node)  listRepeats({ branches, isChain }, source)  listSwitchBranches(node)
    noDuplicatedBranches.create(context)  noDuplicatedBranches.create.ConditionalExpression(node)
    noDuplicatedBranches.create['IfStatement, SwitchStatement'](node)
rules/control-flow/no-equal-loop-condition.ts
    getCounterTest(node)  getLiteralNumber(node)  getStart(init)  getStep(update)
    isReadInBody(node, counter, source)  isSimpleCount(node, test, source)  noEqualLoopCondition.create(context)
    noEqualLoopCondition.create.ForStatement(node)
rules/control-flow/no-ignored-catch.ts
    hasComplexTryBody(node)  hasUnusedParameter(node, source)  noIgnoredCatch.create(context)
    noIgnoredCatch.create.CatchClause(node)
rules/control-flow/no-misplaced-loop-counter.ts
    listAssignedNodes(node)  listCallTargets(node)  listDescendants(node, visitorKeys)
    listTestedNodes(test, source)  listUpdatedNodes(update, source)  noMisplacedLoopCounter.create(context)
    noMisplacedLoopCounter.create.ForStatement({ test, update, body })
rules/control-flow/no-nested-switch.ts
    noNestedSwitch.create(context)  noNestedSwitch.create.SwitchStatement(node)
rules/control-flow/no-small-switch.ts
    getStatementCall(statement)  isNeverCall(statement, discriminant, source, types)  noSmallSwitch.create(context)
    noSmallSwitch.create.SwitchStatement(node)
rules/control-flow/no-switch-case-labels.ts
    noSwitchCaseLabels.create(context)  noSwitchCaseLabels.create.LabeledStatement(node)
rules/control-flow/no-unthrown-error.ts
    noUnthrownError.create(context)  noUnthrownError.create.NewExpression(node)
rules/control-flow/no-updated-loop-counter.ts
    getStatementValue(statement)  isInLoopUpdate(identifier, ancestors)  isSkipAhead(identifier, ancestors)
    isSpliceOf(node, name)  listBodyWrites(loop, source)  noUpdatedLoopCounter.create(context)
    noUpdatedLoopCounter.create.ForStatement(loop)
rules/cryptography/encryption-secure-mode.ts
    encryptionSecureMode.create(context)  encryptionSecureMode.create.CallExpression(node)
rules/cryptography/hardcoded-secret-signatures.ts
    hardcodedSecretSignatures.create(context)  hardcodedSecretSignatures.create.CallExpression(node)
    isHardcodedString(source, node)  listSecretValues(call, name, source)  listSecrets(call, source)
rules/cryptography/insecure-jwt-token.ts
    findUnsignedUse(call, options, source)  insecureJwtToken.create(context)
    insecureJwtToken.create.CallExpression(node)  isUnsignedVerify(call, options, source)
rules/cryptography/no-insecure-random.ts
    noInsecureRandom.create(context)  noInsecureRandom.create.CallExpression(node)
rules/cryptography/no-weak-cipher.ts
    noWeakCipher.create(context)  noWeakCipher.create.CallExpression(node)
rules/cryptography/no-weak-hashing.ts
    detectIndexKind(index, missing)  findMethodCall(node)  getAlgorithm(source, node)
    hasOnlyTruncatedReads(source, name)  isDigestTruncated(source, hash)  isEntireCopy(source, { call, method })
    isPromiseTruncated(source, digest)  isStoredTruncated(source, node)  isTruncatedHash(call, name, source)
    isTruncating(source, node)  noWeakHashing.create(context)
    noWeakHashing.create['CallExpression[arguments.length>0]'](call)
rules/cryptography/no-weak-keys.ts
    noWeakKeys.create(context)  noWeakKeys.create.checkCurve(options)
    noWeakKeys.create.checkLengths(algorithm, options)  noWeakKeys.create[KEY_PAIR_SELECTOR](call)
rules/cryptography/review-blockchain-mnemonic.ts
    findHardcodedPhrase(source, call)  reviewBlockchainMnemonic.create(context)
    reviewBlockchainMnemonic.create.CallExpression(node)
rules/functions/no-boolean-parameters.ts
    findBooleanParameter(parameter)  hasFixedSignature(node)  isBooleanType(annotation)  isTypedDeclaration(node)
    noBooleanParameters.create(context)
    noBooleanParameters.create['FunctionDeclaration, FunctionExpression, ArrowFunctionExpression'](node)
rules/functions/no-empty-return-value.ts
    hasReturnValue(declaration, source)  isCallValueUsed(node)  noEmptyReturnValue.create(context)
    noEmptyReturnValue.create.CallExpression(node)  noEmptyReturnValue.create['Program:exit']()
rules/functions/no-excess-call-arguments.ts
    isEmptyFunction(declaration)  noExcessCallArguments.create(context)
    noExcessCallArguments.create.CallExpression(node)  noExcessCallArguments.create.Identifier(node)
    noExcessCallArguments.create['Program:exit']()
rules/functions/no-identical-functions.ts
    countBodyLines(body, source)  noIdenticalFunctions.create(context, [{ minLines }])
    noIdenticalFunctions.create.inspect(node)
rules/functions/no-ignored-return.ts
    getPureMethod(callee, types, source)  getReceiver(node, types)  isIntended(method, call, types, source)
    noIgnoredReturn.create(context)  noIgnoredReturn.create['ExpressionStatement > CallExpression'](call)
rules/functions/no-inconsistent-function-call.ts
    findCalledVariable(call, source)  noInconsistentFunctionCall.create(context)
    noInconsistentFunctionCall.create.inspect(call)
rules/functions/no-invariant-returns.ts
    getEnclosingAction(identifier)  getLiteral(node, source)  getStableVariable(identifier, source)
    getVariableLiteral(identifier, source)  isBranchBody(node)  isChangedLater(reference)
    isInvariant(scope, source)  isSameLiteral(values, source)  isSameVariable(values, source)
    noInvariantReturns.create(context)  noInvariantReturns.create.ReturnStatement(node)
    noInvariantReturns.create.leaveBranch(node)  noInvariantReturns.create.onCodePathEnd()
    noInvariantReturns.create.onCodePathStart(codePath)  noInvariantReturns.create.openBranch(node)
    noInvariantReturns.create.recordEffect(node)  noInvariantReturns.create.trackSegment(segment)
    noInvariantReturns.create[':function:exit'](node)
rules/functions/no-mixed-return-types.ts
    getFunctionLocation(node, source)  getFunctionLocation.token.filter({ value })  getNamedLocation(node)
    getTypeLabel(returned, types)  hasMixedReturnType(signature, returned, types)
    isMixedFunction(node, values, types)  isSanitation(returned, { checker })  noMixedReturnTypes.create(context)
    noMixedReturnTypes.create.ReturnStatement({ argument })  noMixedReturnTypes.create[':function']()
    noMixedReturnTypes.create[':function:exit'](node)
rules/functions/no-nested-functions.ts
    isTestStructureCallback(node)  noNestedFunctions.create(context, [{ threshold }])
    noNestedFunctions.create[':function'](node)
rules/functions/no-selector-parameter.ts
    getSelector(identifier, source, types)  hasSideEffects(node)  isCallbackArgument(node)
    noSelectorParameter.create(context)  noSelectorParameter.create.ConditionalExpression(node)
    noSelectorParameter.create.Identifier(node)  noSelectorParameter.create.IfStatement(node)
    noSelectorParameter.create[':function'](node)  noSelectorParameter.create['IfStatement:exit'](node)
rules/functions/no-swapped-arguments.ts
    findOperandVariable(node, source)  findSwap(call, source, types)  getIfCondition(node, source)
    getParameterNames(call, source, types)  getSwappedName(call, index, { names, parameters, types })
    isComparatorReversal(call, pair, source)  isCryptoRotation({ callee, arguments: values }, parameters)
    isExcused(call, pair, source)  isPairCompared(call, [first, second], source)  listComparedSides(condition)
    noSwappedArguments.create(context)  noSwappedArguments.create.inspect(call)
rules/functions/no-trivial-functions.ts
    value isTransparentExpression
    countStatements(node, visitorKeys)  isContractMember(member, source)  isEntryPoint(node, source, path)
    isRouteExport(node)  isSharedDecision(node, source)  listNamedFunctions(value, visitorKeys)
    noTrivialFunctions.create(context, [options])  noTrivialFunctions.create[NAMED_FUNCTION_SELECTOR](value)
rules/functions/no-undefined-argument.ts
    isOptionalParameter(call, types)  noUndefinedArgument.create(context)
    noUndefinedArgument.create.CallExpression(node)
rules/layout/no-adjacent-multiline-if.ts
    getPrecedingIf(node)  noAdjacentMultilineIf.create(context)  noAdjacentMultilineIf.create.IfStatement(node)
rules/layout/no-detached-call.ts
    getDetachedCallToken(call, first, source)  noDetachedCall.create(context)
    noDetachedCall.create.CallExpression(node)  noDetachedCall.create.TaggedTemplateExpression(node)
rules/layout/no-nested-template-literals.ts
    noNestedTemplateLiterals.create(context)  noNestedTemplateLiterals.create.TemplateLiteral(node)
rules/layout/no-transposed-assignment.ts
    isAssignmentValue(node)  noTransposedAssignment.create(context)
    noTransposedAssignment.create.UnaryExpression(node)
rules/layout/no-unenclosed-multiline-block.ts
    getLastBody(statement)  isMisleading(owner, body, next)  listUnenclosedStatements(statements)
    noUnenclosedMultilineBlock.create(context)
    noUnenclosedMultilineBlock.create['Program, BlockStatement, TSModuleBlock'](node)
rules/logic/no-bitwise-in-condition.ts
    isConditionTest(node, ancestors)  isNumericType(node, types)  noBitwiseInCondition.create(context)
    noBitwiseInCondition.create.BinaryExpression(node)  noBitwiseInCondition.create['Program:exit']()
rules/logic/no-floating-point-equality.ts
    getNumber(node)  isFloatingArithmetic(node, source, seen)  isFloatingConstant(identifier, source, seen)
    isFloatingPoint(node, source, seen)  isFractionDivision(node)  isInexactLiteral(text)
    isRangeEquality(node, source, seen)  noFloatingPointEquality.create(context)
    noFloatingPointEquality.create.BinaryExpression(node)  noFloatingPointEquality.create.LogicalExpression(node)
    noFloatingPointEquality.create.SwitchCase(node)  stripFactorsOfTwo(value)
rules/logic/no-gratuitous-expressions.ts
    value isConjunction  isNegation
    getFunctionScope(scope)  getTestedName(node)  isConditionOperand(identifier)  isJsxGuard(identifier, source)
    isWrittenAround(variable, scope)  listConjuncts(test)  listDecidedVariables(tested, scope, source)
    listTestedNames(node, statement)  noGratuitousExpressions.create(context)
    noGratuitousExpressions.create.Identifier(node)  noGratuitousExpressions.create.IfStatement({ test })
    noGratuitousExpressions.create[':statement'](node)  noGratuitousExpressions.create[':statement:exit'](node)
rules/logic/no-identical-operands.ts
    isComparedOperator(node)  noIdenticalOperands.create(context)  noIdenticalOperands.create.inspect(node)
rules/logic/no-negated-comparison.ts
    noNegatedComparison.create(context)  noNegatedComparison.create.UnaryExpression(node)
rules/logic/no-redundant-boolean.ts
    isRedundantBoolean(node)  isRedundantLogicalBoolean(node, expression)  noRedundantBoolean.create(context)
    noRedundantBoolean.create.Literal(node)
rules/networks/no-clear-text-protocols.ts
    findClearTextListener(source, call, listener)  findListener(source, call)  getClearTextProtocol(node)
    getHost(url)  isClearTextFtp(source, call)  isClearTextMail(source, call)  isExemptUrl(url)
    isSecureOption(source, options, key)  listCallIssues(source, call)  listConstructIssues(source, node)
    listProtocolReports(node, protocol)  noClearTextProtocols.create(context)
    noClearTextProtocols.create.CallExpression(node)  noClearTextProtocols.create.NewExpression(node)
    noClearTextProtocols.create[ADDRESS_LITERAL_SELECTOR](node)  noClearTextProtocols.create[TELNET_IMPORT](node)
    noClearTextProtocols.create[TELNET_REQUIRE](call)
rules/networks/no-hardcoded-ip.ts
    convertEncodedAddress(address)  isReportedAddress(address)  noHardcodedIp.create(context)
    noHardcodedIp.create.Literal(node)
rules/networks/unverified-certificate.ts
    unverifiedCertificate.create(context)  unverifiedCertificate.create.CallExpression(node)
rules/networks/unverified-hostname.ts
    unverifiedHostname.create(context)  unverifiedHostname.create.CallExpression(node)
    unverifiedHostname.create['Program:exit']()
rules/networks/weak-ssl.ts
    listFlags(source, node)  listVersionIssues(options, source)  weakSsl.create(context)
    weakSsl.create.CallExpression(node)  weakSsl.create.NewExpression(node)  weakSsl.create.checkFlags(options)
rules/promises/no-async-constructor.ts
    getConstructorStatement(ancestors)  isAssignedToThis(call, statement)  isLibraryPromiseSettle(call, types)
    noAsyncConstructor.create(context)  noAsyncConstructor.create.CallExpression(node)
rules/promises/no-try-promise.ts
    detectPromiseUse(call, types)  getChainedUse(node)  isCatchCall(call)  noTryPromise.create(context)
    noTryPromise.create.TryStatement(node)
rules/promises/prefer-promise-shorthand.ts
    getExecutor(node)  getSettleAction(node)  getSoleExpression(body)  preferPromiseShorthand.create(context)
    preferPromiseShorthand.create.NewExpression(node)
rules/react/no-component-debounce.ts
    findComponentTimer(call, source, outputMethods)  getComponentKind(callback, outputMethods)  getGuard(statement)
    getRefTarget(call)  isExempt(call, callback, source)  isLazyRef(call, source)  isReactClass(node, source)
    isRefCall(node, source)  isRefVariable(ref, source)  noComponentDebounce.create(context)
    noComponentDebounce.create.CallExpression(node)  noComponentDebounce.create[CLASS_OUTPUT_METHOD](node)
rules/react/no-generated-keys.ts
    noGeneratedKeys.create(context)
    noGeneratedKeys.create['JSXAttribute[name.name="key"] > JSXExpressionContainer.value'](node)
rules/react/no-leaked-jsx-number.ts
    listOperands(node)  noLeakedJsxNumber.create(context)
    noLeakedJsxNumber.create['JSXExpressionContainer > LogicalExpression[operator="&&"]'](node)
    noLeakedJsxNumber.create['JSXExpressionContainer > LogicalExpression[operator="&&"]'].suggest.fix(fixer)
rules/react/no-self-state-update.ts
    noSelfStateUpdate.create(context)
    noSelfStateUpdate.create['CallExpression[callee.type="Identifier"][arguments.length=1][arguments.0.type="Identifier"]'](call)
rules/react/no-setter-in-component.ts
    isComponentBody(hook, node, source)  noSetterInComponent.create(context)
    noSetterInComponent.create['CallExpression[callee.type="Identifier"][arguments.length=1]'](call)
rules/react/prefer-readonly-props.ts
    isMarkedReadonly(type)  isReadonlyType(type, types)  preferReadonlyProps.create(context)
    preferReadonlyProps.create[COMPONENT_DECLARATION](node)
    preferReadonlyProps.create[COMPONENT_DECLARATION].suggest.fix(fixer)  traceReturnedValue(node, source)
rules/regex/max-regex-complexity.ts
    getDeepening(node)  getDepth(node)  maxRegexComplexity.create(context, [{ threshold }])
    scoreChoice(node, offset?)  scoreRegex(regex)  scoreRegex.onAssertionEnter(node)
    scoreRegex.onBackreferenceEnter()  scoreRegex.onCapturingGroupEnter(node)  scoreRegex.onCharacterClassEnter()
    scoreRegex.onGroupEnter(node)  scoreRegex.onPatternEnter(node)  scoreRegex.onQuantifierEnter(node)
rules/regex/no-ambiguous-anchors.ts
    getAnchors({ elements })  isAmbiguous({ alternatives })  isOuterAnchorOnly(anchors)
    noAmbiguousAnchors.create(context)
rules/regex/no-empty-repetition.ts
    canMatchEmpty(node)  noEmptyRepetition.create(context)  noEmptyRepetition.create.onQuantifierEnter(quantifier)
rules/regex/no-lazy-before-optional.ts
    noLazyBeforeOptional.create(context)
rules/regex/no-stateful-regex.ts
    getCalledRegex(call)  getGlobalVariable(call, source)  isLoopCondition(node, ancestors)
    isLoopExec(node, source)  isReusedOnSubjects(uses, source)  listReusedRegexes(calls, resets, source)
    noStatefulRegex.create(context)  noStatefulRegex.create['AssignmentExpression > MemberExpression.left'](member)
    noStatefulRegex.create['CallExpression:exit'](call)  noStatefulRegex.create['Program:exit']()
rules/regex/no-string-regex-pattern.ts
    noStringRegexPattern.create(context)  noStringRegexPattern.create.CallExpression(node)
rules/regex/no-unknown-regex-group.ts
    getAssignmentTarget(reader)  getGroupNames(regex)  getGroupNames.onCapturingGroupEnter(group)
    getMatchedRegex(value, source)  getOwner(groups)  listDestructuredNames(reader)  listReadNames(groups)
    listUnknownGroups(member, source, matches)  noUnknownRegexGroup.create(context)
    noUnknownRegexGroup.create.MemberExpression(node)  noUnknownRegexGroup.create.VariableDeclarator(node)
    noUnknownRegexGroup.create.record(target, value)
    noUnknownRegexGroup.create['AssignmentExpression[operator="="]'](assignment)  traceRegex(node, source)
rules/security/disabled-auto-escaping.ts
    disabledAutoEscaping.create(context)  disabledAutoEscaping.create.CallExpression(node)
    disabledAutoEscaping.create.NewExpression(node)
    disabledAutoEscaping.create['AssignmentExpression[left.type="MemberExpression"]'](node)
    getReturnedValue(escape)  isEscapingOff(source, call, settings)  isIdentityFunction(source, node)
rules/security/dynamic-templates.ts
    dynamicTemplates.create(context)  dynamicTemplates.create['CallExpression[arguments.length>0]'](call)
    isBuiltTemplate(template)  isCompiledTemplateCall(source, call)
rules/security/no-code-eval.ts
    getLeftmostText(node)  noCodeEval.create(context)  noCodeEval.create.checkCall(call)
    noCodeEval.create['BinaryExpression[operator="+"]'](node)
    noCodeEval.create['TemplateLiteral[expressions.length>0]'](node)
rules/security/no-dynamic-sql-queries.ts
    noDynamicSqlQueries.create(context)  noDynamicSqlQueries.create['CallExpression[arguments.length>0]'](call)
rules/security/no-path-command.ts
    noPathCommand.create(context)  noPathCommand.create.CallExpression(node)
rules/security/no-public-file-permissions.ts
    getConstantMode(source, member)  getLiteralMode(literal)  getMode(source, node)
    noPublicFilePermissions.create(context)  noPublicFilePermissions.create.CallExpression(node)
    noPublicFilePermissions.create.checkMode(node, allowed)
rules/security/no-public-temporary-path.ts
    isPublicTemporaryPath(text)  noPublicTemporaryPath.create(context)  noPublicTemporaryPath.create.Literal(node)
    noPublicTemporaryPath.create.MemberExpression(node)
rules/security/xml-parser-xxe.ts
    xmlParserXxe.create(context)  xmlParserXxe.create.CallExpression(node)
rules/servers/max-request-size.ts
    getOptions(source, call)  getSize(source, node)  getUploadModule(source, call)
    isTooLarge(source, property, defaultSize, limit)  listOversizedBodies(source, call)
    listOversizedFiles(source, call, limits)  listOversizedForms(source, call)  listOversizedNodes(source, call)
    listOversizedUploads(source, call)  maxRequestSize.create(context)
    maxRequestSize.create.AssignmentExpression(node)  maxRequestSize.create['CallExpression, NewExpression'](call)
    maxRequestSize.create['Program:exit']()  parseSize(text)  setFormSize(forms, assignment, source)
rules/servers/no-any-origin-policy.ts
    hasOpenOrigin(source, options)  isCopiedOrigin(source, call, request)  isOriginCompared(identifier)
    isTestedArgument(identifier)  isValidated(source, header)  listCopiedOrigins(source, routeCall)
    listPermissiveMiddlewares(source, call)  listPermissiveNodes(source, call)
    listPermissiveServers(source, serverCall)  listResponseCalls(source, callback, method)
    noAnyOriginPolicy.create(context)  noAnyOriginPolicy.create.CallExpression(node)
rules/servers/no-insecure-cookies.ts
    getCookieOptions(call, source)  getCookiesOptions(call, source)  noInsecureCookies.create(context)
    noInsecureCookies.create.CallExpression(node)
rules/servers/no-powered-by-header.ts
    hasHeaderProtection(node, source)  isHeaderDisabled(call, method, source)
    isProtected(variable, source, creationOffset)  noPoweredByHeader.create(context)
    noPoweredByHeader.create.VariableDeclarator(node)  noPoweredByHeader.create['Program:exit']()
rules/servers/no-production-debug.ts
    noProductionDebug.create(context)  noProductionDebug.create[MIDDLEWARE_SELECTOR](call)
rules/servers/no-unchecked-request-data.ts
    findCallTarget(call, source)  findMethodTarget(call, first)  findModuleTarget(call, first, source)
    findResponseTarget(call)  getCalledName(call, source)  hasRootOption(call)  isInterpretedCommand(call, source)
    isRequestRead(node)  isTainted(node, source, seen?)  isTaintedCall(call, source, seen)
    isTaintedVariable(identifier, source, seen)  noUncheckedRequestData.create(context)
    noUncheckedRequestData.create.AssignmentExpression(node)  noUncheckedRequestData.create.CallExpression(node)
    noUncheckedRequestData.create.NewExpression(node)
rules/servers/no-unsafe-file-uploads.ts
    noUnsafeFileUploads.create(context)  noUnsafeFileUploads.create.AssignmentExpression(node)
    noUnsafeFileUploads.create.checkFormidable(call)  noUnsafeFileUploads.create.checkMulter(call)
    noUnsafeFileUploads.create.report(node, { hasFolder, keepsExtensions })
    noUnsafeFileUploads.create['CallExpression, NewExpression'](call)  noUnsafeFileUploads.create['Program:exit']()
    setFormOption(form, property, value)
rules/servers/no-unsafe-security-headers.ts
    hasUnsafeReferrerPolicy(node, source)  isApplication(identifier, source)  listMiddleware(node, source, seen?)
    listUnsafeOptions(call, source)  noUnsafeSecurityHeaders.create(context)
    noUnsafeSecurityHeaders.create.CallExpression(node)
rules/servers/no-unvalidated-json-body.ts
    isParsedBy(node, parsers)  isValidatedLater(wait, source)  noUnvalidatedJsonBody.create(context)
    noUnvalidatedJsonBody.create[JSON_BODY_READ](node)
rules/servers/require-csrf-middleware.ts
    findIgnoredMethod(source, call)  requireCsrfMiddleware.create(context)
    requireCsrfMiddleware.create.CallExpression(node)  requireCsrfMiddleware.create.checkRoute(call, method)
rules/servers/require-session-regeneration.ts
    findAuthenticatedCallback(source, call)  isStateless(source, options)
    requireSessionRegeneration.create(context)  requireSessionRegeneration.create.CallExpression(node)
    requireSessionRegeneration.create['Program:exit']()
rules/servers/static-before-session.ts
    checkMiddlewareOrder(context, call, names, session)  findInjectedApplication(node)
    listMiddlewareNames(node, application, source)  staticBeforeSession.create(context)
    staticBeforeSession.create.VariableDeclarator(node)  staticBeforeSession.create[':function'](node)
    staticBeforeSession.create[':function:exit']()  staticBeforeSession.create[MIDDLEWARE_SELECTOR](node)
rules/structure/import-boundaries.ts
    findAlias(importedPath, aliases)  findBoundary(parentFolder, isBoundary)
    findEscapingImport(source, parentFolder, boundary)  importBoundaries.create(context, [options])
    importBoundaries.create.fix(fixer)  matchAlias(importedPath, pattern, target)
    replaceImportSource(fixer, node, importSource)
rules/structure/no-index-imports.ts
    noIndexImports.create(context)  noIndexImports.create.CallExpression(node)
    noIndexImports.create.checkSource(node)
rules/structure/no-renamed-exports.ts
    findExportRename(node, source)  getSourceName(node, local, source)  listPropertyRenames(property)
    listRenamedValues(declarator, source)  noRenamedExports.create(context)
    noRenamedExports.create.ExportNamedDeclaration(node)  noRenamedExports.create.ExportSpecifier(node)
rules/structure/no-renamed-imports.ts
    isRepositoryModule(specifier, context)  noRenamedImports.create(context)
    noRenamedImports.create.ImportSpecifier(node)
rules/structure/no-trivial-files.ts
    checkForwardingFile(context, node, statements, forwardingFiles)
    checkIndexFile(context, node, statements, limit)  countDeclarations(statement)  countExports(statement)
    isForwarding(statement, source)  isPublishedFile(context)  listBoundValues(statement)  listPublishedPaths(value)
    noTrivialFiles.create(context, [options])  noTrivialFiles.create.Program(node)
rules/structure/restricted-syntax.ts
    isSelected(path, { files, ignores })  restrictedSyntax.create(context)
rules/testing/no-async-suite-callbacks.ts
    findFirstAwait(callback, source)  getDroppingAwait(wait, source)  getSuiteCallback(call, source)
    hasRegistrationAfter(callback, wait, source)  isDroppingFunction(call, source)
    listDroppingCalls(callback, source)  noAsyncSuiteCallbacks.create(context)
    noAsyncSuiteCallbacks.create.CallExpression(node)  noAsyncSuiteCallbacks.create.reportAsync(callback)
    noAsyncSuiteCallbacks.create.reportKeyword(callback)
    noAsyncSuiteCallbacks.create.reportKeyword.suggest.fix(fixer)
rules/testing/no-code-after-done.ts
    findCodeAfter(call, source)  listDoneCalls(callback, source)  noCodeAfterDone.create(context)
    noCodeAfterDone.create.CallExpression(node)
rules/testing/no-duplicate-test-rows.ts
    getRowRemoval(row, source)  isLiteralData(node)  listCopies(rows, source)  noDuplicateTestRows.create(context)
    noDuplicateTestRows.create[TABLE_CALL](call)  noDuplicateTestRows.create[TABLE_CALL].fix(fixer)
rules/testing/no-duplicate-test-titles.ts
    checkCall(call, titles, scan)  checkTitle(call, titles, scan)  getRunningCall(testCall, kind)
    noDuplicateTestTitles.create(context)  noDuplicateTestTitles.create.CallExpression(node)
    noDuplicateTestTitles.create.scan.report(node)  scanCall(call, titles, scan)
    scanFunctionBody(node, titles, scan)
rules/testing/no-early-test-return.ts
    getRunningTest(call, source, framework)  noEarlyTestReturn.create(context)
    noEarlyTestReturn.create[EARLY_RETURN_GUARD](guard)
rules/testing/no-empty-test-file.ts
    getChainName(node)  isTitledDeclaration(name, call)  noEmptyTestFile.create(context)
    noEmptyTestFile.create['CallExpression, TaggedTemplateExpression'](node)
    noEmptyTestFile.create['Program:exit']()
rules/testing/no-empty-test-table.ts
    isEmptyArray(node)  isEmptyVariable(table, source)  isLengthRead(node)  noEmptyTestTable.create(context)
    noEmptyTestTable.create[TABLE_CALL](call)
rules/testing/no-empty-test-titles.ts
    noEmptyTestTitles.create(context)
    noEmptyTestTitles.create['CallExpression[arguments.0.type=/^(Literal|TemplateLiteral)$/]'](call)
rules/testing/no-exclusive-tests.ts
    isCalled(node)  noExclusiveTests.create(context)
    noExclusiveTests.create['MemberExpression[computed=false][property.name="only"]'](member)
    noExclusiveTests.create['MemberExpression[computed=false][property.name="only"]'].suggest.fix(fixer)
rules/testing/no-fixed-test-waits.ts
    isFixedWait(call, source)  isNumericDelay(node, source)  noFixedTestWaits.create(context)
    noFixedTestWaits.create.CallExpression(node)
rules/testing/no-forced-ui-actions.ts
    getActionPosition(node, source, frameworks)  hasLocatorQuery(node, source)  noForcedUiActions.create(context)
    noForcedUiActions.create['CallExpression[callee.type="MemberExpression"]'](node)
rules/testing/no-nested-vitest-mock.ts
    noNestedVitestMock.create(context)
    noNestedVitestMock.create['CallExpression[optional=false][callee.type="MemberExpression"][callee.optional=false][callee.object.type="Identifier"][callee.property.name="mock"]'](call)
rules/testing/no-overflowing-test-timeout.ts
    noOverflowingTestTimeout.create(context)
    noOverflowingTestTimeout.create['CallExpression[callee.object.type="ThisExpression"][callee.property.name="timeout"]'](call)
rules/testing/no-test-retries.ts
    getJestOrigin(node, source)  noTestRetries.create(context)
    noTestRetries.create['CallExpression[callee.object.type="ThisExpression"][callee.property.name="retries"]'](call)
    noTestRetries.create['CallExpression[callee.type="MemberExpression"][callee.property.name="retryTimes"]'](call)
rules/testing/no-ui-test-debugging.ts
    getCallRemoval(call, source)  getChainRemoval(call, receiver, source)  getStatementRemoval(parent, source)
    isDebugCommand(callee, source)  noUiTestDebugging.create(context)  noUiTestDebugging.create.CallExpression(node)
    noUiTestDebugging.create.CallExpression.fix(fixer)
rules/testing/no-unexplained-test-skips.ts
    findSilentSkip(callback, source)  getNodeTest(call, source)  isSilentSkip(member)
    isSkippedCall(call, framework)  noUnexplainedTestSkips.create(context)
    noUnexplainedTestSkips.create.CallExpression(node)
    noUnexplainedTestSkips.create['CallExpression[arguments.length=2]'](call)
    noUnexplainedTestSkips.create['CallExpression[arguments.length=3]'](call)
rules/testing/prefer-test-table.ts
    compareBodies(base, other, source)  getComparableTest(call, testCall, source)
    getSimilarCall(call, { source, hasGlobals })  hasRuleGlobals(context)  listSimilarGroups(tests, source)
    listSimilarTests(base, others, source)  mapLiterals(node, source, literals)  preferTestTable.create(context)
    preferTestTable.create.CallExpression(node)  preferTestTable.create['Program:exit']()
rules/testing/test-hooks-first.ts
    getSuiteBody(call, source)  listMembers(body, source)  listMisplacedHooks(members)
    testHooksFirst.create(context)  testHooksFirst.create.CallExpression(node)
rules/testing/testing-library-queries.ts
    getQueryMismatch(node, source)  getQueryTarget(node)  getScreenQuery(node, source)
    isInsideWaitFor(node, source)  testingLibraryQueries.create(context)
    testingLibraryQueries.create[QUERY_ASSERTION](node)  testingLibraryQueries.create[QUERY_ASSERTION].fix(fixer)
    testingLibraryQueries.create[REMOVAL_CALLBACK](node)  testingLibraryQueries.create[REMOVAL_CALLBACK].fix(fixer)
rules/types/no-redundant-optional.ts
    hasAliasedUndefined(node, types)  hasWrittenUndefined(node)  isLocalDeclaration(node, types)
    noRedundantOptional.create(context)  noRedundantOptional.create.inspect(node)
rules/types/no-useless-intersection.ts
    hasMembers(type, types)  isLiteralUnion(node)  isNormalizing(siblings, types)
    listIntersectionIssues(node, types)  noUselessIntersection.create(context)
    noUselessIntersection.create.TSIntersectionType(node)
rules/types/prefer-readonly-static.ts
    preferReadonlyStatic.create(context)  preferReadonlyStatic.create.PropertyDefinition(node)
rules/types/prefer-type-alias.ts
    findRepeatedType(nodes)  preferTypeAlias.create(context)  preferTypeAlias.create.inspect(node)
    preferTypeAlias.create['Program:exit']()
rules/types/prefer-type-guard.ts
    getCast(node)  getComparedValue(node)  getNegatedValue(node)  getSoleReturn(statements)  getTestedValue(node)
    preferTypeGuard.create(context)  preferTypeGuard.create.inspect(node)
rules/types/redundant-type-aliases.ts
    redundantTypeAliases.create(context)  redundantTypeAliases.create.TSTypeAliasDeclaration(node)
rules/utilities/no-default-utility-imports.ts
    noDefaultUtilityImports.create(context)
    noDefaultUtilityImports.create['ImportDeclaration[importKind!="type"]:has(ImportDefaultSpecifier):not(:has(ImportNamespaceSpecifier))'](node)
rules/utilities/no-shallow-clone-mutation.ts
    getCloneCall(target, source)  getDominatingIsolation(prefix, mutation, source)  getFreshIsolation(node, source)
    getNestedMemberRoot(node)  getPriorIsolation(child, prefix, source)
    getStatementIsolation(statement, prefix, source)  hasIsolatedPrefix(target, mutation, source)
    noShallowCloneMutation.create(context)  noShallowCloneMutation.create.inspect(mutation, target)
    noShallowCloneMutation.create['AssignmentExpression, UpdateExpression, UnaryExpression[operator="delete"]'](mutation)
    noShallowCloneMutation.create[MUTATING_CALL](mutation)
rules/utilities/prefer-native-axios.ts
    preferNativeAxios.create(context)  preferNativeAxios.create.CallExpression(node)
    preferNativeAxios.create['MemberExpression[property.name="CancelToken"]'](member)
rules/utilities/prefer-native-jquery.ts
    isJquery(receiver, source)  preferNativeJquery.create(context)
    preferNativeJquery.create['CallExpression[optional=false][callee.type="MemberExpression"][callee.optional=false][callee.computed=false][callee.object.type="Identifier"]'](node)
rules/utilities/prefer-native-lodash.ts
    findNativeReplacement(call, { source, types, year })  getCollectionShape(collection, types)
    getLibraryCall(call, source)  getMessageId(replacement)  getShapedReplacement(method, call, source, types)
    getSyntaxShape(node)  getTypeShape(node, types)  hasCallback(argument, source)  isDirectMember(callee)
    isPatternSearch(argument, source)  preferNativeLodash.create(context)
    preferNativeLodash.create.CallExpression(node)
rules/utilities/require-memoize-key.ts
    getMemoizedFunction(call, source)  isMissingKey(keyFunction)  requireMemoizeKey.create(context)
    requireMemoizeKey.create.CallExpression(node)
rules/variables/no-discarded-postfix.ts
    hasDiscardedUpdate(node, source)  noDiscardedPostfix.create(context)
    noDiscardedPostfix.create.UpdateExpression(node)
rules/variables/no-globals-shadowing.ts
    isShadowing({ name, isUnset })  listFunctionNames(node)  listNameSets(node)  listNames(node)
    listShadowingNames(node)  listVariableNames(node)  noGlobalsShadowing.create(context)
    noGlobalsShadowing.create[':function, VariableDeclarator, CatchClause, AssignmentExpression, UpdateExpression'](node)
    unwrapPattern(node)
rules/variables/no-keyword-declarations.ts
    listKeywordDeclarations(root)  noKeywordDeclarations.create(context)
    noKeywordDeclarations.create['Program:exit'](node)
rules/variables/no-magic-numbers.ts
    value require
    findArrayPattern(node, child)  isCallArgument(node)  isConstantValue(node)  isModuleConstant(declaration)
    isPatternSize(node)  isSplitLimit(node)  noMagicNumbers.create(context)
    noMagicNumbers.create.report.value(descriptor)
rules/variables/no-redundant-assignment.ts
    addReference(reference, frame, flows, source)  addToAssignment(assignment, reference, source)
    buildOutgoing(flow)  getAssignedValues(value, state, scope)  hasSameValues(first, second)
    indexIdentifiers(source, references, definitions)  isExcludedWrite(reference, source)
    isLoopSetup(reference, value, source)  isRepeatedValue(held, assigned)  isReportable(reference, usages, source)
    isRewrite(value, reference)  joinStates(states)  listRedundantWrites(flow, usages, source)
    noRedundantAssignment.create(context)  noRedundantAssignment.create.Identifier(node)
    noRedundantAssignment.create.Program()  noRedundantAssignment.create.onCodePathEnd()
    noRedundantAssignment.create.onCodePathSegmentEnd()
    noRedundantAssignment.create.onCodePathSegmentStart(segment)
    noRedundantAssignment.create.onCodePathStart(codePath)
    noRedundantAssignment.create[':matches(AssignmentExpression, VariableDeclarator[init])'](node)
    noRedundantAssignment.create[':matches(AssignmentExpression, VariableDeclarator[init]):exit']()
    noRedundantAssignment.create['Program:exit']()  recordUsage(usages, variable, frame)  solveFlows(flows)
rules/variables/prefer-immediate-return.ts
    getExitStatement(node)  preferImmediateReturn.create(context)
    preferImmediateReturn.create[IMMEDIATE_RETURN_DECLARATION](declaration)
rules/vue/no-vue-class-components.ts
    hasDecorator(decorators, names, source)  isClassComponent(node, source)  noVueClassComponents.create(context)
    noVueClassComponents.create['ClassDeclaration, ClassExpression'](node)
rules/vue/no-vue-mixins.ts
    noVueMixins.create(context)  noVueMixins.create['ObjectExpression > Property'](node)
rules/vue/no-vue-updated-writes.ts
    getReactiveTarget(node, source)  isChangedEachRun(node, target, source)  isGuardStep(ancestor, child)
    isLoopingWrite(node, source)  isTerminating(statement)  isUpdatedOption(node, source)
    isVolatile(node, target, source)  noVueUpdatedWrites.create(context)
    noVueUpdatedWrites.create.CallExpression(node)  noVueUpdatedWrites.create['Program:exit']()
    noVueUpdatedWrites.create[VUE_OPTION_PROPERTIES](node)
rules/web/disabled-resource-integrity.ts
    disabledResourceIntegrity.create(context)  disabledResourceIntegrity.create[CREATE_SCRIPT_SELECTOR](node)
    getScriptSettings(variable)  isVersionedRemoteUrl(value)  selectIntegrityMessage(settings)
rules/web/dompurify-unsafe-config.ts
    dompurifyUnsafeConfig.create(context)  dompurifyUnsafeConfig.create.CallExpression(node)
    formatListAction(key, value)  formatValueAction(key, value)  isDangerousName(kind, name)
    listUnsafeActions(config)
rules/web/no-any-origin-messages.ts
    isDelegate(listener, event)  isDomReceiver(source, types, node)
    isEventVerified(source, identifier, jqueryEvents)  isInIfStatement(node)
    isMemberVerified(source, member, jqueryEvents)  isNameCompared(source, logical, levels)
    isOriginVerified(source, listener, event)  isUnionVerified(source, member, jqueryEvents)
    isWindow(source, types, node)  noAnyOriginMessages.create(context)
    noAnyOriginMessages.create.checkListener(node, report)  noAnyOriginMessages.create[ADD_LISTENER_SELECTOR](node)
    noAnyOriginMessages.create[ON_MESSAGE_SELECTOR](node)  noAnyOriginMessages.create[POST_MESSAGE_SELECTOR](call)
rules/web/no-client-environment.ts
    getMemberName(member)  listEnvironmentNames(node)  listGlobalEnvironmentReads(source)
    listHostEnvironmentReads(host, source)  listPropertyReads(property, source)
    noClientEnvironment.create(context, [options])  noClientEnvironment.create.MemberExpression(node)
    noClientEnvironment.create.reportPrivateRead(node, publicNames)  noClientEnvironment.create['Program:exit']()
rules/web/no-unsafe-sanitizer-bypass.ts
    getSanitizerProperty(node, source)  isLiteralSanitizerValue(node, source, seen?)
    noUnsafeSanitizerBypass.create(context)  noUnsafeSanitizerBypass.create.CallExpression(node)
rules/web/require-noopener.ts
    requireNoopener.create(context)  requireNoopener.create.getText(node)
    requireNoopener.create[WINDOW_OPEN_SELECTOR](node)
rules/web/require-server-only.ts
    requireServerOnly.create(context)  requireServerOnly.create.Program(node)
    requireServerOnly.create.isRuntimeImport(statement)
types/accessibility.ts
    type HeaderIssue  JsxAttributeValue  PlacedRow  TableBlock  TableCell
types/assertions.ts
    type AssertedValue  Assertion  AssertionChain  AssertionChecks  AssertionComparison  AssertionFinding
    type AssertionKind  AssertionPredicate  AssertionSearch  AssertionStyle  AssertionStyles  CallbackScope
    type ChaiChain  ChainLink  ComparisonAssertion  CompilerNode  ConstantFinding  ExpectCall  MatcherSuggestion
    type OrderedArguments  PlacementState  ThenCall  ThrowAssertion  UncertainPair
types/aws.ts
    type AdminAccess  CdkFinding  CdkIssue  CdkLiteralTarget  CdkPathResult  CdkPropertyCheck  CdkResult  CdkTarget
    type PolicyKeys  PolicyStatement  PublicGrant  StorageIssue
types/control-flow.ts
    type Branch  BranchSet  DecidedVariable  SwitchCasesOptions  TestedName
types/functions.ts
    type CheckedSignature  ParameterNames  PromiseUse  ReturnScope  SwappedPair  TrivialFunctionsOptions
types/plugin.ts
    type CallNode  CheckedType  CounterUpdate  FileContext  FunctionNode  ImportSource  LocalFunction
    type MemberAssignment  MemberCall  PackageFacts  RuleContext  RuleDocs  TypeCategory  TypeChecker  TypeReader
    type VersionCeiling
types/security.ts
    type CallText  ClearTextListener  ClearTextReport  ClientEnvironmentOptions  EscapingSetting  IntegrityMessage
    type MethodCall  RequestDataCall  RequestDataTarget  ScriptSettings  SizedForm  UploadForm
types/structure.ts
    type CommentGroup  ImportBlock  ImportBoundariesOptions  RelativeImport  RenamedValue  RestrictedSyntaxOptions
    type TrivialFilesContext  TrivialFilesOptions
types/testing.ts
    type CalleeChain  EarlyReturnFramework  QueryUse  SimilarTest  SkipFramework  SuiteMember  TableCall  TestCall
    type TestCallee  TestFramework  TestOrigin  TitleScan  UiFrameworks
types/utilities.ts
    type Isolation  LibraryCall  NativeMessageId  NativeReplacement  StateHook
types/variables.ts
    type AssignedValues  AssignmentFrame  GroupRead  KeyWrite  MagicNumbersOptions  NameSet  NamedNode  PathFrame
    type SegmentFlow  ValueState
```

## Website

`docs`

```text
astro.config.ts
    type HastElement  HastText
    value INLINE_STYLESHEET_BYTES  MERMAID_CLASS  MERMAID_FONT  MERMAID_FONT_STYLES  MERMAID_LABEL  MERMAID_SOURCE
    value MERMAID_SOURCE_CLASS  PLAYWRIGHT_CLI
    MERMAID_SOURCE_PLUGIN.element.visit(node)  findMermaidText(node)
    integrations.hooks['astro:build:done']({ dir })  integrations.hooks['astro:config:setup']({ config })
    replaceMermaidMarkers(folder)  vite.build.assetsInlineLimit(filePath, content)
ec.config.mjs
    plugins.hooks.postprocessRenderedBlock({ renderData })  plugins.hooks.postprocessRenderedLine({ renderData })
scripts/audit.ts
    type Failure  Job  PageEvents  Width
    value AUDIT_FOLDER  BUILD_FOLDER  CHROME_MISSING  DOCS_FOLDER  EXCERPT_LENGTH  FIRST_ERROR_STATUS  HOST
    value LOCATION  MISSING_ROUTE  MISSING_STATUS  OK_STATUS  POLL_MILLISECONDS  POOL_SIZE
    value SERVER_TIMEOUT_MILLISECONDS  SIGNAL_EXIT_CODES  TEXT_MINIMUM  VIEWPORTS  failures  routes  values  widths
    auditJobs(jobs, browser, origin)  auditJobs.auditNext()  auditPage(job, browser, origin, index)
    auditServedSite(routes, widths)  auditServedSite.stopOnSignal(signal)  auditSite(origin, routes, widths)
    formatReport(failures, routes, widths)  launchBrowser()  listEventFailures({ statuses, messages }, pageUrl)
    printSummary(failures, routes, widths)  readRoutes(pages)  reservePort()  selectWidths(option)
    waitForServer(origin, server, output)  watchPage(page)
scripts/content.ts
    type MarkdownNode  PageIndex
    value INTEGRATION_TARGETS  NARROW_PHONE_WIDTH  SITE
    auditMarkdown(page, route, links)  checkContent(page, route, index)  checkContent.data.read(selector, attribute)
    checkHeroActions(page, route)  checkIntegrationLinks(page, route)
    checkIntegrationTargets(page, selector, route)  checkLinks(index, routes)
    checkTitles(route, title, socialTitles)  listLinkFailures(index, routes, links, route)
    readMarkdown(text, links)  readMarkdown.visit(node)
scripts/examples.ts
    value MIGRATION_EXAMPLES  PROJECT_FILES
    checkDefaults(root, slug, settings)  checkExamples()  checkMigrationExample()
    prepareExampleProject(root, settings)  writeExampleFiles(root, paths, settings, slug)
scripts/indexnow.ts
    value BUILD_FOLDER  ENDPOINT  KEY_FILE  LOCATION  TIMEOUT_MILLISECONDS
    pingIndexNow()
scripts/interactions.ts
    value CONTENTS  CONTENTS_LISTS  PREVIOUS_LINK  QUICKSTART
    checkActiveHeading(page, target, action)  checkContents(page)  checkCopy(group, id, expected)
    checkInteractions(page, route)  checkNavigation(page)  checkSetup(page)  checkSetup.value.writeText(text)
    checkSidebar(page, route)  checkTableLabels(page)  measureExample(page, id)  waitForLayout(page)
scripts/page-checks.ts
    type ClipAxes
    value PAGE_CONSTANTS  PAGE_FUNCTIONS
    buildPageScript(limits)  checkClipping(element)  checkPage(limits)  describeElement(element)
    detectClipAxes(element, style)  findCutText(element, axes)  isClippedAway(element)
    isInsideClip(element, container)  isLinkInText(element)  isShown(element)  isVisibleText(node, container)
    listBrokenImages()  listClips(element)  listOverlaps(targets)  listPageOverflow()
    listSmallTargets(targets, minimum)  listSmallText(minimum)  listTextParents()  measureFontSize(element)
    measureOverlap(first, second)  measureVisibleBoxes(element)
src/build.ts
    type HastElement  HastTable  MdastNode
    value builtPages
    INLINE_CODE_PLUGIN.element.visit(node, context)  TABLE_SCROLL_PLUGIN.element.visit(node, context)
    TABLE_SCROLL_PLUGIN.mdxJsxFlowElement.visit(node, context)  buildTableBox(table, context)
    buildTagConverters(page)  buildTagConverters.aside(state, node)  buildTagConverters.div(state, node)
    buildTagConverters.pre(_, node)  convertPage(html, url)  filterElements(nodes, isWanted)
    findReleaseTableName(context)  finishPages({ dir })  finishPages.markup.element(button)
    finishPages.markup.element(node)  markPage(page)  nameTable(context, heading, headers)
src/changelog.ts
    changelogLoader.load(context)  readReleaseDates(folder)  splitReleases(text)
src/components/Button.astro
    type Props
    value attributes  chevron  className  classes  href  kind  size
src/components/ChecksTable.astro
    value checksTable
src/components/Chip.astro
    type Props
    value command  text  words
src/components/CopyButton.astro
    type Props
    value label  text
src/components/Icon.astro
    type Props
    value attributes  name  size
src/components/InitCommands.astro
src/components/InlineText.astro
    type Props
    value spans  text
src/components/InstallPill.astro
    type Props
    value first  manager  menuId  options
src/components/Integrations.astro
    type Props
    value groups
src/components/JsonFields.astro
    type Props
    value command  links  tables
src/components/ListRows.astro
    type Props
    value label  more  rest  rows  shown
src/components/PageLink.astro
    type Props
    value className  href
src/components/PathText.astro
    type Props
    value segments  text
src/components/Pill.astro
    type Props
    value state
src/components/ReleaseCover.astro
    type Props
    value cover  covers  loading  version  width
src/components/SetupPromptButton.astro
src/components/StackLogo.astro
    type Props
    value color  hex  name  path  size
src/components/Tile.astro
    type Props
    value alt  art  image  images  loading  size
src/components/frame/FeaturesPanel.astro
src/components/frame/Footer.astro
src/components/frame/Header.astro
    type Props
    value variant
src/components/frame/IntegrationsPanel.astro
src/components/frame/Layout.astro
    type Props
    value canonical  description  image  title
src/components/frame/Lockup.astro
src/components/frame/Menu.astro
src/components/frame/Panel.astro
    type Props
    value id  label
src/components/home/Agents.astro
    value agentsText
src/components/home/Checks.astro
    value commits  fixes
src/components/home/Hero.astro
src/components/home/Install.astro
src/components/home/Intro.astro
    type Props
    value align  art  id  lead  title
src/components/home/Overview.astro
src/components/home/Section.astro
    type Props
    value labelledby
src/components/mocks/AgentSession.astro
    type Props
    value app  request  result  steps
src/components/mocks/Annotation.astro
    type Props
    value after  before  file  finding  line  lines  start
src/components/mocks/CheckRun.astro
    type Props
    value head  label  note  rows  title
src/components/mocks/CommitMessage.astro
    type Props
    value file  finding  label  line  lines
src/components/mocks/ExplainView.astro
    type Props
    value check  command  explanation  parts  rule  terms
src/components/mocks/FileView.astro
    type Props
    value code  label  lang  lineNumbers  marks  numbers
src/components/mocks/FixStream.astro
    type Props
    value command  label  lines  run  state
src/components/mocks/LevelSwitch.astro
    type Props
    value checks  command  label  levels  rows  selected
src/components/mocks/ListWindow.astro
    type Props
    value groups  label  shown  title
src/components/mocks/MockCard.astro
    type Props
    value className  label
src/components/mocks/RuleTree.astro
    type Props
    value agents  first  folders  label  project  rows  rules  settings
src/components/mocks/Runbook.astro
    type Props
    value copyLabel  excerpt  excerptWidth  file  label  numbers  prompt  promptLabel  promptTitle  promptWidth
    value runbook
src/components/mocks/SetupWindow.astro
    type Props
    value configurations  copyLabel  groups  groupsLabel  links  settings  unknown
src/components/mocks/StagedFiles.astro
    type Props
    value files  groups  hook  lists  waiting
src/components/mocks/Timeline.astro
    type Props
    value rows
src/components/mocks/TomlEditor.astro
    type Props
    value code  copyLabel  label  markedKeys  marks  name
src/components/mocks/Window.astro
    type Props
    value copy  file  hasFooter  hasTabs  title
src/components/sections/Columns.astro
    type Props
    value columns  title
src/components/sections/Divider.astro
src/components/sections/ListColumns.astro
    type Props
    value columns
src/components/sections/PageHero.astro
    type Props
    value action  art  lead  title
src/components/sections/Split.astro
    type Props
    value link  mirror  text  title
src/components/starlight/Footer.astro
src/components/starlight/Head.astro
    value title
src/components/starlight/Header.astro
src/components/starlight/MenuFooter.astro
src/components/starlight/MobileMenuToggle.astro
src/components/starlight/OnThisPage.astro
    value title  toc
src/components/starlight/PageTitle.astro
    value description  entry  notice  section  sidebar  title
src/components/starlight/RuleRedirect.astro
    value id  link
src/components/starlight/Sidebar.astro
    value link  pane  place  sidebar  tree
src/components/starlight/TableOfContents.astro
    type Props
    value depth  items
src/components/starlight/TwoColumnContent.astro
    value editUrl
src/components/starlight/theme/Provider.astro
    value choice  choices  isLight  stored  theme
src/components/starlight/theme/Select.astro
    type ThemeSwitch
    ThemeSwitch.connectedCallback()  ThemeSwitch.connectedCallback.applyChoice(choice)
src/config/changelog.ts
    value CHANGELOG_LOADER_NAME  CHANGELOG_PAGES  COMMIT_HASH  COMMIT_LIST  DEVELOPMENT_GUIDES  DEVELOPMENT_NOTICE
    value NOTES_HEADING  RELEASE_HEADING  RELEASE_TABLE_NAMES  RELEASE_TITLES  SENTENCE_END  SITE_VERSION
    value SQL_DEPENDENCIES_VERSION  SUMMARY_SENTENCES  TAG_PREFIX
    getSiteVersion()
src/config/features/mocks.ts
    value ANNOTATION  COMMIT_MESSAGE  DIFF_RUN  EXPLAIN_VIEW  LEVEL_SWITCH  PRE_PUSH  RULE_TREE  SETUP_RUNBOOK
    value STAGED_FILES  WORKFLOW_FILE
src/config/features/pages.ts
    value CHECKS_COLUMN  DOCS_PAGES  FEATURE_PAGES  GUIDES_TITLE  QUICKSTART_LINK
src/config/frame.ts
    value ART_DENSITIES  CHANGELOG_URL  CHIP_BREAK  DOCS_HOME_URL  FEATURES  FILE_GAP  FOOTER_COLUMNS  FOOTER_LABEL
    value FOOTER_LEGAL  HEADER_LABELS  INSTALL_COMMAND_SEPARATOR  INSTALL_LABELS  INSTALL_SECTION  LOCKUP_MARK
    value MARKDOWN_BLOCK_START  MARKDOWN_KEPT_LINE  MARKDOWN_LIST_MARKER  MARKDOWN_UNWRAPPED  MENU_FOOTER_LINKS
    value MENU_LABELS  MOCK_WORD  NOT_FOUND  PILL_LABELS  SETUP_PROMPT  SETUP_PROMPT_LABELS  SKIP_LINK_LABEL
    value TILE_ART_SCALE  TOML_ARRAY_INDENT  TOML_LINE_WIDTH
src/config/home/mocks.ts
    value AGENTS_FILE  AGENT_SESSION  COMMIT_TIMELINE  FIX_STREAM  IGNORE_FILE  SETUP_GROUPS
src/config/home/sections.ts
    value AGENTS_FEATURE  AGENTS_SECTION  CHECKS_FEATURE  CHECKS_SECTION  CONFIGURATIONS  HERO  HERO_ART_WIDTHS
    value HOOKS_FEATURE  INTEGRATIONS_SECTION  OVERVIEW  RECORD_SECTION  SETUP_SECTION  TOOL_LINKS
src/config/icons.ts
    value ICONS  ICON_STROKE_WIDTH  ICON_VIEW_BOX
src/config/integration/pages.ts
    value INTEGRATION_PAGES
src/config/integration/timelines.ts
    value INTEGRATION_TIMELINES
src/config/integrations.ts
    value FIRST_SENTENCE  INTEGRATIONS  INTEGRATION_GROUPS  INTEGRATION_LINKS  INTEGRATION_SECTIONS
    value JAVASCRIPT_TYPESCRIPT_PAGES  LIST_ROWS  RULE_EXCERPT  RULE_FILE_FOLDER  SPLIT_SIDES  checkIdSchema
    value configurationNameSchema  findingSchema  integrationPageSchema  settingValueSchema  settingsTableSchema
    value settingsTablesSchema
src/config/logos.ts
    value CONTRAST_OFFSET  HEX_CHANNEL  HEX_RADIX  LOGOS  LOGO_MIN_CONTRAST  LOGO_TEXT_COLOR  LUMINANCE_WEIGHTS
    value SRGB_CHANNEL_MAX  SRGB_GAMMA  SRGB_LINEAR_LIMIT  SRGB_LINEAR_SLOPE
src/config/markdown-copies.ts
    value MARKDOWN_ASIDE_CLASS  MARKDOWN_CODE_FRAME  MARKDOWN_CODE_TITLE  MARKDOWN_FILE  MARKDOWN_HEADINGS
    value MARKDOWN_OPTIONS  MARKDOWN_PAGE_STATUS  MARKDOWN_SKIPPED  MARKDOWN_TITLE_PROPERTY  MARKDOWN_TRAILING_LINE
    value PAGE_FILE
src/config/reference.ts
    value ALL_FILES_LABEL  ALWAYS_SELECTED_MESSAGE  ANGLE_BRACKETS  BANNED_NAME_MESSAGE  CATEGORY_PLACEHOLDER
    value CHECKS_DESCRIPTION  CHECKS_HEADING  CHECKS_OPENING  CHECK_FIX_MESSAGE  CHECK_NEEDS_LABELS
    value CHECK_RUN_LABELS  CI_BASE_ROWS  COMMANDS_DESCRIPTION  COMMANDS_OPENING  COMMAND_JSON_FIELDS
    value CONDITION_SEPARATOR  CONFIGURATIONS_DESCRIPTION  CONFIGURATIONS_OPENING  CONFIGURATION_GROUPS
    value CONFIGURATION_SUBJECTS  CONFIG_FILES_HEADING  DEFAULTS_HEADING  DEFAULT_OPTION_DESCRIPTION
    value DEFINITION_HEADING  DOCS_SOURCE_NAME  ENVIRONMENT_VARIABLES  ENVIRONMENT_VARIABLES_HEADING
    value ERROR_DESCRIPTIONS  ESLINT_FIX_MESSAGE  EXAMPLE_MESSAGE  EXCEPTIONS_HEADING  EXIT_CODES_HEADING
    value EXIT_CODE_HEADING  GITHUB_BASE_LABELS  GITLAB_BASE_LABELS  GLOBAL_OPTIONS_HEADING  HELP_HEADING
    value IGNORED_PATHS_HEADING  INSTALLED_HEADING  LANGUAGE_PLACEHOLDER  LEVEL_ROWS  LEVEL_SUGGESTION
    value LINT_RULES_HEADING  LISTED_VALUES_LIMIT  LITERAL_CONSTRUCTS  LOCAL_FILES_MESSAGE  MINOR_HEADING_LEVEL
    value MONOREPOS_SCOPE_MESSAGE  NO_CONFIG_MESSAGE  OPTION_FLAG  PAGES_FOLDER  PLUGIN_USAGE  PURPOSE_HEADING
    value REASONED_VALUE_LABEL  REFERENCE_FOLDERS  REFERENCE_IDS_KEY  REFUSED_FORM_LABEL
    value REFUSED_SUPPRESSION_MESSAGE  RULES_OFF_HEADING  RULE_FILES_HEADING  RULE_FILE_HEADING  RULE_TOPICS
    value SCHEMA_TYPE_LABELS  SECTION_HEADING  SELECTED_HEADING  SELF_INSTALL_LABEL  SENTENCE_END  SETS_HEADING
    value SETTINGS_DESCRIPTION  SETTINGS_HEADING  SUBSECTION_HEADING_LEVEL  SUPPRESSIONS_CHECK
    value SUPPRESSION_FORMS_HEADING  TABLE_HEADING_LEVEL  TOOLS_VERSIONS_HEADING  TOP_LEVEL_ANCHOR
    value TOP_LEVEL_HEADING  TYPE_INFORMATION_MESSAGE
src/config/scripts.ts
    value COPY_MESSAGES  COPY_RESET_DELAY  DEFAULT_THEME  HEADER_SCROLL_OFFSET  INSTALL_OPTION_SELECTOR
    value PANEL_CLOSE_DELAY  PANEL_HOVER_QUERY  SCROLL_KEYS  TAB_SELECTOR  THEME_SCHEME_QUERY  THEME_STORAGE_KEY
src/config/setup.ts
    value ADD_COMMANDS  BEFORE_YOU_START  CLI_SPECIFIER  DOCUMENTATION  EVALUATION  EVALUATION_HEADING
    value EVALUATION_PROMPT  EVALUATION_START  GSPOT_PACKAGES  LANGUAGE_PROGRAMS  LLMS_OPENING  MISE_HOST_LIST
    value OVERVIEW  REFERENCE_INDEX  RELEASE_AGE  RELEASE_AGE_EXCLUSIONS  RELEASE_AGE_HEADING  RELEASE_AGE_REFUSALS
    value RELEASE_AGE_SNIPPETS  SETUP  SETUP_RUNBOOK  SUPPORT  SUPPORTED_CONFIGURATIONS
src/config/site.ts
    value CANVAS_COLOR  CODE_LANGUAGE_TITLES  CODE_SEGMENT_CLASS  CODE_SEGMENT_END  CODE_SEGMENT_HYPHEN
    value CODE_SEGMENT_MAX_LENGTH  CODE_THEME  CODE_THEME_LIGHT  CODE_WRAP_CHARACTER  COMMAND_TABLE_PURPOSES
    value DESCRIPTION_META  DOCS_FOOTER_LABELS  EDIT_URL  FAVICON  GIT_LOG_BYTES  GUIDE_GROUPS  GUIDE_LINKS
    value HTML_ESCAPES  HTML_SPECIAL_CHARACTER  INLINE_CODE_SPAN  MERMAID_THEME  MIGRATION_TABLE_NAMES  NPM_URL
    value OPEN_GRAPH  OPEN_GRAPH_CODE  OPEN_GRAPH_HEADING  OPEN_GRAPH_IMAGE_META  OPEN_GRAPH_LINE_BREAK
    value OPEN_GRAPH_MARKUP  OPEN_GRAPH_TABS  PAGE_SOURCES  PAGE_TITLE_ID  RELEASES_URL  REPOSITORY_URL
    value SCROLL_FADE_CLASS  SIDEBAR  SIDEBAR_LOGOS  SITE_ICONS  SITE_TITLE  SOURCE_GROUP  SOURCE_PATTERN_SPECIAL
    value TABLE_BOX_CLASS  TABLE_HEADING_TAGS  THEME_CHOICES  THEME_SWITCH_LABEL  TITLE_DELIMITER
src/content.config.ts
    value collections  configurationNameSchema  guideSchema
    buildDocsSource()  buildDocsSource.load(context)  buildGuideIndex(context)
src/contrast.ts
    measureContrast(color, background)
src/env.d.ts
src/mock-text.ts
    excerptFile(text, { lines, width })  excerptMarkdown(text, { lines, width })  findBlockEnd(viewLines, lines)
    formatSettingsFile({ configurations, tables = {}, level })  formatTomlLine(key, value)
    joinBlockLines(lines, start)  wrapMarkdown(text, width)  wrapWords(text, width)
src/open-graph.ts
    value ART_FOLDER  PLAYWRIGHT_CLI  SANS_FONT  openGraphImages
    planCard(dist, file, assets)  selectCardTopic(file, assets)  writeOpenGraphImages({ dir })
src/page-dates.ts
    buildSitemap(root)  buildSitemap.serialize(page)  findPageTime(pathname, times)  readFileTimes(root)
src/pages/404.astro
src/pages/[integration].astro
    type Props
    value checks  docsColumn  docsHref  docsLabel  examples  examplesLabel  facts  hasLint  integration  lint
    value lintGroups  lintLabel  listColumns  logo  mirrored  name  notice  page  rule  ruleCopyLabel  ruleFile
    value ruleFileLabel  ruleText  sections  settingsFile  settingsLabel  setupText  slug  splits  stage  timeline
    value timelineLabel  timelineRows  timelineText
    getStaticPaths()
src/pages/agents.astro
    value art  columns  docs  heading  lead  prompt  rules  sections  session
src/pages/changelog/[version].astro
    type Props
    value Content  date  description  release  shownDate  summary  version
    getStaticPaths()
src/pages/changelog/index.astro
    value dates  entries  releases  versions
src/pages/checks.astro
    value art  columns  docs  explain  fixes  heading  lead  levels  sections
src/pages/ci.astro
    value annotations  art  changes  columns  docs  heading  lead  pipeline  sections  workflow
src/pages/gspot.schema.json.ts
    GET()
src/pages/hooks.astro
    value art  columns  docs  heading  lead  message  push  sections  staged
src/pages/index.astro
src/pages/llms.txt.ts
    GET()
src/pages/manifest.webmanifest.ts
    GET()
src/pages/setup.md.ts
    GET()
src/reference/checks.ts
    buildCheckIndex()  formatCheckRequirements({ check, programs, needs })  formatCheckRun(reference)
    formatCheckSection(reference)  formatCheckTable(checks)  formatExceptions(reference)  formatRuleTable(reference)
    formatSuppressionComment(suppression)
src/reference/commands.ts
    buildCommandPage()  formatChoices(value)  formatCommand(command)
src/reference/configurations.ts
    buildConfigurationPage(configuration, guides)  buildConfigurationPages(guides)
    formatConfigurationGuide(name, guides)  formatLintRulesOff(configuration)  formatRuleFiles(configuration)
    formatSelection(configuration)  formatToolVersion(configuration, tool)  listInstalledSections(configuration)
    listWrittenFiles(configuration)
src/reference/eslint-plugin.ts
    buildPluginPages()  buildTopicPage(topic, rules)  formatPluginPresets()  formatRuleConfigs(name)
    formatRuleOptions({ schema, defaultOptions })  formatRuleSection(rule)  formatTopicIndex(topic, label, rules)
src/reference/integrations.ts
    type Configuration
    assertSemgrepFinding(finding, selected)  assertSettings(page)  buildIntegrationFacts(slug)
    getTimelineStage(page, selected)  listExamples(page, featured)  listLevelAll(configurations, featured)
    listLintRules(page, configurations)  readAgentRule(configurations)
src/reference/json-output.ts
    buildJsonRows(command, fields, links)  buildJsonTables(command, links?)
src/reference/markdown.ts
    value MARKDOWN_OPTIONS
    buildReferencePage(title, description, body)  buildTableRow(cells)  formatConfigurationLink(name, check?)
    formatHeadingHtml(title, level, anchor)  formatSection(title, body, level?, anchor?)  formatTable(header, rows)
    formatText(text)
src/reference/rule-files.ts
    findRuleConfiguration(target)  readRuleFile(target)
src/reference/settings.ts
    buildSettingHeading(key, kind)  buildSettingsPage()  formatAcceptedValue(accepted)  formatDefaults(variants)
    formatLanguageDefaults(variants)  formatPresence({ required, default: schemaValue, variants })
    formatReasonedValue({ alternatives })  formatScopeSection(node)  formatSetting(node)
    formatSettingKeys(nodes, headingLevel)  formatSettingLink(key)  formatSettingTable(node, headingLevel)
    formatVariantSection(node, headingLevel)  getSettingHeading(key)
src/route-data.ts
    value onRequest
    dropTitleOnlyContents(route)  removeDescriptionBackticks(route)
src/scripts/contents.ts
    type PageContents
    PageContents.connectedCallback()  PageContents.connectedCallback.refresh()
    PageContents.connectedCallback.schedule()  PageContents.disconnectedCallback()
    findActiveHeading(headings, preferred)  isAtAnchor(target, offset, remaining)  readHeadings(contents)
    readMenu(contents)  revealLink(pane, link)  watchMenu(menu, summary, signal)  watchNavigation(signal, select)
    watchNavigation.release(event)
src/scripts/copy.ts
    value status  timers
src/scripts/fade.ts
    value observer
    markOverflow(region)
src/scripts/header.ts
    value header  hover
    openOnHover(trigger, panel)  openOnHover.close(event)  openOnHover.open(event)
src/scripts/install.ts
    selectInstallOption(option, pill)
src/scripts/tabs.ts
    MOVES.ArrowLeft(index, count)  MOVES.ArrowRight(index, count)  MOVES.End(_, count)  MOVES.Home()  selectTab(tab)
src/sidebar.ts
    findSidebarPlace(sidebar, pathname)
src/social-image.ts
    buildSocialImageUrl(pathname, site)
src/types/frame.ts
    type ArtFile  ButtonKind  FeatureLink  FooterColumn  HeaderVariant  IconName  LogoName
src/types/mocks.ts
    type AgentStep  CheckRunRow  CodeLine  FileExcerpt  FileLanguage  FileRow  FixLine  ListGroup  ListRow
    type MockFinding  MockSpan  PillState  SetupExample  SetupGroup  SetupSettings  StagedFile  TimelineDetail
    type TimelineRow  TomlValue
src/types/pages.ts
    type ConfigurationGuide  ContentsHeading  ContentsMenu  Integration  IntegrationFacts  IntegrationPage
    type IntegrationRoute  IntegrationSlug  OpenGraphAssets  OpenGraphCard  PageFailure  PageLimits  PageRule
    type ReferencePage  Release  ReleaseRoute  SidebarEntry  SidebarPlace  TimelineStage
src/types/reference.ts
    type AcceptedSettingValues  CheckNeed  CliReference  CommandReference  JsonField  JsonTable  SectionLinks
    type SettingReference  SettingVariant  Suppression
src/types/sections.ts
    type FeatureCell  FeaturePage  GuideColumn  IntegrationLink  PageLink  SplitSection
```

## Test support

`tests`

```text
config/commands/check.ts
    value ARGUMENT_READING_LIBRARY  AUTHORED_SCRIPT  CANCELLATION_REPORT_CASES  ENVIRONMENT_CHECK
    value FAILED_CHECK_REPORT  FIXED_TEXT  FIXER_FAILURE  INVALID_UTF8_BYTE  LINE_FEED_BYTE  MOVED_PROVIDER
    value NAMING_SCOPE_SETTINGS  NOTES_MARKDOWN  NPM_GSPOT_PACKAGE  PUSH_CHECK_COMMAND  PUSH_INPUT_REFUSALS
    value SIGNAL_EXITS  STAGED_SQL_CHANGES  TEST_VERSION  UNREAD_ARGUMENT_SCRIPTS  UNREPORTED_TEXT
    value UPPERCASE_NOTES_MARKDOWN  UTF16_MARKER_BYTE
config/commands/edits.ts
    value ABSENT_RULE_FILE_SAMPLE  API_LANGUAGE_REASON  COMMAND_VALUE_SETTINGS  DELETION_CASES  DUMP_IGNORE_TABLES
    value EXCLUDED_CONFIGURATION_SETTINGS  INHERITED_CONFIGURATION_SETTINGS  PARENT_CONFIGURATION_SETTINGS
    value REFUSAL_FILES  ROOT_EDITORCONFIG  SCOPE_IGNORE_CASES  SCOPE_REMOVALS  STRING_SETTING_VALUES
config/commands/lookup.ts
    value EXPLAIN_SETTINGS  IGNORED_FILE_REMEDY  LEVEL_OFF_REMEDY  LIST_SCOPE_SETTINGS  MARKDOWNLINT_INSTALLED_FILES
    value PATH_IGNORE  REASON_VALUES  RUFF_SUMMARIES  RULE_OPTIONS  RULE_PACKAGES  RULE_PAGES  SUBFOLDER_UNDO_CASES
    value SYNTAX_CHECK_TABLES  UNKNOWN_RULES  UNKNOWN_SUBJECT_CASES
config/commands/setup.ts
    value COMMENTED_TEMPLATE  CONFIGURATION_CHOICES  CRLF_TEMPLATE  GENERATED_WRITE_MESSAGE  HOOKS_PATH_CASES
    value HOOK_NAMED_SOURCE  NODE_SCRIPT  NON_UTF8_INIT_FILES  SCAN_RUN_REPORT  TEAM_LEFT_OUT  TEAM_TEMPLATE
    value TEMPLATE_SCOPE_FILES  TOOL_ONLY_PACKAGE  UNSELECTED_IGNORE_TEMPLATE
config/configurations/database/postgres/check-constraints.ts
    value CHECK_CONSTRAINT_CASES  CHECK_CONSTRAINT_PASSES
config/configurations/database/postgres/clause-lines.ts
    value CLAUSE_LINE_CASES  CLAUSE_LINE_PASSES  STATEMENT_COMMENT_CASES
config/configurations/database/postgres/comments.ts
    value COMMENT_LAYOUT_CASES  COMMENT_LAYOUT_PASSES
config/configurations/database/postgres/constraint-names.ts
    value CONSTRAINT_NAME_CASES  KEY_RENAMES  LONGER_TABLE  LONGEST_TABLE  LONG_TABLE  ORDERS_PATH
    value ORDERS_WITHOUT_NAMES  SUGGESTED_NAME_SAMPLE
config/configurations/database/postgres/declarations.ts
    value DECLARATION_PASSES  DECLARATION_REPORTS  DROPPED_SCHEMA_CASE  FUNCTION_SETTINGS_CASE  FUNCTION_STATE_CASES
    value SCHEMA_PATH_REPORT  TABLE_COLUMN_CASES  UNDECLARED_FUNCTION_FINDINGS
config/configurations/database/postgres/definer-search-path.ts
    value DEFINER_FUNCTION_SQL  DEFINER_PATH_MESSAGES  DEFINER_REASON_CASES  DEFINER_REASON_MESSAGE  DEFINER_REPAIRS
    value SECURITY_ALTERATIONS
config/configurations/database/postgres/dependencies.ts
    value BODY_CASES  CALLS  CALL_CASES  CHAIN  COLUMN_TYPES  DEPENDENCY_SQL  DYNAMIC_SQL  EXTENSION_SQL
    value FORWARD_SQL  INTO_SQL  INVALID_SAVEPOINT  JOBS  JOB_LIFETIMES  NESTED_SQL  OPERATOR_SIGNATURES
    value OPERATOR_SQL  REPLACED_SQL  REQUEST_HOOK_SQL  SAVEPOINTS  TALLY  TARGETS  TARGET_SQL
    value UNRESOLVED_COLUMN_TYPES  VISIBLE_SQL
config/configurations/database/postgres/dynamic-sql.ts
    value DYNAMIC_SQL_CASES  DYNAMIC_SQL_FINDING
config/configurations/database/postgres/function-headers.ts
    value FUNCTION_HEADER_CASES  FUNCTION_HEADER_PASSES
config/configurations/database/postgres/functions.ts
    value BUMP_FUNCTION_SQL  CLAMP_FINDING_MESSAGE  CLAMP_FUNCTION_SQL  COUNTED_FUNCTION_MESSAGES
    value DOUBLE_FUNCTION_SQL  FRAMED_BLOCKS_MESSAGE  FRAMED_BLOCKS_SQL  FUNCTION_SIZE_FINDINGS
    value FUNCTION_SIZE_LIMITS  FUNCTION_SIZE_SQL  SHORT_FUNCTION_FINDINGS  SMALL_SETTLE_SQL  STANDARD_BODIES
    value TOTAL_FUNCTION_SQL  TRIGGER_FUNCTION_SQL  TWICE_FUNCTION_SQL  TWO_STATEMENT_SQL  UNCOUNTED_FUNCTIONS_SQL
config/configurations/database/postgres/grant-order.ts
    value GRANTS_BANNER  GRANT_ORDER_CASES  GRANT_ORDER_PASSES  GRANT_RUNS_SORTED_SQL  GRANT_RUNS_SQL
    value PRICED_TABLE_SQL
config/configurations/database/postgres/grants.ts
    value CALLER_GRANT_CASES  CHILD_SCOPE_GRANTS  DEFINER_PROMOTE_SQL  GRANT_ALL_STATEMENTS  GRANT_MESSAGE_CASES
    value INVOKER_LABEL_FINDING  INVOKER_LABEL_SQL  PUBLIC_LEVEL_CASES  SWEEP_PROCEDURE_SQL
config/configurations/database/postgres/json-calls.ts
    value JSON_CALL_CASES  JSON_CALL_PASSES  NESTED_JSON_CALLS
config/configurations/database/postgres/lists.ts
    value BODY_EDIT_CASES  BODY_EDIT_SQL  BODY_LAYOUT_EDIT  LIST_LAYOUT_CASES  LIST_LAYOUT_KEPT_SQL
    value LIST_LAYOUT_PASSES  NO_BREAK_SPACE
config/configurations/database/postgres/migration-samples.ts
    value CHECKED_TABLE_SQL  DATABASE_CALL_SQL  DATA_SECTIONS_SQL  LOWERCASE_HEADER_SQL  ORDERED_MIGRATION_SQL
    value ROLE_POLICIES_SQL
config/configurations/database/postgres/migrations.ts
    value CHILD_MIGRATIONS  CHILD_POSTGRES_SCOPE_TABLES  CHILD_SCOPE_MIGRATIONS  CHILD_SCOPE_MIGRATION_PATH
    value COMPOSITE_INDEX_CASES  DRIFT_GUARD_ORDER_SAMPLE  FROZEN_MIGRATION_CASES  FROZEN_MIGRATION_PATHS
    value MIGRATION_FOLDERS  NAME_COLUMN_SQL  ORDER_KEYS  RENAMED_ORDER_KEYS  REPLACEMENT_DRIFT_CASES
    value SQUAWK_MIGRATION_FILES
config/configurations/database/postgres/policies.ts
    value OPEN_CLAUSE_CASES  PLANS_TABLE_SQL  POLICY_EDIT  POLICY_HISTORY_CASES  POLICY_NAME_CASES  POLICY_RENAMES
    value POLICY_SCOPES
config/configurations/database/postgres/rewrite.ts
    value FUNCTION_REWRITES_ACCEPTED  FUNCTION_REWRITES_REFUSED
config/configurations/database/postgres/routines.ts
    value EXPLICIT_EMPTY_SIGNATURE  OMITTED_SIGNATURES  ROLE_DEFAULTS  ROUTINE_LOOKUPS  RUN_DEFINITION
    value RUN_OVERLOADS
config/configurations/database/postgres/schema.ts
    value ADDED_COLUMN_SQL  DATABASE_SCHEMA_CASES  DEFAULT_NAME_CASES  DROPPED_CONSTRAINTS_SQL
    value EQUIVALENT_INDEXES_SQL  LONG_NAMES_SQL  RENAMED_UNIQUE_SQL  UNNAMED_KEYS_SQL
config/configurations/database/postgres/sections.ts
    value COMMENTED_RUN_SAMPLE  ROW_SECURITY_RUN_SQL  ROW_SECURITY_SORTED_SQL  ROW_SECURITY_SUBTYPES_SQL
    value ROW_SECURITY_TABLES_SQL  SECTION_CASES  STATEMENT_SECTIONS  TITLE_CASE_SAMPLE
config/configurations/database/postgres/shape.ts
    value IMMEDIATE_RETURN_FINDING  PARAMETER_CONTROLS  SHAPE_CASES  SHAPE_PASSES  UNUSED_ARGUMENTS
config/configurations/database/postgres/tables.ts
    value TABLE_FINDING_CASES  TABLE_PASSES  TABLE_REFERENCE_CASES
config/configurations/database/postgres/test-runs.ts
    value APP_SEND  CASE_PATH  CASE_REPLACEMENT  CHANGE_ROUTINE  CHILD_RUNS  COMMAND_CALLS  FORWARDED_SQL
    value GUARDED_COMMAND  INCLUDE_FILES  INCLUDE_SQL  INVALID_RUNS  ORDERED_FILES  ORDERED_SETUP  ORDINARY_RUN
    value OWNER_RUNS  PARTIAL_READS  READY_CASE  REPEATED_SETUP  RETURNED_SQL  SETUP_ONLY  SETUP_PATH
    value STATEMENT_ROWS  TEMPORARY_SQL  TEMPORARY_TABLES
config/configurations/database/postgres/triggers.ts
    value CALL_CYCLE  COLUMN_TRIGGER  CONDITIONAL_FIELDS  CYCLE_PATHS  DEFERRED_TRIGGER  DEFERRED_WRITE
    value DELETE_ACTION  FIELD_TRIGGERS  FOREIGN_WRITES  GUARD_FIELDS  MEDIA_FIELDS  NESTED_WRITE  PRICE_ROUTINES
    value RECURSION  REFRESH  SKU_FUNCTION  STOCK_TRIGGER  TRANSITION_FIELD
config/configurations/database/postgres/value-rows.ts
    value VALUE_ROW_CASES  VALUE_ROW_PASSES
config/configurations/framework/expo.ts
    value APP_FOLDERS  EXPO_PACKAGE_JSON  FAILED_DOCTOR_OUTPUT
config/configurations/framework/nextjs.ts
    value AUTHORED_NEXT_ENV  GENERATED_ROUTES  NEXTJS_ROUTE_FILES  ROUTE_TYPES_COMMENT
config/configurations/framework/site.ts
    value ALLOWED_LINKS  BUILD_FOLDER_CASES  GLOB_ASSET_CASES  INVALID_SITEMAP_URLS  PURGECSS_STYLE_CASES
config/configurations/framework/svelte.ts
    value SVELTE_CHECK_FINDINGS  SVELTE_CHECK_OUTPUT  SVELTE_PROJECTS
config/configurations/general/dependencies.ts
    value ALLOWED_GITHUB_REGISTRIES  BUN_PIN_SETTINGS  BUN_SCANNER_KEYS  HOST_LOCKFILE  LOCKFILE_DOWNLOAD_CASES
    value LOCKFILE_HOST_CASES  REGISTRY_SCOPE_RESULTS
config/configurations/general/docs.ts
    value COVERAGE_CHECK_TABLES  DOC_FENCE_PATH_CASES  DOC_TASK_FILES  DOC_TASK_FINDINGS  EXTERNAL_COMMAND_GUIDE
    value MALFORMED_TASK_FILES  MDX_GUIDE  MISE_TASK_SOURCES  MISSING_PATH_CASES  NESTED_GITIGNORE_FILES
    value RELATIVE_PATH_FILES
config/configurations/general/format.ts
    value FORMAT_OVERRIDES_SETTINGS  PRETTIER_OPTIONS_BY_FILE
config/configurations/general/gspot/reasons.ts
    value SUPPRESSION_REASONS  SUPPRESSION_REASON_CASES
config/configurations/general/gspot/suppressions.ts
    value COMPONENT_STYLE_SUPPRESSIONS  CONDITIONAL_SUPPRESSION  ESLINT_SUPPRESSIONS  HTML_VALIDATE_SUPPRESSIONS
    value JSX_COMMENTS  LIMIT_SUPPRESSION_CASES  QUOTED_ESLINT_COMMENTS  STYLELINT_SUPPRESSIONS
    value SUPPRESSION_SYNTAX_CASES
config/configurations/general/gspot/unmatched-paths.ts
    value CHILD_SCOPE_RULE_SAMPLE  EMPTY_IMPORT_RULE_CASES  EXTGLOB_SCOPE_TABLES  FOLDERS_ONLY_RULE_SAMPLE
    value UNMATCHED_PATH_CASES  UNSELECTED_IGNORE_CASES  UNSELECTED_IGNORE_SAMPLE
config/configurations/general/gspot/weakenings.ts
    value APP_RULE_FILES  DOT_FOLDER_RULE_FILES  DOT_FOLDER_RULE_TABLES  GENERATED_WORKFLOW_FILES  IMPORT_RULE_TABLE
    value SHADOWED_IMPORT_RULE_TABLES
config/configurations/general/licenses.ts
    value ALLOWED_PACKAGE_CASES  GPL_PACKAGE  LICENSE_TABLES  LINKED_LOCKFILE  MIT_PACKAGE
config/configurations/general/naming/allowed-names.ts
    value ALLOWED_NAME_FILES  ALLOWED_NAME_LAYOUT  FILE_NAME_CASES  NEXT_PAGE_SOURCE  NUMBERED_FILE_FINDINGS
    value NUMBERED_PREFIX_OVERRIDE  UNUSED_NAME_CASES
config/configurations/general/naming/languages.ts
    value QUALIFIED_FUNCTION_DECLARATION  QUALIFIED_SQL_NAMES  SQL_DECLARATIONS  SQL_SOURCE_NAMES
    value SWIFT_NAMING_LIMITS
config/configurations/general/naming/source-names.ts
    value BASH_SOURCE_NAMES  DECLARATION_CASES  EXPECTED_PYTHON_NAMES  EXPECTED_SWIFT_NAMES
    value EXPECTED_TYPESCRIPT_NAMES  IMPORT_NAME_LINES  JAVASCRIPT_PARAMETER_NAMES  NAME_POSITION_CASES
    value NODE_SCRIPT_IDENTIFIERS  PYTHON_EXTRACTOR_SOURCE  PYTHON_TYPE_SOURCE  REACT_COMPONENT_SOURCE
    value SWIFT_EXTRACTOR_SOURCE  TEST_FILE_EXEMPTIONS  TYPESCRIPT_EXTRACTOR_SOURCE
config/configurations/general/naming/validation.ts
    value ALLOWED_NAME_TABLES  HANDLE_PREFIX_TABLES  HANDLE_ROUTE_IDENTIFIER  HOOK_PREFIX_TABLES
    value IDENTIFIER_DEFAULTS  NAME_WORDS  NAMING_CONFIGURATIONS  NAMING_LIMIT_CASES  NAMING_RULE_CASES
config/configurations/general/prose.ts
    value SCHEDULE_RELEASE_MARKDOWN  VALE_ALERT  VALE_SANDBOX_FILES
config/configurations/general/repository.ts
    value LOCAL_FILE_CASES  LOCAL_FILE_SCOPES
config/configurations/general/secrets.ts
    value COMPONENT_ENVIRONMENT_FINDINGS  COVERED_IGNORE_FILE_SAMPLE  ENVIRONMENT_FUNCTION_EXAMPLE
    value ENVIRONMENT_FUNCTION_FINDINGS  ENVIRONMENT_SCOPE_RESULTS  ENV_ACCESSOR_EXAMPLE  GITLEAKS_SELECTION
    value IGNORE_FILE_CASES  LARGE_NOTES_SAMPLE
config/configurations/general/structure/code.ts
    value FUNCTION_ORDER_CASES  JSCPD_SCOPE_FINDINGS  SWIFT_BARE_BLOCKS  SWIFT_BLOCKS_FIXED  SWIFT_LAYER_RULES
    value UPPERCASE_PYTHON_FILE
config/configurations/general/structure/files.ts
    value CATCH_ALL_RULE_TABLES  CODE_LINE_CASES  LONG_JAVASCRIPT_FILE  LONG_PYTHON_FILE  NESTJS_PREFIX_RESULTS
    value OS_VALUE_SOURCE  PYTHON_ENVIRONMENT_SOURCE  ROUTE_FILE_CASES
config/configurations/general/structure/trivial-functions.ts
    value ACCESSOR_DECLARATIONS  ACCESSOR_FINDINGS  BASH_MAIN_CASES  CALLER_CASES  NESTED_PYTHON_FUNCTIONS
    value PYTHON_ENTRY_POINTS  PYTHON_INTERFACES  SAME_NAME_FORWARDER  SHARED_PYTHON_DECISION  STATEMENT_COUNT_CASES
    value SWIFT_ACCESSORS  TOTAL_MESSAGE  TRIVIAL_FILES  TRIVIAL_FUNCTION_CASES  TWO_STATEMENT_ADVICE
config/configurations/infrastructure/docker.ts
    value COMPOSE_SOURCES  DOCKERIGNORE_CASES  NGINX_COMPOSE  REQUIRED_DOCKERIGNORE  TRIVY_IMAGE_FINDINGS
    value TRIVY_REGISTRY_FAILURE  TRIVY_REPORT
config/configurations/infrastructure/github-actions.ts
    value ACTIONLINT_EXITS  ACTIONLINT_TOOLS  CALLED_WORKFLOW  CALLED_WORKFLOW_REFERENCES  WORKFLOW_SAMPLE
    value WORKFLOW_SHAPE_CASES  WORKFLOW_TEXT_CASES
config/configurations/infrastructure/nginx.ts
    value DYNAMIC_TARGET_CASE  NGINX_EMERGENCY_CASES  NGINX_FAILURE_CASES  NGINX_MOUNT_CASES  NGINX_UPSTREAM_CONFIG
config/configurations/infrastructure/xcode.ts
    value ASSET_SETTING_CASES  ENTITLEMENT_SCOPE_RESULTS  INVALID_RESOURCE_DOCUMENTS  LOGO_CONTENTS  LOGO_IMAGE
    value LOGO_IMAGE_SET  PARTLY_TRANSLATED_STRINGS  SINGLE_FILE_PBXPROJ
config/configurations/language/bash.ts
    value BASH_MAIN  BASH_SAFETY_SAMPLE  BASH_SIZE_CASES  COMMAND_SAFETY_CASES  COUNTED_LOOPS
    value ENVIRONMENT_READER_SCOPE_TABLES  INLINE_SCRIPT_SAMPLE  KSH_CALLER_FILES  KSH_UNREAD_ARGUMENT_SAMPLE
    value LAYOUT_RULE_CASES  LITERAL_FUNCTION_REFERENCES  SCRIPT_LAYOUT_SAMPLE  UNREAD_ARGUMENT_CASES
    value UNUSED_FUNCTION_SAMPLE
config/configurations/language/html.ts
    value BUILT_PAGE_ERRORS  CONDITIONAL_SCRIPT_PAGE  INLINE_SCRIPT_PAGE  SCRIPT_TYPE_CASES  URL_MARKUP_CASES
config/configurations/language/javascript/base-selectors.ts
    value BASE_SELECTOR_SAMPLES  LITERAL_CALLS  MODULE_PACKAGE  REGISTRY_LOOP  STANDALONE_BLOCK_FILES
config/configurations/language/javascript/blocks.ts
    value COMMENTED_MODULE  COMMENTED_MODULE_CASE  COMPONENT_FILES  DRIZZLE_SCOPE_SETTINGS  DUPLICATE_RULE_CASES
    value DUPLICATE_RULE_FILES  DUPLICATE_RULE_OPTIONS_CASE  ENVIRONMENT_CASES  ENVIRONMENT_TABLES
    value ESLINT_RULE_SETTING_CASES  MATCHING_SCOPE_SETTINGS  PORT_SOURCE  TYPED_RULE_PROJECTS
config/configurations/language/javascript/boundaries.ts
    value BARE_FOLDER_RULE_FILES  BARE_FOLDER_RULE_MESSAGE  BARE_FOLDER_RULE_TABLES  BARE_FOLDER_SETTING_CASES
    value COMPONENT_IMPORT_CASES  IMPORT_RULE_CASES  IMPORT_RULE_FILES  IMPORT_RULE_TABLES  MODULE_TSCONFIG
    value OUTSIDE_TEST_FILES  OUTSIDE_TEST_TABLES  OUTSIDE_TEST_TRPC_TABLES  QUOTED_RULE_TABLES
    value REFUSED_IMPORT_SAMPLE  STYLESHEET_IMPORT_CASES  TEST_FILE_MESSAGE  TEST_IMPORT_CASES
    value TEST_IMPORT_RULE_FILES  TEST_IMPORT_RULE_FINDINGS  TEST_IMPORT_RULE_TABLES  TEST_IMPORT_TSCONFIG
    value TRPC_FAILURES  TRPC_FILES  TRPC_IMPORTS  TRPC_MODULES  TRPC_SERVER_CASES  TRPC_SERVER_FILES
    value TRPC_SERVER_FINDINGS  TRPC_SERVER_MESSAGE  TRPC_SERVER_TABLES  TRPC_TYPES
config/configurations/language/javascript/checks.ts
    value ALIAS_PROJECT  ARGUMENT_TYPE_FINDING  AUTHORED_CACHE  DECLARATION_LIBRARY_SAMPLE  EXCLUSION_LIBRARY_SAMPLE
    value FORMAT_SOURCE  IMPORTED_AMBIENT_FILES  JAVASCRIPT_PROJECT_FILES  JSCONFIG_CASES  JSCONFIG_SCOPE_TABLES
    value KNIP_COMPONENT_FILES  KNIP_POINTER_FILES  KNIP_UNUSED_FILES  KNIP_WORKSPACE_FILES  PRIVATE_TYPES_FINDING
    value SCOPE_ALIASES
config/configurations/language/javascript/eslint-files.ts
    value EXTENSIONLESS_SCRIPT_CASES  EXTENSIONLESS_SCRIPT_RULES  EXTGLOB_ESLINT_IGNORE_TABLES  NESTED_ESLINT_FILES
    value NESTED_ESLINT_PATHS  NESTED_ESLINT_RULES  NODE_SCRIPT_CASES  NODE_SCRIPT_FILES  NODE_SCRIPT_RULES
    value NODE_SCRIPT_SOURCE  NODE_SCRIPT_TABLES  TYPED_NODE_SCRIPT  UNLINTED_FILES  WILDCARD_ESLINT_FILES
config/configurations/language/javascript/overrides.ts
    value CONFIGURATION_RULE_OPTIONS  ESCAPED_SCOPE_CONFIGURATIONS  ESLINT_OVERRIDES_SETTINGS
    value FRAMEWORK_RUNTIME_CASES  IGNORE_CASES  PROCESS_UNDEFINED_MESSAGE  RESTRICTED_IMPORT_FINDINGS
    value RESTRICTED_IMPORT_SOURCE  RESTRICTED_ZUSTAND_SOURCE  RUNTIME_GLOBAL_FINDINGS  RUNTIME_OVERRIDE_SETTINGS
    value RUNTIME_OVERRIDE_TABLES  SCOPE_IMPORT_FILES  SCOPE_IMPORT_TABLES  WINDOW_UNDEFINED_MESSAGE
config/configurations/language/javascript/plugins.ts
    value CONFLICTING_LOCAL_PLUGIN_FILES  CONFLICTING_LOCAL_PLUGIN_TABLES  HOST_MODULE  IMPORT_CASES  IMPORT_FILES
    value IMPORT_STYLE_CASES  INDEX_ONLY_REEXPORTS  LEVEL_REEXPORT_CASES  LOCAL_PLUGIN  REEXPORT_CASES
    value ROOT_PARAMETERS  SCOPE_PLUGIN_FILES  SCOPE_PLUGIN_FINDINGS  SCOPE_PLUGIN_TABLES  SUFFIXED_NODE_SCRIPT
config/configurations/language/javascript/selectors.ts
    value CONFIGURATION_SELECTOR_SAMPLES  EXPRESS_SCOPE_FILES  EXPRESS_SCOPE_SETTINGS  JWT_SCOPE_FILES
    value NEXT_CONFIG_FILES  SELECTOR_FILES  SUPABASE_FOLDER_SETTINGS  UNCHECKED_ROUTER_FILES
config/configurations/language/markdown.ts
    value MARKDOWN_FENCE_CASES
config/configurations/language/python.ts
    value CLEAN_PYTHON_MODULE  COVERAGE_FLAG  COVERAGE_OMISSION_CASES  COVERAGE_PROJECT_FILES  DEPTRY_SCOPE_PATHS
    value EVERY_CHECK_IGNORE_TABLES  EXCLUSION_IGNORE_KINDS_TABLES  GOOGLE_DOCSTRING_MODULE  GOOGLE_RETURNS_SOURCE
    value NESTED_DOCSTRING_FUNCTION  NUMPY_DOCSTRING_MODULE  PLACEHOLDER_DOCSTRING_CASES  PYDOCLINT_PROJECT_CASES
    value PYTHON_MODULE_SANDBOX  REQUIREMENTS_FILE_FINDINGS  VULTURE_OUTPUT  VULTURE_SPACED_PATH
config/configurations/language/sql/fix.ts
    value COMMITTED_SQL  CORRECTED_SQL  PROTECTED_MIGRATIONS  PROTECTED_SQL  UNSAFE_SQL_FIXES  UNSPACED_ANY
config/configurations/language/sql/keywords.ts
    value BODY_EXPRESSIONS_COPY  BODY_EXPRESSIONS_FUNCTION  KEYWORD_CASES  KEYWORD_PASSES
config/configurations/language/sql/sqlfluff.ts
    value BODY_EXCLUDED_RULES  BODY_LINT_COPY_LINE  BODY_LINT_FUNCTION  BODY_RULES_SETTINGS  INTO_GAP_FUNCTION
    value POSITIONAL_QUERIES_FUNCTION  ROWS_FROM_JOIN_SQL  SQLFLUFF_CAST_SECTION  SQLFLUFF_MISREAD_CASES
    value SQLFLUFF_OFFSETS  SQLFLUFF_PARAMETERS  SQLFLUFF_STYLE_SECTIONS  SQL_MIGRATION
config/configurations/language/swift.ts
    value ANALYZER_EXIT_CASES  COPIED_SOURCE_FINDING  COVERAGE_LIMIT_CASES  EXAMPLE_TARGET_LIMIT
    value FAILED_BUILD_FINDINGS  PRIVATE_MAIN_FINDING  PRIVATE_OTHER_FINDING  SIMULATOR_DESTINATION
    value SKIP_REASON_CASES  SWIFT_PACKAGE_COVERAGE_FILES  SWIFT_PACKAGE_COVERAGE_TARGETS
    value SWIFT_PROJECT_SELECTION_CASES  SWIFT_TARGET_COVERAGE_OUTPUT  UNUSED_PROPERTY_SOURCE  XCTEST_TABLES
config/configurations/language/toml.ts
    value TOML_INDENT_OVERRIDES
config/configurations/language/typescript.ts
    value ALL_LEVEL_OPTION_FINDINGS  DEFAULT_LEVEL_TSCONFIG  REFERENCE_BUILD_RESULTS  STRICT_OFF_FINDINGS
    value STRICT_TSCONFIG_TEXT
config/configurations/library/tanstack-query.ts
    value UNSTABLE_CLIENT_SAMPLE
config/configurations/library/translations.ts
    value MESSAGE_ARGUMENTS  MESSAGE_LAYOUTS  TRANSLATION_FINDINGS  TRANSLATION_SAMPLE  TRANSLATION_SANDBOX
    value TRANSLATION_TABLES
config/configurations/library/zustand.ts
    value ZUSTAND_FILES
config/configurations/platform/cloudflare.ts
    value CLOUDFLARE_HEADERS  CLOUDFLARE_REDIRECTS  SECURITY_HEADER_CASES
config/configurations/platform/supabase.ts
    value AUTH_HOOK  AVATARS_BUCKET_CONFIG  DENO_PANIC_OUTPUT  HOOK_COLUMN_TYPES  HOOK_DEFAULTS  HOOK_FILE
    value HOOK_GRANT  HOOK_MIGRATION  HOOK_OWNER  HOOK_REVOKE  HOOK_SCHEMA_GRANT  HOOK_SIGNATURES  HOOK_SQL
    value HOOK_TABLE  HOOK_USAGE  HOOK_VIEW  SERVICE_KEY_SETTINGS  STOPPED_DATABASE_OUTPUTS  STORAGE_POLICIES
    value TOKEN_FUNCTION  TWO_BUCKETS  UNEXPLAINED_VERIFY_JWT_FORMS
config/configurations/shared.ts
    value BASH_SANDBOX  BINARY_OUTPUT_HEX  BROKEN_ASSET_CONTENTS  BROKEN_JSON_SAMPLE  BROKEN_TOML_SAMPLE
    value BUN_PROJECT_FILES  CLOUDFLARE_ENV_SOURCE  DATABASE_SCHEMAS  GENERATOR_CASES  IGNORE_SYNTAX_CASES
    value IGNORE_SYNTAX_SECTIONS  LINGUIST_GENERATED_PATTERN  PROJECT_NOTES  SUPABASE_TYPES_OUTPUT  UNTRACKED_NOTES
config/e2e.ts
    value PLUGIN_TYPES_SOURCE  PYTHON_TUTORIAL  SWIFT_CHECK  SWIFT_TUTORIAL
config/engine/outputs.ts
    value ASTRO_CHECK_OUTPUT  ASTRO_CHECK_SUMMARY  CHECK_OUTPUTS  CRASH_TAIL_CASES  EDITORCONFIG_REPORT
    value ESLINT_CRASH  ESLINT_TOOL  FIX_FIELD_CASES  FLAT_JSON_FINDINGS  INVALID_FINDING_REPORTS  LINE_ENDING_CASES
    value NESTED_LIST_FORMAT  NESTED_LIST_OUTPUT  PYJWT_LOCKFILE  SEMGREP_MATCH  SEMGREP_PARSE_ERROR
    value SEMGREP_REFUSED_REPORTS  TWO_LEVEL_FORMAT  TYPE_ERROR_MESSAGE  TYPOS_FINDING_CASES  TYPO_REPORT
    value WINDOWS_ROOT_CASES
config/engine/plan.ts
    value COVERED_PUT_BACK_SAMPLE  EVERY_PATH_IGNORE_TABLES  LAST_FILE_CHANGES  NEXT_INTL_PACKAGE
    value NEXT_INTL_PROJECTS  NODE_REQUIREMENTS  NOTES_IGNORE_TABLES  OPENAPI_SCOPE_SETTINGS  PROJECT_PATH_IGNORES
    value PYTHON_APP_FILES  SCOPE_WIDE_IGNORE_CASES  TSC_PUSH_OPTIONS  TWO_SCOPES_SETTINGS
    value TYPESCRIPT_SCOPES_SETTINGS
config/engine/results.ts
    value PURGE_FUNCTIONS  PURGE_IGNORE  STALE_IGNORES  STALE_IGNORE_FINDING
config/engine/run.ts
    value BANNER_FINDING  BASE_CHECK  BATCH_CHECK  BATCH_FINDINGS  BATCH_IGNORE  BUILT_MODULE  CHILD_SCOPE_SETTINGS
    value CLEANUP_SCRIPT  FAILED_RUN  FILE_LINE_PATTERN  FIXER_CHECK  FIXER_RESULTS  GIT_HOOK_REPORT  GROUPED_CHECK
    value INHERITED_LIMIT_CASE  JSON_FILE_OUTPUT  LFS_POINTER  LINE_FEED_NOTES  LOCATED_CHECK  LOCATED_FINDING
    value LOWERCASE_SELECT_SQL  MISSPELLED_SETTING_NOTE  PYVENV_HOME  REGEX_OUTPUT_CASES  SCOPE_IGNORE_CASE
    value SELECTED_SOURCE  STAGED_BLOB  TOOL_PATTERN_CASES  UNKNOWN_SETTING_CASES  VALUE_ONE_LINE
    value WORKSPACE_SCOPE_CASES
config/generation/builders.ts
    value BIN_FOLDER_START  CI_RULE_CASES  HOOK_CASES  LINUX_PIPELINE  PLAYWRIGHT_RULE_CASES  POSTGRES_RULE_LIMITS
    value POSTGRES_RULE_SETTINGS  RUNTIME_RULE_CASES  SETUP_CASES  START_COMMANDS  TAILWIND_PARENT_RULE
    value TAILWIND_SCOPE_RULE  TESTS_PIPELINE  UNSELECTED_SETTING_RULE
config/generation/carryover.ts
    value CARRYOVER_ROW_CASES  MARKDOWNLINT_FILE_ORDER_SAMPLE  MARKDOWNLINT_SCRIPT_SAMPLE  USER_RULE_READ_SAMPLES
config/generation/configs.ts
    value CONFIG_FORMATS  DEFAULT_EXPORT  EDITED_STYLELINT_PACKAGE  EDITORCONFIG_SETTINGS  EXTGLOB_IGNORE_TABLES
    value IGNORED_CHECK_FILES  IGNORE_LIST_SETTINGS  LANGUAGE_IGNORES  MARKDOWNLINT_SCOPE_TABLES
    value NESTED_PYTHON_SETTINGS  PATH_IGNORE_CASES  PRESERVED_MISE_LOCKFILE  PRETTIER_IGNORE_CASES
    value PRETTIER_IGNORE_SETTINGS  PROJECT_FILES  SWIFT_FORMAT_SETTINGS  SWITCH_CASES  UNPARSED_CONFIGS
    value XCTEST_LINK_FILE_CASES
config/generation/setup.ts
    value DEFAULT_CASES  FORMAT_FILE_CASES  FORMAT_WORKSPACE_FILES  INIT_PIN_CASES  INVALID_CSS
    value PRETTIER_FORMAT_OPTIONS  PRETTIER_KEY_SAMPLE  QUALITY_PACKAGE_FILES  REPLACED_CONFIG_DELETIONS
    value REPLACED_PYPROJECT_TABLES  SCOPE_FORMAT_FILES  SHARED_SETUP_CONFIG  STYLELINT_REPLACEMENT_CASES
    value UNREADABLE_PRETTIER_FILES  WORKSPACE_PYTHON_FILES
config/integration/components.ts
    value ASTRO_PAGE  ASTRO_PAGE_PATH  CLEAN_COMPONENT  CLEAN_SVELTE  COUNTER  EXPO_APP_CONFIG_FINDING  EXPO_SANDBOX
    value REACT_SAMPLE  SVELTE_CASES  SVELTE_SANDBOX  VUE_CASES  VUE_SANDBOX  WEB_TSCONFIG
config/integration/general.ts
    value ANSWER_MODULE  API_TOKEN  AWS_KEY_ID  COMMIT_MESSAGES  COMPONENT_TSCONFIG  DOTENV_LINTER_SAMPLE
    value DRAFT_NOTES  EXCLUSION_COPIES_SAMPLE  EXCLUSION_COPY_SCRIPT  FIXED_SECRET_FILES  HIDDEN_NOTES_FILES
    value HIDDEN_NOTES_FINDINGS  KATEX_ADVISORY  LINK_PAGE  LINK_SCOPE_TABLES  NOTES_FILES  NOTES_FINDINGS
    value NOTES_IGNORE  NPM_PROJECT_FILES  NPM_PROJECT_IGNORES  NPM_PROJECT_ROOT_PACKAGE  NPM_REGISTRY_TOKEN
    value OUTLOOK_EMAIL_FILES  OUTLOOK_EMAIL_IGNORES  OUTLOOK_EMAIL_RULES  PACKAGE_MANAGERS  ROOT_LINK_FILES
    value SECRET_FILES  SECRET_FINDINGS  SEMGREP_SANDBOX  SPELLING_IGNORE_CASES  SPELLING_LOCALE_SETTINGS
    value SPELLING_SANDBOX  SYNCPACK_PACKAGE_FILES  UNSTAGED_PLANS  UNTYPED_MESSAGE_RULES  VALE_SUPPRESSIONS
    value VALE_SUPPRESSION_SETTINGS
config/integration/infrastructure.ts
    value ANSIBLE_CONFIG  ANSIBLE_PLAYBOOK  ANSIBLE_SANDBOX  CHECKOUT_WORKFLOW  COMPOSITE_ACTION  DEBIAN_DOCKERFILE
    value DOCKER_COMPOSE_SAMPLE  DOCKER_SANDBOX  NGINX_INCLUDE_FILES  NGINX_SCOPE_TABLES  NGINX_SERVER
    value OPENAPI_CASES  OPENAPI_DOCUMENT  OPENAPI_SANDBOX  PLUTIL_SAMPLE  REQUIRED_INPUT_WORKFLOW
    value ROOT_USER_DOCKERFILE  TEMPLATE_INJECTION_WORKFLOW  TRIVY_INVALID_CONFIG  TRIVY_SCOPE_RESULTS
    value TRIVY_SCOPE_TABLES
config/integration/javascript.ts
    value BIOME_SAMPLE  COMPILER_SOURCE  CORRECTED_MATH_TEST_SOURCE  COVERAGE_THRESHOLD_MESSAGE  CYCLE_ENTRY
    value DEBUGGER_SAMPLE  ESLINT_SANDBOX  JAVASCRIPT_MODULE  JEST_CONFIG  JEST_COVERAGE_TABLES  JEST_PROJECT_FILES
    value JSCONFIG_SANDBOX  KNIP_FOLDER_FILES  MATH_SOURCE  MATH_TEST_SOURCE  OWN_TYPESCRIPT_RESULTS
config/integration/languages.ts
    value ALL_LEVEL_STYLELINT_TABLES  AUTOPLAY_PAGE  CONTROLLED_PLAYBACK_PAGE  CORRECTED_STYLESHEETS  DIALECT_FIXES
    value DIALECT_SOURCES  EDITORCONFIG_SAMPLES  GUIDE  HOOKS_OFF_SETTINGS  HTML_SANDBOX  LFS_TRACKED_FILES
    value MARKDOWNLINT_TABLES  MARKDOWN_FILES  MDX_FILES  REQUEST_FLOW_IMAGE  SHELLCHECK_DIALECT_FINDINGS
    value STAGED_FORMAT_PATHS  STAGED_FORMAT_SOURCE  STYLESHEETS  SYNTAX_FILES  TAILWIND_FILES  TITLED_DOCUMENT
    value UNCLOSED_SEQUENCE  UNQUOTED_FINDING_PREFIX  UNQUOTED_SCRIPT  UNSTAGED_CORRECTION  YAML_SCOPE_FILES
    value YAML_SCOPE_TABLES
config/integration/postgres.ts
    value LAYOUT_FIXED_SQL  LAYOUT_UNFIXED_SQL  SQUAWK_CHILD_MIGRATION_PATH  SQUAWK_ROOT_MIGRATION_PATH
    value SQUAWK_SCOPE_SETTINGS  UNWRAPPED_MIGRATION_SQL
config/integration/prose.ts
    value AUTHORED_VALE_FILES  COMMENT_SOURCE  CONCRETE_RULE  GOOGLE_RULE_PATH  HEADING_CASE_GUIDE
    value PACKAGE_STYLE_CASES  PROSE_COMMENT_CASES  PROSE_SANDBOX  STRAY_STYLE_PATH  STYLE_CASES
    value SUPPRESSION_COMMENTS  VALE_INI  VERSION_RANGE_SOURCE  VOCABULARY_SOURCE
config/integration/python.ts
    value ARITHMETIC_MODULE  ARITHMETIC_MODULE_PATH  ARITHMETIC_TESTS  BRACKET_SCOPE_FILES  COVERAGE_LIMIT_CASES
    value DOCSTRING_MODULES  EXCLUSION_IGNORE_SAMPLE  PRICING_TESTS  PYTEST_PYPROJECT  PYTEST_SAMPLE  PYTEST_SANDBOX
    value PYTHON_INDEX_CREDENTIALS  PYTHON_SANDBOX  RUFF_FORMAT_CASES  RUFF_FORMAT_SETTINGS
    value RUFF_PARAMETER_LIMIT_CASE  RUFF_SANDBOX  RUFF_SUPPRESSIONS  RUFF_VERSION_CASES  UNUSED_FUNCTION
    value UNUSED_IMPORT_SOURCE  USED_SOURCE  UV_RELEASE_CUTOFF_LINE  VERSION_SOURCE  ZIP_FILE_OPTIONS
config/integration/scripts.ts
    value CLI_REF  CLI_TAG  PLUGIN_REF  PREVIOUS_COMMIT  PUBLISHED_PLUGIN  PUBLISH_REQUEST  RELEASE_COMMANDS
    value RELEASE_READS  RELEASE_REQUEST  STAGE_REQUEST  TEST_COMMIT  UNTAGGED
config/integration/security.ts
    value FASTAPI_CONFIGURATION_CASES  FASTAPI_PROJECT  FASTAPI_SCOPE_SETTINGS  FASTAPI_SOURCE
    value MALFORMED_SEMGREP_RESULTS  PYTHON_LIBRARY_CASES  PYTHON_RULE_SOURCES  REPOSITORY_BASH_RULE
    value REPOSITORY_RULE
config/integration/sites.ts
    value ALT_TEXT_PAGE  BUILT_HTML_SITES  CORRECTED_INDEX_PAGE  INDEX_LINK_FINDING  MISSING_ALT_PAGE
    value NEXTJS_SANDBOX  NEXT_CONFIG_SOURCE  NEXT_LAYOUT  NEXT_PACKAGE  NEXT_PAGE  OUTPUT_CASES
    value REFERENCED_PROJECT_FINDING  REFERENCE_PROJECT_FILES  SELECTOR_FINDING  SITE_SANDBOX  SITE_TRIGGER_BUILD
    value STATIC_SITE_FILES  TWO_SITE_TABLES
config/integration/sql.ts
    value BODY_CONTROLS  BODY_EXPRESSIONS_SQL  BODY_EXPRESSION_FINDINGS  BODY_JOIN_FINDINGS  BODY_JOIN_SOURCE
    value BODY_QUERY_FINDINGS  BODY_QUERY_SOURCE  CORRELATED_LATERAL_SQL  DRIZZLE_COLUMN_FILES  DRIZZLE_META_FILES
    value DRIZZLE_MIGRATION_FILE  DRIZZLE_PROJECT_FILES  FILLING_QUERIES_SQL  INTO_GAP_SQL  KEYWORD_CALLS_SQL
    value ROWS_FROM_SQL  SPECIAL_NAMES_SQL  SQLFLUFF_CONTROLS  SUPABASE_CASES  SUPABASE_SANDBOX
config/integration/sqlfluff.ts
    value BODY_REFERENCES  MULTILINE_FIX  MULTILINE_SQL  OFFSET_FORMS  OFFSET_SQL  PARAMETER_COMPARISONS
    value PARAMETER_SCOPES  PROTECTED_SQL  REFERENCE_SQL  SAVEPOINT_SQL  SQLFLUFF_DIALECT_SETTINGS
    value SQLFLUFF_STYLE_SAMPLES  SQL_FUNCTION_SOURCE  SQL_SANDBOX  WILDCARD_SELECT_SQL
config/integration/swift.ts
    value BLOCK_COMMENT_FINDINGS  BRANCHING_SOURCE  CAST_SWIFT  COMPLEXITY_LEVELS  CORRECTED_PARSER_SOURCE
    value COVERAGE_TARGET_SETTINGS  FORMATTED_DOCS_SOURCE  FORMATTED_INLINE_DOCS  INLINE_COMMENT_FINDINGS
    value LONG_LINE_REASON  PAIR_SIZE_SOURCE  PARAMETER_LIMITS  PARSER_SOURCE  SOURCE_HEADER
    value SPACED_COMMENT_FINDINGS  SWIFTLINT_FILE_LENGTH_CASE  SWIFTLINT_PARAMETER_LIMIT_CASE  SWIFT_DOCS_SOURCE
    value SWIFT_INLINE_DOCS  SWIFT_PACKAGE_CASES  SWIFT_PACKAGE_SANDBOX  SWIFT_SANDBOX  TEST_TARGET_PBXPROJ
    value XCODE_TOOL_PROJECT  XCTEST_COVERAGE_SOURCE  XCTEST_COVERAGE_TESTS  XCTEST_SCOPES
config/integration/typescript.ts
    value ALIAS_PROJECT  ARCHITECTURE_SETTINGS  DOUBLE_SOURCE  KEPT_DECLARATION_FILES  LATER_RULE_CASE
    value PRIVATE_GLOBAL_FINDING  RECEIPT_SOURCE  REFUSED_IMPORT_CASE  SAMPLE_CHECKS  STANDALONE_TYPESCRIPT_FILES
    value STANDALONE_TYPESCRIPT_FINDINGS  TEST_FILE_RULE_CASE  TYPESCRIPT_ALIAS_FILES  TYPESCRIPT_ALIAS_IGNORES
    value TYPESCRIPT_PACKAGE  TYPESCRIPT_SANDBOX  TYPESCRIPT_SCOPES_SANDBOX  UNUSED_FILE_CASE  UNUSED_SOURCE
config/integration/vitest.ts
    value COVERAGE_ZERO_LIMITS  REMINDER_TEMPLATE_EDIT  REMINDER_TEMPLATE_FILES  UNTESTED_SOURCE
    value VITEST_CONFIG_FILES  VITEST_MATH_TEST  VITEST_PROJECT_FILES  VITEST_SOURCE
config/manifests.ts
    value ABSOLUTE_URL  CONFIGURATION_TABLE  EXAMPLE_MANIFEST_FOLDER  MANIFEST_INVARIANT_CASES
config/parsers/code/bash.ts
    value BASH_FUNCTIONS  CONTINUED_TRAP_SOURCE  FORWARDING_CALL_CASES  MKTEMP_CLEANUP_CASES  QUOTED_TRAP_CALLS
    value TRAP_CALLS
config/parsers/code/sql.ts
    value BODY_STATEMENT_CASES  BYTE_LOCATION_SAMPLE  MASKED_SQL  MASKED_SQL_RESULT  MULTIBYTE_INTO
    value NESTED_COMMENT_SQL  PLPGSQL_FUNCTION_SQL  PLPGSQL_LINT_QUERIES  PLPGSQL_TOP_STATEMENTS  PLPGSQL_VARIABLES
    value QUERY_TARGETS  QUERY_VALUES  QUOTED_PSQL_SOURCES  SQL_LANGUAGE_FUNCTION  SQL_REFERENCES
    value TRIGGER_ASSIGNMENTS  UNDECLARED_LOOP_SQL
config/parsers/comments.ts
    value COMMENT_BOUNDARIES  COMPONENT_COMMENTS  DOCSTRING_CASES  EMPTY_COMMENT_COMPONENT  MDX_EXPORT_COMMENT
    value OVERLAPPING_COMMENTS  QUOTED_EMPTY_COMMENTS
config/parsers/formats.ts
    value BLOCK_FORMATS  JSON_KEY_REMOVAL  MALFORMED_BLOCKS  SWIFT_TAG_CASES
config/parsers/projects.ts
    value FIRST_GROUP_SWIFT_PATH  INTERPOLATED_TARGET_PACKAGES  LOCKED_VERSION_CASES  PACKAGE_FIELDS
    value PACKAGE_LINE_CASES  PROJECT_SYNTAX_CASES  SWIFT_DEPENDENCY_CALLS
config/repository/files.ts
    value AUTHORED_EDIT  DOCKERFILE_TAG_CASES  GENERATED_HEADERS  GENERATED_PATH_CASES  JEST_CASES  JEST_PATHS
    value MKDOCS_CASES  NOT_GENERATED  PRISMA_SCHEMA_CASES  RUNTIME_DETECTION_CASES  SHEBANGS  TRACKED_SOURCE
    value TWO_SPACE_JSON_KEY  UNCLOSED_TABLE
config/repository/git.ts
    value ATTRIBUTE_LINES  BINARY_BLOB  CARRIAGE_RETURN_BYTE  DUBIOUS_GIT_ENVIRONMENT  HASH_FORMATS  INDEX_PATH
    value INVALID_BLOBS  INVALID_UTF8_BYTE  LINE_FEED_BYTE  NON_UTF8_COMMITTED_FILE  NTFS_PROTECTION_OFF
    value PUSHED_COMMIT_MESSAGES  SHA1  SHA256  TRAILING_BLOB_CHUNKS
config/repository/projects.ts
    value IGNORED_LOCKFILE  INACTIVE_LERNA_FILES  INVALID_DEPENDENCY_FILES  NESTED_LOCKFILE_RUNNER  NESTED_NEXT_APP
    value NESTED_WORKSPACE_FILES  OPTIONAL_CLI_PIN  OUTSIDE_PATTERNS  OUTSIDE_WORKSPACE_FILES
    value PACKAGE_MANAGER_PIN_CASES  PROJECT_DEPENDENCY_FILES  PROJECT_DEPENDENCY_SCOPES  PROJECT_FILE_FOLDERS
    value PYTHON_DEPENDENCY_CASES  REACT_VUE_PACKAGES  REFUSED_PACKAGE_MANAGER_PINS
    value ROOT_PACKAGE_WITHOUT_DEPENDENCIES  TRACKED_LOCKFILE_PIN  WORKSPACE_FILE_CASES
config/repository/setup.ts
    value COMMITLINT_KEY_SAMPLE  DEFAULT_TASK_RUNS  ESLINT_CONFIG_RUNS  ESLINT_SCRIPT_RUNS  INI_HEADING_CASES
    value JSON_PRE_COMMIT_RUNS  LINKED_RUFF_SECTION  SIMPLE_GIT_HOOKS_PACKAGES
config/settings/parse/scopes.ts
    value FOLDER_GLOB_IGNORE  FORMAT_SCOPE_SETTINGS  NESTED_SCOPE_SETTINGS  OPENAPI_SCOPE_SETTINGS  PATH_ONLY_IGNORE
    value POSTGRES_ORIGIN  POSTGRES_SCOPE_SETTINGS  PROJECT_CHOICES  PROJECT_SCOPE_CASES  PURGECSS_SAFELIST_TABLES
    value SECRET_SCAN_IGNORE  SETTING_PATH_CASES  VALUE_REASON_WORDS
config/settings/parse/text.ts
    value CONFIGURATION_CONFLICTS  CRLF_IGNORE_EDIT  FIELD_COMMENT_CASES  IGNORE_EDIT  INITIAL_SETTINGS
    value LIST_LAYOUTS  SCOPE_SETTING_WRITES  SEMGREP_IGNORE  UNKNOWN_TABLE_FIELDS
config/settings/validation/keys.ts
    value CONFLICT_MESSAGE  INVALID_MARKDOWNLINT_NAMES  SCOPE_CONFIGURATION_SETTINGS  SETTING_RULE_OPTIONS
config/settings/validation/messages.ts
    value INVALID_SETTING_LOCATIONS  KEY_PATH_CASES
config/settings/validation/reasons.ts
    value DUPLICATED_REASON_ERRORS  EMPTY_REASONS  REVIEWED_REASON  RULE_OPTION_REASON_TABLES
    value SWIFT_TARGET_REASON_CASES
config/settings/validation/schema.ts
    value BOUNDARY_IMPORT_RULES  INVALID_LICENSES  ORDERED_IMPORT_RULES  PLUGIN_VERSION_ERROR
    value PLUGIN_VERSION_SETTINGS  PUBLISHED_SCHEMA_CASES  REFUSED_RULE_OPTIONS  REFUSED_SCOPE_PATHS
    value RELATIVE_PATH_GUIDANCE  RULE_FILE_ERRORS  RULE_FILE_SETTINGS  VALID_LICENSES  sqlRun
config/setup/configurations.ts
    value BUILD_SETTINGS_PBXPROJ  CALLER_WORKFLOW  COMMAND_PLAYBOOK  EMPTY_VALE_INI  GROUPED_PBXPROJ
    value IGNORE_FILE_FINDING  LICENSE  LOCAL_PLUGIN_TABLES  NEXT_MESSAGES  NPM_CHECK_IGNORES  PREVIOUS_BYTES
    value README  STYLELINT_PACKAGE_JSON  TYPO  VALE_INSTALLED_FILES  VALE_PACKAGES_INI
config/setup/languages.ts
    value APP_PYPROJECT  BANNER_LINE  BASH_HEADER  BROKEN_IF_SCRIPT  CLEAN_BASH_SCRIPT  CLEAN_SWIFT
    value EMPTY_DEFAULT_SOURCE  GOOGLE_PYPROJECT  GREETING_SOURCE  NAMED_TARGET_SOURCE  NATIVE_TARGET_SOURCE
    value NOQA_BODY_SAMPLE  PYDOCLINT_GOOGLE  PYPROJECT  PYTHON_PROJECT_OPTIONS  STRICT_COMPILER_OPTIONS
    value STRICT_TYPE_FLAGS  SWIFT_LANGUAGE_PACKAGE  SWIFT_PACKAGE  SWIFT_PACKAGE_HEADER  SWIFT_UI_FILES
    value SWIFT_VALUE_SOURCE  TERMS_SOURCE  UNCLOSED_PACKAGES  XCTEST_SOURCE
config/setup/programs.ts
    value CHECK_STAGED_COPY_OPTIONS  CHILD_TIMEOUT_SECONDS  CHILD_WAIT_MILLISECONDS  EXPECT_ARGUMENTS_OPTIONS
    value FAKE_MISE_OPTIONS  FAKE_TOOL_OPTIONS  FIND_TEXT_OPTIONS  GIT_LINE_END  GSPOT_ENVIRONMENT
    value IMPORT_DEPENDENCY_OPTIONS  LARGE_OUTPUT_OPTIONS  MISE_EXEC_VARIABLE  OFFLINE_ENVIRONMENT
    value PAUSING_GIT_OPTIONS  POLL_INTERVAL_MILLISECONDS  REPORT_SWIFT_COVERAGE_OPTIONS  ROOT_LABEL
    value SETUP_ARGUMENTS  SIGNAL_MARKER_OPTION  SITE_BUILD_OPTIONS  SPAWN_DESCENDANT_OPTIONS  STYLELINT_MODULE_PATH
    value TEST_TIMEOUT_MILLISECONDS  UNPINNED_NPM_MESSAGE  WAIT_INTERVAL_MILLISECONDS
config/setup/runner.ts
    value AUTHENTICATION_REQUIRED_MESSAGE  CACHE_FOLDER  CONFIG_FOLDER  GIT_ISOLATION_ENVIRONMENT
    value GSPOT_LAUNCHER_PATH  GSPOT_PACKAGE_SCOPE  MISE_STATE_FOLDER  MISE_TRUST_COMMAND  MISSING_TEST_RUN_FOLDER
    value NPM_PACK_FLAGS  PACKED_PACKAGES_FILE  PACKED_PUBLISH_TIME  REGISTRY_HOST  TEMPORARY_FOLDER
    value TOOL_INSTALL_FOLDER  TOOL_PATHS_FILE
config/setup/sandboxes.ts
    value APP_SCOPE_SETTINGS  AUTHORED_TEXT  BUN_SCANNER_SETTINGS  CHANGED_CONTEXT  EMPTY_TOOL_INSTALL
    value HOOKS_SETTINGS  IGNORED_PATHS  IGNORE_ALL_PATTERN  LFS_ATTRIBUTES  MALFORMED_SETTINGS
    value MEMBERS_MIGRATION_PATH  NESTED_SCOPE_FILES  NPM_INSTALL_FLAGS  PNPM_WORKSPACE  PUSH_CONTENT
    value PUSH_WORKING_TREE  PYTHON_INDEX_NAME  PYTHON_PROJECT_FILES  PYTHON_PROJECT_IGNORES
    value RULE_TESTER_PARSER_OPTIONS  RULE_TESTER_ROOT  SANDBOX_GITIGNORE  SANDBOX_PACKAGES  SANDBOX_PACKAGE_JSON
    value SANDBOX_REMOVAL_REASON  SETTING_REASON  SQL_CASE  SQL_CONSUMER  SQL_FAILURES  SQL_FILES  SQL_FUNCTIONS
    value SQL_HOOK  SQL_PROJECT  SQL_PROVIDER  SQL_SETTINGS  SQL_SETUP  TEAMS_MIGRATION_PATH  TEAMS_TABLE_SQL
    value TYPED_RULE_FILES  TYPED_RULE_FOLDER_PREFIX  TYPED_RULE_TSCONFIG  UV_PROJECT_VARIABLES
config/system.ts
    value BASH_MANIFEST  LINKED_GLOBS  REPLACEMENT_TEXT  STOPPED_CAPTURES  STREAM_FAILURE  VALID_UTF8_TEXT
config/tools/installers.ts
    value CHECKSUM_MISMATCH_LINES  CHECKSUM_MISMATCH_OUTPUT  ESLINT_RELEASE  HELD_PLUGIN_OUTPUT
    value HELD_PLUGIN_SENTENCE  HOLD_ADVICE  HOOK_REPOSITORIES  HUSKY_STUBS  INVALID_UV_SETTINGS
    value NPM_PROJECT_PACKAGE  PLUGIN_PACKAGE_TABLES  PNPM_TYPESCRIPT_LOCK  PREVIOUS_MISE_LOCKFILE
    value PYPROJECT_UV_INDEX  PYTHON_INSTALL_FILES  PYTHON_TOOL_LOCKFILE  PYTHON_TOOL_PROJECT_TEXT  RANGE_PACKAGE
    value REGISTRY_PASSWORDS  SCOPE_REGISTRY_FILES  SCOPE_REGISTRY_RELEASE_URL  STOCK_LFS_PRE_PUSH
    value TOOL_PROJECT_PACKAGES  TYPESCRIPT_PIN_CASES  UV_LOCKFILE_MISMATCHES  UV_LOCKFILE_ORIGINS  UV_TOML
config/tools/npm.ts
    value CREDENTIAL_LOCKFILE  CREDENTIAL_PACKAGE_JSON  CREDENTIAL_TOKEN  LINKED_NODE_FILES  LOCKFILE_REGISTRY
    value LOCKFILE_REGISTRY_CASES  LOCKFILE_SECURITY_CASES  NPMRC_REFUSALS  NPM_PREFIX_ENVIRONMENT
    value ROOT_DEPENDENCIES
config/tools/programs.ts
    value MALFORMED_PACKAGES  NESTED_LOCKFILE_HELP  OUTDATED_TOOL  OUTDATED_TOOL_CASES  PROJECT_TOOL_HELP
    value ROOT_PACKAGE  SYSTEM_PLUGIN_REPORTS  TELLER_NPM_TOOL  UNREADABLE_PACKAGE  VERSION_OUTPUTS
schemas/setup.ts
    value EXPLAIN_OUTPUT_FIELDS  commandFieldsSchema  configurationsListOutputSchema  doctorOutputSchema
    value initOutputSchema  installOutputSchema  pathOutputSchema  pushOutputSchema  runtimePinsSchema
    value scanOutputSchema  settingOutputSchema  settingsEditOutputSchema  settingsListOutputSchema  tsconfigSchema
setup/cli/checks.ts
    value SHIPPED_RUN
    getBuiltInCheck(checkId, selection?)  planSandboxCheck(session, checkId, options?)
    runMigrationCheck(sql, options?)  runSandboxCheck(root, checkId, options?)  runSandboxChecks(sandbox, options)
setup/cli/commands.ts
    value CLI_BIN
    assertRefusalWithoutWrites(root, commandArguments, error)  listFindingRows(report)  parsePassingReport(result)
    parseRunResult(result)  readSuppressionResults(root, paths, reported)
    runGspot(cwd, commandArguments, environment?, options?)  runGspotStep(sandbox, commandArguments)
    runPushCommand(root, commandArguments, stdin)  spawnGspot(cwd, commandArguments, options?)
setup/cli/generated-files.ts
    getManifestTarget(configuration, file)  getRuleFilePath(configuration, file)
    getSandboxConfigPath(session, tool, scopePath?)  readGeneratedFile(settings, path, files)
    writeSandboxFiles(root)
setup/cli/init.ts
    applySandboxInit(root, options?)  planSandboxInit(root, options?)
setup/cli/manifests.ts
    buildConfiguration(name, { tables })  getShippedCheck(checkId)
setup/cli/matchers.ts
    captureRejection(promise)  matchFields(shape)
setup/cli/naming.ts
    readScopeNamingSettings(text, scopePath?)
setup/cli/pipelines.ts
    runPipelineScript(provider, pipeline, options)
setup/cli/samples.ts
    assertCheckSample(sandbox, sample, listChecks?, cleanSource?)  getSampleFix(sample, cleanSource?)
    listReportedChecks(sandbox, sample)  runCheckOnChanges(sandbox, changes)
setup/cli/scripts.ts
    value NOTICE_COMMAND  PIN_QUERIES  RELEASE_COMMAND  pinTimes
    recordRelease(overrides?)  recordRelease.run(program, ...commandArguments)
setup/cli/settings.ts
    value BASH_SYNTAX_CHECK  BASH_SYNTAX_PUSH_CHECK  BASH_SYNTAX_RECORD
    buildSandboxSettings(configurations, options?)  validateSettingsText(text, root?)
setup/cli/sql.ts
    writeSqlProject(root, dialect, source)
setup/cli/supabase.ts
    prepareSupabaseStaleTypes(root, answers, options?)  prepareSupabaseStaleTypes.runCheck()
setup/cli/swift.ts
    prepareSwiftCheck(sandbox, checkId, files?)  redirectCacheFolder()
setup/cli/tools.ts
    buildNpmLockfile(packageManager, pins)  buildNpmToolInstall(session)  buildPythonToolFiles(tool)
    buildToolLockfiles(configurations)  buildToolSearch(root, folder?)  fakeNpmPackage(root, npmPackage)
    fakeNpmTool(root, tool)  fakeToolExecutables(names)  fakeToolExecutables.findVersionPin(command)
    prepareLockedSandbox(root)  prepareMiseLock(resources, lockfile?)  readToolProjectFiles(root, packageManager)
    serveGrammar(request)
setup/eslint/lint.ts
    listLintFindings(eslint, root, files, rules)  listLintMessages(eslint, file, rule)
    prepareEslint(root, options?)  readEslintRules(eslint, files)
setup/eslint/rule-tester.ts
    value commonjsRuleTester  ruleTester  typedRuleTester
    buildTypedRuleTester()  createPackageRoot(manifests)
setup/programs/checks/arguments.ts
    value isEqual  isIncluded  positionals  values
setup/programs/checks/contents.ts
    value paths  reports
setup/programs/checks/dependency.ts
    value isPassing  modulePath  pair  separator  values
setup/programs/checks/eslint-plugin.ts
    value commonjs  findings
setup/programs/checks/replacement.ts
    value paths  replacement  text
setup/programs/checks/search.ts
    value contents  found  positionals  reports  text  values
setup/programs/checks/staged.ts
    value bytes  isExecutable  isIsolated  values
setup/programs/checks/stylelint.ts
    value findings  result  stylelint  stylesheet
setup/programs/fakes/generator.ts
    value output  state
setup/programs/fakes/git.ts
    value call  checkouts  git  own  values
setup/programs/fakes/mise.ts
    value call  own  values
setup/programs/fakes/package-bin.ts
setup/programs/fakes/site-build.ts
    value pairs  values
setup/programs/fakes/swift.ts
    value call  own  values
setup/programs/fakes/tool.ts
    value option  positionals  stopCode  values
    findStopCode()  steps.append(pair)  steps.delete(path)  steps.line(line)  steps.mark(mark)  steps.record(path)
    steps.stderr(text)  steps.stdout(text)  steps.text(text)  steps.write(pair)  steps['stdout-hex'](hex)
    steps['write-hex'](pair)  waitForFiles()
setup/programs/fakes/xcodebuild.ts
    value bundle  exitIndex  isTestRun
setup/programs/processes/assets.ts
    value text
setup/programs/processes/cli.ts
    value call  markedCall  marker  option  runProgram
setup/programs/processes/command.ts
    value commandArguments  program  result
setup/programs/processes/descendant.ts
    value descendant  values
setup/programs/processes/modules.ts
    value modules
setup/programs/processes/output.ts
    value text  values
setup/programs/processes/process-group.ts
    value exitCode
setup/programs/processes/revisions.ts
    value gitFolder  gitFolderOutput  hash  head  headOutput  index  indexed  isHeadKept  nested  reportPath
    value reports  root  timeoutSeconds  workingBytes
setup/programs/processes/sigterm.ts
    value answer  timer
    cleanUp()
setup/programs/processes/startup.ts
    value bin  cliArguments  failure
setup/runner/integration.ts
    value launcherFolder  registry  resources  toolFolders  toolPaths  work
setup/runner/npm-registry.ts
    answerRegistryRequest(request, registry)  buildPackageDocument(packed, tarball)
    runNpmPack(workFolder, declarations)  startNpmRegistry(workFolder, options?)
    startNpmRegistry.server.fetch(request)
setup/runner/prepare.ts
    value paths
    installTestTools()
setup/runner/run-folder.ts
    value REPOSITORY_ROOT  SHARED_GRAMMARS  TEST_RUN_FOLDER
    linkGrammars(cache)  prepareRunFolders(resources)
setup/runner/test-tools.ts
    value folder  pins  session
setup/runner/unit.ts
    value resources
setup/sandboxes/changes.ts
    changeSandbox(sandbox, changes)  changeSandbox.restore()  deleteLeftover(root, path)  listIgnoredFiles(root)
    writeChanges(root, changes)  writeSandboxChanges(sandbox, changes)
setup/sandboxes/create.ts
    createSandbox(plan)  createSharedSandbox(plan)  pinSandboxNpm(root)  prepareInstalledSandbox(root, plan)
    runGspotInit(sandbox, options)  writeSandbox(root, plan)  writeUninstalledSandbox(root, plan)
setup/sandboxes/node-modules.ts
    value FOLDER_LINK_TYPE  testModules  toolModules  workspaceModules
    linkInstalledModules(modulesFolder)  linkPackages(modulesFolder, names)  linkTypeScript(modulesFolder)
    listPackageNames(modulesFolder)
setup/sandboxes/projects/gspot.ts
    value isolatedEnvironment
    createGspotProject()  createGspotProject.offline.run(cwd, commandArguments)
    createGspotProject.online.run(cwd, commandArguments)
setup/sandboxes/projects/python.ts
    createPythonProject(root, options)
setup/sandboxes/repositories.ts
    createGitSandbox(files, options?)  createSqlSandbox(changes?)  prepareNestedRepository(root)
    preparePushRepository(root)
setup/system/environment.ts
    value environment
    overrideEnvironment(variables)  overrideEnvironment[Symbol.dispose]()
    setEnvironmentVariables(environment, changes)
setup/system/fakes.ts
    fakeCommands(match?, spawn?)  fakeCommands[Symbol.dispose]()  fakeExecutableLookup(path)
    fakeExecutableLookup.lookUp(name, options?)  fakePackageFolder(folder)  fakePackageFolder[Symbol.asyncDispose]()
    refuseDownloads()
setup/system/files.ts
    readTree(root)
setup/system/git.ts
    commitAll(cwd, message?)  markExecutable(cwd, path)  readHeadCommit(cwd)
    runGitStep(cwd, commandArguments, environment?)  writeIndexEntries(cwd, source, path, stages)
setup/system/platform.ts
    value isLinux  isMacos  isWindows
    hasLinuxDocker()
setup/system/processes.ts
    captureChild(child)  captureChild[Symbol.asyncDispose]()  interruptCommand(controller, options)  isRunning(pid)
    limitCommand(command, options)  readCommandResult(result, limited)  spawnBlockingCommand(command, options)
    spawnChild(command, options)  spawnCommand(command, options)  waitForExit(pid)  waitForFile(path)
setup/system/programs.ts
    value FAKE_TOOL  REPLACE_COMMAND  SEARCH_COMMAND  SITE_BUILD  programs
    readCallRecords(log)  splitProgramArguments()  writeLauncher(target, command)
    writeProgramCommand(folder, path, program, ...programArguments)
setup/system/terminal.ts
    captureTerminal()  fakeTerminals(terminals)
types/configurations.ts
    type KnipConfig  RuffConfig  ScriptFindingCase  SelectorSample  SizeCase
types/integration.ts
    type GitleaksHistory  IndexedPythonProject  LinkFailure  LinterJsonFinding  NpmProject
types/setup.ts
    type CallRecord  CheckSample  ChildCapture  EslintConfiguration  FindingRow  GithubWorkflow  GitlabPipeline
    type GspotCall  GspotProject  InstalledSandboxPlan  LintFinding  MiseProject  MiseVersion  NpmRegistry
    type PackedPackage  PausedGit  PipelineScriptOptions  PipelineScriptRun  ProcessCapture  ProcessOutput
    type ProgramName  PythonProject  RegistryPackage  SampleFinding  SampleFix  SampleRun  Sandbox  SandboxChanges
    type SandboxPlan  SandboxWrite  StdinOptions  TerminalCapture  ToolProjectFiles  WorkflowStep
```

## Test functions

`tests/suites`

```text
e2e/cli.test.ts
    checkReadOnly(cli, root, commandArguments)  readSqlFiles(root)
e2e/eslint-plugin.test.ts
    assertPluginExports(consumer)
e2e/pre-push.test.ts
    value PAGE_FILE
    prepareExample(installation)  push(hash)
e2e/quickstart.test.ts
    value hasSwiftlintBuild
    assertCommitRejected(root, rule, environment)  runQuickstart(tutorial)
integration/builders/ci.test.ts
integration/builders/hooks.test.ts
integration/commands/check.test.ts
integration/commands/install.test.ts
integration/commands/scan.test.ts
integration/configurations/database/postgres.test.ts
integration/configurations/framework/astro.test.ts
    value installedSandbox
integration/configurations/framework/expo.test.ts
    value installedSandbox
integration/configurations/framework/nextjs.test.ts
    value dependencies  installedSandbox  npmPins
integration/configurations/framework/react.test.ts
    value installedSandbox
integration/configurations/framework/site.test.ts
    value SITE_CHECK_ARGUMENTS  buildSettings  installedSandbox  siteFiles
integration/configurations/framework/svelte.test.ts
    value installedSandbox
integration/configurations/framework/vue.test.ts
    value installedSandbox
integration/configurations/general/commits.test.ts
    value installedSandbox
    assertDraftCheck(root, draft, rules?)  commitInvalidMessage(root)  prepareHookRepository()
    resetHookRepository()
integration/configurations/general/dependencies.test.ts
    writeKatexLockfile(root, version)
integration/configurations/general/docs.test.ts
    assertLinkFailures(root, checkId, failures)  assertTextLinks(root, checkId, target)  server.fetch(request)
integration/configurations/general/format.test.ts
    value STAGED_FORMAT_CHECK_ARGUMENTS  installedSandbox
integration/configurations/general/gspot.test.ts
integration/configurations/general/licenses.test.ts
integration/configurations/general/prose/file-types.test.ts
    value EXAMPLE_STYLE_FOLDER  installedSandbox
integration/configurations/general/prose/styles.test.ts
    value installedSandbox
integration/configurations/general/secrets/dotenv-linter.test.ts
    value installedSandbox
integration/configurations/general/secrets/gitleaks/files.test.ts
integration/configurations/general/secrets/gitleaks/fingerprints.test.ts
    assertSecretFindings(result, output, prefix)  prepareHistory(root)
integration/configurations/general/security/fastapi.test.ts
    value hasSemgrepBuild
integration/configurations/general/security/python-libraries.test.ts
    value hasSemgrepBuild
integration/configurations/general/security/semgrep.test.ts
    value hasSemgrepBuild
    applyStagedSandboxChanges(sandbox, files)
integration/configurations/general/spelling.test.ts
    value installedSandbox
    runTyposCheck(files)
integration/configurations/general/structure.test.ts
    value COUNT_STEPS  DUPLICATED_METADATA  DUPLICATED_PYTHON_LOGIC  LANGUAGE_SETTINGS  SHARED_IMPORTS
    value SHARED_PYTHON_IMPORTS  installedSandbox
integration/configurations/infrastructure/ansible.test.ts
    value ANSIBLE_LINT_CHECK_ARGUMENTS  SHORT_ACTION_PLAYBOOK  hasAnsibleLintBuild
integration/configurations/infrastructure/docker.test.ts
    value installedSandbox
    checkImage(image, config?)  importImage(root, tag, contents)
integration/configurations/infrastructure/github-actions.test.ts
integration/configurations/infrastructure/nginx.test.ts
    value hasGixyBuild
    gspot.run(cwd, commandArguments)
integration/configurations/infrastructure/openapi.test.ts
    value installedSandbox
integration/configurations/infrastructure/xcode.test.ts
integration/configurations/language/bash.test.ts
integration/configurations/language/css.test.ts
    value STYLELINT_CHECK_ARGUMENTS  installedSandbox
integration/configurations/language/html.test.ts
    value installedSandbox
integration/configurations/language/javascript/biome.test.ts
    value installedSandbox
integration/configurations/language/javascript/eslint.test.ts
    value eslintSandbox  strictSandbox
integration/configurations/language/javascript/tsc.test.ts
    value installedSandbox
integration/configurations/language/json.test.ts
    value installedSandbox
    server.fetch()
integration/configurations/language/markdown.test.ts
    value installedSandbox
integration/configurations/language/python/basedpyright.test.ts
    value installedSandbox
integration/configurations/language/python/deptry.test.ts
integration/configurations/language/python/pydoclint.test.ts
    value PYDOCLINT_CHECK_ARGUMENTS  installedSandbox
integration/configurations/language/python/ruff.test.ts
    value installedSandbox
    listScopeRules(report)
integration/configurations/language/python/vulture.test.ts
integration/configurations/language/sql/bodies.test.ts
    value installedSandbox
integration/configurations/language/sql/postgres.test.ts
    value installedSandbox
    lintPostgres(source, ...rules)
integration/configurations/language/sql/style.test.ts
    value installedSandbox
    buildSqlLine(width)
integration/configurations/language/swift/build.test.ts
integration/configurations/language/swift/coverage.test.ts
integration/configurations/language/swift/swiftformat.test.ts
    value hasSwiftformatBuild  installedSandbox
    readFormatFindings(root, code)
integration/configurations/language/swift/swiftlint.test.ts
    value hasSwiftlintBuild  installedSandbox
    prepareSwiftScope(scopePath)
integration/configurations/language/toml.test.ts
    value installedSandbox
    server.fetch()
integration/configurations/language/typescript/default-checks.test.ts
integration/configurations/language/typescript/scopes.test.ts
    value installedSandbox
integration/configurations/language/xml.test.ts
    value installedSandbox
integration/configurations/library/drizzle.test.ts
integration/configurations/library/zod.test.ts
    value installedSandbox
integration/configurations/platform/cloudflare.test.ts
integration/configurations/platform/supabase.test.ts
    value installedSandbox
integration/configurations/testing/jest.test.ts
integration/configurations/testing/pytest.test.ts
    value installedSandbox
integration/configurations/testing/vitest.test.ts
    createVitestProject(tables)
integration/installers/hooks.test.ts
    assertCloneHooks(source, environment)  writeRuntimePins(root)
integration/installers/mise.test.ts
    server.fetch()
integration/installers/npm.test.ts
    value GENERATED_FILES_CHECK_ARGUMENTS
    assertFreshClone({ root, artifacts }, { projectFile, lockfile, lockfilePath })  createNpmProject(packageManager)
    server.fetch(request)  writeNpmProject(options)
integration/installers/python.test.ts
    value pythonIndex  resources
    buildWheelFiles(binary, version)  createIndexedPythonProject(root)  createPythonIndex(workFolder)
    createPythonIndex.server.fetch(request)
integration/installers/vale.test.ts
    value installedSandbox
integration/scripts/notices.test.ts
    createBundle(files)
integration/scripts/publication.test.ts
integration/scripts/release.test.ts
integration/scripts/tasks.test.ts
unit/cli/bin.test.ts
    value STARTUP
unit/cli/commands/add.test.ts
unit/cli/commands/check/annotations.test.ts
unit/cli/commands/check/base.test.ts
    value SETTINGS
    createCommittedRepository(root, branch, files)
unit/cli/commands/check/fixes.test.ts
unit/cli/commands/check/generated-files.test.ts
    value GENERATED_FILES_CHECK_ARGUMENTS
    createRuledSandbox(record?)
unit/cli/commands/check/hash-algorithms.test.ts
    runChangeChecks(format)
unit/cli/commands/check/hooks.test.ts
unit/cli/commands/check/migrations.test.ts
unit/cli/commands/check/push/branches.test.ts
unit/cli/commands/check/push/refs.test.ts
unit/cli/commands/check/push/report.test.ts
    runBrokenPushCheck(root, base, broken)
unit/cli/commands/check/push/shallow.test.ts
unit/cli/commands/check/python.test.ts
unit/cli/commands/check/refusals.test.ts
    createFixableSandbox()
unit/cli/commands/check/report/missing.test.ts
unit/cli/commands/check/report/paths.test.ts
unit/cli/commands/check/report/results.test.ts
    value FINDINGS_TOOL_ARGUMENTS  FINDING_COUNT  VERBOSITY_ARGUMENTS
    assertJsonFindings(root, commandArguments)  createVerbositySandbox(findingsCommand, passingCommand)
unit/cli/commands/check/report/start-command.test.ts
    value CHECK_ARGUMENTS  FAILING_FILES  PATH_WITHOUT_GSPOT
unit/cli/commands/check/rerun.test.ts
    value FIXABLE_CHECK
unit/cli/commands/check/revisions.test.ts
    cancelAtPause(run, marker, signal)  fakePausingGit(folder, options)  prepareStagedCancellation(root)
unit/cli/commands/check/selection.test.ts
    value REPORTING_CHECK
unit/cli/commands/check/signals.test.ts
unit/cli/commands/check/site-build.test.ts
unit/cli/commands/check/skip.test.ts
    value TYPESCRIPT_CHECK
unit/cli/commands/check/staged/narrowed.test.ts
    value CHECKS
    listStagedFindings(root, paths)
unit/cli/commands/check/staged/paths.test.ts
unit/cli/commands/check/staged/snapshot.test.ts
    value SCRIPT_SPACES
    createCaseClashingSandbox()  isCaseFolding()
unit/cli/commands/check/tree.test.ts
unit/cli/commands/doctor/ci.test.ts
unit/cli/commands/doctor/command-checks.test.ts
unit/cli/commands/doctor/hooks.test.ts
unit/cli/commands/doctor/pin.test.ts
unit/cli/commands/doctor/tools.test.ts
    selectExecutableFolder(tool)
unit/cli/commands/edits.test.ts
unit/cli/commands/explain/builtin-rules.test.ts
unit/cli/commands/explain/check.test.ts
unit/cli/commands/explain/configuration.test.ts
unit/cli/commands/explain/explain.test.ts
unit/cli/commands/explain/installed-rules.test.ts
    fakeSwiftlint(answer)
unit/cli/commands/explain/lint-rules.test.ts
    value ruff
    readRulePage(tool, key)  readToolRules(name, specifier)  writeRulePackages(root)
unit/cli/commands/explain/path.test.ts
unit/cli/commands/explain/setting.test.ts
unit/cli/commands/ignore/builtin-rules.test.ts
unit/cli/commands/ignore/coverage.test.ts
unit/cli/commands/ignore/paths.test.ts
unit/cli/commands/ignore/records.test.ts
unit/cli/commands/init/refusals.test.ts
    value UNCOMMITTED_FORMAT_CASES
    prepareUncommittedFormat(root, scenario)
unit/cli/commands/init/report.test.ts
unit/cli/commands/init/selection.test.ts
    listSelectedTools()
unit/cli/commands/init/template.test.ts
unit/cli/commands/init/write.test.ts
unit/cli/commands/install/cleanup.test.ts
unit/cli/commands/install/refusals.test.ts
unit/cli/commands/install/tools.test.ts
    createMarkdownSandbox()
unit/cli/commands/install/writes.test.ts
unit/cli/commands/json-output.test.ts
unit/cli/commands/list.test.ts
unit/cli/commands/remove/reasons.test.ts
unit/cli/commands/remove/scopes.test.ts
unit/cli/commands/remove/settings.test.ts
unit/cli/commands/scan/report.test.ts
    buildSampleReport(checks?)
unit/cli/commands/scan/scan.test.ts
    runScan(root)
unit/cli/commands/set/allowlists.test.ts
unit/cli/commands/set/level.test.ts
unit/cli/commands/set/refusals.test.ts
unit/cli/commands/set/scopes.test.ts
unit/cli/commands/set/values.test.ts
unit/cli/commands/unignore.test.ts
unit/cli/commands/unset.test.ts
unit/cli/configurations/check-registry.test.ts
unit/cli/configurations/database/postgres/checks/access/grants.test.ts
unit/cli/configurations/database/postgres/checks/access/policy-names.test.ts
unit/cli/configurations/database/postgres/checks/access/row-level-security.test.ts
unit/cli/configurations/database/postgres/checks/constraint-names.test.ts
unit/cli/configurations/database/postgres/checks/dependencies/cycles.test.ts
unit/cli/configurations/database/postgres/checks/dependencies/migrations.test.ts
unit/cli/configurations/database/postgres/checks/dependencies/replay.test.ts
unit/cli/configurations/database/postgres/checks/dependencies/test-runs.test.ts
    checkRun(tables, files)
unit/cli/configurations/database/postgres/checks/dependencies/triggers.test.ts
unit/cli/configurations/database/postgres/checks/edited-migrations.test.ts
    value FROZEN_SETTINGS
    apply(path)  change(path)
unit/cli/configurations/database/postgres/checks/foreign-key-indexes.test.ts
unit/cli/configurations/database/postgres/checks/functions/declarations.test.ts
    value SETTINGS
unit/cli/configurations/database/postgres/checks/functions/definer-search-path.test.ts
unit/cli/configurations/database/postgres/checks/functions/dynamic-sql.test.ts
unit/cli/configurations/database/postgres/checks/functions/shape.test.ts
    value SETTINGS
unit/cli/configurations/database/postgres/checks/functions/size.test.ts
unit/cli/configurations/database/postgres/checks/functions/trivial.test.ts
    value SETTINGS
unit/cli/configurations/database/postgres/checks/layout/comment-layout.test.ts
    value MIGRATION  SETTINGS
unit/cli/configurations/database/postgres/checks/layout/grant-order.test.ts
    value SETTINGS
unit/cli/configurations/database/postgres/checks/layout/list-layout.test.ts
    value MIGRATION  SETTINGS
unit/cli/configurations/database/postgres/checks/layout/rewrite.test.ts
    value MIGRATION
    fixBodyEdit(written, form)
unit/cli/configurations/database/postgres/checks/layout/sections.test.ts
    value SETTINGS
unit/cli/configurations/database/postgres/checks/layout/statement-layout.test.ts
    value MIGRATION  SETTINGS
unit/cli/configurations/database/postgres/checks/migration-order.test.ts
    value FROZEN_SETTINGS
unit/cli/configurations/database/postgres/checks/migrations.test.ts
    listActiveChecks(path)
unit/cli/configurations/database/postgres/checks/schema.test.ts
    buildMigratedSchema(texts)  readSchema(check, scope?)
unit/cli/configurations/database/postgres/generate.test.ts
unit/cli/configurations/framework/expo.test.ts
    prepareExpoApps(result)  prepareExpoApps[Symbol.asyncDispose]()
unit/cli/configurations/framework/nestjs.test.ts
unit/cli/configurations/framework/nextjs/checks.test.ts
    fakeNextjsBuild(command, options, routesSeen)  fakeNextjsCommands(spawn)  prepareNextjsBuild(root, scopePath)
unit/cli/configurations/framework/nextjs/generate.test.ts
unit/cli/configurations/framework/react-dom/checks.test.ts
unit/cli/configurations/framework/react-dom/generate.test.ts
unit/cli/configurations/framework/site/checks/build.test.ts
    value TOOL_BUILD_SETTINGS
    readBuiltFiles(root, links)
unit/cli/configurations/framework/site/checks/html-validate.test.ts
unit/cli/configurations/framework/site/checks/purgecss.test.ts
unit/cli/configurations/framework/site/checks/sitemap.test.ts
unit/cli/configurations/framework/site/checks/unused-assets.test.ts
    prepareAssetRepository(resources, files)
unit/cli/configurations/framework/site/generate.test.ts
unit/cli/configurations/framework/svelte/checks.test.ts
    runSvelteCheck(stdout, options?)
unit/cli/configurations/framework/svelte/generate.test.ts
unit/cli/configurations/general/agents.test.ts
unit/cli/configurations/general/commits/checks.test.ts
    checkMessage(message, commentChar?)
unit/cli/configurations/general/commits/generate.test.ts
unit/cli/configurations/general/dependencies/bunfig.test.ts
unit/cli/configurations/general/dependencies/checks/lockfiles.test.ts
unit/cli/configurations/general/dependencies/checks/osv-scanner.test.ts
unit/cli/configurations/general/dependencies/checks/package-manager-pin.test.ts
unit/cli/configurations/general/dependencies/checks/stale-lockfile.test.ts
unit/cli/configurations/general/docs/missing-paths.test.ts
    value DOCS_SETTINGS  DOC_TASK_SCOPES
unit/cli/configurations/general/docs/version-strings.test.ts
unit/cli/configurations/general/format.test.ts
unit/cli/configurations/general/gspot/conflicting-configs.test.ts
unit/cli/configurations/general/gspot/detected-configurations.test.ts
    listDetectedNames(root)
unit/cli/configurations/general/gspot/generated-files.test.ts
unit/cli/configurations/general/gspot/suppressions.test.ts
unit/cli/configurations/general/gspot/unmatched-paths.test.ts
unit/cli/configurations/general/gspot/weakenings/base.test.ts
unit/cli/configurations/general/gspot/weakenings/changes.test.ts
    listWeakeningRules(root)
unit/cli/configurations/general/gspot/weakenings/reasons.test.ts
unit/cli/configurations/general/licenses.test.ts
    runLicenseCheck(root, packages, lockfile?)
unit/cli/configurations/general/naming/checks/allowed-names.test.ts
unit/cli/configurations/general/naming/checks/identifiers.test.ts
unit/cli/configurations/general/naming/checks/languages.test.ts
unit/cli/configurations/general/naming/checks/paths.test.ts
unit/cli/configurations/general/naming/checks/settings.test.ts
unit/cli/configurations/general/naming/checks/source-names.test.ts
    listIdentifiers(file, source, language)
unit/cli/configurations/general/naming/checks/validation.test.ts
    settings.limitLookup()
unit/cli/configurations/general/naming/words.test.ts
unit/cli/configurations/general/prose/checks.test.ts
    openValeSandbox(resources)
unit/cli/configurations/general/prose/generate.test.ts
unit/cli/configurations/general/repository.test.ts
    createLocalFileProject(paths)  run(staged)
unit/cli/configurations/general/secrets/environment.test.ts
unit/cli/configurations/general/secrets/gitleaks.test.ts
    openGitleaksSession(root, resources, { code = 0, stdout = '[]' }?)
unit/cli/configurations/general/security.test.ts
unit/cli/configurations/general/spelling.test.ts
unit/cli/configurations/general/structure/bare-blocks.test.ts
unit/cli/configurations/general/structure/empty-folders.test.ts
    run(paths)
unit/cli/configurations/general/structure/environment-readers.test.ts
unit/cli/configurations/general/structure/file-folder-clashes.test.ts
unit/cli/configurations/general/structure/function-order.test.ts
unit/cli/configurations/general/structure/import-rules/python.test.ts
unit/cli/configurations/general/structure/import-rules/swift.test.ts
unit/cli/configurations/general/structure/import-rules/uncovered-files.test.ts
unit/cli/configurations/general/structure/jscpd.test.ts
    listImportCloneFindings(body, lines)  prepareDuplicationSandbox(resources)
unit/cli/configurations/general/structure/lone-files.test.ts
unit/cli/configurations/general/structure/long-files.test.ts
unit/cli/configurations/general/structure/pass-through-folders.test.ts
unit/cli/configurations/general/structure/shared-prefixes.test.ts
unit/cli/configurations/general/structure/trivial-functions.test.ts
unit/cli/configurations/generator-outputs/cloudflare.test.ts
    fakeWranglerTypes(source)
unit/cli/configurations/generator-outputs/generators.test.ts
    prepareGeneratorProject(root, scenario)
unit/cli/configurations/generator-outputs/openapi.test.ts
unit/cli/configurations/generator-outputs/outputs.test.ts
unit/cli/configurations/generator-outputs/supabase.test.ts
unit/cli/configurations/ignores.test.ts
unit/cli/configurations/infrastructure/ansible.test.ts
unit/cli/configurations/infrastructure/docker.test.ts
    buildAllowlistCases()  scanImages(root, stdout, resources)
unit/cli/configurations/infrastructure/github-actions.test.ts
unit/cli/configurations/infrastructure/nginx.test.ts
unit/cli/configurations/infrastructure/openapi.test.ts
unit/cli/configurations/infrastructure/xcode.test.ts
unit/cli/configurations/language/bash/checks/function-size.test.ts
    buildNestedConditions(depth)  buildSizeCases()
unit/cli/configurations/language/bash/checks/inline-scripts.test.ts
unit/cli/configurations/language/bash/checks/safety.test.ts
unit/cli/configurations/language/bash/checks/script-layout.test.ts
unit/cli/configurations/language/bash/checks/shellcheck.test.ts
    runShellcheck(files)
unit/cli/configurations/language/bash/checks/unread-arguments.test.ts
unit/cli/configurations/language/bash/checks/unused-functions.test.ts
unit/cli/configurations/language/bash/generate.test.ts
unit/cli/configurations/language/css.test.ts
    value stylelint
    lintCssModule(overrides)  listReportedRules(codeFilename)
unit/cli/configurations/language/html/checks.test.ts
unit/cli/configurations/language/html/generate.test.ts
    listRules(source)
unit/cli/configurations/language/javascript/aliases.test.ts
unit/cli/configurations/language/javascript/checks/biome.test.ts
unit/cli/configurations/language/javascript/checks/knip.test.ts
unit/cli/configurations/language/javascript/checks/tsc.test.ts
    prepareJsconfigScopes(root)
unit/cli/configurations/language/javascript/eslint/blocks/base/jsdoc.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/base/levels.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/base/rule-tables.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/boundaries/components.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/boundaries/externals.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/boundaries/levels.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/boundaries/refusals.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/boundaries/stylesheets.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/boundaries/test-files.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/boundaries/trpc.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/configurations.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/imports.test.ts
    eslint.fix({ ruleId })  fix.fix({ ruleId })
unit/cli/configurations/language/javascript/eslint/blocks/limits.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/local-plugins.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/manifests.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/package-json.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/runtimes.test.ts
unit/cli/configurations/language/javascript/eslint/blocks/selectors/planning.test.ts
    value SUPABASE_FOLDER_FILES
    listFindings(dependencies)
unit/cli/configurations/language/javascript/eslint/blocks/selectors/samples.test.ts
    listSelectorLines(eslint, root, sample)
unit/cli/configurations/language/javascript/eslint/blocks/structure.test.ts
unit/cli/configurations/language/javascript/eslint/files.test.ts
    buildExpectedFindings(cases)
unit/cli/configurations/language/javascript/eslint/generate.test.ts
unit/cli/configurations/language/javascript/eslint/plan.test.ts
unit/cli/configurations/language/javascript/eslint/serialize.test.ts
    parseScopeShape(scopePath)
unit/cli/configurations/language/javascript/files/eslint-fixes.test.ts
unit/cli/configurations/language/javascript/files/eslint-functions.test.ts
unit/cli/configurations/language/javascript/files/eslint-import-cycles.test.ts
unit/cli/configurations/language/javascript/generate.test.ts
unit/cli/configurations/language/javascript/jsconfig.test.ts
    host.onUnRecoverableConfigFileDiagnostic()
unit/cli/configurations/language/javascript/knip.test.ts
    linkKnip(root)  listKnipFindings(root, rule)  writeKnipProject(root, settings, files)
unit/cli/configurations/language/javascript/sources.test.ts
unit/cli/configurations/language/json.test.ts
unit/cli/configurations/language/markdown.test.ts
unit/cli/configurations/language/python/checks/deptry.test.ts
    readFirstPartyPackages(settings, pyproject, sources)  runFakeDeptry(root)
unit/cli/configurations/language/python/checks/function-size.test.ts
unit/cli/configurations/language/python/checks/pip-installs.test.ts
unit/cli/configurations/language/python/checks/placeholder-docstrings.test.ts
unit/cli/configurations/language/python/checks/pydoclint.test.ts
    readPydoclintCommands(root)  writePydoclintProject(root, files, settings?)
unit/cli/configurations/language/python/checks/vulture.test.ts
unit/cli/configurations/language/python/generate.test.ts
unit/cli/configurations/language/sql/checks.test.ts
    runFakeSqlfluff(root, bodyFindings)
unit/cli/configurations/language/sql/fix.test.ts
    sqlfluffOutput(files)
unit/cli/configurations/language/sql/keywords.test.ts
unit/cli/configurations/language/sql/sqlfluff-input.test.ts
unit/cli/configurations/language/swift/checks/build.test.ts
unit/cli/configurations/language/swift/checks/cache/planning.test.ts
    createLockedFolder()
unit/cli/configurations/language/swift/checks/cache/runs.test.ts
unit/cli/configurations/language/swift/checks/periphery.test.ts
unit/cli/configurations/language/swift/checks/security.test.ts
unit/cli/configurations/language/swift/checks/skip-reasons.test.ts
unit/cli/configurations/language/swift/checks/swiftlint-analyze.test.ts
unit/cli/configurations/language/swift/checks/tests.test.ts
    writeXcodeProject(sandbox, options)
unit/cli/configurations/language/swift/generate.test.ts
unit/cli/configurations/language/swift/periphery.test.ts
unit/cli/configurations/language/swift/swiftformat.test.ts
unit/cli/configurations/language/toml.test.ts
unit/cli/configurations/language/typescript/checks.test.ts
unit/cli/configurations/language/typescript/generate.test.ts
    eslint.fix({ ruleId })
unit/cli/configurations/language/yaml.test.ts
unit/cli/configurations/library/drizzle.test.ts
unit/cli/configurations/library/tanstack-query.test.ts
unit/cli/configurations/library/testing-library.test.ts
unit/cli/configurations/library/translations.test.ts
unit/cli/configurations/library/zustand.test.ts
unit/cli/configurations/platform/cloudflare.test.ts
unit/cli/configurations/platform/supabase/checks/deno.test.ts
    prepareDenoSession(root)
unit/cli/configurations/platform/supabase/checks/hook-dependencies.test.ts
    checkHook(sql, project?)
unit/cli/configurations/platform/supabase/checks/service-role-key.test.ts
unit/cli/configurations/platform/supabase/checks/stale-types.test.ts
unit/cli/configurations/platform/supabase/checks/storage-policies.test.ts
unit/cli/configurations/platform/supabase/checks/verify-jwt.test.ts
unit/cli/configurations/platform/supabase/generate.test.ts
unit/cli/configurations/syntax.test.ts
unit/cli/configurations/testing/jest.test.ts
unit/cli/configurations/testing/pytest.test.ts
    runPytest(root, scopePath)
unit/cli/configurations/tsc.test.ts
unit/cli/engine/copies/dependencies.test.ts
unit/cli/engine/copies/files.test.ts
unit/cli/engine/copies/folders.test.ts
    _creation.apply(target, receiver, callArguments)  selectCheckCode()  selectCheckCode.check()
unit/cli/engine/copies/revision.test.ts
unit/cli/engine/outputs/formats.test.ts
    value ESLINT_PATH_CASES  ROOT  ROOT_FOLDERS
unit/cli/engine/outputs/json.test.ts
unit/cli/engine/outputs/knip.test.ts
unit/cli/engine/outputs/osv-scanner.test.ts
    readFindings(advisories, groups?)
unit/cli/engine/outputs/semgrep.test.ts
unit/cli/engine/outputs/text.test.ts
unit/cli/engine/outputs/typos.test.ts
unit/cli/engine/plan/checks.test.ts
unit/cli/engine/plan/coverage.test.ts
    value TWO_WORDS
unit/cli/engine/plan/files/selection.test.ts
    paths(id)
unit/cli/engine/plan/files/triggers.test.ts
    replaceChildScopeChecks(session)
unit/cli/engine/plan/skips.test.ts
unit/cli/engine/plan/test-scopes.test.ts
unit/cli/engine/plan/tools.test.ts
unit/cli/engine/results.test.ts
unit/cli/engine/rules.test.ts
unit/cli/engine/run/checks/built-in.test.ts
    result.check()
unit/cli/engine/run/checks/docker.test.ts
unit/cli/engine/run/checks/fixes.test.ts
unit/cli/engine/run/checks/progress.test.ts
    running.onProgress(progress)
unit/cli/engine/run/checks/results.test.ts
    failingCode.check()  options.selectCheckCode()  selectCheckCode()  selectCheckCode.check()
unit/cli/engine/run/checks/written-files.test.ts
unit/cli/engine/run/fixes/copies.test.ts
    value FIXER_SETTINGS
unit/cli/engine/run/fixes/passes.test.ts
unit/cli/engine/run/fixes/processes.test.ts
    value PROCESS_LIMIT
unit/cli/engine/run/fixes/results.test.ts
    value FIXER  FIXER_SETTINGS
    planFixer(root, fixArguments)
unit/cli/engine/run/prerequisites.test.ts
    createDependencyEntry(kind, modules, root)
unit/cli/engine/run/progress.test.ts
unit/cli/engine/run/report.test.ts
unit/cli/engine/run/tool-runs/batches.test.ts
    value PROCESS_LIMIT
unit/cli/engine/run/tool-runs/check/copies.test.ts
unit/cli/engine/run/tool-runs/check/dashed-files.test.ts
unit/cli/engine/run/tool-runs/check/errors.test.ts
unit/cli/engine/run/tool-runs/check/scopes.test.ts
unit/cli/engine/run/tool-runs/configs.test.ts
    planMarkdownlint(root)
unit/cli/engine/run/tool-runs/failures.test.ts
unit/cli/engine/run/tool-runs/launch.test.ts
unit/cli/engine/run/tool-runs/output/crashes.test.ts
unit/cli/engine/run/tool-runs/output/failed-runs.test.ts
unit/cli/engine/run/tool-runs/output/findings.test.ts
unit/cli/engine/run/tool-runs/output/tool-patterns.test.ts
unit/cli/engine/run/tool-runs/placeholders.test.ts
    value GENERATE_ARGUMENTS  PROCESS_LIMIT
    openListSettingSession(root, placeholder)
unit/cli/engine/session.test.ts
    runFixingSession()  runFixingSession.selectCheckCode()  runFixingSession.selectCheckCode.check(fixed)
    runFixingSession.selectCheckCode.check[Symbol.dispose]()
unit/cli/generation/builders/agents.test.ts
    buildAgentsBody(files)  listIndexPaths(block)
unit/cli/generation/builders/ci/installs.test.ts
    value uv
unit/cli/generation/builders/ci/workflows.test.ts
    key(node, version)
unit/cli/generation/builders/hooks.test.ts
unit/cli/generation/builders/rule-files.test.ts
    value PLACEHOLDER_RULES
    selectGuideContents(text, level)
unit/cli/generation/configs/build.test.ts
unit/cli/generation/configs/ignores.test.ts
unit/cli/generation/configs/owned.test.ts
unit/cli/generation/configs/pointers.test.ts
unit/cli/generation/generate.test.ts
    parseConfig(text, path)  parseConfig.parsers['.mjs'](text, path)  parseConfig.parsers['.toml'](source)
    parseJson(text, path)  parseModule(text, path)  parseSectionFile(text, path)
unit/cli/generation/report.test.ts
unit/cli/generation/setup/carryover/installed-rules.test.ts
    compareEslintRules(printed, config)
unit/cli/generation/setup/carryover/pyright.test.ts
unit/cli/generation/setup/carryover/rows.test.ts
unit/cli/generation/setup/carryover/ruff.test.ts
unit/cli/generation/setup/carryover/rules.test.ts
unit/cli/generation/setup/conflicts.test.ts
    assertFileKept(root, path, previous)
unit/cli/generation/setup/defaults.test.ts
unit/cli/generation/setup/file-plan.test.ts
unit/cli/generation/setup/format/editorconfig.test.ts
unit/cli/generation/setup/format/overrides.test.ts
unit/cli/generation/setup/format/prettier.test.ts
    planScopeFormats(root)
unit/cli/generation/setup/planner.test.ts
unit/cli/generation/setup/report.test.ts
unit/cli/generation/stale.test.ts
    expectSettled(root)  listStaleAgentsRows(root, change)
unit/cli/generation/write.test.ts
unit/cli/main.test.ts
unit/cli/manifests/read.test.ts
    listMissingChecksums({ name, builds, installers: { mise } })  listOmissions(value, keyPath?)
    listShippedManifests()  listUnsortedRecords(text)  readManifestFields({ folder, text })
unit/cli/manifests/reference.test.ts
unit/cli/manifests/select.test.ts
unit/cli/manifests/tools.test.ts
unit/cli/parsers/code/bash.test.ts
unit/cli/parsers/code/comments.test.ts
    listMarkedLines(path, source, tags)
unit/cli/parsers/code/environment.test.ts
unit/cli/parsers/code/grammars.test.ts
unit/cli/parsers/code/python.test.ts
unit/cli/parsers/code/sql/plpgsql.test.ts
    parseFunction(text)  parseSampleFunction()
unit/cli/parsers/code/sql/queries.test.ts
    listFromBody(text, listBodyEntries)
unit/cli/parsers/code/sql/references.test.ts
unit/cli/parsers/code/sql/statements.test.ts
unit/cli/parsers/code/sql/tokens.test.ts
unit/cli/parsers/code/sql/values.test.ts
    argument.origin(offset)  source.origin(offset)
unit/cli/parsers/code/swift.test.ts
unit/cli/parsers/formats/dockerignore.test.ts
unit/cli/parsers/formats/json.test.ts
unit/cli/parsers/formats/managed-blocks.test.ts
unit/cli/parsers/formats/nginx.test.ts
    value NGINX_DIRECTIVE_CASES
unit/cli/parsers/formats/toml/edit.test.ts
unit/cli/parsers/formats/toml/parse.test.ts
unit/cli/parsers/formats/tool-output.test.ts
unit/cli/parsers/formats/yaml.test.ts
unit/cli/parsers/projects/dependencies.test.ts
unit/cli/parsers/projects/lockfiles.test.ts
unit/cli/parsers/projects/swift-package.test.ts
unit/cli/parsers/projects/tsconfig.test.ts
unit/cli/parsers/projects/xcode/document.test.ts
unit/cli/parsers/projects/xcode/sources.test.ts
unit/cli/repository/detection/configurations.test.ts
    detectSandboxConfigurations(root, scopePath?)
unit/cli/repository/detection/proposals.test.ts
unit/cli/repository/detection/scopes.test.ts
    detectSandboxScopes(root)
unit/cli/repository/files/classify.test.ts
    readFilesByPath(root)
unit/cli/repository/files/gitignore.test.ts
unit/cli/repository/files/ownership.test.ts
unit/cli/repository/files/selection.test.ts
unit/cli/repository/files/tags.test.ts
unit/cli/repository/files/tracked.test.ts
unit/cli/repository/files/writes.test.ts
    value AUTHORED_REFUSAL
    disk.write(path, contents)
unit/cli/repository/git.test.ts
unit/cli/repository/projects/dependencies.test.ts
    readSandboxFiles(root)
unit/cli/repository/projects/package-manager.test.ts
unit/cli/repository/projects/pin.test.ts
    writePin(root, pinPath)
unit/cli/repository/projects/runner.test.ts
unit/cli/repository/projects/workspaces.test.ts
    listSandboxMembers(files, workspaceFolder?)
unit/cli/repository/read.test.ts
unit/cli/repository/revisions/changes.test.ts
unit/cli/repository/revisions/files.test.ts
unit/cli/repository/revisions/push.test.ts
unit/cli/repository/setup/conflicts.test.ts
unit/cli/repository/setup/lint-commands.test.ts
    listRows(root)
unit/cli/repository/setup/read.test.ts
unit/cli/schemas.test.ts
unit/cli/settings/parse.test.ts
    captureSettingsError(text, root)
unit/cli/settings/reference.test.ts
    value settings
    followSchemaReference(schema)  isPublishedSettings.formats.uri(value)  visit(schema, path)
    visitBranches(schema, path)
unit/cli/settings/scopes.test.ts
unit/cli/settings/tables.test.ts
    readNestedScopes()
unit/cli/settings/toml/edit.test.ts
unit/cli/settings/toml/file.test.ts
unit/cli/settings/toml/text.test.ts
unit/cli/settings/validation/files.test.ts
unit/cli/settings/validation/keys.test.ts
    value conflictingSettings  sqlConfiguration
unit/cli/settings/validation/messages.test.ts
unit/cli/settings/validation/reasons.test.ts
unit/cli/settings/validation/settings.test.ts
unit/cli/settings/values.test.ts
unit/cli/system/cache.test.ts
unit/cli/system/environment.test.ts
unit/cli/system/files/bounded.test.ts
unit/cli/system/files/folders.test.ts
unit/cli/system/files/open.test.ts
unit/cli/system/files/reads.test.ts
unit/cli/system/package/assets.test.ts
    value PACKAGE_FOLDER
    writePackageFolder(folder)  writePackageFolder.filter(source)
unit/cli/system/package/runtime.test.ts
unit/cli/system/paths.test.ts
unit/cli/system/patterns.test.ts
unit/cli/system/processes/programs.test.ts
unit/cli/system/processes/run.test.ts
unit/cli/system/processes/signals.test.ts
unit/cli/system/processes/stop/children.test.ts
    captureProcess(capture, command, options)  stopTool(root, ...toolArguments)
unit/cli/system/processes/stop/streams.test.ts
unit/cli/system/tables.test.ts
unit/cli/system/terminal.test.ts
    runMuted()
unit/cli/system/text.test.ts
unit/cli/tools/installers/credentials.test.ts
unit/cli/tools/installers/grammars.test.ts
    read(path)
unit/cli/tools/installers/hooks/foreign.test.ts
unit/cli/tools/installers/hooks/gspot.test.ts
    createHookSandbox()
unit/cli/tools/installers/install.test.ts
    value BUN_SANDBOX
    runBunInstall(root, installPackages, damagedTool?)
unit/cli/tools/installers/mise/failed-locks.test.ts
unit/cli/tools/installers/mise/freshness.test.ts
unit/cli/tools/installers/mise/installs.test.ts
    install.listHostTools()  prepareMiseInstall(session)
unit/cli/tools/installers/network/downloads.test.ts
    captureDownloadRejection(response)  stream.cancel()  stream.start(controller)
unit/cli/tools/installers/network/releases.test.ts
    cancelWhileWaiting(_request, init?)  respond()
unit/cli/tools/installers/npm/lockfiles.test.ts
unit/cli/tools/installers/npm/package-manager.test.ts
    value PNPM_AGE_CASES  PNPM_MINIMUM  PNPM_MINIMUM_PATTERN
unit/cli/tools/installers/npm/project/credentials.test.ts
    captureLockfileRefusal(root, packageJson, lockfile)
unit/cli/tools/installers/npm/project/freshness.test.ts
    isToolLockfileFresh(packageManager, lockfile, pins, registryEnvironment?)
unit/cli/tools/installers/npm/project/installs.test.ts
unit/cli/tools/installers/npm/project/plugins.test.ts
    installHeldPlugin(files)
unit/cli/tools/installers/npm/registry.test.ts
unit/cli/tools/installers/npm/release-age.test.ts
unit/cli/tools/installers/projects.test.ts
unit/cli/tools/installers/python/indexes.test.ts
    readInstalledSettings(root, releaseAgeDays)
unit/cli/tools/installers/python/lockfiles.test.ts
    value pythonProject
unit/cli/tools/installers/python/project.test.ts
unit/cli/tools/installers/steps.test.ts
unit/cli/tools/installers/vale.test.ts
    writeValeProgram(root)
unit/cli/tools/pins.test.ts
    readToolDependencies(session)
unit/cli/tools/programs/inspect/packages.test.ts
unit/cli/tools/programs/inspect/program-help.test.ts
unit/cli/tools/programs/inspect/programs.test.ts
unit/cli/tools/programs/locate.test.ts
unit/cli/tools/programs/mise.test.ts
unit/cli/tools/programs/packages.test.ts
unit/cli/tools/programs/versions.test.ts
    inspectSystemProgram(fields, toolArguments)
unit/cli/tools/python-environment.test.ts
unit/cli/tools/run.test.ts
unit/cli/tools/typescript-pin.test.ts
unit/eslint-plugin/language/modules.test.ts
    rule.create(context)  rule.create['CallExpression > Identifier.callee'](callee)
unit/eslint-plugin/language/packages.test.ts
    rule.create(context)
unit/eslint-plugin/language/paths.test.ts
unit/eslint-plugin/plugin.test.ts
unit/eslint-plugin/rules/accessibility/embed-alternative-text.test.ts
unit/eslint-plugin/rules/accessibility/no-table-as-layout.test.ts
unit/eslint-plugin/rules/accessibility/table-header-reference.test.ts
unit/eslint-plugin/rules/accessibility/table-header.test.ts
unit/eslint-plugin/rules/assertions/no-constant-assertions.test.ts
unit/eslint-plugin/rules/assertions/no-cypress-then-assertions.test.ts
unit/eslint-plugin/rules/assertions/no-incomplete-assertions.test.ts
unit/eslint-plugin/rules/assertions/no-inverted-assertions.test.ts
unit/eslint-plugin/rules/assertions/no-mismatched-assertion-types.test.ts
unit/eslint-plugin/rules/assertions/no-misplaced-assertions.test.ts
    value root  ruleTester
unit/eslint-plugin/rules/assertions/no-self-comparing-assertions.test.ts
unit/eslint-plugin/rules/assertions/no-uncertain-chai-assertions.test.ts
unit/eslint-plugin/rules/assertions/prefer-matcher-assertions.test.ts
    value root  ruleTester
unit/eslint-plugin/rules/assertions/require-error-checks.test.ts
unit/eslint-plugin/rules/assertions/require-test-assertions.test.ts
    value projectServiceRuleTester  root  ruleTester
unit/eslint-plugin/rules/assertions/valid-throw-assertions.test.ts
unit/eslint-plugin/rules/aws/aws-apigateway-public-api.test.ts
unit/eslint-plugin/rules/aws/aws-efs-unencrypted.test.ts
unit/eslint-plugin/rules/aws/aws-iam-all-privileges.test.ts
unit/eslint-plugin/rules/aws/aws-iam-privilege-escalation.test.ts
unit/eslint-plugin/rules/aws/aws-iam-public-access.test.ts
unit/eslint-plugin/rules/aws/aws-insecure-bucket-transport.test.ts
unit/eslint-plugin/rules/aws/aws-open-admin-ports.test.ts
    value cases
unit/eslint-plugin/rules/aws/aws-opensearchservice-domain.test.ts
unit/eslint-plugin/rules/aws/aws-public-bucket-grants.test.ts
unit/eslint-plugin/rules/aws/aws-public-instances.test.ts
unit/eslint-plugin/rules/aws/aws-rds-unencrypted-databases.test.ts
unit/eslint-plugin/rules/aws/aws-s3-bucket-versioning.test.ts
unit/eslint-plugin/rules/aws/aws-sns-unencrypted-topics.test.ts
unit/eslint-plugin/rules/aws/aws-sqs-unencrypted-queue.test.ts
unit/eslint-plugin/rules/aws/aws-unblocked-public-buckets.test.ts
unit/eslint-plugin/rules/aws/aws-unencrypted-notebooks.test.ts
unit/eslint-plugin/rules/aws/aws-unencrypted-volumes.test.ts
unit/eslint-plugin/rules/collections/no-element-overwrite.test.ts
unit/eslint-plugin/rules/collections/no-empty-collection.test.ts
unit/eslint-plugin/rules/collections/no-in-misuse.test.ts
unit/eslint-plugin/rules/collections/no-positive-index-check.test.ts
unit/eslint-plugin/rules/collections/no-unused-collection.test.ts
unit/eslint-plugin/rules/collections/no-void-array-callback.test.ts
    value declarations
unit/eslint-plugin/rules/collections/require-reduce-initial-value.test.ts
unit/eslint-plugin/rules/comments/no-commented-code.test.ts
    config.languageOptions.parserOptions.parser.parse()  valid.languageOptions.parserOptions.parser.parse()
    valid.languageOptions.parserOptions.parser.ts.parseForESLint()
unit/eslint-plugin/rules/comments/no-comments-in-imports.test.ts
unit/eslint-plugin/rules/comments/no-detached-doc-comments.test.ts
unit/eslint-plugin/rules/control-flow/max-switch-cases.test.ts
unit/eslint-plugin/rules/control-flow/no-compound-case.test.ts
unit/eslint-plugin/rules/control-flow/no-duplicated-branches.test.ts
unit/eslint-plugin/rules/control-flow/no-equal-loop-condition.test.ts
unit/eslint-plugin/rules/control-flow/no-ignored-catch.test.ts
unit/eslint-plugin/rules/control-flow/no-misplaced-loop-counter.test.ts
unit/eslint-plugin/rules/control-flow/no-nested-switch.test.ts
unit/eslint-plugin/rules/control-flow/no-small-switch.test.ts
unit/eslint-plugin/rules/control-flow/no-switch-case-labels.test.ts
unit/eslint-plugin/rules/control-flow/no-unthrown-error.test.ts
unit/eslint-plugin/rules/control-flow/no-updated-loop-counter.test.ts
unit/eslint-plugin/rules/cryptography/encryption-secure-mode.test.ts
unit/eslint-plugin/rules/cryptography/hardcoded-secret-signatures.test.ts
unit/eslint-plugin/rules/cryptography/insecure-jwt-token.test.ts
unit/eslint-plugin/rules/cryptography/no-insecure-random.test.ts
unit/eslint-plugin/rules/cryptography/no-weak-cipher.test.ts
unit/eslint-plugin/rules/cryptography/no-weak-hashing.test.ts
unit/eslint-plugin/rules/cryptography/no-weak-keys.test.ts
unit/eslint-plugin/rules/cryptography/review-blockchain-mnemonic.test.ts
unit/eslint-plugin/rules/functions/no-boolean-parameters.test.ts
unit/eslint-plugin/rules/functions/no-empty-return-value.test.ts
unit/eslint-plugin/rules/functions/no-excess-call-arguments.test.ts
unit/eslint-plugin/rules/functions/no-identical-functions.test.ts
unit/eslint-plugin/rules/functions/no-ignored-return.test.ts
unit/eslint-plugin/rules/functions/no-inconsistent-function-call.test.ts
unit/eslint-plugin/rules/functions/no-invariant-returns.test.ts
unit/eslint-plugin/rules/functions/no-mixed-return-types.test.ts
unit/eslint-plugin/rules/functions/no-nested-functions.test.ts
unit/eslint-plugin/rules/functions/no-selector-parameter.test.ts
unit/eslint-plugin/rules/functions/no-swapped-arguments.test.ts
unit/eslint-plugin/rules/functions/no-trivial-functions.test.ts
unit/eslint-plugin/rules/functions/no-undefined-argument.test.ts
unit/eslint-plugin/rules/layout/no-adjacent-multiline-if.test.ts
unit/eslint-plugin/rules/layout/no-detached-call.test.ts
unit/eslint-plugin/rules/layout/no-nested-template-literals.test.ts
unit/eslint-plugin/rules/layout/no-transposed-assignment.test.ts
unit/eslint-plugin/rules/layout/no-unenclosed-multiline-block.test.ts
unit/eslint-plugin/rules/logic/no-bitwise-in-condition.test.ts
unit/eslint-plugin/rules/logic/no-floating-point-equality.test.ts
unit/eslint-plugin/rules/logic/no-gratuitous-expressions.test.ts
unit/eslint-plugin/rules/logic/no-identical-operands.test.ts
unit/eslint-plugin/rules/logic/no-negated-comparison.test.ts
unit/eslint-plugin/rules/logic/no-redundant-boolean.test.ts
unit/eslint-plugin/rules/networks/no-clear-text-protocols.test.ts
    value cases  protocol
unit/eslint-plugin/rules/networks/no-hardcoded-ip.test.ts
unit/eslint-plugin/rules/networks/unverified-certificate.test.ts
unit/eslint-plugin/rules/networks/unverified-hostname.test.ts
unit/eslint-plugin/rules/networks/weak-ssl.test.ts
unit/eslint-plugin/rules/promises/no-async-constructor.test.ts
unit/eslint-plugin/rules/promises/no-try-promise.test.ts
unit/eslint-plugin/rules/promises/prefer-promise-shorthand.test.ts
unit/eslint-plugin/rules/react/no-component-debounce.test.ts
unit/eslint-plugin/rules/react/no-generated-keys.test.ts
unit/eslint-plugin/rules/react/no-leaked-jsx-number.test.ts
unit/eslint-plugin/rules/react/no-self-state-update.test.ts
unit/eslint-plugin/rules/react/no-setter-in-component.test.ts
unit/eslint-plugin/rules/react/prefer-readonly-props.test.ts
unit/eslint-plugin/rules/regex/max-regex-complexity.test.ts
unit/eslint-plugin/rules/regex/no-ambiguous-anchors.test.ts
unit/eslint-plugin/rules/regex/no-empty-repetition.test.ts
unit/eslint-plugin/rules/regex/no-lazy-before-optional.test.ts
unit/eslint-plugin/rules/regex/no-stateful-regex.test.ts
unit/eslint-plugin/rules/regex/no-string-regex-pattern.test.ts
unit/eslint-plugin/rules/regex/no-unknown-regex-group.test.ts
unit/eslint-plugin/rules/security/disabled-auto-escaping.test.ts
unit/eslint-plugin/rules/security/dynamic-templates.test.ts
unit/eslint-plugin/rules/security/no-code-eval.test.ts
unit/eslint-plugin/rules/security/no-dynamic-sql-queries.test.ts
unit/eslint-plugin/rules/security/no-path-command.test.ts
unit/eslint-plugin/rules/security/no-public-file-permissions.test.ts
unit/eslint-plugin/rules/security/no-public-temporary-path.test.ts
unit/eslint-plugin/rules/security/xml-parser-xxe.test.ts
unit/eslint-plugin/rules/servers/max-request-size.test.ts
unit/eslint-plugin/rules/servers/no-any-origin-policy.test.ts
unit/eslint-plugin/rules/servers/no-insecure-cookies.test.ts
unit/eslint-plugin/rules/servers/no-powered-by-header.test.ts
unit/eslint-plugin/rules/servers/no-production-debug.test.ts
unit/eslint-plugin/rules/servers/no-unchecked-request-data.test.ts
unit/eslint-plugin/rules/servers/no-unsafe-file-uploads.test.ts
unit/eslint-plugin/rules/servers/no-unsafe-security-headers.test.ts
unit/eslint-plugin/rules/servers/no-unvalidated-json-body.test.ts
unit/eslint-plugin/rules/servers/require-csrf-middleware.test.ts
unit/eslint-plugin/rules/servers/require-session-regeneration.test.ts
unit/eslint-plugin/rules/servers/static-before-session.test.ts
unit/eslint-plugin/rules/structure/import-boundaries.test.ts
unit/eslint-plugin/rules/structure/no-index-imports.test.ts
unit/eslint-plugin/rules/structure/no-renamed-exports.test.ts
unit/eslint-plugin/rules/structure/no-renamed-imports.test.ts
    value filename  root  ruleTester
unit/eslint-plugin/rules/structure/no-trivial-files.test.ts
    value packageRoot  packageRuleTester
unit/eslint-plugin/rules/structure/restricted-syntax.test.ts
unit/eslint-plugin/rules/testing/no-async-suite-callbacks.test.ts
    value filename  root  ruleTester
unit/eslint-plugin/rules/testing/no-code-after-done.test.ts
unit/eslint-plugin/rules/testing/no-duplicate-test-rows.test.ts
    value filename  root  ruleTester
unit/eslint-plugin/rules/testing/no-duplicate-test-titles.test.ts
    value filename  root  ruleTester
unit/eslint-plugin/rules/testing/no-early-test-return.test.ts
    value root  ruleTester
unit/eslint-plugin/rules/testing/no-empty-test-file.test.ts
unit/eslint-plugin/rules/testing/no-empty-test-table.test.ts
    value filename  root  ruleTester
unit/eslint-plugin/rules/testing/no-empty-test-titles.test.ts
    value root  ruleTester
unit/eslint-plugin/rules/testing/no-exclusive-tests.test.ts
unit/eslint-plugin/rules/testing/no-fixed-test-waits.test.ts
unit/eslint-plugin/rules/testing/no-forced-ui-actions.test.ts
    value root  ruleTester
unit/eslint-plugin/rules/testing/no-nested-vitest-mock.test.ts
    value filename  root  ruleTester
unit/eslint-plugin/rules/testing/no-overflowing-test-timeout.test.ts
unit/eslint-plugin/rules/testing/no-test-retries.test.ts
    value root  ruleTester
unit/eslint-plugin/rules/testing/no-ui-test-debugging.test.ts
unit/eslint-plugin/rules/testing/no-unexplained-test-skips.test.ts
    value root  ruleTester
unit/eslint-plugin/rules/testing/prefer-test-table.test.ts
    value filename  root  ruleTester
unit/eslint-plugin/rules/testing/test-hooks-first.test.ts
unit/eslint-plugin/rules/testing/testing-library-queries.test.ts
unit/eslint-plugin/rules/types/no-redundant-optional.test.ts
    value projectServiceRuleTester  root
unit/eslint-plugin/rules/types/no-useless-intersection.test.ts
unit/eslint-plugin/rules/types/prefer-readonly-static.test.ts
unit/eslint-plugin/rules/types/prefer-type-alias.test.ts
unit/eslint-plugin/rules/types/prefer-type-guard.test.ts
unit/eslint-plugin/rules/types/redundant-type-aliases.test.ts
unit/eslint-plugin/rules/utilities/no-default-utility-imports.test.ts
    value filename  root  ruleTester
unit/eslint-plugin/rules/utilities/no-shallow-clone-mutation.test.ts
unit/eslint-plugin/rules/utilities/prefer-native-axios.test.ts
unit/eslint-plugin/rules/utilities/prefer-native-jquery.test.ts
unit/eslint-plugin/rules/utilities/prefer-native-lodash.test.ts
unit/eslint-plugin/rules/utilities/require-memoize-key.test.ts
unit/eslint-plugin/rules/variables/no-discarded-postfix.test.ts
unit/eslint-plugin/rules/variables/no-globals-shadowing.test.ts
unit/eslint-plugin/rules/variables/no-keyword-declarations.test.ts
unit/eslint-plugin/rules/variables/no-magic-numbers.test.ts
unit/eslint-plugin/rules/variables/no-redundant-assignment.test.ts
unit/eslint-plugin/rules/variables/prefer-immediate-return.test.ts
unit/eslint-plugin/rules/vue/no-vue-class-components.test.ts
    value filename  root  ruleTester
unit/eslint-plugin/rules/vue/no-vue-mixins.test.ts
    value filename  root  ruleTester
unit/eslint-plugin/rules/vue/no-vue-updated-writes.test.ts
unit/eslint-plugin/rules/web/disabled-resource-integrity.test.ts
unit/eslint-plugin/rules/web/dompurify-unsafe-config.test.ts
unit/eslint-plugin/rules/web/no-any-origin-messages.test.ts
unit/eslint-plugin/rules/web/no-client-environment.test.ts
    value ENVIRONMENT_GLOBALS
unit/eslint-plugin/rules/web/no-unsafe-sanitizer-bypass.test.ts
unit/eslint-plugin/rules/web/require-noopener.test.ts
unit/eslint-plugin/rules/web/require-server-only.test.ts
unit/setup/cli/commands.test.ts
unit/setup/cli/samples.test.ts
    changes['another check']({ report })  changes['another scope']({ report })
    changes['missing result']({ report })  changes['process exit'](run)  changes['report exit']({ report })
    changes['tool error']({ report })  changes['unexpected skip']({ report })
unit/setup/sandboxes.test.ts
    readState(root)  runSample()
```
