# Names in gspot

Use these terms when naming code. Search the index for an exact spelling, a function signature, or a file path.

## Projects and files

- `root` is the absolute path of the folder gspot works in. A staged check can use a temporary copy.
- `repository` holds the files, attributes, and Git information gspot read from the user's repository.
- A `scope` has its own configurations and resolved settings. The root scope has an empty `scopePath`.
  A child scope has a path such as `packages/cli`.
- A `file` of type `TrackedFile` holds information about one file. Its `path` is relative to the root.
  Use `files` for file records and `paths` for their names.
- `text` holds the content after decoding. `bytes` preserve the original encoding. A file's `mode` includes its permissions.
- A `selection` specifies which paths and contents to compare. The Git index holds staged contents. The working tree
  includes local edits. A revision identifies a saved Git state.

## Settings and tools

- A `configuration` groups rules, checks, tools, and files for one subject, such as Postgres.
  Its `manifest` declares what gspot ships.
- `settings` are the choices in `gspot.toml`. A `table` groups related settings. A `key` names a setting.
  The parameter `keys` gives the path to a setting as a sequence of names and array indexes.
  An `override` supplies a different value for matching files.
- A `tool` is a program a check uses. A `pin` fixes its version. A `command` gives the executable and its arguments.
  A command such as `gspot check` is also a CLI entry point.
- A `schema` describes what a reader accepts. A `builder` returns the contents of a generated file.
  Installation puts the file on disk.

## Checks and results

- A `check` is an operation gspot runs by ID. A `rule` describes one condition it can report. For example,
  `sql/sqlfluff` checks many SQLFluff rules. An `ignore` is an exception with a reason.
- A `session` provides the root, repository, settings, tools, and cache for one invocation.
  The `cache` holds work that readers can reuse during the session.
- A `plan` chooses checks for a selection. The parameter `planned` holds one `PlannedCheck` with its scope, files,
  command, and any reason to skip it. A trigger path can start a check that reads more files.
- A `stage` specifies when to run a check. A `skip` gives the cause and a note explaining why a check did not run.
- A `finding` describes one problem. It can name a rule, file, line, and column. A `result` records how one check
  finished. A `report` collects the results of a run.
- An `edit` replaces a range of text. A `fixer` proposes edits. A `fix` is the attempt to apply them.
  Use `before` and `after` for two versions of the same data.
- An `offset` counts from zero in its input. A `range` includes its start and excludes its end. A line and column
  in a finding count from one. Convert PostgreSQL byte positions before indexing JavaScript strings.

## Function names

Use `get` for a lookup in memory and `read` for access to files, Git, the environment, or another program.
`list` returns a collection and `select` chooses from candidates. `parse` turns text into structured data.

`build` constructs a value. `format` prepares text for people and `serialize` prepares it for another reader.

`write` stores it. `run` starts a command or step. `validate` describes a problem and `assert` throws on failure.

## Source index

- [Command line](#command-line)
- [Package scripts](#package-scripts)
- [ESLint plugin](#eslint-plugin)
- [Website](#website)
- [Test support](#test-support)

Find the base folder above each list. The entries give the named functions and their parameters, types, and
module values. A dot identifies a nested declaration. `?` marks an optional parameter or a default. The index omits
anonymous callbacks, local variables, test cases, and third-party declarations.

## Command line

`packages/cli/src`

```text
bin.ts
    value commandArguments
    value runtimeError
commands/add.ts
    ADD_COMMAND.parse({ arguments: commandArguments, flags: { scope: scopePath }, cwd })
    runAddCommand(options)
    value ADD_COMMAND
commands/check/annotations.ts
    beginCheckReport()
    formatAnnotations(json)
commands/check/check.ts
    CHECK_COMMAND.parse({ arguments: commandArguments, flags, cwd })
    assertCheckSelection(options, flags)
    assertHookFlags(flags, hook)
    assertMessageSelection(options, paths)
    assertReadableMessageFile({ cwd, messageArgument })
    assertStagedFlags(options, flags)
    formatMessageArgument(typed, cwd)
    runCheckCommand({ root, ...options })
    runCheckSelection(root, options, cancelSignal)
    selectOnlyStage({ only, hook })
    value CHECK_COMMAND
commands/check/fixes.ts
    formatFixes(fixes)
    printFailedFixers(fixes, { verbose })
commands/check/push.ts
    buildPushReport(pushed, revisions, cancelSignal, revisionCount)
    checkRevisionTree(root, options, cancelSignal, { revision, cleanHead })
    formatUncheckedRefs(pushed, report)
    readCleanHead(root, pushed, cancelSignal)
    runPushCheck(root, options, cancelSignal)
    runRevisionCheck(root, options, cancelSignal, checked)
commands/check/report.ts
    formatCheck(result, { verbose })
    formatCheckTail(result)
    formatComparison(comparison)
    formatFinding(finding, { verbose })
    formatFindings(result, { verbose })
    formatHelpLines(findings, result)
    formatIgnores(report, { verbose })
    formatIncompleteCounts({ checks }, worst)
    formatLocation(finding)
    formatMissingChecks(checks)
    formatMissingGroup(note, missing)
    formatReportLine(result, tail)
    formatRunReport(report, { verbose, canceled, startCommand })
    formatSummary(report)
    formatUnstagedChanges(report)
    formatVerboseLines({ command, stack })
    listWorstStatuses(checks)
commands/check/staged.ts
    assertSetupStaged(root, cancelSignal)
    runStagedCheck(root, options, cancelSignal)
commands/check/tree.ts
    addMissingToolsNote(report, revision)
    assertNamedChecks(session, options)
    buildRunOptions(session, options, run)
    formatLevelNote(id, report, session)
    formatTreeReport(session, { report, fixes }, { verbose, canceled })
    listLevelSkippedChecks(session, { only })
    listMatchingFiles(session, cwd, path, files)
    readSelection(session, options, cancelSignal)
    runTreeCheck(treeFolder, options, cancelSignal, revision?)
    selectArgumentPaths(session, options, changed)
    warnMissingHooks(session, revision)
commands/doctor.ts
    formatDoctorReport(report, states)
    formatToolVersion(tool)
    formatTools(tools)
    listCommandPrograms(session)
    listInstallLines(programs, states)
    listMissingEnvironments(session)
    listToolsWithoutMise(session)
    readCiState(session)
    readCommandTools(session)
    readScopeTools(session)
    runDoctorCommand({ root })
    value DOCTOR_COMMAND
commands/edits.ts
    assertSettingEditable(key, scopePath)
    buildUnchangedResult(summary, notes?)
    formatConfigurationChange({ action, changed, where, unchanged, state })
    hasReleasedSharedKeys(before, after)
    listEmptySettingNotes(previous, session)
    listReleasedKeyNotes(previous, session, writer)
    readConfigurationEditContext(options, selecting?)
    readEditContext(root, selecting?)
    readSettingsEditContext({ root, cwd, scopePath }, selecting?)
    selectSettingToEdit(context, key)
    writeEditedFiles(session, generated, { writer, summary })
    writeSettingsEdit(context, options)
commands/explain/check.ts
    buildCheckExplanation(session, checkId, cwd)
    buildCheckFacts(found, session, cwd)
    buildCheckOrigin({ check, configuration }, session)
    formatCheckExplanation(facts)
    formatCheckIgnore(ignore)
    formatRepositoryUse(facts)
    listCheckIgnores(session, checkId, cwd)
    listInstalledRuleFiles(check, session)
    listToolSettings(configuration, toolName)
commands/explain/configuration.ts
    buildConfigurationExplanation(session, name)
    formatRemovals(removed)
    listConfigurationRemovals(session, name)
commands/explain/explain.ts
    EXPLAIN_COMMAND.parse({ arguments: commandArguments, flags: { verbose }, cwd })
    buildSubjectExplanation(session, { subject, cwd })
    formatUnknownSubject(session, subject)
    runExplainCommand(input)
    value EXPLAIN_COMMAND
commands/explain/path.ts
    buildPathExplanation(session, subject, cwd)
    buildPathFacts(session, file, cwd)
    formatPathExplanation(explanation)
    formatRemedy(session, file, levelOnChecks, cwd)
    formatUncheckedKind(file)
commands/explain/rule.ts
    buildRuleDocFacts(docs, { verbose })
    formatLintRuleLines(facts)
    formatRuleOptions(check, code, identifier)
    readLintRuleFacts(root, { check, code }, identifier, { verbose, session })
    readRuleExplanation(root, checkId, identifier, options)
commands/explain/setting.ts
    buildSettingExplanation(session, key)
    findSessionSetting(session, key)
    formatChangeLines(key, setting, scopeSetting)
    formatReasonLines(setting, { shipped, inherited })
    formatReasonOption(setting)
    formatSettingScope(key, setting, scopeSetting)
    readShippedSetting(key)
commands/ignore.ts
    IGNORE_COMMAND.parse({ arguments: commandArguments, flags: { reason, rule, paths }, cwd })
    assertDocumentedRule(session, { check, rule })
    assertNoCheckPaths(context, paths)
    assertSelectorsMatch(context, selectors)
    buildIgnorePaths(options)
    formatIgnoreSummary(options, paths)
    runIgnoreCommand(options)
    selectIgnoredRuleCode(check, rule)
    value IGNORE_COMMAND
commands/init/init.ts
    INIT_COMMAND.parse({ flags: { from, configurations, level }, cwd })
    installInitTools(root, { planned, applied }, cancelSignal)
    runInitCommand({ root, level, template, configurations })
    value INIT_COMMAND
commands/init/report.ts
    formatConflictingConfigs(summary)
    formatDetectedScopes(summary)
    formatDetectedTools(summary)
    formatDetection(summary)
    formatUncheckedFiles(summary)
commands/install.ts
    INSTALL_COMMAND.run({ root })
    runInstallCommand(root, cancelSignal)
    value INSTALL_COMMAND
commands/list.ts
    LIST_COMMAND.run({ arguments: commandArguments, root })
    buildConfigurationsResult(session)
    buildSettingRows(settings, scopes)
    buildSettingsResult(session)
    formatCheckStates(checks)
    formatScopeGroup(scopes)
    formatValueLines(value)
    listCheckStates(session, configuration, plannedChecks)
    value LIST_COMMAND
commands/remove.ts
    REMOVE_COMMAND.parse({ arguments: commandArguments, flags: { reason, scope: scopePath }, cwd })
    assertRemovable(names, kept)
    runRemoveCommand(options)
    value REMOVE_COMMAND
commands/scan/report.ts
    buildCategories(findings)
    buildCost({ session, report, toolBytes })
    buildScanReport(input)
    canIgnoreRule({ check, rule })
    formatExample({ file, line, check, rule, message })
    formatRuleRows(rules)
    formatScanText(report)
    formatTotals({ totals })
    listChecksNotRun({ checks })
    listNextSteps({ pinPath, session })
    listSections(report)
    listTopRules(findings)
    selectCategory({ check })
commands/scan/scan.ts
    SCAN_COMMAND.run({ root })
    listCodeRunners(session)
    runScanCommand(root, cancelSignal)
    value SCAN_COMMAND
commands/set.ts
    SET_COMMAND.parse({ arguments: commandArguments, flags: { reason, scope: scopePath }, cwd })
    assertLintRules(edit, key, change)
    assertReason(context)
    buildSettingChange(edit, options)
    findToolRulesCheck(edit, key, change)
    formatMissingReason({ options, change, previous })
    formatPreviousValue(previous)
    formatSettingChange(change, context)
    runSetCommand(options)
    value SET_COMMAND
commands/unignore.ts
    UNIGNORE_COMMAND.parse({ arguments: commandArguments, flags: { rule, paths }, cwd })
    formatIgnoreTarget(options)
    listEverywhereNotes(check, everywhere)
    runUnignoreCommand(options)
    value UNIGNORE_COMMAND
commands/unset.ts
    UNSET_COMMAND.parse({ arguments: commandArguments, flags: { scope: scopePath }, cwd })
    formatUnsetSummary(key, keys, scopePath)
    runUnsetCommand(options)
    value UNSET_COMMAND
config/commands/check.ts
    value ANNOTATION_ESCAPES
    value ANNOTATION_MESSAGE_CHARACTERS
    value ANNOTATION_PROPERTY_CHARACTERS
    value CANCELED_RUN_MESSAGE
    value CHECK_LIST_SYNTAX
    value CHECK_STATUS_COLORS
    value CHECK_STOPPED_MESSAGE
    value COMMIT_FILE_MESSAGE
    value EMPTY_CHECKS_MESSAGE
    value EMPTY_PUSH_MESSAGE
    value FINDINGS_SHOWN
    value FIXER_ERROR_PREFIX
    value FIX_LABEL
    value FIX_SENTENCE
    value GITHUB_ACTIONS_VARIABLE
    value GITHUB_ANNOTATION_LIMIT
    value HELP_LABEL
    value HOOK_REFUSAL_CAUSES
    value INSTALL_REMINDER
    value MISSING_HOOKS_MESSAGE
    value NOTE_LABEL
    value NOTE_STATUSES
    value NOTHING_STAGED_MESSAGE
    value NO_PENDING_REFS
    value PUSH_STDIN_MESSAGE
    value RERUN_LABEL
    value SENTENCE_END
    value STAGED_BASE_MESSAGE
    value STAGED_FIX_MESSAGE
    value STAGE_SETUP_MESSAGE
    value STANDARD_INSTALL_HELP
    value STATUS_LABEL_WIDTH
    value SUMMARY_STATUSES
    value UNCHANGED_FIX_MESSAGE
    value UNSTAGED_STATE
    value UNSTAGED_TOOLS_NOTE
config/commands/edits.ts
    value ADDED_ACTION
    value ADD_REMOVE_MESSAGE
    value CHECK_PLACEHOLDER
    value ENTRY_REASON_MESSAGE
    value FIX_INSTALL_MESSAGE
    value IGNORE_UNIGNORE_MESSAGE
    value MANAGED_KEYS_NOTE
    value NO_CHECK_IGNORE_TEXTS
    value PREVIOUS_VALUE_LENGTH
    value REASON_IGNORE_RULES
    value REMOVED_ACTION
    value REPAIRED_FILES_MESSAGE
    value SCOPE_ROOT_MESSAGE
    value SELECTED_STATE
    value UNCHANGED_SETTINGS_MESSAGE
    value UNSELECTED_STATE
config/commands/help.ts
    value BASE_OPTION
    value CHECK_ARGUMENT
    value CODE_MARK
    value COMMAND_HELP
    value CONFIGURATIONS_ARGUMENT
    value CONFIGURATIONS_OPTION
    value FROM_OPTION
    value HOOK_OPTION
    value KEYS_ARGUMENT
    value LEVEL_OPTION
    value ONLY_OPTION
    value PATHS_ARGUMENT
    value PATHS_OPTION
    value REASON_OPTION
    value RULE_ARGUMENT
    value RULE_OPTION
    value SCOPE_HELP
    value SCOPE_OPTION
    value SETTING_ARGUMENT
    value SKIP_OPTION
    value SUBJECT_ARGUMENT
    value VALUES_ARGUMENT
config/commands/lookup.ts
    value ALL_PATHS_TEXT
    value AVAILABLE_HEADING
    value BINARY_ELIGIBLE_MESSAGE
    value CHECKS_HEADING
    value CI_FILE_SUFFIXES
    value CI_OFF_NOTES
    value COVERING_IGNORES
    value DETECTED_BY
    value ESLINT_FILES_MESSAGE
    value EXCLUSIONS_LABEL
    value FILES_LABEL
    value GENERATED_ELIGIBLE_MESSAGE
    value IGNORES_HEADING
    value IGNORE_PATHS_LABEL
    value IGNORE_REASON_LINE
    value IGNORE_RULE_LABEL
    value INSTALL_TOOLS_MESSAGE
    value KEY_GAP
    value LABEL_WIDTH
    value LANGUAGE_FILES_MESSAGE
    value LINT_RULE_LABELS
    value LIST_ARGUMENT
    value LIST_KINDS
    value MARK_GENERATED_MESSAGE
    value MISSING_SETTINGS_MESSAGE
    value NOT_SET
    value NO_CI_TEXT
    value PRETTIER_FILES_MESSAGE
    value REASON_CONDITIONS
    value REASON_HEADER
    value REASON_HELP
    value REASON_OPTION_TEXT
    value REMOVED_HEADING
    value REPOSITORY_COMMAND
    value REPOSITORY_IGNORES_HEADING
    value REPOSITORY_PLACE
    value REQUIRED_REASON_TEXT
    value REQUIRES_LABEL
    value RULE_FILES_LABEL
    value RUN_IN_COPY_MESSAGE
    value SCOPES_NAMED
    value SELECTED_HEADING
    value SELECTED_YES_MESSAGE
    value SETTINGS_LABEL
    value SHIPPED_VALUES_LINE
    value TEST_FILES_MESSAGE
    value TOOL_PINS
    value TOOL_STATE_COLORS
    value UNCHECKED_CAUSE
    value VALUE_WIDTH
    value VENDORED_ELIGIBLE_MESSAGE
    value VERSION_GAP
config/commands/setup.ts
    value AGENT_FILES_LABEL
    value ANY_FILE_GLOB
    value CI_LABEL
    value DETECTION_GAP_WIDTH
    value DETECTION_LABEL_WIDTH
    value EMPTY_CONFIGURATIONS_MESSAGE
    value FILES_CHANGED_MESSAGE
    value FROM_CONFLICT_MESSAGE
    value GROUP_LABELS
    value HOOKS_LABEL
    value INIT_STOPPED_MESSAGE
    value INSTALLATION_STOPPED_MESSAGE
    value LEAVES_LABEL
    value LINT_FOLDERS_LABEL
    value LINT_SETUP_MESSAGE
    value NEXT_PIN_MESSAGE
    value NEXT_STEPS_MESSAGE
    value NOTHING_FOUND
    value NOT_CHECKED_LABEL
    value OWN_HOOKS
    value PROJECT_FILE_NOTE
    value REPLACES_LABEL
    value SCAN_BUILT_IN_TOOL
    value SCAN_CARRYOVER_TITLE
    value SCAN_CATEGORIES
    value SCAN_CODE_CATEGORY
    value SCAN_COMMANDS_TITLE
    value SCAN_EXAMPLES_SHOWN
    value SCAN_FORMATTING_TITLE
    value SCAN_FORMAT_CHECKS
    value SCAN_LEFT_OUT_NEEDS
    value SCAN_LEFT_OUT_TITLE
    value SCAN_NEXT_STEPS
    value SCAN_NEXT_STEPS_TITLE
    value SCAN_NOT_RUN_TITLE
    value SCAN_NO_FILES_MESSAGE
    value SCAN_PLAN_TITLE
    value SCAN_RULES_SHOWN
    value SCAN_SETTINGS_MESSAGE
    value SCAN_STOPPED_MESSAGE
    value SCOPES_LABEL
    value SETTINGS_EXIST_MESSAGE
    value TOOLS_CHANGED_MESSAGE
    value TOOLS_INSTALLED_MESSAGE
    value TOOLS_MISSING_MESSAGE
    value UNCHECKED_FILES_SHOWN
    value WROTE_PLAN_MESSAGE
config/configurations/bash/safety.ts
    value ALL_LEVEL_FORMS
    value BASH_FORM_MESSAGES
    value BROAD_KILL_COMMANDS
    value COMMAND_FORMS
    value GNU_TIMEOUT
    value IGNORED_FAILURE_MESSAGE
    value RECURSIVE_FLAG
    value RECURSIVE_REMOVE_MESSAGE
    value SAFETY_EXPLANATIONS
    value SAFETY_RULES
config/configurations/bash/scripts.ts
    value BASH_SHEBANGS
    value BATS_FLAG
    value BATS_HOOKS
    value BATS_TAG
    value EXECUTABLE_BIT_MESSAGE
    value FUNCTION_SIZE_EXPLANATIONS
    value LIBRARY_COMMAND_FINDINGS
    value LIBRARY_DECLARATIONS
    value LIBRARY_EXIT_MESSAGE
    value LIBRARY_FLOW_MESSAGE
    value LIBRARY_MAIN_CALL_MESSAGE
    value LIBRARY_MAIN_MESSAGE
    value LIBRARY_OPTIONS_MESSAGE
    value MAIN_CALL
    value MAIN_FUNCTION_MESSAGE
    value NEVER_CALLED_RULE
    value OPTION_COMMANDS
    value READS_NO_POSITIONAL
    value RUNTIME_EMBEDS
    value RUNTIME_EMBED_RULE
    value SCRIPT_LAYOUT_EXPLANATIONS
    value SCRIPT_LAYOUT_RULES
    value SCRIPT_SHEBANG_TAG
    value SET_COMMAND
    value SHELLCHECK_ALL_LEVEL_ON
    value SHELLCHECK_DIALECT_FLAG
    value SHELLCHECK_OPTIONS
    value STRICT_MODE
    value UNREAD_ARGUMENTS_RULE
    value ZSH_TAG
config/configurations/cloudflare.ts
    value FRAME_ANCESTORS
    value HEADER_EXPLANATIONS
    value MISSING_HEADER_RULE
    value REDIRECT_DESTINATION_MESSAGE
    value REDIRECT_DESTINATION_PREFIXES
    value REDIRECT_FIELDS
    value REDIRECT_FIELDS_MESSAGE
    value REDIRECT_SOURCE_MESSAGE
    value REDIRECT_STATUS_CODES
    value REQUIRED_HEADERS
config/configurations/dependencies.ts
    value DEPENDENCY_RULES
    value DOWNLOAD_PROTOCOLS
    value LOCKFILE_EXPLANATIONS
    value LOCKFILE_KEY_SUFFIX
    value LOCKFILE_UPDATE_COMMANDS
    value LOCKFILE_WITHOUT_PEERS
    value NPM_TOOL_PREFIX
    value OSV_SCANNER_CHECK
    value OSV_SCANNER_NOTES
    value PACKAGE_MANAGER_PIN_EXPLANATIONS
    value SCANNER_KEY
    value UNBUNDLED_PACKAGE_MANAGERS
config/configurations/docker.ts
    value COMPOSE_CHECK
    value COMPOSE_FILE_FLAG
    value COMPOSE_OVERRIDE
    value COPY_FROM_FLAG
    value DOCKERIGNORE_EXPLANATIONS
    value DOCKERIGNORE_PATTERNS
    value DOCKER_RULES
    value DOCKER_SOCKET
    value EXCLUDE_ALL_LINES
    value EXEC_FORM_START
    value HADOLINT_FAILURE_THRESHOLD
    value IGNORE_PATTERN_FORMS
    value INSTRUCTION_EXPLANATIONS
    value INSTRUCTION_MESSAGES
    value INSTRUCTION_PATTERNS
    value INSTRUCTION_RULES
    value LOCKED_INSTALLS
    value NGINX_IMAGE
    value NPM_INSTALL_VERBS
    value PATCH_LEVEL_VERSION
    value SECOND_INDEX_FLAG
    value SERVICE_SECURITY_EXPLANATIONS
    value SERVICE_SECURITY_MESSAGES
    value SERVICE_SECURITY_RULES
    value TRIVY_CONFIG_FILE
    value TRIVY_FINDINGS_EXIT_CODE
    value TRIVY_IMAGE_COMMAND
    value TRIVY_SKIPPED_FOLDERS
    value UNCONFINED_OPTION
config/configurations/docs.ts
    value BUN_RUN
    value CHANGELOG_FILE
    value COMMAND_FENCES
    value DOCS_RULES
    value FILE_EXTENSION
    value LYCHEE_MDX_EXPRESSION
    value LYCHEE_NOTES
    value LYCHEE_REPOSITORY_LINKS
    value LYCHEE_ROOT_LINKS
    value LYCHEE_ROOT_NOTE
    value LYCHEE_SITE_NOTE
    value MISE_RUN
    value MISSING_PATH_EXPLANATIONS
    value PATH_CHARACTERS
    value PATH_TOKEN_SKIPS
    value RELATIVE_PATH_PREFIXES
    value REMOTE_ARGUMENTS
    value RUN_COMMAND
    value TASK_FILE
    value TITLE_ATTRIBUTE
    value TOKEN_SEPARATORS
    value TRAILING_PUNCTUATION
    value VERSION_STRING_MESSAGE
config/configurations/framework.ts
    value ASTRO_RULES
    value ASTRO_RULE_OPTIONS
    value ASTRO_TYPED_RULES
    value BLOCK_END_PREFIXES
    value EXPO_DOCTOR_COMMAND
    value EXPO_PACKAGE
    value FAILED_CHECK_LINE
    value FAILED_CHECK_RULE
    value FINDING_LINE
    value FOCUSABLE_ROLES
    value NESTJS_INJECTABLE_FILTER_PATHS
    value NESTJS_RULES
    value PASSED_CHECKS_LINE
    value REACT_DOM_PACKAGE
    value REACT_DOM_RULE_OPTIONS
    value REACT_PACKAGE
    value REACT_VERSIONS_RULE
    value SVELTE_CHECK_COMMAND
    value SVELTE_CHECK_RULE
    value SVELTE_FILES
    value SVELTE_RULES
    value SVELTE_TSCONFIG_FLAG
    value SWAGGER_PACKAGE
    value TS_PATTERN
    value VUE_FILES
    value VUE_RULES
    value VUE_SCOPE_RULES
    value VUE_TYPED_RULES
config/configurations/general.ts
    value ABSOLUTE_LINK_HELP
    value ANY_VERSION
    value COMMITLINT_ERROR_SEVERITY
    value COMMITLINT_PARSER_PRESET
    value COMMIT_SCISSORS
    value EDITORCONFIG_FIXED_SECTIONS
    value EDITORCONFIG_ROOT_LINE
    value EMPTY_SCAN_MESSAGE
    value ENCODING_EXPLANATIONS
    value ENGLISH_LOCALE_GLOBS
    value EXTEND_EXCLUDE_LINE
    value LICENSE_EXPLANATIONS
    value LICENSE_RULES
    value LOCAL_FILE_EXPLANATIONS
    value LOCKFILE_EXTENSION
    value LOCKFILE_GLOB
    value MESSAGE_FILE
    value MESSAGE_FILES_TITLE
    value MESSAGE_REFERENCES
    value NESTED_AGENTS_MESSAGE
    value NESTED_AGENTS_RULE
    value OSV_FINDINGS_CODE
    value OSV_LICENSES_FLAG
    value OSV_LICENSE_COMMAND
    value OSV_LOCKFILE_FLAG
    value OSV_PYTHON_ECOSYSTEM
    value OUTWARD_LINK_HELP
    value PRETTIER_CHECK
    value PRETTIER_MARKDOWN_OVERRIDE
    value REFERENCE_EXPLANATIONS
    value REPOSITORY_RULES
    value SEMGREP_TOOL
    value SHFMT_EDITORCONFIG_OPTIONS
    value TYPE_NODES
    value TYPOS_CHECK
    value TYPOS_FORMAT_GLOBS
    value TYPOS_IGNORE_PATTERNS
    value TYPOS_LOCKFILE_GLOBS
    value UNREPRESENTABLE_SELECTOR
config/configurations/github-actions.ts
    value ACTION_FILES
    value ENCODED_DOLLAR_SUFFIX
    value FLOATING_RUNNER
    value GITHUB_FOLDER
    value PULL_REQUEST_TRIGGERS
    value SECRET_EXPRESSION
    value SELF_REFERENCE_PREFIX
    value SELF_REPOSITORY_MARKER
    value TEST_RETRY_ACTIONS
    value TEST_RETRY_FLAGS
    value UPLOAD_ARTIFACT_ACTION
    value WORKFLOW_EXPRESSION
    value WORKFLOW_SHAPE_EXPLANATIONS
    value WORKFLOW_SHAPE_MESSAGES
    value WORKFLOW_SHAPE_RULES
config/configurations/gspot.ts
    value BRACKET_HELP
    value CONFLICTING_CONFIG_EXPLANATIONS
    value EVERY_CHECK
    value FORBIDDEN_SUPPRESSION_HELP
    value GENERATED_FILE_EXPLANATIONS
    value GENERATED_FILE_FINDINGS
    value GSPOT_RULES
    value REASON_ABOVE
    value REWRITE_HELP
    value SETTINGS_REASON
    value SHIPPED_ESLINT_RULES
    value SUPPRESSION_KIND_MESSAGES
    value UNESCAPED_BRACKET
    value UNMATCHED_PATH_EXPLANATIONS
    value WEAKENING_ADDED_FILE_NOTE
    value WEAKENING_EXPLANATIONS
    value WEAKENING_FIXES
    value WEAKENING_RULES
    value WEAKENING_UNCHANGED_NOTE
config/configurations/html.ts
    value ACTIVE_DOCUMENT_TYPES
    value DOCUMENT_URL_ATTRIBUTES
    value EVENT_ATTRIBUTE
    value EXECUTABLE_SCRIPT_TYPES
    value HTML_EXPLANATIONS
    value HTML_RULES
    value HTML_VALIDATE_EXTENDS
    value HTML_VALIDATE_RULES
    value INLINE_SCRIPT_MESSAGE
    value RELATIVE_URL_BASE
    value SCRIPT_SCHEMES
    value SURROUNDING_QUOTES
    value URL_ATTRIBUTES
config/configurations/infrastructure.ts
    value ANSIBLE_CONFIG_EXTENSION
    value ANSIBLE_CONFIG_FILE
    value LEVEL_PROFILES
    value OWASP_AUTHENTICATION_GROUP
    value OWASP_CREDENTIAL_RULES
    value OWASP_RULESET
config/configurations/javascript/blocks.ts
    value ALIAS_IMPORT_SELECTORS
    value ANY_DEPTH_PREFIX
    value BASE_SELECTORS
    value BOUNDARIES_FILES_SETTING
    value BOUNDARY_DEPENDENCY_NODES
    value BOUNDARY_DEPENDENCY_SELECTORS
    value BOUNDARY_OWNER_TEMPLATE
    value BOUNDARY_SOURCE_TEMPLATE
    value CLIENT_ENVIRONMENT_RULE
    value COMMONJS_FILES
    value COMMONJS_PACKAGE_TYPE
    value COMPONENT_OFF_RULES
    value DENO_IMPORT_EXTENSION
    value ENVIRONMENT_LANGUAGES
    value ENVIRONMENT_SELECTOR
    value ESLINT_BROWSER_CONFIGURATIONS
    value ESLINT_LIMIT_OPTIONS
    value EXPO_RULES
    value EXPRESS_RULES
    value EXTENSIONLESS_CODE
    value FILE_EXTENSION_RULE
    value GSPOT_RULE_PREFIX
    value IMPORT_BOUNDARIES_RULE
    value IMPORT_BOUNDARY_FOLDERS
    value IMPORT_EXTENSIONS
    value JEST_GLOBAL_PACKAGE
    value JEST_RULE_NAMES
    value JSX_FILES
    value NODE_RUNTIMES
    value NODE_SCRIPT_PATTERNS
    value OTHER_BOUNDARY_ELEMENTS
    value OTHER_BOUNDARY_FILE
    value PACKAGE_JSON_PATTERN
    value PACKAGE_JSON_RULE_PREFIX
    value PLUGIN_RULE_BLOCKS
    value PRESETS_AFTER_CONFIGURATIONS
    value PRESETS_BEFORE_CONFIGURATIONS
    value PRIVATE_PIN_OPTIONS
    value REACT_NATIVE_RULES
    value REACT_RULES
    value RESTRICTED_SYNTAX_RULE
    value RUNTIME_GLOBALS
    value TEMPLATE_OPEN
    value TEMPLATE_OPEN_ESCAPED
    value TEST_BOUNDARY_CATEGORY
    value TEST_IMPORT_POLICY
    value TEST_RULE_NAMES
    value TRANSLATIONS_RULES
    value TRIVIAL_FILES_RULE
    value TRIVIAL_FUNCTIONS_RULE
    value TRPC_SERVER_CATEGORY
    value TRPC_SERVER_VALUE_POLICY
    value TYPED_LANGUAGES
    value TYPELESS_JAVASCRIPT_FILES
    value TYPESCRIPT_EXTENSION_MAP
    value UNKNOWN_IMPORT_POLICIES
    value ZOD_RULES
config/configurations/javascript/eslint.ts
    value BOUNDARIES_PLUGIN_PACKAGE
    value BOUNDARY_FOLDERS_CONSTANT
    value CONFIGURATION_BLOCKS_SUFFIX
    value DEFAULT_PROJECT_FILES
    value EMPTY_LIST
    value ESLINT_CHECK
    value ESLINT_CONFIG_API
    value ESLINT_FIXES_FILE
    value ESLINT_FUNCTIONS_FILE
    value ESLINT_INDENT
    value ESLINT_NAMED_IMPORTS
    value ESLINT_PACKAGE_IMPORTERS
    value ESLINT_PLUGIN_PACKAGES
    value ESLINT_RULE_DUPLICATES
    value ESLINT_RUNTIMES_CONSTANT
    value GSPOT_PRESET_LEVELS
    value IDENTIFIER_SEPARATOR
    value LEVEL_ALL_PLUGIN_PACKAGE
    value NAME_SEPARATOR
    value NEGATED_EXTGLOB_SEGMENT
    value PACKAGE_SCOPE_MARK
    value SHARED_LIST_MARK
    value SHARED_LIST_REFERENCE
    value SHARED_LIST_SUFFIX
    value UNICORN_PLUGIN_PACKAGE
config/configurations/javascript/projects.ts
    value BIOME_TYPESCRIPT_FILES
    value CODE_LANGUAGES
    value COMPONENT_CONFIGURATIONS
    value CONFIG_FOLDER_TEMPLATE
    value HIDDEN_FILE_GLOB
    value IMPORT_CONDITIONS
    value JAVASCRIPT_BUNDLED_IMPORTS
    value JAVASCRIPT_EXTENSIONS
    value JAVASCRIPT_IGNORED_GLOBS
    value JAVASCRIPT_OPTIONS
    value JSCONFIG_TSBUILDINFO
    value KNIP_CHECK
    value KNIP_ESLINT_CONFIG
    value KNIP_IGNORED_DEPENDENCIES
    value KNIP_JAVASCRIPT_ENTRY_FILES
    value LOCAL_PATH_PREFIX
    value MISE_TASKS_GLOB
    value PACKAGE_RUNNERS
    value SOURCE_SELECTION_FIELDS
config/configurations/javascript/rules.ts
    value BASE_RULES
    value CONSOLE_RULES
    value ENVIRONMENT_RULES
    value ESLINT_RULES
    value IMPORT_LAYOUT_RULES
    value IMPORT_X_RULES
    value JAVASCRIPT_RULES
    value JSDOC_RULES
    value NODE_RULES
    value NON_NODE_RULES
    value PACKAGE_JSON_RULES
    value PIN_RANGES_RULE
    value PUBLISHED_PIN_OPTIONS
    value REGEXP_RULES
    value ROOT_PACKAGE_JSON_RULES
    value SCRIPT_NAMES_RULE
    value SCRIPT_RULES
    value SECURITY_RULES
    value SORTING_RULES
    value TEST_RULES
    value UNICORN_RULES
config/configurations/language.ts
    value CSS_MODULES_OVERRIDE
    value PATH_SEPARATOR_PATTERN
    value SCHEMA_CHECK_NOTES
    value STYLELINT_BASE_RULES
    value STYLELINT_COMPONENTS
    value SVELTE_STYLELINT_OVERRIDE
    value TAILWIND_AT_RULES
    value TAPLO_FORMATTING
    value VUE_STYLELINT_OVERRIDE
    value YAML_COMMIT_USE
    value YAML_EXPLANATIONS
    value YAML_GENERATED_ANCHOR
    value YAML_LEADING_ZERO
    value YAML_MESSAGES
    value YAML_REQUIRED_NAMES
    value YAML_RULES
    value YAML_TRAILING_ZERO
    value YAML_TRUTHY
    value YAML_VERSION_COMMENT
config/configurations/library.ts
    value ARGUMENT_FORMATS
    value CREATE_STORE_MESSAGE
    value DRIZZLE_RULES
    value EMPTY_MESSAGE
    value PLURAL_FORMAT
    value TESTING_LIBRARY_DEFAULT_PRESET
    value TESTING_LIBRARY_PRESETS
    value TESTING_LIBRARY_SCOPE
    value TESTING_LIBRARY_SETTINGS
    value TRANSLATION_EXPLANATIONS
    value TRANSLATION_RULES
    value ZUSTAND_STORE_IMPORTS
config/configurations/markdown.ts
    value ANGLE_PLACEHOLDER
    value CAMEL_CASE_BOUNDARY
    value ELLIPSIS_ARGUMENTS
    value ELLIPSIS_LINE
    value EMPTY_ARGUMENTS
    value EXCERPT_FORMS
    value EXPRESSION_FORMS
    value FENCE_PARSERS
    value JSON_FENCE_OPTIONS
    value MARKDOWNLINT_ALL_RULES
    value MARKDOWNLINT_PRETTIER_DISABLED
    value MARKDOWNLINT_RULES
    value PLACEHOLDER_VALUE
    value PRETTIER_STYLE
    value SYNTAX_ERROR_MESSAGE
    value TYPE_FORMS
config/configurations/naming.ts
    value BANNED_WORD_FORMS
    value CAMEL_ACRONYM_WORD
    value CAMEL_WORD
    value CATEGORY_LABELS
    value COMPONENT_FACTORY
    value CONSTANT_NAME
    value CREATE_KIND
    value CREATE_MODIFIER
    value CREATE_PREFIX
    value DECLARATIONS
    value DIGIT
    value DIGITS_ONLY
    value DIGIT_BOUNDARY
    value DOTTED_NAME
    value EXCEPTION_BASE
    value IMPLICIT_PARAMETERS
    value LAST_EXTENSION
    value LEADING_NAME
    value LOWER_WORD
    value MEMBER_PARENTS
    value METHOD_NODES
    value NAME_QUOTE
    value NAME_TOKEN
    value NAMING_RULES
    value NUMERIC_WORDS
    value OBJC_ATTRIBUTE
    value OBJC_CALLBACK_PREFIX
    value PARAMETER_DEPTH
    value PARAMETER_PREFIX
    value PASCAL_ACRONYM_WORD
    value PASCAL_WORD
    value PATTERN_FIELDS
    value PATTERN_LISTS
    value PYTHON_PARAMETER_NODES
    value REST_SEGMENT
    value RUFF_CATEGORIES
    value SHARED_NAMING_LANGUAGES
    value SILENT_E
    value SPLAT_NODES
    value SQL_SYNTAX_HELP
    value SWIFTLINT_CATEGORIES
    value SWIFT_CALLABLE_NODES
    value SWIFT_FUNCTION_NODES
    value TABLE_PARAMETERS
    value TEST_WORD_LIST
    value TRAILING_Y
    value TYPESCRIPT_CALLABLE_NODES
    value TYPESCRIPT_FUNCTION_NODES
    value TYPESCRIPT_NAME_NODES
    value TYPESCRIPT_PARAMETER_NODES
    value TYPE_ALIAS_ANNOTATION
    value TYPE_FORMS
    value TYPE_NAME
    value UNUSED_RECORD_RULE
    value UPPER_WORD
    value VOWEL_SUFFIX
    value WORD_FORM_CONSONANT
    value WORD_FORM_SUFFIXES
    value WORD_SEPARATORS
config/configurations/nextjs.ts
    value CI_ENVIRONMENT
    value NEXT_PACKAGE
    value NEXT_PAGES_FOLDERS
    value NEXT_RULES
    value NEXT_RULE_OPTIONS
    value NEXT_SERVER_FILES
    value NEXT_TYPEGEN_COMMAND
config/configurations/nginx.ts
    value ADD_HOST_FLAG
    value CERTIFICATE_ARGUMENTS
    value CERTIFICATE_DIRECTIVES
    value DOCKER_RUN_ARGUMENTS
    value ERROR_LOCATION
    value HOST_PATTERNS
    value LOCAL_NAMES
    value LOOPBACK_ADDRESS
    value MOUNT_FLAG
    value NGINX_CERTIFICATE_FILE
    value NGINX_COPY_PREFIX
    value NGINX_DUMP_FILE_LINE
    value NGINX_EMERGENCY_MARK
    value NGINX_FOLDER
    value NGINX_KEY_FILE
    value NGINX_MAIN_TARGET
    value NGINX_TEST_COMMAND
    value NGINX_VARIABLE_MARK
    value OPENSSL_CERTIFICATE_FLAG
    value OPENSSL_KEY_FLAG
    value OPENSSL_PROGRAM
config/configurations/postgres/access.ts
    value GRANT_ALL_MESSAGE
    value GRANT_ALL_RULE
    value GRANT_EXPLANATIONS
    value IDENTITY_CALL_MESSAGE
    value IDENTITY_FUNCTIONS
    value OPEN_POLICY_MESSAGE
    value POLICY_ACTIONS
    value POLICY_CLAUSE
    value POLICY_NAME_EXPLANATIONS
    value POLICY_NAME_RULE
    value POLICY_NAME_VERB
    value POLICY_ROLES_MESSAGE
    value POLICY_ROLE_JOINER
    value POLICY_ROLE_WORDS
    value POLICY_RULES
    value POLICY_SUBJECT_PATTERN
    value PUBLIC_CALL_RULE
    value ROW_SECURITY_EXPLANATIONS
    value ROW_SECURITY_RULE
    value SECURITY_INVOKER_MESSAGE
    value TRIGGER_GRANT_RULE
config/configurations/postgres/functions.ts
    value BLOCK_FRAME_LINE
    value CAUGHT_ERROR_WORDS
    value COMPILED_LANGUAGES
    value CONCATENATION_OPERATOR
    value COPIED_PATH_MESSAGE
    value COPIED_SEARCH_PATH
    value DEFINER_FUNCTION_EXPLANATIONS
    value DEFINER_REASON_MESSAGE
    value DEFINER_REASON_RULE
    value DEFINER_SEARCH_PATH_RULE
    value DYNAMIC_SQL_EXPLANATIONS
    value DYNAMIC_SQL_MESSAGE
    value DYNAMIC_SQL_RULE
    value EXPOSED_SCHEMAS
    value FORMAT_FUNCTION
    value FUNCTION_DECLARATION_EXPLANATIONS
    value FUNCTION_DECLARATION_RULES
    value FUNCTION_FINGERPRINT
    value FUNCTION_SHAPE_EXPLANATIONS
    value FUNCTION_SHAPE_RULES
    value INLINED_VOLATILITIES
    value LITERAL_PATTERNS
    value LOST_ERROR_MESSAGE
    value NESTING_STATEMENTS
    value OTHERS_CONDITION
    value POSTGRES_FUNCTION_SIZE_EXPLANATIONS
    value POSTGRES_TRIVIAL_EXPLANATIONS
    value QUOTED_BODY_MESSAGE
    value RAISE_EXCEPTION_LEVEL
    value SAFE_SCHEMAS
    value SCALAR_SELECT_CLAUSES
    value SECURITY_DEFINER_MESSAGE
    value STRING_CONSTANT_PATH
    value STRING_LITERAL_START
    value TRANSACTION_CONTROL_KINDS
    value TRIVIAL_FUNCTION_RULE
    value UNQUOTED_FORMAT
config/configurations/postgres/layout.ts
    value BRACKET_SPACING
    value CALL_ENTRY_SIZE
    value CLOSING_BRACKETS
    value COMMENT_GAP
    value COMMENT_LABEL
    value COMMENT_LAYOUT_EXPLANATIONS
    value COMMENT_LAYOUT_MESSAGES
    value COMMENT_LAYOUT_RULES
    value COMMENT_RULER
    value COMMENT_TOKENS
    value GRANTS_SECTION
    value GRANT_GROUPS
    value GRANT_KIND_GROUPS
    value GRANT_ORDER_EXPLANATIONS
    value GRANT_ORDER_RULES
    value GRANT_RUN_MESSAGE
    value JSON_BUILD_CALL
    value LIST_JOIN_MESSAGE
    value LIST_LAYOUT_EXPLANATIONS
    value LIST_LAYOUT_MESSAGE
    value LIST_LAYOUT_RULE
    value LIST_MARKER
    value LIST_PARENTHESES
    value LIST_PUNCTUATION
    value LONE_LINE_FEED
    value MASK_FILLER
    value OPENING_BRACKETS
    value POSITION_KEYS
    value POSTGRES_COMMENT_LINE
    value PRIVILEGE_ORDER
    value PRIVILEGE_ORDER_MESSAGE
    value RUN_GAP
    value RUN_TAIL
    value SQL_SPACE
    value SQL_SPACE_RUN
    value TABLE_GRANT_KINDS
config/configurations/postgres/migrations.ts
    value DELETED_MIGRATION_MESSAGE
    value DOWN_MIGRATION_SUFFIX
    value DRIFT_GUARD_MESSAGE
    value DRIFT_GUARD_RULE
    value EDITED_MIGRATIONS_CHECK
    value EDITED_MIGRATION_EXPLANATIONS
    value FORMER_MIGRATION_VERSION
    value FROZEN_EDIT_MESSAGE
    value FROZEN_RULE
    value MIGRATION_DOWN
    value MIGRATION_ORDER_CHECK
    value MIGRATION_ORDER_EXPLANATIONS
    value MIGRATION_RULES
    value MIGRATION_SYNTAX_SKIP
    value MIGRATION_VERSION
    value MISSING_VERSION_MESSAGE
    value PRISMA_MIGRATION_FILE
    value REPLACEMENT_DRIFT_MESSAGE
    value SQUAWK_ALL_LEVEL_ON
config/configurations/postgres/schema.ts
    value AMBIGUOUS_ROUTINE_RULE
    value BUILT_IN_SCHEMA
    value CALL_PRIVILEGE
    value CASE_COLUMN_NAME
    value CONSTRAINT_NAME_EXPLANATIONS
    value CONSTRAINT_NAME_RULE
    value CONSTRAINT_SUFFIXES
    value DEFAULT_INDEX_SUFFIX
    value DISABLED_OPTION_VALUES
    value EXPRESSION_COLUMN_NAME
    value EXPRESSION_KEYWORDS
    value FOREIGN_KEY_FINGERPRINT
    value FOREIGN_KEY_INDEX_EXPLANATIONS
    value FOREIGN_KEY_INDEX_RULE
    value FUNCTION_KINDS
    value INDEX_NAME_RULE
    value INDEX_NAME_SUFFIX
    value KEYWORD_ROLES
    value KEY_CONSTRAINT_KINDS
    value MAX_NAME_BYTES
    value PUBLIC_ROLE
    value PUBLIC_SCHEMA
    value RELATION_KINDS
    value SCHEMA_NAME_INDEX
    value SEARCH_PATH_SETTING
    value SECURITY_INVOKER_OPTION
    value TRIGGER_RETURN_TYPES
config/configurations/postgres/sections.ts
    value BANNER_LINE_MESSAGE
    value BANNER_TITLE_MESSAGE
    value CHECK_FUNCTIONS_SECTION
    value COMMENT_PREFIX
    value CRON_SCHEMA
    value DATA_API_CHANNEL
    value FILE_HEADER_TITLE
    value FUNCTION_SECTIONS
    value KIND_SECTIONS
    value MIGRATION_SECTIONS
    value NO_SECTIONS_MESSAGE
    value PLACED_SECTIONS
    value POSTGRES_LINE_BREAK_GAP
    value PREAMBLE_MESSAGE
    value PREAMBLE_STATEMENTS
    value ROW_SECURITY_FIRST_MESSAGE
    value ROW_SECURITY_RUN_MESSAGE
    value ROW_SECURITY_SECTION
    value ROW_SECURITY_SUBTYPES
    value SECTION_BANNER_EQUALS
    value SECTION_BANNER_LINE
    value SECTION_BANNER_PATTERN
    value SECTION_EXPLANATIONS
    value SECTION_ORDER
    value SECTION_RULES
    value SECTION_TOPIC_SEPARATOR
    value STATEMENT_SECTIONS
    value TABLE_ORDER_MESSAGE
config/configurations/postgres/statement-layout.ts
    value CASE_DEPTHS
    value CHECK_LAYOUT_MESSAGES
    value CHECK_OPEN
    value CHECK_STATEMENTS
    value CONDITION_WORD
    value FOREIGN_KEY_ACTIONS
    value FOREIGN_KEY_ACTIONS_MESSAGE
    value FUNCTION_CLAUSE_ORDER
    value FUNCTION_LAYOUT_MESSAGE
    value FUNCTION_OPENING_WORD
    value GRANTEE_START
    value GRANT_LAYOUT_MESSAGES
    value GRANT_ON
    value GRANT_TARGET_MESSAGE
    value POLICY_LAYOUT_MESSAGE
    value REFERENCES_END
    value REFERENCES_WORD
    value SECURITY_INVOKER
    value STATEMENT_CLAUSES
    value STATEMENT_COMMENT_MESSAGE
    value STATEMENT_LAYOUT_EXPLANATIONS
    value STATEMENT_LAYOUT_RULES
    value TABLE_CONSTRAINT_ORDER
    value TABLE_LAYOUT_MESSAGES
    value TIMESTAMP_COLUMNS
    value TOP_COMMA
    value TRIGGER_LAYOUT_MESSAGE
    value VALUES_LAYOUT_MESSAGE
    value VALUES_WORD
config/configurations/prose.ts
    value ACRONYMS
    value ACRONYM_DEFINITION_PATTERN
    value ACRONYM_MESSAGE
    value ACRONYM_NAME
    value ACRONYM_PATTERN
    value ALL_FILES_SECTION
    value AMBIGUOUS_DATE
    value BANNED_HEADINGS
    value BANNED_HEADING_MESSAGE
    value BLOCK_IGNORES
    value DATE_RULE
    value DIGIT_WORD_PATTERN
    value FILE_NAME_PATTERN
    value HEADING_CASE_STYLE
    value LENGTH_STYLES
    value MARKUP_RULES_COMMENT
    value MIN_ALERT_LINE
    value NO_OUTPUT
    value NO_STYLES_LINE
    value PROSE_GRAMMARS
    value SCRIPT_GRAMMAR
    value STYLES_PATH_COMMENT
    value TERMS_MESSAGE
    value TOKEN_IGNORES
    value VALE_ARGUMENTS
    value VALE_COMMENT_RULES
    value VALE_ERROR_LINE
    value VALE_MARKUP_FILES
    value VALE_MARKUP_RULES
    value VALE_MESSAGE_RULES
    value VALE_OFF_RULES
    value VALE_REGEX_SYMBOLS
    value VALE_SKIPPED_SCOPES
    value VOCAB_LINE
config/configurations/python.ts
    value BASEDPYRIGHT_ALL_LEVEL_OPTIONS
    value BASEDPYRIGHT_CHECK
    value BASEDPYRIGHT_DEFAULT_OPTIONS
    value BASEDPYRIGHT_LEVELS
    value BASEDPYRIGHT_OPTIONS
    value CLASS_DOCSTRING_OPENING
    value DEPTRY_COMMAND
    value DEPTRY_EXCLUDE_FLAG
    value DEPTRY_FIRST_PARTY_FLAG
    value DOCSTRING_STYLES
    value GOOGLE_DOCSTRING
    value INSTALL_FILE_TAGS
    value MINIMUM_PYTHON
    value NON_WORD_RUN
    value NO_LOCKFILE_NOTE
    value NO_PYPROJECT_NOTE
    value NUMPY_DOCSTRING
    value PIP_INSTALL
    value PIP_INSTALL_EXPLANATIONS
    value PIP_INSTALL_MESSAGE
    value PLACEHOLDERS
    value PROJECT_NAME_SEPARATORS
    value PYDANTIC_PACKAGE
    value PYDOCLINT_ALL_LEVEL_OPTIONS
    value PYDOCLINT_COMMAND
    value PYDOCLINT_DEFAULT_STYLE
    value PYDOCLINT_STYLE_FLAG
    value PYDOCLINT_TYPE_OPTIONS
    value PYTHON_FILES
    value PYTHON_RULES
    value PYTHON_SOURCE_FOLDER
    value RAISES_MISMATCH_HELP
    value RAISES_MISMATCH_RULE
    value REQUIREMENTS_FILE_MESSAGE
    value REQUIREMENTS_FOLDER_FILE
    value RUFF_CHECK
    value RUFF_CONSOLE_RULES
    value RUFF_ISORT
    value RUFF_PATH_RULES
    value RUFF_RUNTIME_TYPES
    value RUFF_TIDY_IMPORTS
    value RUFF_UNFIXABLE
    value UV_RUN_ARGUMENTS
    value VULTURE_COMMAND
    value VULTURE_EXPLANATIONS
    value VULTURE_FINDING
config/configurations/secrets.ts
    value ENVIRONMENT_DEFAULT_RULE
    value ENVIRONMENT_READ_LANGUAGES
    value ENV_KEY_LINE
    value GITLEAKS_FILES_MODE
    value GITLEAKS_GIT_MODE
    value GITLEAKS_IGNORE_FILE
    value GITLEAKS_IGNORE_FINDING
    value GITLEAKS_LOG_FLAG
    value GITLEAKS_LOG_OPTIONS
    value GITLEAKS_STAGED_FLAG
    value GIT_ATTRIBUTE_SOURCE_VARIABLE
    value MISSING_KEY_RULE
    value ROOT_PLACEHOLDER
    value SECRET_KEY_NAME
config/configurations/shared.ts
    value ASTRO_FILES
    value ASTRO_SCRIPT_FILES
    value ASTRO_TAG
    value BASH_SOURCE_COMMANDS
    value BUCKETS_TABLE
    value COMPILER_OPTIONS
    value DEFAULT_LEVEL_OPTIONS
    value DEFAULT_QUOTES
    value DENO_CONFIG_FILES
    value ESLINT_SETTINGS_TABLE
    value EXCLUDE_FLAG
    value GENERATOR_IGNORED_FOLDERS
    value GENERATOR_OUTPUT_EXPLANATIONS
    value GENERATOR_OUTPUT_RULES
    value GRAMMAR_CONFIGURATIONS
    value IGNORE_SECTION_TITLES
    value IGNORE_SYNTAXES
    value JAVASCRIPT_TAG
    value MAIN_FUNCTION
    value MISSING_MODULE_RULE
    value NESTJS_COMPILER_OPTIONS
    value NODE_SHEBANG_TAG
    value PARENT_TSCONFIG_SKIP
    value POSTGRES_PARSER_DIALECTS
    value PYTHON_PACKAGE_FILE
    value QUOTED_MODULE
    value REACT_FILES
    value SIZE_LIMITS
    value SQL_EXTENSION
    value SQL_UNUSED_INPUT
    value SQL_UNUSED_PREFIX
    value SQL_WORD
    value STANDALONE_OPTIONS
    value SVELTE_ESLINT_PARSER
    value SVELTE_TAG
    value SYNTAX_EXPLANATIONS
    value SYNTAX_RULE
    value TSBUILDINFO_FLAG
    value TSCONFIG_COPY_FOLDER
    value TSCONFIG_TSBUILDINFO
    value TSC_BUILD_COMMAND
    value TSC_COMPILER_INPUT_PATHS
    value TSC_CONFIG_INPUT_PATHS
    value TSC_PROJECT_COMMAND
    value TSC_REFERENCE_BUNDLE
    value TSC_REFERENCE_OUTPUT_FOLDER
    value TSC_UNFORMATTED_OUTPUT
    value TYPESCRIPT_DEFAULTS
    value TYPESCRIPT_ESLINT_PARSER
    value TYPESCRIPT_TAG
    value TYPESCRIPT_TSCONFIG_CHECK
    value VUE_ESLINT_PARSER
config/configurations/site.ts
    value ALIAS_WILDCARD_SIDES
    value ASSET_FOLDER
    value ASSET_GLOB_CALL
    value ASSET_REFERENCE_PREFIX
    value ASSET_REFERENCE_SUFFIX
    value BUILD_RULE
    value BUILD_SCRIPT
    value CONVENTIONAL_ASSETS
    value CSS_COMMENT
    value CSS_EXTENSION
    value GENERATED_MARKUP_PACKAGES
    value GENERATED_MARKUP_RULES
    value HTML_EXTENSION
    value HTML_VALIDATE_FORMATTER_FLAG
    value HTML_VALIDATE_OUTPUT
    value HTML_VALIDATE_TOOL
    value INDEX_PAGE
    value LYCHEE_ARGUMENTS
    value LYCHEE_TOOL
    value PURGECSS_CONTENT
    value PURGECSS_PROCESS
    value PURGECSS_TOOL
    value REMAP_FLAG
    value ROOT_FOLDER_FLAG
    value SELECTOR_NAME_CHARACTER
    value SITEMAP_EXPLANATIONS
    value SITEMAP_EXTENSION
    value SITEMAP_FILE
    value SITE_BUILD_FOLDERS
    value SITE_HTML_VALIDATE_RULES
    value SITE_RULES
    value STYLE_EXTENSIONS
    value STYLE_SCOPING
    value TEXT_EXTENSIONS
    value UNBUILT_SITE_NOTE
    value UNLISTED_PAGE_MESSAGE
    value UNUSED_ASSET_EXPLANATIONS
    value UNUSED_ASSET_MESSAGE
    value UNUSED_ASSET_RULE
    value VITEPRESS_CONFIG
config/configurations/sql.ts
    value BRACKET_GAPS
    value BUILT_IN_TYPES
    value COLUMN_ALIAS
    value COLUMN_END
    value JOIN_LEAD
    value KEYWORD_CALL
    value KEYWORD_CALL_END
    value KEYWORD_DIALECT_NOTE
    value KEYWORD_EXPLANATIONS
    value KEYWORD_MESSAGES
    value KEYWORD_RULES
    value LATERAL_WORD
    value OPENING_BRACKET_NEXT
    value PLPGSQL_KEYWORDS
    value PLPGSQL_SPECIAL_NAMES
    value POSITIONAL_INSERT
    value POSITIONAL_SET_BRANCH
    value POSTGRES_OPERATOR
    value QUALIFIER
    value ROWS_FROM
    value ROWS_FROM_ALIAS
    value ROWS_FROM_TABLE_RULES
    value SAVEPOINT_KINDS
    value SAVEPOINT_WORDS
    value SELECT_LIST_END
    value SELECT_LIST_START
    value SPECIAL_NAME
    value SQLFLUFF_ALIAS_RULE
    value SQLFLUFF_BODY_RULES_OFF
    value SQLFLUFF_CHECK
    value SQLFLUFF_COLUMN_RULES
    value SQLFLUFF_CONSISTENCY_ARGS
    value SQLFLUFF_CONSISTENCY_RULE
    value SQLFLUFF_EXCLUDE_FLAG
    value SQLFLUFF_IGNORE_PARSING_ARGUMENTS
    value SQLFLUFF_JOIN_RULE
    value SQLFLUFF_KEYWORD_CALLS
    value SQLFLUFF_NAME_RULES
    value SQLFLUFF_OFFSET_RULE
    value SQLFLUFF_PARSE_RULE
    value SQLFLUFF_POSTGRES_RULE_OPTIONS
    value SQLFLUFF_REFERENCE_RULE
    value SQLFLUFF_RULE_OPTIONS
    value SQLFLUFF_SELECT_RULES
    value SQLFLUFF_SPACE_RULE
    value SQLFLUFF_SPACING_RULES
    value SQLFLUFF_SUBQUERY_RULE
    value SQLFLUFF_TARGETS_RULE
    value SQLFLUFF_TYPE_RULE
    value SQL_COPY_WORD
    value SQL_FILES
    value SQL_FIX_REFUSAL
    value SQL_LINE_BREAK
    value SQL_TAG
config/configurations/structure.ts
    value BARE_BLOCK_MESSAGE
    value BARE_BLOCK_RULE
    value BARE_NAME_NODES
    value CAPITALIZED_NAME
    value CLONE_RULE
    value COMPANION_SUFFIX
    value CONFIG_PATTERNS
    value COUNTED_FUNCTION_NODES
    value DECLARATION_NODES
    value DEFAULT_EXPORT_NAME
    value EMPTY_FOLDER_RULE
    value FILE_FOLDER_CLASH_RULE
    value FILE_LIMIT_NAME
    value FORWARDING_NODES
    value FUNCTION_LABEL
    value FUNCTION_ORDER_RULE
    value GSPOT_FIXED_NAMES
    value HOOK_FOLDERS
    value IMPORT_EXPLANATIONS
    value IMPORT_RULE_CHECK_RULES
    value IMPORT_RULE_EXTENSIONS
    value INDEX_BASE_NAMES
    value JSCPD_ARGUMENTS
    value JSCPD_CHECK
    value JSCPD_CONFIG_FILE
    value JSCPD_IGNORED
    value JSCPD_IMPORT_PATTERNS
    value JSCPD_REPORT_FILE
    value JSCPD_TOOL
    value LONE_FILE_RULE
    value MEMBER_DOT
    value MISE_HOOKS_PATH
    value NON_USE_PARENTS
    value NON_WORD_CHARACTERS
    value OUTPUT_FLAG
    value OWN_FILES_ONLY
    value PASS_THROUGH_FOLDER_RULE
    value PLACEHOLDER_FILES
    value PYTHON_CONTRACT_DECORATOR
    value PYTHON_EXPORT_LIST
    value PYTHON_INITIALIZERS
    value PYTHON_PROTOCOLS
    value PYTHON_SOURCE_ROOTS
    value PYTHON_TEST_CLASS
    value PYTHON_TEST_METHOD
    value READ_OUTSIDE_READER_RULE
    value SCRIPT_FUNCTION_DECLARATIONS
    value SCRIPT_FUNCTION_VALUES
    value SHARED_DECISION_NODES
    value SHARED_PREFIX_RULE
    value SOURCE_QUERIES
    value SPEC_SUFFIX
    value SWIFT_ACCESSOR_NODES
    value SWIFT_ACCESSOR_OWNERS
    value SWIFT_FUNCTION_LABELS
    value SWIFT_INITIALIZERS
    value SWIFT_TEST
    value TEST_CALL_NAMES
    value TRIVIAL_FILE_MESSAGE
    value TRIVIAL_FUNCTION_EXPLANATIONS
    value TRIVIAL_FUNCTION_RULES
    value TYPE_ALIAS_NODES
    value TYPE_FILE_CASE
    value TYPE_REFERENCE_NODES
    value UNCOVERED_FILE_MESSAGE
    value UNNAMED_VARIABLE_LABEL
    value USE_NODES
config/configurations/supabase.ts
    value BUCKET_COLUMN
    value BUCKET_FINGERPRINT
    value DENO_CHECK_COMMAND
    value DENO_CHECK_EXPLANATIONS
    value DENO_ERROR_LINE
    value DENO_IMPORT_MAP_FLAG
    value DENO_LINT_COMMAND
    value DENO_LINT_NAME
    value DENO_LOCATION
    value ESCAPED_BUCKETS_TABLE
    value FILE_URL_PREFIX
    value FUNCTION_ENTRYPOINT
    value SERVICE_ROLE_KEY_MESSAGE
    value SERVICE_ROLE_KEY_NAMES
    value SHARED_PREFIX
    value STORAGE_POLICY_EXPLANATIONS
    value STORAGE_POLICY_TABLE
    value SUPABASE_CHECK_RULES
    value SUPABASE_DATABASE_ERROR
    value SUPABASE_DATABASE_NOTE
    value SUPABASE_PROJECT_FILE
    value SUPABASE_RULES
    value VERIFY_JWT_KEY
    value VERIFY_JWT_MESSAGE
config/configurations/swift/build.ts
    value BUILD_LEVELS
    value BUILD_LOCK
    value BUILD_LOCK_WAIT_MILLISECONDS
    value BUILD_LOG
    value BUILD_SOURCE_FOLDER
    value CODE_SIGNING_OFF
    value COMPILER_RULE
    value DERIVED_DATA_FLAG
    value DERIVED_DATA_FOLDER
    value MACOS_PRIVATE_PATH
    value MESSAGE_LINE
    value NO_SWIFT_PROJECT_NOTE
    value PACKAGE_INDEX_STORE
    value PACKAGE_SCRATCH_FOLDER
    value REPORTED_LEVELS
    value RESPONSE_FILE
    value ROOT_BUILD_FOLDER
    value RULE_SUFFIX
    value SCOPE_FOLDER_PREFIX
    value SCRATCH_PATH_FLAG
    value SWIFTC_CALL
    value SWIFT_BUILD_COMMANDS
    value SWIFT_BUILD_FOLDER
    value SWIFT_BUILD_NAME
    value SWIFT_PROGRAM
    value SWIFT_TEST_COMMAND
    value WARNING_LEVELS
    value XCODEBUILD_PROGRAM
    value XCODE_CLEAN_ACTION
    value XCODE_DESTINATION_FLAG
    value XCODE_INDEX_STORE
    value XCODE_PROJECT_FLAG
    value XCODE_SCHEME_FLAG
    value XCODE_SCHEME_MESSAGE
    value XCODE_TEST_ACTION
    value XCODE_WARNINGS_MARKER
    value XCODE_WORKSPACE_FLAG
    value XCODE_WORKSPACE_SUFFIX
config/configurations/swift/linters.ts
    value ANALYZER_RULE
    value COMPILER_LOG_FLAG
    value PERIPHERY_COMMAND
    value PERIPHERY_INDEX_STORE_FLAG
    value PERIPHERY_RETAIN
    value PERIPHERY_TOOL
    value SWIFTFORMAT_ALL_LEVEL_ON
    value SWIFTFORMAT_COMMAS
    value SWIFTFORMAT_OFF_REASONS
    value SWIFTFORMAT_OPTIONS
    value SWIFTLINT_ANALYZER
    value SWIFTLINT_ANALYZE_COMMAND
    value SWIFTLINT_COMMENTS
    value SWIFTLINT_FUNCTION_NESTING
    value SWIFTLINT_LEVEL_NOTE
    value SWIFTLINT_OPT_IN
    value SWIFTLINT_TOOL
    value SWIFT_FILES
    value SWIFT_TOOLS_VERSION
    value UNUSED_RULE
config/configurations/swift/security.ts
    value LOG_FUNCTIONS
    value LOG_METHODS
    value PLIST_READ_EXPRESSION
    value PRIVACY_LABEL
    value PUBLIC_PRIVACY
    value SECRET_PLIST_KEY
    value SECRET_VALUE
    value SECRET_WORD
    value SQLITE_FUNCTIONS
    value SQL_INTERPOLATION_FINDING
    value SWIFT_SECRET_FINDINGS
    value SWIFT_SECURITY_EXPLANATIONS
    value SWIFT_SECURITY_RULES
    value UNSAFE_SWIFT_NAMES
    value USER_DEFAULTS_DECLARATION
    value USER_DEFAULTS_RECEIVER
    value WEAK_HASH
config/configurations/swift/tests.ts
    value APP_TARGET_SUFFIX
    value COVERAGE_BUNDLE
    value COVERAGE_RULE
    value DISABLED_TEST_MESSAGE
    value DISABLED_TEST_RULE
    value FAILED_BUILD_NOTE
    value FAILED_TEST_RULE
    value MISSING_COVERAGE_MESSAGE
    value REASON_COMMENT_LINE
    value REASON_GROUP_INDEX
    value SKIP_REASON_ARGUMENT
    value SWIFT_CODECOV_COMMAND
    value SWIFT_DESCRIBE_COMMAND
    value SWIFT_PACKAGE_NAME
    value SWIFT_STRING_LITERAL
    value SWIFT_TARGET_MODULE
    value SWIFT_TESTING_FAILURE_LINE
    value SWIFT_TESTS_MESSAGE
    value SWIFT_TEST_EXPLANATIONS
    value SWIFT_TEST_NAME
    value TEST_RUNNER_MESSAGE
    value TEST_TARGET_TYPE
    value XCCOV_COMMAND
    value XCODE_COVERAGE_FLAGS
    value XCTEST_FAILURE_LINE
    value XCTEST_PREFIX
config/configurations/testing.ts
    value COPIES_EXCLUDE_GLOB
    value COVERAGE_ALL_OFF_FLAG
    value COVERAGE_ANY_CHARACTER
    value COVERAGE_BRACE_LIST
    value COVERAGE_CONFIG_FLAG
    value COVERAGE_ESCAPE
    value COVERAGE_ESCAPED_BRACKETS
    value COVERAGE_FOLDER_BRACKETS
    value COVERAGE_INI_FILES
    value COVERAGE_INI_SECTION
    value COVERAGE_RC_FILE
    value COVERAGE_WILDCARD_START
    value NON_PYTHON_TEST_PATTERNS
    value PARAMETRIZED_TEST_PATH
    value PYTEST_FOLDER_ARGUMENT
    value VAGUE_TEST_TITLE_WORDS
config/configurations/typescript.ts
    value DEFAULT_PROJECT_FILE_LIMIT
    value DEFAULT_PROJECT_LIMIT_OPTION
    value MISSING_TSCONFIG_HELP
    value MISSING_TSCONFIG_MESSAGE
    value MISSING_TSCONFIG_RULE
    value OPTION_HELP
    value STRICT_FAMILY_OPTIONS
    value TSCONFIG_EXPLANATIONS
    value TSCONFIG_NAME
    value TYPESCRIPT_RULES
    value TYPESCRIPT_TEST_RULES
    value UNREADABLE_TSCONFIG_HELP
    value UNREADABLE_TSCONFIG_RULE
config/configurations/xcode.ts
    value ASSET_CONTENTS
    value ASSET_EXPLANATIONS
    value ASSET_KIND_SUFFIX
    value ASSET_REFERENCE_ENDINGS
    value BUILD_SETTING_EXPLANATIONS
    value DEFAULT_SOURCE_LANGUAGE
    value EMPTY_SET_MESSAGE
    value IMAGE_SET
    value INSECURE_TRANSPORT_MESSAGE
    value INSECURE_TRANSPORT_SETTING
    value LINT_SCRIPT
    value NAMED_SETS
    value PLIST_KEY
    value UNTARGETED_FILE_MESSAGE
    value WORD_SEPARATOR
    value XCODE_RULES
    value XCSTRINGS_EXPLANATIONS
config/engine.ts
    value BASE_FLAG
    value BATCH_FILE
    value BROKEN_TOOL_ADVICE
    value CANCELED_CHECK_NOTE
    value CHECK_STATUSES
    value COMMAND_PLACEHOLDER
    value COMMENT_BLIND_ARGUMENTS
    value COMPARED_CONTENTS
    value CONFIG_BOUND_RUNNERS
    value CONFIG_PLACEHOLDER
    value COPY_FOLDER_NAME
    value COPY_FOLDER_TRIES
    value COPY_IGNORE_TEXT
    value COPY_ROOT
    value COPY_ROOT_FILES
    value COVERAGE_DIMENSIONS
    value DECLARATION_CONFIG_EXTENSIONS
    value DEPENDENCY_FILES
    value DEPENDENCY_REVISION_NOTE
    value DOCKER_DAEMON_NOTE
    value DOCKER_MISSING_MESSAGE
    value DOCKER_TOOL
    value EACH_PLACEHOLDER
    value EMPTY_FINDING_MESSAGE
    value ESCAPED_COPIES_FOLDER
    value FAILED_STATUSES
    value FILES_BETWEEN_PAUSES
    value FILES_PLACEHOLDER
    value FILE_GROUP
    value FILE_LINK
    value FILE_PLACEHOLDER
    value FIX_CANCELED_MESSAGE
    value FIX_FLAG
    value FIX_ROUNDS
    value FORMATTER_CHECKS
    value GSPOT_CHECK_PREFIX
    value HOOK_FLAG
    value IGNORED_PATHS_MESSAGE
    value INCOMPLETE_STATUSES
    value INVALID_FINDING_MESSAGE
    value JSON_PREVIEW_LENGTH
    value JSON_START
    value KNIP_ISSUE_MESSAGES
    value LEADING_DOT_SLASH
    value LOCAL_RULES_SETTING
    value LOCAL_RULE_EXTENSION
    value MISSING_GENERATED_FILE_MESSAGE
    value MISSING_RULE_HELP
    value MISSING_RULE_MESSAGE
    value MODULE_FAILURE
    value NO_ERROR_OUTPUT_MESSAGE
    value NO_FILES_MESSAGE
    value NO_OUTPUT_MESSAGE
    value ONLY_FLAG
    value OUT_OF_MEMORY
    value OUT_OF_MEMORY_MESSAGE
    value PASSED_RESULT
    value PATH_PLACEHOLDER
    value POINTER_PLACEHOLDER
    value PROCESS_KILLED_LINE
    value PROCESS_PLACEHOLDER_LIMIT
    value PROGRESS_INTERVAL_MILLISECONDS
    value RAN_STATUSES
    value REPORTED_SKIP_CAUSES
    value RULE_GROUP
    value RUNNING_CHECKS_SHOWN
    value SEMGREP_PARSE_ERRORS
    value SEMGREP_PARSE_EXIT
    value SEMGREP_PARSE_RULE
    value SEMGREP_UNMATCHED_SUPPRESSION
    value SETTING_ONLY_PLACEHOLDER
    value SHORT_HASH_LENGTH
    value SKIP_CAUSES
    value STAGED_FILES
    value STAGED_FLAG
    value STAGE_FILTERS
    value STALE_IGNORE_EXPLANATION
    value STALE_IGNORE_RULE
    value TAPLO_OUTPUTS
    value TOOL_ARGUMENTS_MESSAGE
    value UNIX_COMMAND_LIMIT
    value UNSAFE_FIXES
    value WINDOWS_ARGUMENT_OVERHEAD
    value WINDOWS_COMMAND_LIMIT
    value WINDOWS_ESCAPE_EXPANSION
    value WINDOWS_PROCESS_LIMIT
    value WINDOWS_QUOTES_LENGTH
    value WORKING_TREE
    value WORKSPACE_PLACEHOLDER
config/generation/builders.ts
    value ALL_LEVEL_MARKER
    value BIN_FOLDER_START
    value BLANK_LINE
    value CHECKOUT_OPTIONS
    value CI_BASE_ARGUMENTS
    value CI_BASE_VARIABLE
    value CI_DIFF_LINES
    value CI_DIFF_MESSAGE
    value CI_EXAMPLE_TEST_CHECKS
    value CI_FILES
    value CI_JOB_NAME
    value CI_PINS
    value CI_STEP_NAMES
    value CI_TIMEOUT_MINUTES
    value COMMANDS_HEADING
    value COMMIT_MESSAGE_PATH_LINES
    value FOLDER_RULE_LINE
    value GENERATED_FILES_LINE
    value GENERATED_HEADER_TEXT
    value GITHUB_BASE_EXPRESSION
    value GITHUB_CONCURRENCY
    value GITHUB_EVENTS
    value GITHUB_EVENT_BASES
    value GITHUB_EXPRESSION_MESSAGE
    value GITHUB_PUSH_CONDITION
    value GITHUB_WORKFLOW
    value GITLAB_BASE_LINE
    value GITLAB_CACHE
    value GITLAB_CACHE_FOLDER
    value GITLAB_EVENT_BASES
    value GITLAB_MISE_FOLDER
    value GITLAB_MISE_IMAGE
    value GITLAB_RULES
    value GITLAB_VARIABLES
    value GITLAB_WORKFLOW
    value HOOK_PROGRAM_MISSING
    value HOOK_REPORT_SENTENCE
    value LFS_MISSING_GUARD
    value MARKDOWN_HEADING
    value PUSH_CHECK_SENTENCE
    value PUSH_INPUT_REPLAY
    value PUSH_INPUT_SAVE
    value PYRIGHT_CONFIG_FILE
    value RULES_HEADING
    value RULE_FIT_LINE
    value RULE_OPENING_PREFIX
    value RULE_PRECEDENCE_LINE
    value SETTINGS_EDIT_LINES
    value SLASH_COMMENT_EXTENSIONS
    value SLASH_COMMENT_FILES
    value STAGED_CHECK_SENTENCE
    value TEST_CHECK_NAME
    value YARN_PNP_FILE
config/generation/files.ts
    value BUILD_OUTPUT_FOLDERS
    value BUILD_OUTPUT_PATTERNS
    value CHANGE_LABEL_WIDTH
    value CONFIG_SCOPES_FOLDER
    value DIFF_CONTEXT_LINES
    value GSPOT_FOLDER_PATTERNS
    value HOOKS_CHANGED_NOTE
    value LEADING_PATH_SEGMENTS
    value ON_DISK_LABEL
    value OVERRIDES_PLACEHOLDER
    value STALE_LOCKFILE_NOTE
    value TARGET_MODULE_PLACEHOLDER
    value TARGET_PLACEHOLDER
    value TOOLS_CHANGED_NOTE
    value TS_EXTENSION
config/generation/setup.ts
    value ADDS_BLOCK_NOTE
    value ALWAYS_SELECTED_NOUN
    value ATTRIBUTES_ROW
    value CARRIED_TOOLS
    value CARRYOVER_GROUPS
    value CARRYOVER_HEADING
    value CARRYOVER_ROW_START
    value CHANGE_LATER_MESSAGE
    value CI_FILE_NOTE
    value CI_FILE_NOTES
    value CI_OFF_MESSAGE
    value COLUMN_GAP
    value COMMITLINT_CHECK
    value CONFIGURATION_WIDTH
    value DELETED_RULES_NOTE
    value DETECTED_SETTINGS
    value DROPPED_LINE_SETTINGS
    value DROPPED_LINE_SETTINGS_NOTE
    value EDITORCONFIG_FILE
    value EDITORCONFIG_WORDS
    value EMPTY_CARRYOVER
    value FIRST_NUMBER
    value FOREIGN_HOOK_NOTE
    value FORMATTER_DEFAULTS
    value GENERATED_FILE_NOUN
    value GSPOT_FOLDER_NOTE
    value GSPOT_PIN_NOTE
    value IGNORE_FILES
    value IGNORE_FILE_NAME
    value IGNORE_REASON_START
    value INSTALL_LOCKFILE_NOTE
    value LEADING_COMMENTS
    value LIMIT_RULE
    value LINT_COMMANDS_HEADING
    value LINT_FOLDERS_HEADING
    value LINT_FOLDER_MESSAGE
    value LOCAL_RECORDS
    value MARKDOWNLINT_ALIASES
    value MARKDOWNLINT_CHECK
    value MARKDOWNLINT_RETIRED_RULES
    value MARKDOWNLINT_RUNNER_FILE
    value NOT_COMPARED_MESSAGE
    value NPM_PIN_NOUN
    value ORIGIN_WIDTH
    value OTHER_CONFIG_MESSAGE
    value PRETTIER_DEFAULTS
    value PRETTIER_EXCLUDE_KEY
    value PRETTIER_FILE_FORMATS
    value PRETTIER_OVERRIDES_KEY
    value PRETTIER_PACKAGE_KEY
    value PRETTIER_SCRIPT_NAME
    value PRETTIER_SCRIPT_NOTE
    value PRINTED_RULE_TOOLS
    value PRINT_TIMEOUT_SECONDS
    value PROSE_TAGS
    value PYRIGHT_CHECKED_FILES
    value PYRIGHT_TABLES
    value PYTHON_PIN_NOUN
    value PYTHON_TAG
    value RENORMALIZE_NOTE
    value REPLACED_CONFIG_NOTE
    value REPLACING_FILE_NOTE
    value RUFF_ALL_SELECTOR
    value RUFF_ANY_PREFIX
    value RUFF_CHECK_IDS
    value RUFF_FORMAT_KEYS
    value RUFF_STYLE_KEYS
    value RULE_PRINT_FLAG
    value SCAN_FIRST_MESSAGE
    value SCRIPT_CONFIG_FILE
    value SCRIPT_EXTENSIONS
    value SCRIPT_FILES
    value SETTINGS_NOTE
    value TAB_STEP
    value TEMPLATE_SETTINGS_NOTE
    value TOOL_PIN_NOUN
    value UNREADABLE_CONFIG_MESSAGE
    value UNREAD_CONFIG_MESSAGE
    value UNREAD_SETTING_NOTE
    value UNREAD_SUBMODULE_MESSAGE
    value UNREAD_TYPOS_MESSAGE
config/main.ts
    value ALLOWED_CHOICES
    value COMMANDER_ERROR_PREFIX
    value COMMANDS_HELP_MESSAGE
    value COMMAND_SUGGESTION
    value DASH_VALUE_HELP
    value FATAL_ERROR_EVENTS
    value GLOBAL_OPTIONS
    value HELP_ERROR_CODE
    value HELP_FLAG
    value HELP_MIN_WRAP_WIDTH
    value HELP_WIDTH
    value INVALID_VALUE
    value NAME_LIST_SEPARATOR
    value PROCESS_ARGUMENTS_START
    value PROGRAM_EXIT_CODES
    value PROGRAM_HELP_FOOTER
    value UNKNOWN_COMMAND_ERROR_CODE
    value UNKNOWN_COMMAND_NAME
    value UNKNOWN_OPTION_ERROR_CODE
    value USAGE_LINE
    value YARN_BERRY_NOTE
    value YARN_CLASSIC_NOTE
config/manifests.ts
    value CASE_NAMES
    value CHECK_CWD_VALUES
    value CHECK_INPUT_HOOKS
    value CHECK_NEEDS
    value CHECK_RUNS
    value CHECK_STAGES
    value COMMIT_STAGE
    value CONFIGURATIONS_FOLDER
    value DEFAULT_FILE_PATTERN
    value DEFAULT_GROUPED_PATTERN
    value DEFAULT_OUTPUT_FORMAT
    value DEFAULT_PATTERN
    value DETECTION_LABELS
    value DETECTION_TAG_LABELS
    value DOCS_PATHS
    value DOCS_ROUTES
    value EXTENSION_PATTERN
    value FILE_KINDS
    value GROUPS
    value GSPOT_ADD
    value GSPOT_CHECK
    value GSPOT_IGNORE
    value GSPOT_INIT
    value GSPOT_INSTALL
    value GSPOT_PATHS
    value GSPOT_REMOVE
    value GSPOT_SCAN
    value HOOK_COMMANDS
    value INSTALLED_HOOKS
    value INSTALLER_VERSION_MESSAGE
    value LEVELS
    value MANIFEST_FILE
    value MAX_EXIT_CODE
    value MESSAGE_HOOK
    value MESSAGE_STAGE
    value MINIMUM_VERSION_PATTERN
    value MISE_CONFIG_FILE
    value MISE_LOCKFILE
    value NAMED_CATEGORIES
    value NAME_PATTERN
    value NUMERIC_MINIMUM_MESSAGE
    value POSTGRES_MIGRATIONS_PATH
    value PUSH_HOOK
    value PUSH_STAGE
    value ROOT_RUNS
    value RULES_FOLDER
    value RULE_FILE_PATTERN
    value RULE_PLACEHOLDER
    value SETTING_LANGUAGES
    value SHEBANG_TAG
    value SHIPPED_CHECKSUM_PATTERN
    value SHIPPED_FILES_FOLDER
    value SOURCE_FILE_GROUPS
    value STAGES
    value TOOL_KINDS
    value VALID_UNICODE_MESSAGE
config/parsers/code.ts
    value ALL_POSITIONAL_PARAMETERS
    value ARRAY_DECLARATION
    value ARRAY_PARSE_ERRORS
    value ARRAY_RETURN
    value ASSIGNMENT_TARGET
    value ASTRO_EXTENSION
    value ASTRO_FRONT_MATTER
    value ATOMIC_FRAME
    value BASH_BRANCH_NODES
    value BASH_COMMAND_NODES
    value BASH_COMPOUND_NODES
    value BASH_TOKEN_FORMS
    value BLOCK_COMMENT_END
    value BODY_RETURN
    value COMMENT_EXPRESSION
    value COMMENT_NODES
    value COMPONENT_EXTENSION
    value COMPONENT_GRAMMARS
    value DELEGATING_COMMANDS
    value DISCARDED_QUERY_SHIFT
    value DOCSTRING_PREFIXES
    value DOLLAR_TAG_BLOCKER
    value DOWNLOAD_COMMANDS
    value EMPTY_ASSIGNMENT
    value END_OF_OPTIONS
    value EXPANSION_NODES
    value EXPRESSION_SELECT
    value FENCE_GRAMMARS
    value FLAG_PREFIX
    value FORWARDED_ARGUMENTS
    value FOR_HEADER_FIELDS
    value GETOPTS_COMMAND
    value GLOBAL_DECLARATION_FLAG
    value GRAMMARS_FOLDER
    value GRAMMAR_EXTENSIONS
    value GRAMMAR_FILE_EXTENSION
    value GRAMMAR_NAMES
    value HTML_ALTERNATE_COMMENT_END
    value HTML_COMMENT
    value HTML_COMMENT_END
    value HTML_EMPTY_COMMENT
    value IDENTIFIER_START
    value IFS_VARIABLE
    value INTERPRETER_COMMANDS
    value JAVASCRIPT_DEFAULT_OPERATORS
    value JAVASCRIPT_ENVIRONMENT_FIELDS
    value JAVASCRIPT_ENVIRONMENT_GETTERS
    value JAVASCRIPT_LITERAL_NODES
    value JAVASCRIPT_PROPERTY_NODES
    value LIST_COMMA
    value LOCAL_DECLARATION_WORDS
    value MARKUP_TEXT_NODES
    value MAXIMUM_CODE_POINT
    value MDX_ESM
    value NOT_WHITE_SPACE
    value OS_ENVIRONMENT_MEMBERS
    value OS_MODULE
    value PARSES_BETWEEN_TURNS
    value PARSE_MODES
    value PLPGSQL_DYNAMIC_FIELDS
    value PLPGSQL_FILLING_KINDS
    value PLPGSQL_IMPLICIT_VARIABLES
    value PLPGSQL_NUMBERED_READS
    value PLPGSQL_QUERY_FIELDS
    value PLPGSQL_STATEMENT_PREFIX
    value PLPGSQL_VARIABLE_KINDS
    value POSITIONAL_PARAMETER
    value POSTGRES_WORD
    value PRIVATE_SWIFT_VISIBILITIES
    value PROGRAM_PREFIX_ARGUMENT
    value PYTHON_DECLARATION_NODES
    value PYTHON_DEFINITION_NODES
    value PYTHON_EXTENSION
    value PYTHON_EXTENSIONS
    value PYTHON_FROM_STATEMENT
    value PYTHON_FUNCTION_NODES
    value PYTHON_IMPORT_NODES
    value PYTHON_IMPORT_STATEMENT
    value PYTHON_LITERAL_NODES
    value PYTHON_MODULE_SUFFIXES
    value PYTHON_RAW_STRING_PREFIX
    value PYTHON_SCOPE_NODES
    value PYTHON_STRING_ESCAPE
    value PYTHON_STRING_ESCAPES
    value QUERY_SPACE_RUN
    value QUOTED_VALUE_NODES
    value RECORD_TYPE_NAME
    value RELATIVE_IMPORT
    value REMOVE_FILE_COMMAND
    value SAVED_IFS
    value SCRIPT_LANGUAGE_ATTRIBUTE
    value SEQUENCE_COMMAND
    value SHIFT_COMMAND
    value STRING_EXPANSION_NODES
    value STYLE_LINE_COMMENT
    value SWIFT_ATTRIBUTE_NODE
    value SWIFT_CALL_NODE
    value SWIFT_ENVIRONMENT
    value SWIFT_EXTENSION
    value SWIFT_IDENTIFIER_NODE
    value SWIFT_IMPORT_NODE
    value SWIFT_IMPORT_TAG
    value SWIFT_TAG_WORDS
    value SWIFT_TEST_ATTRIBUTES
    value SWIFT_TEST_MODULES
    value SWIFT_TEST_TAG
    value SWIFT_TEST_TARGET_CALLS
    value SWIFT_TEST_TARGET_TAG
    value SWIFT_TYPE_NODE
    value SWIFT_WASM_FLAGS
    value TAG_GRAMMARS
    value TEMPORARY_FILE_COMMAND
    value TEMPORARY_VALUE_NODES
    value TOKEN_INSIDE
    value TRAP_COMMAND
    value TRAP_SOURCE_ROWS
    value TRAP_STRING_ESCAPES
    value TSX_LANGUAGES
    value VARIABLE_NAME
    value WORD_CHARACTER
    value YAML_SCALAR_TOKENS
config/parsers/formats.ts
    value AGENTS_FILE
    value BLOCK_PATH_MESSAGE
    value BLOCK_STYLES
    value CONFIG_TOML_FORMAT
    value DEFAULT_JSON_INDENT
    value DETACH_PREFIX
    value DOCKER_INSTRUCTION
    value EDGE_SLASHES
    value EDITED_TOML_FORMAT
    value EDITORCONFIG_COMMENT
    value EDITORCONFIG_SECTION
    value ESCAPED_CHARACTER
    value ESCAPE_LENGTH
    value GITATTRIBUTES_FILE
    value HEADER_WITHOUT_PATH_MESSAGE
    value HTTP_HEADER_LINE
    value INDENTED_LINE
    value INI_EXTENSIONS
    value JSONC_EXTENSION
    value JSONC_OPTIONS
    value JSON_EXTENSION
    value JSON_INDENT_PATTERN
    value LEADING_NEWLINE
    value MALFORMED_HEADER_MESSAGE
    value MARKERS
    value MISSING_RANGE_MESSAGE
    value NGINX_ESCAPES
    value NGINX_PUNCTUATION
    value PATH_PREFIXES
    value QUOTED_ARGUMENT
    value SETTINGS_TOML_FORMAT
    value SITEMAP_LOCATION
    value TABLE_PROPERTY_FLAGS
    value TOML_EXTENSION
    value TOML_KINDS
    value TOOL_PROJECT_TOML_FORMAT
    value WHITESPACE_CHARACTER
    value WORD_START_STOPS
    value WORD_STOPS
    value YAML_EXTENSIONS
    value YAML_FORMAT
    value YAML_OPTIONS
    value YAML_POSITION_OPTIONS
config/parsers/projects.ts
    value BUN_LOCKFILE
    value GIT_SUFFIX
    value GROUP_CYCLE_MESSAGE
    value IMPORTER_LOCKFILES
    value INLINE_COMMENT
    value INSTALLED_DEPENDENCY_SECTIONS
    value INVALID_STRING_MESSAGE
    value JAVASCRIPT_LOCKFILES
    value JAVASCRIPT_RUNTIMES
    value JSCONFIG_FILE
    value LINE_CONTINUATION
    value LOCKFILES
    value LOCKFILE_ROOT_IMPORTERS
    value LOCKFILE_ROWS
    value LOCKFILE_URL_FIELDS
    value LOCKFILE_WORKSPACE_KEYS
    value MISSING_EXTENDED_CONFIG
    value MISSING_FILE_REF_MESSAGE
    value MISSING_MAIN_GROUP_MESSAGE
    value MISSING_ROOT_MESSAGE
    value NPM_PACKAGE_FOLDER
    value OCTAL_ESCAPE_START
    value PACKAGE_JSON
    value PACKAGE_SWIFT
    value PATHS_BASE_OPTION
    value PBXPROJ_FILE
    value PBXPROJ_SUFFIX
    value PIPFILE
    value PNPM_PEER_START
    value PNPM_ROOT_IMPORTER
    value PROJECT_ESCAPE
    value PROJECT_ESCAPES
    value PROJECT_PUNCTUATION
    value PROJECT_TOKENS
    value PYPROJECT_TOML
    value PYTEST_TABLE
    value PYTHON_NAME_SEPARATORS
    value REQUIREMENTS_TXT
    value REQUIREMENT_NAME
    value REQUIREMENT_NAME_END
    value RUNTIME_COMMAND
    value RUNTIME_TAG
    value SETTING_REFERENCE
    value STRICT_CONCURRENCY
    value SWIFTPM_TARGET_FOLDERS
    value SWIFT_SIX_PREFIX
    value TRAILING_TEXT_MESSAGE
    value TSCONFIG_FILE
    value TS_EMPTY_FILES_CODE
    value TS_NO_FILES_CODE
    value TS_UNKNOWN_VALUE_CODE
    value UV_LOCKFILE
    value YARN_CLASSIC_HEADER
    value YARN_CLASSIC_PROPERTY
    value YARN_LOCKFILE
config/repository/files.ts
    value ANY_FOLDER_PREFIX
    value ATTRIBUTE_ASSIGNMENT_SIDES
    value ATTRIBUTE_FIELDS
    value ATTRIBUTE_GLOB_CHARACTERS
    value ATTRIBUTE_LINE
    value ATTRIBUTE_QUOTED_CHARACTERS
    value BANNER_BYTES
    value BINARY_EXTENSIONS
    value BINARY_TAG
    value BUILD_LAUNCHERS
    value CONFIGURATION_ORIGINS
    value CONFLICT_END
    value CONFLICT_SEPARATOR
    value CONFLICT_START
    value DEFAULT_DIALECT
    value DIFF_ATTRIBUTE
    value DOCKERFILE_EXTENSION
    value DOCKERFILE_FILENAME
    value DOCKERFILE_NAME
    value DOCKERIGNORE
    value DOTENV_PREFIX
    value EMPTY_JSON_TEXT
    value ENV_EXECUTABLE_SUFFIX
    value ENV_SPLIT_FLAG
    value EVERY_REPOSITORY_EVIDENCE
    value EXTENSION_TAGS
    value FILENAME_TAGS
    value FILE_PREFIX_BYTES
    value FILTER_ATTRIBUTE
    value GENERATED_ATTRIBUTE
    value GENERATED_HEADER_LINE
    value GENERATED_HEADER_MARK
    value GENERATOR_OUTPUT_BANNERS
    value GITIGNORE_FILE
    value GITLINK_MODE
    value GIT_ATTRIBUTES_BLOCK
    value GIT_CHECK_ATTRIBUTES_ARGUMENTS
    value GIT_CHECK_IGNORE_ARGUMENTS
    value GIT_FILE_MODES
    value GIT_INDEX_FILES_ARGUMENTS
    value GIT_MODES
    value GIT_UNTRACKED_FILES_ARGUMENTS
    value HEADER_LINES_CHECKED
    value IGNORED_ATTRIBUTE_LINE
    value IGNORED_ATTRIBUTE_PATTERN
    value IGNORE_COMMENT_START
    value IGNORE_NEGATION_START
    value INTERPRETER_DIALECTS
    value KIND_ORIGINS
    value LFS_FILTER
    value LICENSE_FILE
    value LICENSE_TAGS
    value MARKDOWN_EXTENSION
    value MISE_CONFIG_GLOB
    value MISE_FILES
    value MISE_SHARED_FILES
    value NEEDS_GIT_MESSAGE
    value NOTICE_FILE
    value NO_EMPTY_FOLDERS_FLAG
    value QUOTED_ATTRIBUTE_PATTERN
    value ROOT_SCOPE
    value SCRIPT_TAG
    value SETTINGS_FILE
    value SETTING_PLACEHOLDER
    value SET_STATE
    value SET_VALUES
    value SHEBANG_INTERPRETERS
    value SHEBANG_PREFIX
    value SHEBANG_TAGS
    value SOURCE_KIND
    value SYMLINK_MODE
    value SYMLINK_TAG
    value TEXT_ATTRIBUTE
    value TEXT_TAG
    value TOML_BARE_KEY
    value TRAILING_BLANK_LINE
    value TRAILING_VERSION
    value UNSET_STATE
    value UNTRACKED_FOLDERS_ARGUMENTS
    value VENDORED_ATTRIBUTE
    value VENDORED_FOLDERS
config/repository/git.ts
    value BLOB_HEADER
    value COPIES_FOLDER
    value FIRST_NON_PRINTABLE_BYTE
    value FIRST_PRINTABLE_BYTE
    value GIT_COMMAND_CONFIGURATION
    value GIT_CREATION_COMMANDS
    value GIT_FLAG_ARGUMENTS
    value GIT_FOLDER_VARIABLE
    value GIT_LOCALE
    value GIT_LOCAL_VARIABLES_ARGUMENTS
    value GIT_NONLOCAL_ENVIRONMENT_NAME
    value GIT_PATH_ARGUMENTS
    value GIT_PATH_VARIABLES
    value GIT_SETTING_ARGUMENTS
    value GIT_TOP_LEVEL_ARGUMENTS
    value GIT_VARIABLE_PREFIX
    value GIT_WORK_TREE_VARIABLE
    value HASH_PATTERN
    value HASH_SOURCE
    value HOOKS_PATH_FAILURE_MESSAGE
    value HOOKS_PATH_SETTING
    value INDEX_LINE
    value INVALID_GIT_STREAM_MESSAGE
    value LINE_FEED
    value NOT_REPOSITORY_CODE
    value NOT_REPOSITORY_MESSAGE
    value OCTAL_BYTE_WIDTH
    value OCTAL_PATH_BYTE
    value PATH_ESCAPES
    value QUOTED_PATH_CHUNKS
    value SET_HOOKS_PATH_ARGUMENTS
    value SIZE_GROUP
    value SPARSE_CHECKOUT_MESSAGE
    value SPARSE_CHECKOUT_SETTING
    value TRAILING_NEWLINE
    value TREE_LINE
    value UNSET_HOOKS_PATH_ARGUMENTS
    value UNSUPPORTED_GIT_FILE_MESSAGE
config/repository/projects.ts
    value FROZEN_INSTALLS
    value GSPOT_MISE_OPTIONS
    value GSPOT_MISE_TOOL
    value GSPOT_PACKAGES
    value GSPOT_PROGRAM
    value HOOK_PACKAGES
    value LERNA_DEFAULT_PACKAGES
    value LERNA_FILE
    value MISE_NODE_PIN_COMMAND
    value PACKAGE_MANAGERS
    value PACKAGE_MANAGER_HASH_SUFFIX
    value PACKAGE_MANAGER_LABELS
    value PACKAGE_MANAGER_RUNNERS
    value PNPM_WORKSPACE_FILE
    value PNPM_WORKSPACE_INSTALL
    value REQUIREMENTS_FILE
    value RUSH_FILE
    value SETUP_NODE
    value SETUP_NODE_VERSION
    value WORKSPACE_IGNORED_GLOBS
    value YARN_BERRY_INSTALL
    value YARN_BERRY_MAJOR
    value YARN_BERRY_VERSION
config/repository/revisions.ts
    value ABSENT_HASH
    value BRANCHES_PREFIX
    value COMMITTED_ENCODING_MESSAGE
    value COMMIT_FIELD_END
    value COMMIT_RECORD_END
    value COMMIT_SUFFIX
    value CRLF_INDEX_LINE
    value DEFAULT_BRANCHES
    value DELETED_REF_CAUSE
    value FORCE_PUSH_MESSAGE
    value GIT_ALTERNATES_PATH
    value GIT_BLOBS_ARGUMENTS
    value GIT_CHANGED_COMMITS_ARGUMENTS
    value GIT_CHANGED_PATHS_ARGUMENTS
    value GIT_CHECKOUT_ARGUMENTS
    value GIT_COMMITTED_PATHS_ARGUMENTS
    value GIT_COMMIT_MESSAGE_ARGUMENTS
    value GIT_DIFF_NAMES_ARGUMENTS
    value GIT_EMPTY_INDEX_ARGUMENTS
    value GIT_EMPTY_TREE_ARGUMENTS
    value GIT_HASH_ARGUMENTS
    value GIT_HASH_EXISTS_ARGUMENTS
    value GIT_HASH_FORMAT_ARGUMENTS
    value GIT_HEAD_ARGUMENTS
    value GIT_INIT_ARGUMENTS
    value GIT_IS_ANCESTOR_ARGUMENTS
    value GIT_LINE_ENDINGS_ARGUMENTS
    value GIT_LOCAL_BRANCHES_ARGUMENTS
    value GIT_LOG_ARGUMENTS
    value GIT_LS_TREE_ARGUMENTS
    value GIT_MERGE_BASE_ARGUMENTS
    value GIT_NO_OPTIONAL_LOCKS
    value GIT_PEEL_ARGUMENTS
    value GIT_RAW_ATTRIBUTES_PATH
    value GIT_REF_NAME_ARGUMENTS
    value GIT_REMOTE_ARGUMENTS
    value GIT_REMOTE_HEADS_ARGUMENTS
    value GIT_REV_LIST_ARGUMENTS
    value GIT_ROOT_COMMITS_ARGUMENTS
    value GIT_SETUP_FILES_ARGUMENTS
    value GIT_SET_HEAD_ARGUMENTS
    value GIT_SHALLOW_ARGUMENTS
    value GIT_SHALLOW_PATH
    value GIT_STAGED_SETTINGS_ARGUMENTS
    value GIT_STATUS_ARGUMENTS
    value GIT_SYMBOLIC_HEAD_ARGUMENTS
    value GIT_TREE_ARGUMENTS
    value GIT_TREE_NAMES_ARGUMENTS
    value GIT_UNBORN_HEAD_ARGUMENTS
    value GIT_UPDATE_INDEX_ARGUMENTS
    value GIT_UPSTREAM_ARGUMENTS
    value GIT_VERIFY_COMMIT_ARGUMENTS
    value GIT_WRITE_TREE_ARGUMENTS
    value INVALID_PUSH_INPUT_MESSAGE
    value MISSING_PUSH_REVISION_MESSAGE
    value NAME_ONLY_FLAG
    value NON_COMMIT_CAUSE
    value NOT_FLAG
    value NO_CHANGES_CAUSE
    value NO_SETTINGS_CAUSE
    value ORIGIN_REMOTE
    value PEEL_FAILURE_MESSAGE
    value PEEL_SUFFIX
    value PRIVATE_INDEX_FILE
    value PUSH_INPUT_MESSAGE
    value PUSH_SKIP_CAUSES
    value RAW_BLOB_ATTRIBUTES
    value REMOTES_FLAG
    value REMOTES_PREFIX
    value REMOTE_HEAD
    value REMOTE_HEAD_FIELD_COUNT
    value REMOTE_HEAD_HELP
    value SETUP_PATHS
    value SHALLOW_CLONE_HELP
    value STATUS_PATH_START
    value TREE_SUFFIX
    value UNCHANGED_STATUS
    value UNFETCHED_PUSH_MESSAGE
    value UNREADABLE_BLOBS_MESSAGE
    value UNREADABLE_ENTRIES_MESSAGE
    value UNREADABLE_HISTORY_MESSAGE
    value UNREADABLE_MESSAGES_MESSAGE
    value UNTRACKED_STATUS
config/repository/setup.ts
    value AGENT_FILES
    value ALL_FILES_GLOB
    value BIN_FOLDER_PREFIX
    value CI_PROVIDERS
    value COMMAND_FILES
    value COMMAND_KEYS
    value COMMAND_SEPARATORS
    value DEFAULT_TASK_SUFFIX
    value EVERY_FILE_GLOBS
    value FOREIGN_CI_FILES
    value FOREIGN_HOOK_FOLDERS
    value FORMAT_SCRIPT
    value GITHUB_WORKFLOWS_FOLDER
    value GITLAB_CI_FILE
    value GITLAB_CI_FOLDER
    value HOOK_FOLDER_PATH
    value HOOK_ID_SEPARATOR
    value HOOK_SHEBANG
    value HUSKY_PATH
    value KEPT_DOT_FILE
    value LEFTHOOK_EXTENSIONS
    value LEFTHOOK_NAMES
    value LEFTHOOK_PREFIXES
    value LFS_GUARD_PREFIX
    value LFS_HOOKS
    value LFS_PUSH_CALLS
    value LINT_COMMAND_FIXES
    value LINT_COMMAND_NAMES
    value LINT_FOLDERS
    value LINT_PACKAGE
    value LINT_STAGED_KEY
    value MISE_TASKS_KEY
    value MISE_TASK_FOLDER
    value MISE_TASK_FOLDERS
    value ORIGIN_URL_SETTING
    value OTHER_FORMATTER_MESSAGE
    value OVERLAPPING_TOOLS
    value PRE_COMMIT_FILE
    value PRE_COMMIT_TOOL
    value PYGREP_LANGUAGE
    value QUOTE_MARK
    value REMOTE_URL_SCHEME
    value REMOTE_URL_USER
    value ROOT_SCOPE_MARK
    value RULE_FOLDERS
    value RUNNER_NAMES
    value RUN_WORD
    value SAMPLE_HOOK_SUFFIX
    value SIMPLE_GIT_HOOKS_KEY
    value SLASH_COMMENT_LINE
    value TASK_AFTER_RUN
    value TASK_NAME_SEPARATOR
    value UNQUOTED_COMMENT
config/settings/detected.ts
    value ASTRO_CONFIGURATION
    value BASH_CONFIGURATION
    value BUNDLER_PACKAGES
    value CLOUDFLARE_CONFIGURATION
    value FASTAPI_CONFIGURATION
    value FORMAT_CONFIGURATION
    value IMPORT_EXTENSION_SETTING
    value JAVASCRIPT_CONFIGURATION
    value MESSAGES_FOLDER
    value MESSAGE_FILE_SUFFIX
    value NESTJS_CONFIGURATION
    value NEXTJS_CONFIGURATION
    value OPENAPI_CONFIGURATION
    value OPENNEXT_PACKAGE
    value OPENNEXT_TYPE_DEFAULTS
    value PYTHON_CONFIGURATION
    value REACT_NATIVE_CONFIGURATION
    value SITE_CONFIGURATION
    value SWIFT_CONFIGURATION
    value TRANSLATIONS_CONFIGURATION
    value TRPC_CONFIGURATION
    value TS_SUFFIX_IMPORT
    value TYPESCRIPT_CONFIGURATION
    value XCODE_DESTINATIONS
config/settings/fields.ts
    value ARROW_PARENS
    value BOUND_PREFIXES
    value BOUND_REASON_DESCRIPTION
    value FORMAT_INDENT_STYLES
    value FORMAT_OVERRIDE_MIN_FIELDS
    value INDENT_DEFAULT
    value INDENT_MAX
    value LIMIT_DEFINITIONS
    value MAX_PERCENTAGE
    value PATH_ROLES
    value PRINT_WIDTH_DEFAULT
    value PRINT_WIDTH_MAX
    value PRINT_WIDTH_MIN
    value PROSE_WRAPS
    value QUOTE_STYLES
    value REASON_DESCRIPTIONS
    value RELATIVE_PATH_PATTERN
    value REMOVAL_REASON_DESCRIPTION
    value SETTING_ORIGIN_KINDS
    value SETTING_TYPES
    value TRAILING_COMMAS
config/settings/file.ts
    value ALL_LEVEL_SUMMARY
    value COMMAND_CHECK_HELP
    value COMMAND_CHECK_ID
    value COMMAND_CHECK_WHY
    value DEVICE_NAME
    value ESCAPED_GLOB_CHARACTERS
    value FIRST_TABLES
    value GSPOT_FOLDER_PATH
    value HIDDEN_FACT_KEYS
    value JSON_SCHEMA_DIALECT
    value LAST_TABLES
    value LEFT_OUT_NOTES
    value LEVEL_SUMMARY
    value NO_CHECK_PATHS_MESSAGE
    value NO_CHECK_RULE_MESSAGE
    value NO_ROOT_SCOPE_MESSAGE
    value NO_SETTINGS_MESSAGE
    value REASON_PLACEHOLDER
    value RECORD_PATHS_MESSAGE
    value ROOT_KEYS
    value SCHEMA_DESCRIPTION
    value SCOPE_PATH_MESSAGES
    value SETTINGS_ENCODING_MESSAGE
    value SETTINGS_EXAMPLES
    value SETTINGS_PAGE_SENTENCE
    value SETTINGS_PREFACE
    value SETTINGS_PREFACE_LINES
    value SETTING_NAME_PLACEHOLDER
    value TABLE_DESCRIPTIONS
    value TOML_FILES
    value TOOL_TIMEOUT_SECONDS_DEFAULT
    value UNSAFE_CHARACTERS
    value UNSAFE_PATH_END
    value WEAKENINGS_CHECK
    value WEAKENINGS_IGNORE_MESSAGE
config/settings/tables.ts
    value ALLOWED_WORD
    value BIOME_COMPLEXITY_MAX
    value COMMITS_DEFINITIONS
    value COVERAGE_DEFINITIONS
    value DEPENDENCIES_DEFINITIONS
    value DOCSTRING_CONVENTIONS
    value DOCS_DEFINITIONS
    value DOTTED_VERSION
    value ESLINT_PLUGIN_MODULE
    value ESLINT_PLUGIN_NAME
    value ESLINT_SEVERITIES
    value FROZEN_ALL
    value FROZEN_NONE
    value FROZEN_VERSION
    value IMPORT_EXTENSION_STYLES
    value JAVASCRIPT_DEFINITIONS
    value KNIP_PACKAGE_NAME
    value MARKDOWNLINT_RULE_ID
    value MARKDOWNLINT_RULE_ID_REFUSAL
    value MATCHING_PROPERTY_NAME
    value NAMING_CATEGORY_DEFINITIONS
    value NAMING_LANGUAGES
    value NAMING_LANGUAGE_CATEGORIES
    value NAMING_TABLE_CATEGORIES
    value NAMING_TERM
    value NPM_PACKAGE_NAME
    value PLUGIN_SOURCE_REFUSAL
    value PROSE_DEFINITIONS
    value PYTHON_DEFINITIONS
    value REEXPORT_MODES
    value REPOSITORY_DEFINITIONS
    value RUFF_IMPORT_ORDER_SELECTOR
    value RUFF_RULE_PREFIX
    value RUFF_SELECTOR
    value RULE_CONDITIONS
    value RULE_TABLES
    value SITE_DEFINITIONS
    value SPELLING_LOCALES
    value SQLFLUFF_DIALECTS
    value STRUCTURE_DEFINITIONS
    value TRIVY_SEVERITIES
    value VENDOR_PREFIX_RULE
    value VERSION_COMPONENTS
    value ZUSTAND_DEFINITIONS
config/settings/validation.ts
    value ADD_REASON_MESSAGE
    value AT_TOP_LEVEL
    value COVERAGE_LINES_SETTING
    value EMPTY_REASON
    value FIRST_READ
    value MISSING_REASON_MESSAGE
    value REASONED_TABLE_FORM
    value REASON_WORDS_MIN
    value REMOVAL_REASON_SUGGESTION
    value REMOVED_CONFIGURATIONS
    value SETTING_RULES
    value SWIFT_TARGET_MESSAGE
    value TABLE_KEY_SEGMENTS
    value TRAILING_PERIOD
    value UNDER_TABLE
config/settings/values.ts
    value BOOLEAN_WORDS
    value CATEGORY_KEY_SEGMENTS
    value CATEGORY_PARENTS
    value GLOB_BRACKETS
    value LANGUAGE_GROUP_TABLES
    value NAMING_KEY_LENGTH
    value NUMBER_TEXT
    value OVERRIDING_GROUPS
    value REASONED_VALUE_KEY
    value RECORD_PATHS_KEY
    value SHIPPED_DEFAULT_ORIGIN
    value SHIPPED_DEFAULT_OWNER
    value TOML_COMPOUND_START
    value TOML_QUOTES
config/system.ts
    value BYTES_PER_KILOBYTE
    value BYTES_PER_MEGABYTE
    value CACHE_FOLDER_MESSAGE
    value CACHE_FOLDER_NAME
    value CANCELED_START_MESSAGE
    value CLI_PACKAGE_JSON
    value DECLARATION_EXTENSIONS
    value DRIVE_LETTER
    value EMPTY_COMMAND_MESSAGE
    value ERROR_CODES
    value ESCAPE_CODE_POINT
    value EXECUTABLE_BITS
    value EXECUTABLE_FILE
    value EXECUTABLE_LAYOUTS
    value EXIT_CLEANUP_MILLISECONDS
    value EXIT_ERROR
    value EXIT_FINDINGS
    value FAILED_CODE
    value FILE_ENCODING_MESSAGE
    value FOLDER_CONTENTS
    value GIT_METADATA_NAME
    value GIT_PROGRAM
    value GLOB_EXCLUDE
    value GLOB_EXCLUSION
    value GLOB_SPECIAL_CHARACTERS
    value GSPOT_FOLDER
    value HEXADECIMAL_RADIX
    value INSTALLED_DEPENDENCY_FOLDERS
    value JSON_FLAG
    value LEADING_SLASH
    value LINE_BREAK
    value LINK_REFUSAL
    value LIST_LIMIT
    value MESSAGE_END
    value MILLISECONDS_PER_DAY
    value MILLISECONDS_PER_SECOND
    value MINUTES_PER_DAY
    value MISE_PROGRAM
    value MISSING_CODE
    value MISSING_KINDS
    value MISSING_PATH_CODES
    value MISSING_TRACKED_FILE_MESSAGE
    value MODE_BITS
    value NODE_MODULES
    value NODE_PROGRAM
    value NOT_LINE_BREAK
    value NPM_PROGRAM
    value OCTAL_RADIX
    value OPERATING_SYSTEMS
    value OUTPUT_CLOSE_MILLISECONDS
    value OUTPUT_LIMIT
    value OUTPUT_POLL_MILLISECONDS
    value OUTSIDE_PROGRAMS
    value OVER_LIMIT_COMPLETION
    value OWNER_WRITABLE_FILE
    value OWNER_WRITE_BIT
    value PARENT_SEGMENT
    value PATHEXT_DEFAULT
    value PATH_SEPARATORS
    value PERMISSION_BITS
    value PRIVATE_FILE
    value PRIVATE_FOLDER
    value PROCESS_CLEANUP_MESSAGE
    value PROGRESS_CLEAR
    value PYTHON_ENVIRONMENT_FOLDER
    value READ_ONLY_FILE
    value REGEXP_SYNTAX_CHARACTERS
    value RESERVED_SEGMENTS
    value RESULT_JSON_INDENT
    value SECONDS_PER_DAY
    value SECONDS_PER_MINUTE
    value SIGNAL_EXIT_CODES
    value SIMILAR_NAME_LIMIT
    value STACK_FRAME_LINE
    value STOP_GRACE_MILLISECONDS
    value STOP_POLL_MILLISECONDS
    value TAIL_LINES
    value TASKKILL_FLAGS
    value TASKKILL_GONE_CODE
    value TASKKILL_MISSING_MESSAGE
    value TASKKILL_PID_FLAG
    value TASKKILL_PROGRAM
    value TEMPORARY_FILE_NAME
    value TEMPORARY_FILE_PREFIX
    value TEMPORARY_FILE_SUFFIX
    value TEMPORARY_REMOVAL_OPTIONS
    value TERMINAL_COLOR_SEQUENCE
    value TERMINAL_CONTROL_CHARACTERS
    value TRAILING_SLASH
    value TYPO_FRACTION
    value TYPO_MIN
    value UNQUOTED_ARGUMENT
    value UNREADABLE_FILE_CODES
    value UNSAFE_PATH_MESSAGE
    value UNSTARTED_COMPLETION
    value UNSTOPPED
    value UV_PROGRAM
    value VERBOSE_FLAG
    value WHITESPACE_RUN
    value WRITABLE_FILE
    value WRITE_FAILURE_CODES
config/tools/installers.ts
    value BUNFIG_FILE
    value CERTIFICATE_KEYS
    value CI_NODE
    value CONFIGURATION_GRAMMARS
    value CONNECTION_KEYS
    value CONNECTION_URL_KEY
    value CREDENTIAL_KEY
    value DELETED_LOCKFILE_MESSAGE
    value EMPTY_OUTPUT_MESSAGE
    value ENCODED_CREDENTIAL_KEY
    value GRAMMAR_ARCHIVE_LIMIT
    value GRAMMAR_RELEASES
    value GRAMMAR_TOOL_NOUN
    value HASH_COMMENT_LINE
    value HOOK_FOLDER_KINDS
    value HOOK_PROGRAM
    value INDEX_SETTINGS
    value INSTALL_FAILURE
    value INTEGRITY
    value LOCKFILE_CREDENTIAL_MESSAGE
    value LOCKFILE_FAILURE
    value LOCKFILE_URL_PASSWORD
    value NETWORK_ADVICE
    value NODE_MISSING_MESSAGE
    value NODE_PROXY_ADVICE
    value NOT_FOUND_STATUS
    value NOT_INSTALLED_STATUS
    value NPMRC_FILE
    value NPMRC_SETTINGS_MESSAGE
    value NPM_CONFIG_FOLDER_VARIABLE
    value NPM_DEFAULT_REGISTRY
    value NPM_LOCKFILE_CREDENTIAL_MESSAGE
    value NPM_SCOPE_REGISTRY_KEY
    value NPM_SETTING_PREFIX
    value NPM_SETTING_VARIABLE_PREFIX
    value NPM_TOOL_NOUN
    value NPM_TOOL_PROJECT
    value NPM_USER_CONFIG_VARIABLE
    value PACKAGE_MANAGER_ARGUMENTS
    value PACKAGE_MANAGER_SETTINGS_NAME
    value PACKAGE_MANAGER_UPGRADES
    value PROXY_VARIABLES
    value PYTHON_DEFAULT_INDEX_ORIGIN
    value PYTHON_PACKAGE_ORIGINS
    value PYTHON_TOOL_NOUN
    value PYTHON_TOOL_PROJECT
    value PYTHON_VERSION
    value READ_REGISTRY_MESSAGE
    value REDACTED
    value REGISTRY_AUTH_KEY
    value REGISTRY_URL_MESSAGE
    value RELEASE_AGE_VERSIONS
    value RELEASE_PAGE_LIMIT
    value REQUIREMENT_PACKAGE_NAME
    value TOOL_PROJECTS
    value UNSET_HOOKS_NOTE
    value URL_CREDENTIALS
    value URL_SCHEME
    value UV_CHECK_FLAG
    value UV_FLAGS
    value UV_INSTALL_ARGUMENTS
    value UV_LOCKFILE_ARGUMENTS
    value UV_LOCKFILE_CREDENTIAL_MESSAGE
    value UV_PROJECT_ENVIRONMENT
    value UV_PROJECT_INSTALL_ARGUMENTS
    value UV_REINSTALL_FLAG
    value UV_SETTINGS_FILE
    value UV_STALE_LOCKFILE
config/tools/mise.ts
    value CHECKSUM_MISMATCH_MESSAGE
    value GITHUB_RATE_LIMIT
    value GITHUB_TOKEN_MESSAGE
    value MISE_BIN_PATHS_ARGUMENTS
    value MISE_CEILING_PATHS_VARIABLE
    value MISE_CHECKSUM_MISMATCH
    value MISE_CHECKSUM_PATTERN
    value MISE_CONFIG_NAMES
    value MISE_CONFIG_PREFIXES
    value MISE_FORCE_FLAG
    value MISE_INSTALL_ARGUMENTS
    value MISE_LAUNCHER_FOLDER
    value MISE_LOCKED_ENVIRONMENT
    value MISE_LOCK_ARGUMENTS
    value MISE_LOCK_ENVIRONMENT
    value MISE_MINIMUM_VERSION
    value MISE_PLATFORMS
    value MISE_PLATFORM_PREFIX
    value MISE_PROJECT_FILES
    value MISE_PROJECT_MESSAGE
    value MISE_RELEASE_HOSTS
    value MISE_RELEASE_PROTOCOL
    value MISE_STALE_PROJECT_MESSAGE
    value MISE_TOOL_NOUN
    value MISE_TOOL_SOURCE_ARGUMENTS
    value MISE_TRUSTED_PATHS_VARIABLE
    value MISE_WHICH
config/tools/programs.ts
    value ACTIVE_ENVIRONMENT_VARIABLE
    value AVAILABLE_TOOL_STATES
    value BIN_FOLDER_NAME
    value CONFIG_FLAG
    value DISTRIBUTION_SUFFIX
    value INSTALL_HELP
    value JSON_INDENT
    value MISE_INSTALL_URL
    value NO_VERSION
    value NPM_BIN_FOLDER
    value PROJECT_DEPENDENCIES_MESSAGE
    value PROJECT_ENVIRONMENT_MESSAGE
    value PYTHON_EXECUTABLE
    value PYTHON_LIBRARY_FOLDERS
    value PYTHON_PACKAGES_FOLDER
    value RAISE_TIMEOUT_MESSAGE
    value ROOT_FOLDER_NAME
    value TOOL_ENVIRONMENT
    value TOOL_STATES
    value TYPESCRIPT_ESLINT_TOOL
    value TYPESCRIPT_PACKAGE
    value VERSION_FLAG
config/tools/rules.ts
    value BIOME_MANIFEST_TOOL
    value BIOME_RULE_PREFIX
    value ESLINT_BUILTIN_RULES
    value ESLINT_MANIFEST_TOOL
    value INSTALL_FOR_RULES_MESSAGE
    value MARKDOWNLINT_RULE_DESCRIPTION
    value MARKDOWNLINT_RULE_SCHEMA
    value RUFF_SUMMARY_FIELD
    value SHELLCHECK_RULE_IDENTIFIER
    value STYLELINT_MANIFEST_TOOL
    value STYLELINT_SYNTAX_RULE
    value SWIFTLINT_RULE_ARGUMENTS
    value SWIFTLINT_RULE_IDENTIFIER
    value SWIFTLINT_UNKNOWN_RULE
    value UNDEFINED_NAME_FIX
config/tools/vale.ts
    value VALE_ARCHIVE_LIMIT
    value VALE_BUILTIN_RULE_PREFIX
    value VALE_DOWNLOAD_NAME
    value VALE_INSTALL_ARGUMENTS
    value VALE_INSTALL_PREFIX
    value VALE_INSTALL_STEP
    value VALE_PACKAGES
    value VALE_PACKAGES_MESSAGE
    value VALE_PACKAGE_FOLDERS
    value VALE_PACKAGE_RELEASES
    value VALE_PACKAGE_REPOSITORY
    value VALE_RULE_IDENTIFIER
    value VALE_STYLES_PATH
    value VALE_TEMPORARY_NAME
    value VALE_TOOL
configurations/check-registry.ts
    selectCheckCode(check)
    value CHECK_CODE
    value GENERATOR_OUTPUT_CODE
configurations/database/postgres/checks/access/grants.ts
    POSTGRES_GRANTS_CHECKS.check(session, planned)
    listCallerFindings({ functions }, level)
    listGrantAllFindings(migrations, planned)
    listPublicFindings(key, target, level)
    value POSTGRES_GRANTS_CHECKS
configurations/database/postgres/checks/access/policy-names.ts
    checkPolicyNames(session, planned)
    findNameMessage(policy)
    listRoleSpellings(policy)
    value POSTGRES_POLICY_NAMES_CHECKS
configurations/database/postgres/checks/access/row-level-security.ts
    checkRowLevelSecurity(session, planned)
    listIdentityCalls(node)
    listOpenClauses(policy, cache)
    listPolicyFindings(policy, cache)
    value ROW_LEVEL_SECURITY_CHECKS
configurations/database/postgres/checks/constraint-names.ts
    CHECKED_NAME_LISTERS.AlterTableStmt({ fields })
    CHECKED_NAME_LISTERS.CreateStmt({ fields })
    CHECKED_NAME_LISTERS.IndexStmt({ fields: { idxname, unique, relation } })
    buildIndexName(table, name, unique)
    checkConstraintNames(session, planned)
    findNameMessage(named, written)
    findWrittenName(name, text)
    isFittingName({ name, template }, written)
    listCheckedNames(relation, constraints)
    listConstraintNames(table, kind, name, location?)
    listRenamedNames(renamed)
    value CHECKED_NAME_LISTERS
    value POSTGRES_CONSTRAINT_NAMES_CHECKS
configurations/database/postgres/checks/edited-migrations.ts
    checkEditedMigrations(session, planned)
    hasDriftGuard(statement)
    value POSTGRES_EDITED_MIGRATIONS_CHECKS
configurations/database/postgres/checks/foreign-key-indexes.ts
    checkForeignKeyIndexes(session, planned)
    value FOREIGN_KEY_INDEXES_CHECKS
configurations/database/postgres/checks/functions/bodies.ts
    countBodyStatements(entry, session)
    countFrameLines(body)
    listBodies(session, migrations)
    readFunctionBodies(session, planned, { includeFrozen })
    value FUNCTION_BODIES
configurations/database/postgres/checks/functions/declarations.ts
    checkFunctionDeclarations(session, planned)
    formatSearchPathIssue(key, { routine, definition }, cache)
    hasTransactionControl({ migration, statement }, cache)
    isInlined(routine, definition, cache)
    isScalarSelect(select)
    isSearchPathRequired(routine, definition, cache)
    listFunctionFindings(key, routine, cache)
    parseInlineSelect({ migration, statement }, cache)
    value FUNCTION_DECLARATIONS_CHECKS
configurations/database/postgres/checks/functions/definer-search-path.ts
    checkDefinerSearchPath(session, planned)
    formatPathIssue(settings)
    value DEFINER_SEARCH_PATH_CHECKS
configurations/database/postgres/checks/functions/dynamic-sql.ts
    checkDynamicSql(session, planned)
    getFormatPattern(fields)
    hasJoinedText(expression, session)
    isJoinedText(key, fields)
    listStrings(value)
    value POSTGRES_DYNAMIC_SQL_CHECKS
configurations/database/postgres/checks/functions/search-path.ts
    detectSearchPath(settings)
    formatSearchPath(settings)
configurations/database/postgres/checks/functions/shape.ts
    checkFunctionShape(session, planned)
    countReads(texts, name)
    isErrorKept(caught)
    listAssignmentFindings(context, statement, next)
    listCopiedParameterFindings(context, variable, writes)
    listImmediateReturnFindings(context)
    listLiteralVariableFindings(context, variable, writes, reads)
    listLostErrorFindings(context)
    listQuotedBodyFindings({ migration, statement, language, body })
    listShapeFindings(entry)
    listUnusedParameterFindings(context)
    listVariableFindings(context)
    listVariableUseFindings(context, variable, writes)
    maskLiterals(text)
    value POSTGRES_FUNCTION_SHAPE_CHECKS
    walkBlocks(statements)
configurations/database/postgres/checks/functions/size.ts
    checkFunctionSize(session, planned)
    measureNesting(statements)
    value POSTGRES_FUNCTION_SIZE_CHECKS
configurations/database/postgres/checks/functions/trivial.ts
    checkTrivialFunctions(session, planned)
    value POSTGRES_TRIVIAL_FUNCTIONS_CHECKS
configurations/database/postgres/checks/layout/banners.ts
    buildMigrationLayout(migration)
    buildSection(banner)
    groupOuterComments(text, lines)
    listGroupBanners(text, group, firstStatement)
    listOuterComments(migration)
configurations/database/postgres/checks/layout/check-constraints.ts
    listCheckConstraints(text, statement)
    listCheckEdits(text, statement, format)
    listConstraintEdits(text, constraint, format)
    splitConditions(condition)
configurations/database/postgres/checks/layout/clause-lines.ts
    buildClauseLine(text, clause, indent)
    buildClauseLines(text, statement, starts)
    findTargetList(top)
    listClauseEdits(text, statement, format)
    listClauseStarts(top, starters)
    listGrantEdits(text, statement, format)
    listGrantStarts(top)
    listTargetRanges(top, list)
    parseGrantTargets(source, top, list)
    parseSplitGrant(source, statement)
    splitGrantTargets(text, statement)
configurations/database/postgres/checks/layout/comment-layout.ts
    POSTGRES_COMMENT_LAYOUT_CHECKS.check(session, planned)
    POSTGRES_COMMENT_LAYOUT_CHECKS.fix(session, planned)
    isContinuation(paragraph, comment)
    listCommentEdits(migration, width)
    listCommentStarts(migration, tokens)
    listCommentedLines(tokens, lines)
    listEmptyLineEdits(comments)
    listParagraphs(comments)
    listSourceLines(text)
    listSpaceEdits(comments)
    listSpacingEdits(migration, comments, commented)
    listWidthEdits(comments, width)
    parseCommentLines(migration, tokens, lines)
    refillParagraph(paragraph, first, width)
    value POSTGRES_COMMENT_LAYOUT_CHECKS
configurations/database/postgres/checks/layout/function-headers.ts
    listFunctionHeaderEdits(migration, statement)
    parseFunctionHeader(migration, statement)
configurations/database/postgres/checks/layout/grant-order.ts
    POSTGRES_GRANT_ORDER_CHECKS.fix(session, planned)
    checkGrantOrder(session, planned)
    isColumnOrderBroken(statement, order)
    isPrivilegeOrderBroken(statement, reached)
    listColumnFindings(migration, statements, columns)
    listGrantRunEdits(migration)
    listGrantStatements(migration)
    listGroupFindings(migration, statements)
    listLengthFindings(migration, statements)
    listPrivilegeFindings(migration, statements)
    listPrivilegeRanks(statement)
    selectGroup(statement)
    value POSTGRES_GRANT_ORDER_CHECKS
configurations/database/postgres/checks/layout/list-layout.ts
    POSTGRES_LIST_LAYOUT_CHECKS.check(session, planned)
    POSTGRES_LIST_LAYOUT_CHECKS.fix(session, planned)
    buildForm(text, lines, span, standing)
    buildListEdits(text, lists, format)
    buildListLines(text, lists, broken, unit)
    buildListLines.buildList(list)
    buildListLines.buildRange(start, end)
    buildSearchedText(text, range)
    dropSplitLists(text, found)
    findListsStart(source, statement)
    listBodyLists(text, statement, cache)
    listBracketedLists(searched, brackets, size)
    listCallLists(searched)
    listEntryEdits(migration, format, cache)
    listStatementLists(statement, searched)
    selectBrokenLists(text, lists, format)
    value POSTGRES_LIST_LAYOUT_CHECKS
configurations/database/postgres/checks/layout/masked-text.ts
    collapseOutsideBrackets(source)
    joinSqlText(source)
    listTopParentheses(masked)
    maskNestedText(source)
    splitEntries(source, masked, open, close)
configurations/database/postgres/checks/layout/rewrite.ts
    findBodyNode(statement)
    fixLayoutEdits(session, planned, passes, compare)
    hasSameStatements(before, after, compare)
    listBodyTexts(statements)
    parseLayoutText(text, cache)
    readLayoutInput(session, planned)
    reportLayoutEdits(session, planned, listFindings)
    rewriteMigration(session, migration, edit, compare)
    serializeStatements(statements, compare)
    serializeStatements.replaceValue(key, value)
configurations/database/postgres/checks/layout/runs.ts
    listRunEdits(text, runs, rule, message)
    listRuns(text, statements, selectKey)
    listShorterStatements(text, runs)
configurations/database/postgres/checks/layout/sections.ts
    POSTGRES_SECTIONS_CHECKS.fix(session, planned)
    SECTION_SELECTORS.AlterObjectSchemaStmt({ fields })
    SECTION_SELECTORS.AlterRoleSetStmt({ fields })
    SECTION_SELECTORS.AlterTableStmt({ fields })
    SECTION_SELECTORS.CreateFunctionStmt({ fields })
    SECTION_SELECTORS.CreateTableAsStmt({ fields })
    SECTION_SELECTORS.DeleteStmt({ fields })
    SECTION_SELECTORS.DropStmt({ fields })
    SECTION_SELECTORS.InsertStmt({ fields })
    SECTION_SELECTORS.NotifyStmt({ fields })
    SECTION_SELECTORS.RenameStmt({ fields })
    SECTION_SELECTORS.SelectStmt({ fields })
    SECTION_SELECTORS.UpdateStmt({ fields })
    checkSections(session, planned)
    formatOrderMessage(section, previous, furthest, seen)
    formatTitleMessage(title)
    listBannerFindings(migration, layout)
    listEmptyFindings(migration, sections)
    listOrderFindings(migration, sections)
    listPlacementFindings(migration, layout)
    value POSTGRES_SECTIONS_CHECKS
    value SECTION_SELECTORS
configurations/database/postgres/checks/layout/statement-layout.ts
    POSTGRES_STATEMENT_LAYOUT_CHECKS.check(session, planned)
    POSTGRES_STATEMENT_LAYOUT_CHECKS.fix(session, planned)
    listCommentFindings(migration)
    listLayoutEdits(migration, format)
    listSplitEdits(migration)
    value POSTGRES_STATEMENT_LAYOUT_CHECKS
configurations/database/postgres/checks/layout/statements.ts
    isFunctionCalled(text, caller, callee)
    listAlterationFindings(migration, created)
    listCheckFunctionFindings(migration, layout)
    listCheckFunctions(layout)
    listLengthFindings(migration, statements)
    listRequiredFunctions(migration, functions)
    listRowSecurityEdits(migration)
    listRowSecurityFindings(migration, statements, order)
    listRowSecurityStatements(layout)
    listSecurityMessages(statement, state)
    listStatementFindings(migration, layout)
    listTableCalls(migration)
    selectRowSecuritySubtype(statement)
configurations/database/postgres/checks/layout/tables.ts
    listForeignKeyFindings(source, statement)
    listTableEdits(migration, statement)
    listTableEntries(source, statement)
    listTableFaults(migration, statement)
    listTableFindings(migration)
configurations/database/postgres/checks/layout/value-rows.ts
    buildValueRows(text, statement, inserted, format)
    listRowBrackets(masked, at)
    listValuesEdits(text, statement, format)
    parseInsertedRows(source, statement)
configurations/database/postgres/checks/migration-order.ts
    checkMigrationOrder(session, planned)
    listVersionFindings(migrations)
    value POSTGRES_MIGRATION_ORDER_CHECKS
configurations/database/postgres/checks/migrations.ts
    compareMigrationVersions(first, second)
    getForwardText(text)
    getVersionSource(path)
    hasCommentAbove(text, start, cache)
    listProtectedMigrations(session, planned)
    listUnfrozenMigrations(migrations, planned)
    parseMigrationVersion(path)
    parseMigrations(session, paths)
    readCommittedMigrations(session, planned)
    readMigrations(session, planned)
    readOrderedMigrations(session, planned, paths)
    readParsedMigrations(session, planned)
    selectFrozenMigrations(paths, through)
    value COMMENTED_LINES
    value COMMITTED_MIGRATIONS
    value MIGRATIONS
    versionParts(version)
    withMigrationInput(checks)
    withMigrationInput.check(session, planned, options)
configurations/database/postgres/checks/schema/build.ts
    ALTERATIONS.AT_AddConstraint(state, at, command)
    ALTERATIONS.AT_DisableRowSecurity(state, at)
    ALTERATIONS.AT_EnableRowSecurity(state, at)
    ALTERATIONS.AT_SetRelOptions(state, at, command)
    DROP_APPLIERS.OBJECT_INDEX(state, name)
    DROP_APPLIERS.OBJECT_POLICY(state, _name, names)
    DROP_APPLIERS.OBJECT_TABLE(state, name)
    DROP_APPLIERS.OBJECT_VIEW(state, view)
    STATEMENT_APPLIERS.ViewStmt(statement, state, migration)
    applyAlterTable(statement, state, migration)
    applyDrop(statement, state, migration)
    applyRename(statement, state, migration)
    applySetSchema(statement, state, migration)
    buildDatabaseSchema(migrations, cache)
    replaySchema(migrations)
    value ALTERATIONS
    value DROP_APPLIERS
    value SCHEMA
    value STATEMENT_APPLIERS
configurations/database/postgres/checks/schema/constraints.ts
    addConstraint(state, location, node, column?)
    dropConstraint(state, at, command)
    listConstraints(nodes)
    rememberConstraint(state, table, name, kind)
    renameConstraint(state, table, previous, name, source)
configurations/database/postgres/checks/schema/foreign-keys.ts
    addForeignKey(state, location, node, columns)
    dropForeignKeys(state, isDropped)
configurations/database/postgres/checks/schema/functions.ts
    applyAlterFunction(statement, state, migration)
    applyCreateFunction(statement, state, migration)
    applyDefaultFunctionPrivileges(statement, state)
    applyFunctionGrant(statement, state, migration)
    applyGrantee(target, grantee, { isGrant, ...location })
    buildFunctionEntry(names, types, source)
    isCallGrant(grant)
    listGrantedFunctions(grant, state, at)
    listInputTypes(statement)
    setFunctionCalls(target, action)
    setFunctionContext(target, action)
    setFunctionSetting(settings, { kind, name, args })
configurations/database/postgres/checks/schema/indexes.ts
    adoptIndex(state, table, node)
    applyCreateIndex(statement, state)
    getExpressionName(expression)
    getKeywordName(expression)
    getOwnName(expression)
    renameIndex(state, previous, name, source)
    unwrapExpression(expression)
configurations/database/postgres/checks/schema/names.ts
    buildConstraintName(table, node, keys)
    buildDefaultName(table, columns, label)
    clipName(name, bytes)
    qualifyNameList(names)
    qualifyRelation(relation)
configurations/database/postgres/checks/schema/policies.ts
    applyAlterPolicy(statement, state, migration)
    applyCreatePolicy(statement, state, migration)
    setPolicyClause(policy, clause, value, source)
configurations/database/postgres/checks/schema/relations.ts
    addColumn(state, at, command)
    applyCreateTable(statement, state, migration)
    applyViewOptions(state, view, options, source?)
    dropColumn(state, at, command)
    dropTables(state, isDropped)
    renameColumn(state, table, previous, name)
    renameRelation(state, table, renamed)
configurations/database/postgres/checks/schema/roles.ts
    applyRole({ fields }, state)
    applyRoleTransaction({ fields }, state)
    getCreatedAccess(state, key, schema)
    getRole(state, role)
    listDefaultTargets(options, name)
    setDefaultAccess(state, options, isGrant)
configurations/database/postgres/checks/schema/routines.ts
    applyDropFunction(statement, state, migration)
    dropFunctions(state, isDropped)
    listArgumentTypes(parameters)
    matchesRoutineKind(routine, kind)
    moveFunctions(state, { object, newname, newschema }, kind, at)
    resolveRoutine(state, routine, kind, { migration, statement })
configurations/database/postgres/checks/schema/schemas.ts
    dropSchema(statement, state)
configurations/database/postgres/checks/schema/state.ts
    moveEntry(entries, name, renamed)
    recordRename(state, { migration, statement }, declaration)
configurations/database/postgres/generate.ts
    buildSquawkFile(planned)
    value POSTGRES_CONFIG_BUILDERS
configurations/framework/astro/generate.ts
    buildAstroBlocks(scope)
    value ASTRO_BLOCK_BUILDERS
configurations/framework/expo/checks.ts
    checkExpoDoctor(session, planned)
    parseExpoDoctor(stdout)
    value EXPO_CHECKS
configurations/framework/nestjs/generate.ts
    NESTJS_BLOCK_BUILDERS.nestjs(scope)
    value NESTJS_BLOCK_BUILDERS
configurations/framework/nextjs/checks.ts
    checkNextjsTsc(session, planned)
    value NEXTJS_CHECKS
configurations/framework/nextjs/generate.ts
    buildNextjsBlocks(scope)
    value NEXTJS_BLOCK_BUILDERS
configurations/framework/react-dom/checks.ts
    canRangesMeet(react, reactDom)
    checkReactVersions(session, planned)
    value REACT_DOM_CHECKS
configurations/framework/react-dom/generate.ts
    buildReactDomBlocks(scope)
    value REACT_DOM_BLOCK_BUILDERS
configurations/framework/site/checks/build.ts
    checkSiteBuild(session, planned)
    hasBuildFolder(copyRoot, folder)
    listBuiltFiles(folder)
    readSiteBuild(session, planned)
    readSuccessfulBuild(session, planned)
    runSiteBuild(session, planned, copyRoot)
    value BUILT_FILES
    value SITE_BUILDS
    value SITE_BUILD_CHECKS
configurations/framework/site/checks/html-validate.ts
    checkHtmlValidate(session, planned)
    value SITE_HTML_VALIDATE_CHECKS
configurations/framework/site/checks/lychee.ts
    checkLychee(session, planned)
    value SITE_LYCHEE_CHECKS
configurations/framework/site/checks/purgecss.ts
    checkPurgecss(session, planned)
    holdsSelector(styles, selector)
    readScopeStyles(session, planned)
    value SITE_PURGECSS_CHECKS
configurations/framework/site/checks/selector-process.ts
    value api
    value executable
    value options
    value request
    value results
configurations/framework/site/checks/sitemap.ts
    checkSitemap(session, planned)
    listPossiblePages(pathname)
    readSitemapLocations(folder, file, planned)
    readSitemapTree(file, tree)
    readSitemapUrls(folder, files, planned)
    value SITE_SITEMAP_CHECKS
configurations/framework/site/checks/unused-assets.ts
    buildAssetPattern(pattern, importer, scopePath)
    checkSiteUnusedAssets(session, planned)
    getGlobPatterns(node)
    listAliasSpecifiers(path, aliases)
    readAssetSource(path, text, session, scopePath)
    readAssetSource.matches(file)
    readGlobImports(source, session)
    value SITE_UNUSED_ASSETS_CHECKS
configurations/framework/site/files/purgecss.ts
    defaultExtractor(content)
    value safelist
configurations/framework/site/generate.ts
    SITE_CONFIG_BUILDERS.'site/html-validate.json'(planned)
    SITE_CONFIG_BUILDERS.'site/purgecss-safelist.json'(planned)
    buildSiteTable(selection, { repository, scopes })
    listGeneratedMarkupRules(planned)
    value SITE_CONFIG_BUILDERS
    value SITE_TABLE_BUILDERS
configurations/framework/svelte/checks.ts
    checkSvelteCheck(session, planned)
    parseSvelteCheckFindings(planned, stdout)
    value SVELTE_CHECKS
configurations/framework/svelte/generate.ts
    SVELTE_BLOCK_BUILDERS.svelte(scope)
    value SVELTE_BLOCK_BUILDERS
configurations/framework/vue/generate.ts
    VUE_BLOCK_BUILDERS.vue(scope)
    value VUE_BLOCK_BUILDERS
configurations/general/agents/checks.ts
    checkNestedAgentsFiles(_session, planned)
    value AGENTS_CHECKS
configurations/general/commits/checks.ts
    checkCommitlintPushed(session, planned)
    checkReferences(session)
    readCommitMessage(session, messageFile)
    value COMMENT_CHARACTER
    value COMMITS_CHECKS
configurations/general/commits/generate.ts
    buildCommitlintFile(planned)
    value COMMITS_CONFIG_BUILDERS
configurations/general/dependencies/bunfig.ts
    buildBunScannerEdits(session)
    hasReleasedScanner(before, after, writer)
configurations/general/dependencies/checks.ts
    checkLockfiles(session, planned)
    checkPackageManagerPin(session, planned)
    checkStaleLockfile(session, planned)
    compareSpecifiers(specifiers, locked, lockfilePath)
    findUrlOffset(text, url, start)
    listForeignLockfileFindings(files)
    listMissingPinFindings(session, planned)
    listSpecifiers(sections, lockfile)
    readComparedPin(session, packageJsonPath)
    readLockedSpecifiers(session, found, folder)
    readScopeMisePin(session, planned, tool)
    validateLockfileHosts(session, path, hosts)
    validateUrl(url, hosts)
    value DEPENDENCIES_CHECKS
configurations/general/dependencies/osv-scanner.ts
    buildOsvScannerFile(planned)
    value DEPENDENCIES_CONFIG_BUILDERS
configurations/general/docs/checks/missing-paths.ts
    checkMissingPaths(session, planned)
    isCausedByChange(finding, narrowed, session)
    isCommandFence(language, written)
    isMissing(token, file, index)
    listGeneratorPaths(session)
    listMiseTaskNames(session, ancestors)
    listPackageBinaries(session, folders)
    listPathTokens(line)
    listRepositoryPaths(session, planned)
    readTaskNames(session, scopePath)
    validateProseLine(file, prose, index)
    value DOCS_MISSING_PATHS_CHECKS
configurations/general/docs/checks/version-strings.ts
    checkVersionStrings(session, planned)
    listScopeVersions(session, scopePath)
    value DOCS_VERSION_STRINGS_CHECKS
configurations/general/docs/generate.ts
    buildLycheeFile(planned)
    value DOCS_CONFIG_BUILDERS
configurations/general/format/generate.ts
    buildEditorconfigFile(planned)
    buildPluginsOption(plugins)
    buildPrettierFile(planned)
    buildPrettierignoreFile(planned)
    buildSectionPath(pattern, scopePath)
    listFormatOverrides(settings)
    listScopeFormats(settings)
    value FORMAT_CONFIG_BUILDERS
configurations/general/gspot/checks/conflicting-configs.ts
    checkConflictingConfigs(session, _planned)
    value GSPOT_CONFLICTING_CONFIGS_CHECKS
configurations/general/gspot/checks/detected-configurations.ts
    checkDetectedConfigurations(session, planned)
    formatDetectedConfiguration({ name, checks })
    value DETECTED_CONFIGURATIONS_CHECKS
configurations/general/gspot/checks/generated-files.ts
    GSPOT_GENERATED_FILES_CHECKS.fix(session)
    checkGeneratedFiles(session, _planned, options)
    value GSPOT_GENERATED_FILES_CHECKS
configurations/general/gspot/checks/suppressions.ts
    checkSuppressions(session, planned)
    detectSuppressionKind(syntax, text, preceding)
    findReasonAbove(previous, comment)
    listReasonReferenceFindings(reason, place)
    listSuppressionSyntaxes(scope, scopeFiles)
    listSuppressionSyntaxes.parseReason(text)
    parseSuppressionRules(syntax, text)
    validateSuppressionComment(syntax, comment, preceding)
    value GSPOT_SUPPRESSIONS_CHECKS
configurations/general/gspot/checks/unmatched-paths.ts
    checkUnmatchedPaths(session, _planned)
    checkUnmatchedPaths.isUnmatched({ selector, role, isRule })
    formatScopeHelp(pattern, scopePath, repositoryPaths)
    formatSettingKey({ table, path }, names)
    listEmptyRuleFindings(session, syntax, trackedPaths)
    listPathSources(entry, unselected)
    listPathSources.visit(pattern, location, role)
    value GSPOT_UNMATCHED_PATHS_CHECKS
configurations/general/gspot/checks/weakenings.ts
    checkWeakenings(session)
    listChangedOptionKeys(shippedTable, option)
    listConfigurationWeakenings(base, head, tracked)
    listIgnoreWeakenings(base, head)
    listImportRuleWeakenings(base, head, tracked)
    listMovedOptionKeys(shipped, options)
    listRuleOptionWeakenings(base, head)
    listScopeTablePairs(settings, other)
    listSettingMoves(base, head)
    listSwitchWeakenings(base, head)
    readBaseSettingsText({ root, cancelSignal, selection })
    value GSPOT_WEAKENINGS_CHECKS
configurations/general/licenses/checks.ts
    checkAllowed(session, planned)
    isPackageAllowed(record, { name, version, isPython })
    listUnmatchedIgnoreFindings(session, planned, syntax)
    readLockedPackages(session, planned)
    value LICENSES_CHECKS
configurations/general/naming/checks/allowed-names.ts
    checkAllowedNames(session, planned)
    listExceptionNames(exception, files, folders)
    readSourceNames(session, planned)
    value NAMING_ALLOWED_NAMES_CHECKS
configurations/general/naming/checks/identifiers.ts
    checkIdentifiers(session, planned)
    value NAMING_IDENTIFIERS_CHECKS
configurations/general/naming/checks/languages/bash.ts
    addAssignments(found, syntaxRoot)
    addDeclarations(found, syntaxRoot, assigned)
    addFunctions(found, syntaxRoot)
    listBashIdentifiers(syntaxRoot, file)
configurations/general/naming/checks/languages/identifier.ts
    addIdentifier(found, node, category, name?)
configurations/general/naming/checks/languages/python.ts
    addAssignment(found, node)
    addAssignments(found, syntaxRoot)
    addClasses(found, syntaxRoot)
    addFunctions(found, syntaxRoot)
    addParameters(found, definition)
    detectNameCategory(node, name)
    findHolderType(node)
    findParameterName(parameter)
    isTypeAlias(node)
    isTypeForm(node)
    isTypeOperand(operand)
    listPythonIdentifiers(syntaxRoot, file)
configurations/general/naming/checks/languages/sql.ts
    NAME_EXTRACTORS.CreatePolicyStmt({ fields })
    NAME_EXTRACTORS.CreateSchemaStmt({ fields })
    NAME_EXTRACTORS.CreateStmt({ fields })
    NAME_EXTRACTORS.CreateTrigStmt({ fields })
    NAME_EXTRACTORS.IndexStmt({ fields })
    NAME_EXTRACTORS.ViewStmt({ fields })
    buildSqlIdentifier(sqlName, location)
    findFunctionName(statement, source)
    findIdentifierOffset(named, located, source, offset)
    findLastNameOffset(source, start)
    findNamedToken(source, name, offset)
    listAddedColumns({ fields })
    listColumnNames(nodes)
    listFunctionNames(statement, source)
    listSqlIdentifiers(file, source, cache)
    listStatementIdentifiers({ file, source, statement, parsed, lexicalSource })
    matchQualifiedName(text)
    parseParameterSpans(source, start)
    scanParameterList(source, start)
    skipCreateWords(source, start)
    value NAME_EXTRACTORS
configurations/general/naming/checks/languages/swift.ts
    addCases(found, syntaxRoot)
    addFunctionName(found, declaration, name)
    addFunctions(found, syntaxRoot)
    addNames(found, syntaxRoot)
    addParameters(found, declaration)
    addTypes(found, syntaxRoot)
    detectNameCategory(node)
    isObjcDeclaration(declaration)
    listSwiftIdentifiers(syntaxRoot, file)
configurations/general/naming/checks/languages/typescript.ts
    addDeclarations(found, syntaxRoot)
    addDeclarator(found, declarator)
    addEnumCases(found, syntaxRoot)
    addParameter(found, parameter)
    addParameters(found, node)
    addPattern(found, node, category)
    isModuleImport(node)
    listTypescriptIdentifiers(syntaxRoot, file, language)
configurations/general/naming/checks/paths.ts
    buildFileIdentifier(path, language, containers)
    buildFolderIdentifiers(path, language, containers)
    checkPaths(session, planned)
    parseSegmentName(segment, containers)
    value NAMING_PATHS_CHECKS
configurations/general/naming/checks/settings.ts
    buildLimitLookup(scopeSettings)
    compileBannedWords(words, origin)
    compileException(exception)
    getNamingLimits(scopeSettings, language, category)
    readNamingSettings(settings, scope)
configurations/general/naming/checks/source-names.ts
    listNamedFiles(planned)
    parseIdentifiers(file, text, language, session)
    value IDENTIFIERS
configurations/general/naming/checks/validation.ts
    CASE_TESTS.'camel-acronym'(name)
    CASE_TESTS.'pascal-acronym'(name)
    CASE_TESTS.'pascal-extension'(name)
    CASE_TESTS.'upper-snake'(name)
    CASE_TESTS.camel(name)
    CASE_TESTS.kebab(name)
    CASE_TESTS.pascal(name)
    CASE_TESTS.snake(name)
    buildIdentifierLimits(settings, identifier, exceptions)
    findRepeatedWord(words)
    hasTerm(words, term)
    isInflectedForm(word, base)
    isPhraseAt(words, index, phrase)
    isSnakeMigration(name)
    isWordForm(word, term)
    removeAllowedPhrases(sourceWords, phrases)
    removePhrase(words, phrase)
    selectExceptions(settings, identifier)
    stripPrefixes(identifier, exceptions)
    validateBannedWords(checked, nameWords)
    validateCase(checked, name, limits)
    validateDigits(checked, words, exceptions)
    validateIdentifier(identifier, naming)
    validateLength(checked, name, limits)
    validateRepeatedWords(checked, words, exceptions)
    validateWordCount(checked, words, limits)
    value CASE_TESTS
configurations/general/naming/explanations.ts
    value IDENTIFIER_EXPLANATIONS
    value NAMING_EXPLANATIONS
    value SHIPPED_WORD_LISTS
configurations/general/naming/words.ts
    splitWords(name)
configurations/general/prose/checks.ts
    assertValeRan(result)
    checkCommitMessage(session, planned)
    checkDates(session, planned)
    checkVale(session, planned)
    listFileDateFindings(session, file)
    listRouteBatches(files)
    runVale(session, planned, args, run)
    runValeOnPaths(session, planned, { routes, command, folder })
    runValeOnStdin(session, planned, { route, command, folder })
    selectRoute(file)
    value PROSE_CHECKS
configurations/general/prose/generate.ts
    PROSE_CONFIG_BUILDERS.'prose/commit-message.ini'(planned)
    PROSE_CONFIG_BUILDERS.'prose/styles/gspot/heading-case.yml'(planned)
    PROSE_CONFIG_BUILDERS.'prose/styles/gspot/item-length.yml'(planned)
    PROSE_CONFIG_BUILDERS.'prose/styles/gspot/paragraph-length.yml'(planned)
    PROSE_CONFIG_BUILDERS.'prose/styles/gspot/sentence-length.yml'(planned)
    buildAcceptedWordsFile(planned)
    buildAcronymsStyle(planned)
    buildBannedHeadingsStyle(planned)
    buildLengthStyle(planned, name)
    buildTermsStyle(planned)
    buildValeIniFile(planned)
    listAllowedWords(session)
    listExceptions(words)
    value PROSE_CONFIG_BUILDERS
configurations/general/repository/checks.ts
    checkConflictMarkers(session, planned)
    checkEncoding(session, planned)
    checkLargeFiles(session, planned)
    checkLocalFiles(session, planned)
    findLinkTarget(source, link)
    listInvalidLinkFindings(session, narrowedLinks)
    listLinkFindings(root, path)
    value REPOSITORY_CHECKS
configurations/general/secrets/checks.ts
    addGitleaksIgnoreFinding(session, result)
    checkEnvironmentDefaults(session, planned)
    checkEnvironmentExamples(session, planned)
    checkGitleaksPushed(session, planned)
    checkGitleaksStaged(session, planned, options)
    listEnvironmentSources(planned)
    listFileEnvironmentReferences(session, planned)
    listMissingKeyFindings(path, environmentReferences, exampleKeys)
    readEnvironmentReferences(session, path, environmentFunctions)
    runGitleaksGitScan(session, planned, options)
    value ENVIRONMENT_REFERENCES_KEY
    value SECRETS_CHECKS
configurations/general/security/checks.ts
    checkSemgrep(session, planned)
    listSemgrepRuleFiles(session, planned)
    value SECURITY_CHECKS
configurations/general/spelling/generate.ts
    buildTyposFile(planned)
    buildTyposSections(planned)
    listMessageSections({ scope })
    serializeIgnoredGlobs(sections)
    value SPELLING_CONFIG_BUILDERS
configurations/general/structure/checks/allowed-imports.ts
    formatRefusedImport(allowed, imported, owner)
    formatRuleCategory(name)
    listAllowedImportRules(rules, index)
configurations/general/structure/checks/bare-blocks.ts
    checkBareBlocks(session, planned)
    value STRUCTURE_BARE_BLOCKS_CHECKS
configurations/general/structure/checks/empty-folders.ts
    STRUCTURE_EMPTY_FOLDERS_CHECKS.check(session)
    listEmptyFolderFindings({ workTree, cancelSignal })
    listPlaceholderFolderFindings({ repository, selection })
    value STRUCTURE_EMPTY_FOLDERS_CHECKS
configurations/general/structure/checks/environment-readers.ts
    checkEnvironmentReaders(session, planned)
    listReaderVariables(session, planned)
    value ENVIRONMENT_READERS_CHECKS
configurations/general/structure/checks/file-folder-clashes.ts
    checkFileFolderClashes(_session, planned)
    value FILE_FOLDER_CLASHES_CHECKS
configurations/general/structure/checks/folder-tree.ts
    buildFolderTree(files)
    buildFolderTree.addChild(folder, name, kind)
configurations/general/structure/checks/function-order.ts
    checkFunctionOrder(session, planned)
    findCallee(call)
    findScriptFunctionName(node)
    getPythonFunction(statement)
    getScriptFunction(statement, listed)
    getSwiftFunction(statement)
    getTopLevelFunction(statement, grammar, listed)
    isTestCall(statement)
    listExportedNames(rootNode)
    listFunctionOrderFindings(source, { isTest })
    value STRUCTURE_FUNCTION_ORDER_CHECKS
configurations/general/structure/checks/import-rules.ts
    buildExemption(planned)
    buildPythonSearch(session, planned)
    checkImportRules(session, planned)
    findRefusedOwner(lookup, from, owners)
    listSwiftImports(syntaxRoot, path, modules, lookup)
    listUncoveredFileFindings(planned, lookup)
    validateFileImports(session, lookup, source, listImports)
    validatePythonImports(session, planned, lookup)
    validateSwiftImports(session, planned, lookup)
    value STRUCTURE_IMPORT_RULES_CHECKS
configurations/general/structure/checks/jscpd.ts
    checkJscpd(session, planned)
    countImportLines(source, clone)
    value STRUCTURE_JSCPD_CHECKS
configurations/general/structure/checks/lone-files.ts
    checkLoneFiles(_session, planned)
    value STRUCTURE_LONE_FILES_CHECKS
configurations/general/structure/checks/long-files.ts
    checkLongFiles(session, planned)
    value STRUCTURE_LONG_FILES_CHECKS
configurations/general/structure/checks/parsed-sources.ts
    visitQueriedSources(session, planned, visit)
configurations/general/structure/checks/pass-through-folders.ts
    checkPassThroughFolders(session, planned)
    value PASS_THROUGH_FOLDERS_CHECKS
configurations/general/structure/checks/refused-types.ts
    findRefusedOwner(name, allowed, declarations)
    isTypeUse(node)
    listRefusedTypeFindings(session, planned, lookup)
    listRefusedUseFindings({ path, rootNode }, lookup, declarations)
    listRuleSwiftFiles(files, lookup)
    readDeclarations(session, planned, lookup)
configurations/general/structure/checks/rule-lookup.ts
    buildRuleLookup(rules)
    buildRuleLookup.findOwner(path)
configurations/general/structure/checks/shared-prefixes.ts
    buildPrefixGroups(children, isGrouped)
    checkSharedPrefixes(session, planned)
    hasKindSuffix(name, kinds)
    listComparedFiles(planned)
    listTypeNamedFiles(session, planned)
    value STRUCTURE_SHARED_PREFIXES_CHECKS
configurations/general/structure/checks/swift-modules.ts
    listSwiftModules(session)
    listXcodeModules(session, path, swiftFiles)
configurations/general/structure/checks/trivial-functions.ts
    LANGUAGE_FORWARDING.bash(node)
    LANGUAGE_FORWARDING.swift()
    STATEMENT_COUNTS.bash(node)
    STATEMENT_COUNTS.python(node)
    STATEMENT_COUNTS.swift(node)
    checkTrivialFunctions(session, planned)
    countExecutableStatements(nodes, language)
    countNodeStatements(node, language)
    formatAccessorName(node, label)
    hasPythonContract(declaration)
    isBashStatement(node)
    isForwarding(node, language)
    isPythonAlias(node)
    isPythonEntry(node, isTestFile, path)
    isSwiftEntry(node)
    isTrivialFile(syntaxRoot, language)
    listBodyStatements(node, language)
    listSharedDecisions(source, functions)
    listTrivialFunctions(planned, source, isTestFile)
    value LANGUAGE_FORWARDING
    value STATEMENT_COUNTS
    value STRUCTURE_TRIVIAL_FUNCTIONS_CHECKS
configurations/general/structure/generate.ts
    buildJscpdFile(planned)
    value STRUCTURE_CONFIG_BUILDERS
configurations/generator-outputs.ts
    checkGeneratorOutputs(session, planned)
    listGeneratorOutputs(session, scope, outputs)
    listMissingOutputFindings(session, outputs, commandText)
    listUntrackedOutputFindings(session, planned, named, ignored)
    planGeneratorRun(session, planned)
    readOutputContents({ root, scopePath, patterns, targets, ignored })
    stripScopePrefix(path, scopePath)
configurations/ignores.ts
    convertIgnoreSections(sections, syntax)
    keepFirstPatterns(sections)
    listCheckIgnoreSections(scopeSettings, checkId)
configurations/infrastructure/ansible/checks.ts
    checkAnsibleLint(session, planned)
    lintProject(session, planned, folder, folders)
    value ANSIBLE_CHECKS
configurations/infrastructure/ansible/generate.ts
    ANSIBLE_CONFIG_BUILDERS.'ansible/ansible-lint.yml'(planned)
    value ANSIBLE_CONFIG_BUILDERS
configurations/infrastructure/docker/checks/compose.ts
    checkCompose(session, planned)
    listBuildContexts(declarations, folder)
    listComposeFiles(files)
    readComposeDocuments(session, planned)
    value DOCKER_COMPOSE_CHECKS
configurations/infrastructure/docker/checks/dockerignore.ts
    checkDockerignore(session, planned)
    findIgnoreFile(session, paths)
    isIgnoredPath(path, ignored)
    isPatternExcluded(pattern, lines)
    listIgnoredSources(instructions, ignored)
    listMissingPatterns(required, ignored)
    value DOCKER_DOCKERIGNORE_CHECKS
configurations/infrastructure/docker/checks/instructions.ts
    checkInstructions(session, planned)
    hasFloatingNginxTag(text)
    isUnlockedInstall(command)
    listRunMatches(session, text)
    listStaticMatches({ name, text })
    value DOCKER_INSTRUCTIONS_CHECKS
configurations/infrastructure/docker/checks/service-security.ts
    checkServiceSecurity(session, planned)
    listServiceMatches(service)
    listVolumeMatches(volumes)
    value DOCKER_SERVICE_SECURITY_CHECKS
configurations/infrastructure/docker/checks/trivy-image.ts
    checkTrivyImage(session, planned)
    scanImage(session, planned, image)
    value DOCKER_TRIVY_IMAGE_CHECKS
configurations/infrastructure/docker/generate.ts
    DOCKER_CONFIG_BUILDERS.'docker/trivy.yml'(planned)
    buildHadolintFile(planned)
    value DOCKER_CONFIG_BUILDERS
configurations/infrastructure/github-actions/checks.ts
    checkActionlint(session, planned)
    checkWorkflowShape(session, planned)
    findKey(map, name)
    isTestRetry(tokens)
    listCancelMatches(concurrency)
    listConcurrencyMatches(document)
    listFlagMatches(job)
    listJobMatches(name, job)
    listRunFindings(session, path, runs, findPosition)
    listRunScripts(jobs)
    listSecretMatches(document)
    listStepMatches(step)
    listStepReferences(steps)
    listTriggers(document)
    listWorkflowReferences(document)
    replaceReference(text, reference)
    replaceSelfReferences(text)
    value GITHUB_ACTIONS_CHECKS
configurations/infrastructure/nginx/checks.ts
    buildNginxTestArguments(text, mounts, image)
    buildSyntaxResult(path, copies, message)
    checkSyntax(session, planned)
    copyNginxFiles(session, planned, path, workFolder)
    listIncludedFiles(planned, text, base)
    testNginxFile(session, planned, path, workFolder)
    value NGINX_CHECKS
configurations/infrastructure/nginx/generate.ts
    NGINX_CONFIG_BUILDERS.'nginx/gixy.cfg'(planned)
    value NGINX_CONFIG_BUILDERS
configurations/infrastructure/openapi/generate.ts
    buildOpenApiTable(selection, { repository, scopes })
    buildSpectralFile(planned)
    value OPENAPI_CONFIG_BUILDERS
    value OPENAPI_TABLE_BUILDERS
configurations/infrastructure/xcode/checks.ts
    checkAppTransportSecurity(session, planned)
    checkAssets(session, planned)
    checkBuildSettings(session, planned)
    checkEntitlements(session, planned)
    checkFilesWithoutTarget(session, planned)
    checkXcodeUnusedAssets(session, planned)
    checkXcstrings(session, planned)
    getAssetSetName(path)
    value XCODE_CHECKS
configurations/language/bash/checks/function-size.ts
    checkBashFunctionSize(session, planned)
    value BASH_FUNCTION_SIZE_CHECKS
configurations/language/bash/checks/inline-scripts.ts
    checkBashInlineScripts(session, planned)
    value BASH_INLINE_SCRIPTS_CHECKS
configurations/language/bash/checks/safety.ts
    checkSafety(session, planned)
    findCommandForm(command, { isAll })
    listCommandFindings(file, command, level)
    value BASH_SAFETY_CHECKS
configurations/language/bash/checks/script-layout.ts
    checkScriptLayout(session, planned)
    validateLibraryScript(file, codeLines)
    validateLibraryStatement(statement, file)
    validateMainFunction(file, codeLines)
    validateScriptFile(file)
    validateStrictMode(codeLines)
    value BASH_SCRIPT_LAYOUT_CHECKS
configurations/language/bash/checks/scripts.ts
    readScript(session, file)
    readScripts(session, planned)
    value PARSED_SCRIPTS
configurations/language/bash/checks/shellcheck.ts
    checkShellcheck(session, planned)
    value BASH_SHELLCHECK_CHECKS
configurations/language/bash/checks/unread-arguments.ts
    checkUnreadArguments(session, planned)
    formatUnreadPositions(width, highest)
    isChanged(name, file, { scripts, narrowed })
    listFunctionCalls(scripts, target, name)
    value BASH_UNREAD_ARGUMENTS_CHECKS
configurations/language/bash/checks/unused-functions.ts
    checkUnusedFunctions(session, planned)
    value BASH_UNUSED_FUNCTIONS_CHECKS
configurations/language/bash/generate.ts
    buildShellcheckFile(planned)
    value BASH_CONFIG_BUILDERS
configurations/language/css/generate.ts
    buildComponentOverrides(tailwindFunctions, picked, offRules)
    buildCssModulesOverrides(planned, tailwindAtRules, picked, offRules)
    buildStylelintFile(planned)
    value CSS_CONFIG_BUILDERS
configurations/language/html/checks.ts
    checkHtmlInlineScripts(session, planned)
    findScriptScheme(attribute, scriptType)
    isActiveResource(attribute, url, scriptType)
    listElementAttributes(element)
    validateInlineScripts(source)
    validateScriptAttributes(source)
    value HTML_CHECKS
configurations/language/html/generate.ts
    HTML_CONFIG_BUILDERS.'html/html-validate.json'(planned)
    buildHtmlValidateFile(planned, rules, offRules)
    value HTML_CONFIG_BUILDERS
configurations/language/javascript/aliases.ts
    findImportTarget(target)
    readPackageAliases(root, prefix)
    readScopeAliases(root, scopePath, cache)
configurations/language/javascript/biome.ts
    BIOME_CONFIG_BUILDERS.'javascript/biome.json'(planned)
    value BIOME_CONFIG_BUILDERS
configurations/language/javascript/checks.ts
    JAVASCRIPT_CHECKS.run(session, planned)
    buildScopeCompilerProject(session, scopePath, config)
    checkJavascriptBiome(session, planned)
    checkJavascriptTsc(session, planned)
    value JAVASCRIPT_CHECKS
configurations/language/javascript/eslint/blocks/base.ts
    buildClosingBlocks(planned)
    buildConsoleBlocks(planned)
    buildOpeningBlocks(planned, plugins, boundaryBlocks, ignoredGlobs)
    buildProjectBlocks(planned, boundaryBlocks)
    buildRootBlock(planned, plugins, boundaryBlocks, ignoredGlobs)
    listDuplicateRules({ session, blockWriter })
configurations/language/javascript/eslint/blocks/boundaries.ts
    buildBoundaryBlocks(planned)
    buildBoundarySettings({ importRules, enforceTests, hasFixedPolicies, tests, serverFiles })
    buildDependencyPolicies({ importRules, enforceTests, hasFixedPolicies, trpcPaths, externals })
configurations/language/javascript/eslint/blocks/configurations.ts
    buildConfigurationBlocks(builder, scope, planned)
    buildPluginRuleBlocks(scope, declaration)
    buildScopeConfigurationBlocks(configurations, planned)
    listConfigurationBlocks(planned)
    listMatchingScopes(scopeBlocks, scopes)
    value CONFIGURATION_BUILDERS
configurations/language/javascript/eslint/blocks/imports.ts
    buildImportBoundariesRule(scopes, aliases)
    buildImportIgnores(globs)
    buildImportStyleBlocks(scopes, nodeFiles, denoFolders)
    buildImportStyleBlocks.build({ scope: { path }, value, ignores })
    buildImportStyleBlocks.get({ path, settings })
    buildNodeScriptBlocks(planned)
    buildRestrictedImportBlocks(planned)
    buildRestrictedImportBlocks.build({ scope, parent, value, ignores })
    buildRestrictedImportBlocks.get({ settings })
    buildScopeImportBlocks(planned)
    listImportBoundaryFolders(scopes)
configurations/language/javascript/eslint/blocks/limits.ts
    buildLimitRuleBlocks(planned)
    buildLimitRuleBlocks.build({ scope, parent, value })
    buildLimitRuleBlocks.get({ settings })
    buildScopeLimitRules(settings)
    buildScopeLimitRules.buildLanguageRules(language)
    getRuleLimit(settings, rule, language)
configurations/language/javascript/eslint/blocks/local-plugins.ts
    buildLocalPluginBlocks(scopes, codeFiles)
    listLocalPlugins(scopes, targetPath, shipped)
    listPluginRecords(scopes)
    listPluginRecords.build({ scope, parent, value })
    listPluginRecords.get({ settings })
configurations/language/javascript/eslint/blocks/manifests.ts
    buildManifestRuleBlocks(scopes, dependencyFiles)
    listManifestRuleBlocks(scope, excluded, dependencyNames)
configurations/language/javascript/eslint/blocks/package-json.ts
    buildPackageJsonBlocks(planned)
configurations/language/javascript/eslint/blocks/runtimes.ts
    buildFrameworkRuntime(scope, escaped)
    buildPackageRuntime(scope, escaped, packageType)
    buildRuntimeBlocks(eslintFiles, runtimeBlocks)
    buildRuntimes(scopes, dependencyFiles)
    isRuntimeRoot(scopePath, scopes)
    listRootRuntimes(scope, scopes, escaped)
    selectFrameworkRuntime(configurations)
configurations/language/javascript/eslint/blocks/selectors.ts
    buildSelectorBlocks(scopes, level, dependencyFiles)
    listSettingSelectors(scope, level)
configurations/language/javascript/eslint/blocks/settings.ts
    buildSettingsBlocks(planned)
    splitSettingsBlocks(planned)
configurations/language/javascript/eslint/blocks/structure.ts
    buildEnvironmentRuleBlocks(planned)
    buildEnvironmentRuleBlocks.build({ scope, value, ignores })
    buildEnvironmentRuleBlocks.get(scope)
    buildTrivialRuleBlocks(planned)
    buildTrivialRuleBlocks.build({ scope, parent })
    buildTrivialRuleBlocks.get(scope)
    buildTrivialRules(scope, language, reexports)
    groupTrivialRules(scope, parent, reexports)
configurations/language/javascript/eslint/files.ts
    buildExtensionGlob(...languages)
    buildFilePatterns(groups)
    buildNodePatterns(paths, scopePath)
    buildScopeFiles(files, scopePath, paths)
    buildTestFiles(tests, code)
    convertToMinimatchGlob(glob)
    splitGlobs(patterns)
configurations/language/javascript/eslint/generate.ts
    buildConfigurationFiles(planned, blocks, writer)
    buildEslintFile(planned)
    serializeExport(blockTexts, blockWriter)
    serializeImports({ functions, packages, modules, constants }, shippedFolder)
    value ESLINT_CONFIG_BUILDERS
configurations/language/javascript/eslint/plan.ts
    buildPlannedEslintFile(planned)
    buildRuleOptions(settings, scopes)
    listContributingConfigurations(scopes, scope, config)
    listDefaultProjectFiles(session, projects)
configurations/language/javascript/eslint/scopes.ts
    buildScopeOverrideBlocks(scopes, override)
    listNestedScopeGlobs(scopes, scopePath)
configurations/language/javascript/eslint/serialize.ts
    CALL_BODIES.addPlugins(block, [plugins])
    CALL_BODIES.setBoundaryLookup(block, [projects], writer)
    CALL_BODIES.setComponentParser(block, [parser, typescriptParser])
    CALL_BODIES.setJestGlobals(block, [plugin])
    CALL_BODIES.setScriptParser(block, [parser])
    buildBlockCalls(writer, block)
    buildBlockLists(writer, groups)
    buildImportName(name)
    buildScopeFields(writer, block)
    countList(counts, list, key)
    countLists(value, key, counts)
    isSameBlock(left, right)
    nameRepeatedLists(writer, blocks)
    placeBlocks(writer, blocks)
    serializeArgument(writer, argument)
    serializeBlockCall(writer, { name, args }, value)
    serializeExtends(writer, block)
    serializeFields(writer, block)
    serializeFilePattern(writer, value)
    serializeReference(writer, { package: name, path })
    serializeRuntimes({ runtimes, constants, cache })
    serializeValue(writer, value, constantList?)
    value CALL_BODIES
    value COMPILED_GLOBS
configurations/language/javascript/files/eslint-fixes.ts
    changeReports(rule, change)
    changeReports.create(context)
    changeReports.create.get(target, key)
    changeReports.create.report(finding)
    dropPrefixedRename(report, context)
    limitUnicornFixes()
    trimBlankLines(report)
    trimBlankLines.fix(fixer)
configurations/language/javascript/files/eslint-functions.ts
    buildComponentMatcher(parser, typescriptParser?)
    buildRuleOptionBlocks(block, options)
    buildRuntimeMatcher(index, runtimes)
    dropProjectService(languageOptions)
    importAstroPlugin()
    importSvelteParser()
    importSvelteParser.parseForESLint(code, options)
    keepCycleFields(block)
    listScriptLanguages(parsed)
    mergePresetRules(block, preset)
    mergeRuleOptions(block, options)
    setImportLookup(block, createImportLookup, projects)
    setLevelRules(block, plugin, config)
    setRootFolder(block, keys, scopePath?)
    setRuleLevel(value, level)
    setRuleOptions(blocks, ruleOptions, level)
    setRuntime(block, globals, names, sourceType)
    stripRuntimeGlobals(preset, globalsByRuntime)
    value componentParserOptions
    value importLookups
    value root
configurations/language/javascript/files/eslint-import-cycles.ts
    value [eslint, functions]
    value blocks
configurations/language/javascript/generate.ts
    buildImportExtensionTable(selection, { repository }, cache)
    detectCompilerStyle(options)
    detectImportExtension(repository, scopePath, cache)
    hasTsImports(repository, scopePath, cache)
    value JAVASCRIPT_TABLE_BUILDERS
configurations/language/javascript/jsconfig.ts
    buildExtendedExclude(planned, paths, authored)
    buildJsconfigFile(planned)
    findGeneratedPrefixes(target, scopePath)
    hasExtensionlessSources(planned, importStyle)
    isAuthoredSelection(authored, jsconfig)
    listTrackedDeclarationFiles(planned, authored)
    value JSCONFIG_CONFIG_BUILDERS
configurations/language/javascript/knip.ts
    buildKnipFile(planned)
    buildWorkspaces(cache, settings, scopes)
    findRunPackage(words, index)
    listFileTaskPackages(planned, dependencyNames)
    listRunPackages(text)
    selectEntryFiles(settings, scopes, scopePath)
    value KNIP_CONFIG_BUILDERS
configurations/language/javascript/sources.ts
    listCodePatterns(patterns)
    listScriptPatterns(scope)
configurations/language/json/generate.ts
    buildV8rFile(planned)
    value JSON_CONFIG_BUILDERS
configurations/language/markdown/checks.ts
    FORMAT_FENCE_VALIDATORS.json(body)
    FORMAT_FENCE_VALIDATORS.jsonc(body)
    checkFences(session, planned)
    findFenceSyntaxError(fence, parser, cache)
    findJsonSyntaxError(body, options)
    findTomlSyntaxError(body)
    findTreeSyntaxError(grammar, body, cache)
    findYamlSyntaxError(body)
    validateCodeFences(text, cache)
    value FORMAT_FENCE_VALIDATORS
    value MARKDOWN_CHECKS
configurations/language/markdown/files/markdownlint-cli2.ts
    value rulesFile
configurations/language/markdown/generate.ts
    buildMarkdownlintFile(planned)
    value MARKDOWN_CONFIG_BUILDERS
configurations/language/python/checks/deptry.ts
    buildUvRunCommand(scope, scopeRoot, command)
    checkDeptry(session, planned)
    listFirstPartyPackages(session, planned, project)
    value PYTHON_DEPTRY_CHECKS
configurations/language/python/checks/function-size.ts
    checkPythonFunctionSize(session, planned)
    value PYTHON_FUNCTION_SIZE_CHECKS
configurations/language/python/checks/pip-installs.ts
    checkPipInstalls(session, planned)
    value PYTHON_PIP_INSTALLS_CHECKS
configurations/language/python/checks/placeholder-docstrings.ts
    checkPlaceholderDocstrings(session, planned)
    value PLACEHOLDER_DOCSTRINGS_CHECKS
configurations/language/python/checks/pydoclint.ts
    checkPydoclint(session, planned)
    detectDocstringStyle(session, path)
    groupByDocstringStyle(session, files, configured)
    readPydoclintOptions(cache, scopePath, convention, level)
    value PYTHON_PYDOCLINT_CHECKS
configurations/language/python/checks/vulture.ts
    checkVulture(session, planned)
    parseVultureFinding(line, selected)
    value PYTHON_VULTURE_CHECKS
configurations/language/python/generate.ts
    buildBasedpyrightFile(planned)
    buildPerFileIgnores(planned, root)
    buildRuffFile(planned)
    buildRuntimeTypeOptions(planned)
    listConsoleModules(planned)
    listIgnoredGlobs(planned, checkId, root)
    readMinimumPython(planned)
    readProjectTable(planned)
    value PYTHON_CONFIG_BUILDERS
configurations/language/sql/checks.ts
    checkSqlfluff(session, planned)
    listKeywordFiles(session, planned, checks)
    listWritableSql(session, planned)
    value SQL_CHECKS
configurations/language/sql/fix.ts
    fixSqlfluff(session, planned, run)
    listFindingKeys(text, findings, cache)
    listUnsafeFiles(session, planned, before, after)
    readCorrections(state, paths)
    restoreSql(text, copy, written, cache)
    restoreSql.normalized(value)
    writeCopies(files, paths, cache)
    writeCorrections(session, unsafe, corrections)
configurations/language/sql/format.ts
    selectSqlFormat(session, scope)
configurations/language/sql/generate.ts
    buildSqlfluffFile(planned)
    value SQL_CONFIG_BUILDERS
configurations/language/sql/keywords.ts
    buildEdit(rule, start, written, form)
    checkKeywords(session, planned)
    fixKeywords(session, planned)
    listBodyEdits(body, placed, names)
    listCodeEdits(masked, offset)
    listFileEdits(text, cache)
configurations/language/sql/misreads.ts
    buildSqlfluffSource(text)
    findTopWord(masked, pattern, from)
    getLevelBefore(masked, offset)
    isCopyFindingKept(finding, lines, bodies)
    isCorrelatedLateral({ masked }, offset)
    isPositionalSelect({ masked }, offset)
    isSqlfluffFindingKept(finding, source)
    listRowsFromClauses({ masked })
    listSelectRanges(query)
    listTopRanges(masked, range)
    value COPY_MISREADS
    value MISREADS
configurations/language/sql/sqlfluff-input.ts
    buildSqlfluffInput(text, cache, purpose, body?)
    buildWord(kind, word, slot)
    findKeyword(tokens, index, keyword)
    listLineStarts(text)
    listOperatorRanges(tokens, at)
    listPostgresRanges(text, cache, source, at?, names?)
    listReferences(body, names, tokens, source, at)
    listSavepoints(text, tokens, cache, at)
    mapSqlfluffFinding(finding, input)
    markOffsets(parsed, tokens, source, at)
    replaceWords(text, ranges, purpose, ends)
configurations/language/sql/sqlfluff.ts
    buildBodyCommand(session, planned)
    buildBodyCopy(text, statements)
    lintInputs(session, planned, inputs, bodies?)
    listBodyCopies(session, planned, texts)
    runSqlFiles(session, planned, texts)
configurations/language/swift/checks/build.ts
    checkSwiftBuild(session, planned)
    value SWIFT_BUILD_CHECKS
configurations/language/swift/checks/cache.ts
    acquireBuildLock(folder, cancelSignal)
    createBuildLock(path)
    createBuildLock.[Symbol.dispose]()
    deleteStaleSources(folder, files, wantedFiles)
    openBuildCache(folder)
    planSwiftBuild(session, planned)
    prepareBuild(root, files, folder)
    readBuildSources(root, paths)
    readRepositoryCacheFolder(root)
configurations/language/swift/checks/periphery.ts
    checkPeriphery(session, planned)
    value SWIFT_PERIPHERY_CHECKS
configurations/language/swift/checks/runners.ts
    expandResponseFiles(line, folder, files)
    parseOutputFindings(session, output, { levels, defaultRule })
    runCopiedTool(session, planned, run)
    runSwiftBuild(session, planned, plan, { clean })
    value SWIFT_BUILD_OUTPUTS
configurations/language/swift/checks/security.ts
    checkSwiftSecurity(session, planned)
    getMethodCall(call)
    isExposed(interpolation)
    isSecretDefault(call, defaults)
    isSecretLog(call)
    listInterpolatedQueries(syntaxRoot)
    listSecretNodes(syntaxRoot, source)
    value SWIFT_SECURITY_CHECKS
configurations/language/swift/checks/skip-reasons.ts
    checkSkipReasons(session, planned)
    findSkipReason(call, position)
    hasReason(reason)
    listUnexplainedSkips(syntaxRoot, lines)
    value SWIFT_SKIP_REASONS_CHECKS
configurations/language/swift/checks/swiftlint-analyze.ts
    checkSwiftlintAnalyze(session, planned)
    value SWIFT_SWIFTLINT_ANALYZE_CHECKS
configurations/language/swift/checks/tests.ts
    checkSwiftTests(session, planned)
    findFailureFile(planned, file, { root, cwd })
    listCoverageShortfalls(output, settings)
    measureCoverage(session, planned)
    measurePackageCoverage(session, planned, { plan, files, paths })
    measureXcodeCoverage(session, planned, plan, paths)
    parseFailedTests(planned, tested, run)
    parseFailureLine(planned, line, paths)
    parseSwiftCoverage(text, packageText, folder)
    value SWIFT_TESTS_CHECKS
configurations/language/swift/generate.ts
    buildSwiftTable(selection, { repository, scopes }, cache)
    value SWIFT_TABLE_BUILDERS
configurations/language/swift/periphery.ts
    PERIPHERY_CONFIG_BUILDERS.'swift/periphery.yml'(planned)
    value PERIPHERY_CONFIG_BUILDERS
configurations/language/swift/swiftformat.ts
    buildSwiftformatFile(planned)
    readSwiftVersion(cache, scopePath, projectPath)
    value SWIFTFORMAT_CONFIG_BUILDERS
configurations/language/swift/swiftlint.ts
    buildSwiftlintFile(planned)
    buildSwiftlintOptions(planned, offSet)
    value SWIFTLINT_CONFIG_BUILDERS
configurations/language/toml/generate.ts
    TOML_CONFIG_BUILDERS.'toml/taplo.toml'(planned)
    value TOML_CONFIG_BUILDERS
configurations/language/typescript/checks.ts
    checkTsconfig(session, planned)
    claimOwnedProjects(session, planned, { projects, required })
    listTsconfigPaths(files, scopeTsconfig)
    listUnreadableTsconfigFindings(session, scopePath, files)
    value TYPESCRIPT_CHECKS
configurations/language/typescript/generate.ts
    buildTypescriptBlocks(scope)
    value TYPESCRIPT_BLOCK_BUILDERS
configurations/language/yaml/checks.ts
    checkYaml(session, planned)
    findAnchorOffset(node, anchors)
    listAnchorFindings(document, tokens)
    listCommentFindings(text, tokens)
    listDocumentFindings(text, document)
    listScalarFindings(node, { isKey })
    listSourceAnnotations(token)
    listTokenAnnotations(token)
    value YAML_CHECKS
configurations/library/drizzle/generate.ts
    buildDrizzleBlocks(scope)
    value DRIZZLE_BLOCK_BUILDERS
configurations/library/testing-library/generate.ts
    buildTestingLibraryBlocks(scope)
    value TESTING_LIBRARY_BLOCK_BUILDERS
configurations/library/translations/checks.ts
    checkMessages(session, planned)
    compareMessageArguments(elements, baseElements, base)
    compareMessages(base, path, messages, baseMessages)
    formatChoiceArguments(element, enclosing)
    listArgumentNames(elements, enclosing?)
    listLocalMessageFindings(base, path, messages, baseMessages)
    parseMessage(text, line)
    readMessageFiles(session, files, messageFiles)
    selectBaseFile(path, messageFiles)
    value TRANSLATIONS_CHECKS
configurations/library/translations/generate.ts
    buildTranslationsTable(selection, { repository })
    value TRANSLATIONS_TABLE_BUILDERS
configurations/library/zustand/generate.ts
    buildZustandBlocks(scope)
    value ZUSTAND_BLOCK_BUILDERS
configurations/limits.ts
    listLimitFindings(planned, language, { name, counts })
configurations/platform/cloudflare/checks.ts
    checkHeaders(session, planned)
    checkRedirects(session, planned)
    listMissingHeaders(blocks)
    validateRedirectLine(text)
    validateRedirects(text)
    value CLOUDFLARE_CHECKS
configurations/platform/cloudflare/generate.ts
    CLOUDFLARE_TABLE_BUILDERS.[CLOUDFLARE_CONFIGURATION](selection, { repository })
    value CLOUDFLARE_TABLE_BUILDERS
configurations/platform/supabase/checks/deno/check.ts
    checkDenoCheck(session, planned)
    parseDenoCheckFindings(session, entrypoint, stderr)
    value SUPABASE_DENO_CHECK_CHECKS
configurations/platform/supabase/checks/deno/edge-functions.ts
    addConfiguredFunctions(planned, functions, entrypoints)
    buildDenoJsonArguments(root, folder, importMap)
    listDefaultEntrypoints(planned)
    listFunctionEntrypoints(planned, project)
    normalizeDenoPath(root, locator)
    runDenoFunction(session, planned, run)
configurations/platform/supabase/checks/deno/lint.ts
    checkDenoLint(session, planned)
    parseDenoLintFindings(root, stdout)
    value SUPABASE_DENO_LINT_CHECKS
configurations/platform/supabase/checks/project-file.ts
    readSupabaseProjectFile(session, planned)
configurations/platform/supabase/checks/service-role-key.ts
    checkServiceRoleKey(session, planned)
    value SERVICE_ROLE_KEY_CHECKS
configurations/platform/supabase/checks/stale-types.ts
    checkStaleTypes(session, planned)
    value SUPABASE_STALE_TYPES_CHECKS
configurations/platform/supabase/checks/storage-policies.ts
    checkStoragePolicies(session, planned)
    findComparedBucket(column, value)
    listBucketConditions(node)
    listEqualityBuckets(expression)
    listMemberValues({ kind, rexpr })
    listMembershipBuckets(expression)
    value SUPABASE_STORAGE_POLICIES_CHECKS
configurations/platform/supabase/checks/verify-jwt.ts
    checkVerifyJwt(session, planned)
    value SUPABASE_VERIFY_JWT_CHECKS
configurations/platform/supabase/generate.ts
    buildSupabaseBlocks(scope)
    value SUPABASE_BLOCK_BUILDERS
configurations/rule-options.ts
    assertRunningRuleOptions({ configured, running, allLevelRules, level })
    splitDisabledRules(planned)
configurations/syntax.ts
    parseCheckedFile(path, parse)
    selectGrammar(file, language)
configurations/testing/jest/checks.ts
    checkJest(session, planned, options)
    value JEST_CHECKS
configurations/testing/pytest/checks.ts
    checkPytestTests(session, planned, options)
    findScopeText(session, scopePath, name)
    hasProjectCoverage(session, scopePath)
    hasPyprojectCoverage(session, scopePath)
    value PYTEST_CHECKS
configurations/testing/pytest/generate.ts
    buildCoverageFile(planned)
    expandBraces(pattern)
    value PYTEST_CONFIG_BUILDERS
configurations/testing/vitest/checks.ts
    checkVitest(session, planned, options)
    value VITEST_CHECKS
configurations/tsc/check.ts
    addUnbuiltPackageNote(session, result)
    checkTsc(session, planned)
    removeChildScopeFindings(session, planned, result)
    value TSC_CHECKS
configurations/tsc/compiler.ts
    addTsbuildinfoFlag(command, options, folder, name)
    claimProjectCheck(cache, projectCheck)
    runTsc(session, planned, tsbuildinfoFolder, project)
    value CHECKED_PROJECTS
configurations/tsc/options.ts
    buildEnforcedTsconfigOptions(level, scope)
    buildRequiredTsconfigOptions(level, configurations)
configurations/tsc/references.ts
    buildCopyPaths(options, copy)
    buildReferenceTsconfig(copy)
    convertToCopyPath(value, copy)
    listCompilerFiles(session, projects)
    writeReferenceProjects(copy)
configurations/tsc/scope-tsconfig.ts
    buildStandaloneTsconfig(session, scope, folder, typeRoots)
    buildTsconfig(session, scope, file, authored)
    listTypeRoots(session, folder)
    listTypeRoots.getCurrentDirectory()
    readAuthoredTypes(authored, folder)
    writeScopeTsconfig(session, scope, folder, project)
engine/copies/dependencies.ts
    copyDependencies(plan)
    copyDependencies.filter()
    isLinkedEntry(folder, entry)
    linkEnvironments(root, target, scopes)
    linkInstalledDependency(plan, child)
    linkInstalledPackages(plan, path)
    listCheckedTsconfigs(indexFiles, checkedPaths)
    listDependencyFolders(root, projects)
    listUntrackedDeclarations(root, tracked, paths)
    readDeclarationDependencies(root, { indexFiles, unchangedPaths, paths: checkedPaths }, cancelSignal?)
    readDependencyTarget(plan, installed)
    readMatchingTsconfig(cache, path, unchangedPaths)
engine/copies/files.ts
    createCheckCopy(session, planned, includedPaths?)
    createCopy(session, paths, dependencies?)
    selectCopyPaths(root, paths, scopes)
    writeCopyFile(files, copyRoot, file)
    writeCopyFiles(plan)
engine/copies/folders.ts
    createCopyFolder(root)
    createCopyFolder.[Symbol.dispose]()
    createOwnedCopy(files)
    deleteCopiesFolder(root)
    deleteCopyFolder(path)
    holdCopyFolder(root)
    holdCopyFolder.[Symbol.dispose]()
    value heldRoots
engine/copies/revision.ts
    copyRevision(root, source, cancelSignal?)
    copyValePackages(root, copyRoot)
    listUntrackedInstalls(copyRoot, folders)
    readRevisionDependencies(root, copyRoot, { indexFiles, paths }, cancelSignal?)
engine/outputs/formats.ts
    OUTPUT_FORMATS.canNameFiles()
    OUTPUT_FORMATS.canNameFiles(output)
    OUTPUT_FORMATS.canNameRules()
    OUTPUT_FORMATS.canNameRules(output)
    OUTPUT_FORMATS.parse()
    OUTPUT_FORMATS.parse(output)
    buildToolOutput(check, stdout, stderr, paths)
    formatFindings(check, findings, paths)
    parseGroupedRun(check, result, paths)
    value OUTPUT_FORMATS
engine/outputs/json.ts
    assertReportArray(value, path)
    buildJsonFinding(output, sources)
    buildJsonFinding.getField(name)
    buildJsonFinding.getFieldValues(name)
    buildJsonSyntaxError(stdout, cause?)
    listChains(chain, keys)
    parseJsonFindings(output)
    setPosition(finding, base, line, column)
engine/outputs/knip.ts
    parseKnipFindings(output)
engine/outputs/osv-scanner.ts
    formatVulnerability(reported, [rule, ...aliases])
    listAdvisoryGroups({ groups, vulnerabilities })
    parseOsvScannerFindings(output)
    parseOsvScannerPackages(stdout, source, paths)
engine/outputs/paths.ts
    buildRootRelativePath(path, cwd, posixRoot)
    listRootForms(root)
    listRootPrefixes(root)
    stripRoot(root, file)
    stripRootPrefixes(text, prefixes)
engine/outputs/semgrep.ts
    parseSemgrepFindings(output)
engine/outputs/text.ts
    isLinkInRoot(message, root)
    parseGroupedFindings(output)
    parseRegexFindings(output)
    setMatchedFields(finding, groups)
    splitOutsideLinks(findings, root)
engine/outputs/typos.ts
    buildTypoFinding(output, typo, path, position)
    findTypoPosition(root, path, typo, cache)
    parseTyposFindings(output)
    readSourceLines(root, path, cache)
engine/outputs/vale.ts
    parseValeFindings(output)
engine/plan/checks.ts
    buildCheckState(planned, selection?)
    buildNarrowedPaths(options)
    isActive(planned, selection?)
    isWanted(check, options)
    listEnabledChecks(scopes, settings)
    listKeptScopeChecks(settings, scopes, isKept)
    listScopeChecks(settings, scope, root)
    planCheck(context, scopeCheck)
    planChecks(session, options)
    planScopes(session, options)
    skipReplacedChecks(plannedChecks, selection)
engine/plan/coverage.ts
    hasCoverageArguments(command, coverageArguments)
    selectCheckCommand(scopeCheck)
engine/plan/files.ts
    addNarrowedLinks({ narrowedPaths, session }, check, selection)
    buildCheckedFileMatcher(planned)
    buildPlanInventory(files, narrowedPaths, selection)
    hasFilesToCheck(files, { scope, check, configuration })
    isReadableFile(session, check, file)
    listCheckFiles(planned, checkId)
    listCheckedFiles(planned)
    listDeletedTriggers(context, scopeCheck, scopePath)
    listNarrowedFiles(context, scopeCheck, files)
    listProjectCheckFiles(context, scopeCheck, scopePath)
    listProjectMatches(scope, { check, configuration }, { scopeFiles, scopePath })
    listRunFiles(context, scopeCheck, scopePath)
    listScopeFiles(context, scopePath, runs)
    listTestedFiles(context, scopePath, runs)
    listToolFiles(context, scopeCheck, { files, scopePath })
    listUnreadFiles(session, planned)
    selectCheckFiles(context, scopeCheck)
    stripIgnoredFiles(files, check, scope)
engine/plan/skips.ts
    findConditionSkip(planned, repository)
    findConfigurationSkip(scope, check)
    findDependencySkip(dependencies, scopePath, dependencyFiles)
    findEmptySetting(settings, scope, check)
    findFirstSkip(check, context)
    findIgnoreSkip(scope, check)
    findLocalRulesSkip(settings, scope, check)
    findSettingsSkip(settings, scope, check)
    findSourceFileSkip({ scopePath, files }, isAccepted, note)
    findSystemSkip(check, tool)
    formatUnreadNote(settings, scope, key)
    listLimitReaders(scope, key)
    listLocalRuleConfigs(scope, level, tool)
    listReaderSkips(settings, scope, key)
    listSettingReaders(settings, scope, key)
engine/plan/test-scopes.ts
    isChildLeftOut(session, scopePath, configuration)
    isRunElsewhere(session, scopePath, configuration)
    listTestConfigFolders(session, configuration)
    value TEST_CONFIG_FOLDERS
engine/plan/tools.ts
    addPeerPackages(names, configurations)
    isToolUsed(scopes, conditions)
    listCheckTools(planned)
    listHostCheckTools({ configuredChecks, repository })
    listPrettierPlugins(configurations)
    listSecondaryTools(scope, check, command)
    selectToolConfigurations(session, checks)
engine/reference.ts
    buildCheckDescription(check, configurations, explanations)
    findCheckSuppression(check, tool)
    formatRuleIgnore(check, explanations)
    listCheckSystems(check, tool)
engine/results.ts
    addStaleIgnoreFindings(run, active, results)
    buildRerunCommands(run, result)
    buildWrittenPathMatcher(run, planned, result)
    findFixCommand(run, result)
    finishResult(run, planned, ran)
    formatRerunCommand(checkId, scopeArgument, options)
    keepListedFindings(session, result)
    listSelectionArguments(selection)
    listStaleIgnoreFindings(run, planned, results)
    measureSpan(start)
    mergeCheckResults(merged, next)
    normalizeResultPaths(session, result)
    removeIgnoredFindings(run, planned, result)
    removeOutsideFindings(result, run)
    restoreCommandPaths(result, copyRoot, sourceRoot)
    value WRITTEN_FILES
engine/rules.ts
    buildRuleExplanationOptions(check, session)
    findRuleNaming(check, code)
    findUnselectedOwner(check, session)
    formatExplainCommand(finding, check, code)
    hasRuleExplanations(check, code, rule)
    readCheckRuleExplanation(root, { check, code }, identifier, session?)
    readListedRuleExplanation(root, { check, code }, rule, session?)
    rethrowForUnselectedCheck(error, check, session)
engine/run/checks.ts
    buildErrorResult(name, error, { isVerbose })
    findPrerequisiteFailure(session, planned)
    planAfterFixes(session, options)
    runActiveChecks(run, checks)
    runBuiltInCheck(builtInCheck, session, planned, options)
    runCheckCode(session, planned, code, options)
    runCheckPlan(session, options)
    runEveryActiveCheck(run, checks)
    runPlannedCheck(run, planned, active)
    runPlannedChecks(plan, options, started)
engine/run/fixes.ts
    buildFixResult(session, planned, changed, note?)
    findFixFailure(planned, result)
    findIdleFix(session, planned)
    isBrokenByFix(file, before, after)
    listBrokenFiles(changed, before, after)
    listChangedPaths(before, after)
    listPendingFixes({ checks, results, fixedContents, after })
    mergeFixResults(first, next)
    restoreBrokenFiles(root, broken, rounds)
    runBuiltInFix(session, planned, fix)
    runBuiltInFixes(session, plannedChecks, codes)
    runFixCommands(session, planned, setup)
    runFixTool(session, planned, { command, tool, root })
    runFixer(session, planned)
    runFixerRounds(session, checks, paths)
    runFixers(session, plannedChecks, codes)
engine/run/prerequisites.ts
    findMissingDependencies(session, planned)
    findMissingDocker(session, planned)
    findMissingEnvironment(session, planned)
    value DOCKER_AVAILABILITY
engine/run/progress.ts
    formatCheckedContent(comparison)
    formatRunningChecks(running)
    printProgress(progress)
engine/run/report.ts
    addFindingExplanations(result, { check, code })
    buildEmptyRunReport(stage, started, notes)
    buildRunReport(run)
    isIncomplete(session, results, fixes)
    listFailedChecks(results, fixes)
engine/run/tool-runs/batches.ts
    buildCommandLines(planned, expansion)
    selectCommandLimit(platform, { isBatchFile })
    splitFileArguments(files, fixed, platform)
    splitFileArguments.measure(argument)
engine/run/tool-runs/check.ts
    prepareToolInspections(session, checks, codes)
    runCommandBatches(session, planned, batches)
    runCommandCheck(session, planned, options?)
    runCommands(planned, { session, verbose, tool, launch, base })
engine/run/tool-runs/configs.ts
    getConfigPath(session, planned, name)
    listCommandConfigs(session, planned, command)
    listCopyFiles(session, planned, command)
    selectPointerPath(session, scopePath, name)
engine/run/tool-runs/failures.ts
    addInstallAdvice(text, result)
    assertToolFindings(result, findings, toolName)
    buildUnexplainedFailure(check, tool, result, file)
    formatCrash(planned, result, options)
    formatToolOutput(result, emptyOutputText?, options?)
    isReportedCrash(check, tool, result)
engine/run/tool-runs/launch.ts
    addToolFolders(variables, folders)
    buildCommandLaunch(planned, expansion)
    buildCommandSetup(session, planned, { root, cwd })
    buildCommandSubstitutions(session, root, planned, cwd)
    createCommandLaunch(session, planned, request)
    createCommandLaunch.[Symbol.dispose]()
    findExitFailure(result, { name, exitCodes })
    findLaunchTools(session, { tool, secondaryTools, cwd })
    findMissingConfig(session, planned, { command, root })
    findProcessFailure(result, { name, timeoutSeconds, exitCodes })
    prepareCommandLaunch(session, planned, request)
    runPooledToolProcess(session, commandArguments, options)
    selectCommandFolder(cache, root, planned)
engine/run/tool-runs/output.ts
    addCommandLine(planned, tool, output, commandRun)
    buildCheckResult({ check, configuration }, completion)
    formatReportRefusal(planned, result, refusal, options)
    isOnDisk(file, roots)
    isSilentCrash(check, result, parsed, paths)
    parseCommandFindings(planned, result, paths, options)
    setFindingFiles(parsed, file)
engine/run/tool-runs/placeholders.ts
    assertArgumentList(value, name)
    buildFileCommandLines(command, files)
    buildFormattedExtensions({ scope: { configurations } })
    buildPlaceholderValues(session, planned, substitutions)
    buildPlaceholderValues.config_file(name)
    buildPlaceholderValues.formatted_extensions()
    buildPlaceholderValues.message_file()
    buildPlaceholderValues.pointer(name)
    buildPlaceholderValues.processes()
    buildPlaceholderValues.root()
    buildPlaceholderValues.scope()
    buildPlaceholderValues.setting(name)
    expandArgument(session, planned, argument, substitutions)
    expandCommand(session, planned, command, substitutions)
    expandEachPlaceholder(session, planned, argument)
    getScalarSetting(session, scope, name)
    getScopeSetting(session, scope, name)
    isPackageFolderRun(cache, planned)
    replacePlaceholders(session, planned, argument, substitutions)
engine/run/tool-runs/pool.ts
    value limitProcess
engine/run/tool-runs/tool.ts
    runCheckTool(session, planned, command, options)
engine/session.ts
    addRootOnlySettings(available, everySelected, level)
    buildScopes(settings, repository)
    listVerifiedFiles(cache, session, rerun)
    openSession(root, { workTree, cache, toolCache, listing, untracked, settings, unreadablePaths, resources, cancelSignal, startRunner }?)
    openSession.[Symbol.dispose]()
    readSessionBase(root, { workTree, toolCache, resources, startRunner, ...read })
    readSessionRepository({ settings, cache, listing, untracked, unreadablePaths, cancelSignal })
    selectPackageManagers(base, toolConfigurations)
generation/builders/agents.ts
    buildAgentsBlock({ files, startCommand, hasOwnTitle, hooksEnabled })
    formatRulesIndex(files)
    hasTopHeading(text)
    listIndexLines(files)
generation/builders/ci/github.ts
    buildActionPin({ name, sha, version })
    buildGithubWorkflow(pipeline)
    buildGithubWorkflowExample(setup, commands)
    formatGithubWorkflow(jobs)
    listSetupSteps(pipeline, tools)
    spaceWorkflowGroups(workflow)
generation/builders/ci/gitlab.ts
    buildGitlabWorkflow(pipeline)
    formatGitlabJob({ tools, install, checks, stage, cache })
generation/builders/ci/installs.ts
    formatPackageManagerLine(packageManager, commandArguments, { scopePath, node })
    listProjectInstallLines(session, node)
    listScopeInstalls(session)
    readProjectPackageManager(session, scopePath, name)
generation/builders/ci/jobs.ts
    buildGspotTools(pipeline)
    buildJobCommands(testChecks, gspotCheck)
    listCheckLines(pipeline, tools)
    listTestChecks(session)
generation/builders/ci/reference.ts
    buildCiReference(setups)
generation/builders/header.ts
    formatHeader(path, notes?)
generation/builders/hooks.ts
    buildHookFiles(runner, names, options)
    buildHookScript(name, runner, lfsHooks)
    buildInstallGuard(name)
generation/builders/rule-files.ts
    buildLevelCut(text, section, marker, level)
    buildLevelRuleText(text, level)
    fillRuleSettings(text, path, scope)
    listScopeRuleFiles(scope, session)
    parseHeadingSections(text)
    readRuleFiles(session)
generation/builders/shell.ts
    quoteShellArgument(argument)
generation/configs/build.ts
    addConfigFailures(generated, owners, error)
    addPointerFiles(selected, configs, generated)
    addSourceFiles(configs, generated)
    addToolConfig(target, group, index, generated)
    buildConfigFile(owned, targetPath, generated)
    buildConfigs(session)
    buildOwnedConfigs(owned, ownedFiles, generated)
    buildScopeConfigs(session)
    listPointerTargets(selected, configs, generated)
    listTargetPointers(configs, selected)
    listToolConfigs(ownedFiles, generated)
    replaceReferences(content, config, targetPath, targets)
    value CONFIGS
    value CONFIG_BUILDERS
generation/configs/ignores.ts
    buildGspotSection(session, generated)
    buildIgnoreSections(session, generated)
    buildOutputSection(files, folders)
generation/configs/owned.ts
    hasCheckedFiles(file, configuration, { scope, checks, ownFiles })
    isConfigWritten(session, file, usedNames)
    listOwnedConfigs(session)
    listScopeConfigs(session, scope, { usedNames, ownFiles })
    value OWNED_CONFIGS
generation/configs/paths.ts
    listOutsideTargets(config)
    listOwnablePaths(session)
    listWrittenPaths(session, generated)
generation/configs/pointers.ts
    buildPointerFieldEdits(session, generated, configs)
    buildPointerFiles(owner, config, targets)
    buildPointerLocation(file, target, scopePath, scopes)
    fillTarget(body, pointerPath, targetPath)
    isPointerInherited(owned, generated)
    listPointerFieldTargets({ scope, configuration, tool, consumed, paths, configs, scopes })
    listPointerFieldTools(session)
    listPointerPaths(owner, config)
generation/generate.ts
    addManagedBlocks(session, rules, generated, configs)
    addWorkflow(session, generated)
    buildGeneratedFiles(session)
    formatAttributePath(path)
generation/report.ts
    formatApplyReport(report)
    listGeneratedChangeLines(report)
    listInstallNotes(session, generated, report)
generation/setup/carryover/ignore-files.ts
    convertIgnoreFile(path, text, tracked)
    convertIgnorePattern(pattern, folder, tracked)
    readIgnoreFiles({ repository, tools, conflictingConfigs })
generation/setup/carryover/installed-rules.ts
    compareInstalledRules(root, reads)
    compareInstalledRules.lookup(rule)
    readUserRules(planned)
generation/setup/carryover/pyright.ts
    listExcludedPaths(exclude, tracked)
    readProjectPyrightOptions(root)
    readPyrightCarryover({ repository, tools, repositoryPaths })
    readPyrightOptions(root)
generation/setup/carryover/read.ts
    listPrettierRows(input)
    listUncomparedRows({ conflictingConfigs, tools })
    listUnreadRows(input, rows)
    readCarryover(input)
    renameEditorconfigKeys(row)
generation/setup/carryover/ruff.ts
    buildRuffCarryover(input)
    compareRuffRules(input)
generation/setup/carryover/rules.ts
    buildToolCarryover(input)
    compareRules(input)
    convertRule(value, { hasSeverity })
    detectRuleGroup(rule, state, shipped)
    findConfigTarget(session, scopePath, name)
    isWeakerRule(rule, user, shipped)
    parseGeneratedConfig(session, name)
    readCommitlintCarryover(input)
    readCommitlintCarryover.lookup(rule)
    readMarkdownlintCarryover(input)
    readMarkdownlintCarryover.lookup(rule)
    readMarkdownlintFile(root, path)
    readPrintedRules(input)
    splitMarkdownlintTable(path, table)
generation/setup/carryover/sections.ts
    nameSharedSections(rows, configs)
generation/setup/conflicts.ts
    addConflictingConfig(file, conflicts, formatSources)
    assertFilesCommitted(root, paths)
    deleteConflictingConfigs(writer, deleted, reviewed)
    isEditedInPlace(config, fileEdits)
    readConflictingConfigs(root, repositorySetup, { tools, managedKeys, formatSources })
generation/setup/defaults.ts
    isInheritedValueChanged({ name, key, segments }, { writtenTable, tables, settings })
    stripDefaults(settings)
    stripFieldValue(name, value, written, segments)
    stripTableDefaults(table, written, path?)
generation/setup/file-plan.ts
    buildAttributesRow(crlfPaths)
    buildConfigurationRows({ everySelected, configurations, scopes }, { level })
    buildGeneratedRow(path, conflicts)
    buildGeneratedRows(generated, conflicts, tracked)
    buildToolProjectRows(configurations)
    listOutermostScopes(name, scopes)
    planInitFiles(scan, { settings, requirements, generated })
generation/setup/format/editorconfig.ts
    listLineSettings(files, fields)
    parseEditorSection(files, fields)
    parseEditorWidths(fields)
    readEditorconfig(folder)
generation/setup/format/overrides.ts
    buildFormatterOverrides(fields, repository, { repositoryPaths, formatSources, template })
    convertRuffFormat(options)
    detectScriptIndent(repository)
    listDifferingOverrides(paths, format, { fields, repositoryPaths })
    listIndentSteps(text)
    readRuffFile(root, path)
    readRuffSource(root, conflictingConfigs)
generation/setup/format/prettier.ts
    buildPrettierOverrides(options, scopePath, repositoryPaths)
    convertPrettierFormat(options)
    convertQuotes({ singleQuote })
    getFormatOptions(scopePath, draft, repository)
    hasNonProseSource(repository)
    isUnreadablePrettierConfig(path, text, formatSources)
    parsePrettierFile(path, text, scripts)
    readFormatSources(root, scopes, scripts, conflictingConfigs)
    readPrettierFile({ root, scopePath, scripts }, name)
    readPrettierOptions(search, replaced)
    readPrettierScripts(root, files, scopes)
    readScopeFormat({ scopePath, configurations }, draft, repository)
generation/setup/planner.ts
    planInit(root, options, rerun)
    planSettings(input)
    selectPin(root, repository)
    writeInitFiles(root, planned)
generation/setup/report.ts
    formatCheckCounts(rows, level)
    formatConfigurationSection(rows, level)
    formatFileSection(title, rows)
    formatInitPlan(plan, settingsText)
    listCarryoverRows(rows)
generation/setup/settings.ts
    buildDetectedTables(selections, detected)
    buildInitSettings(draft, repository)
    buildSettingsDraft(configurations, options, { prettierScripts, formatSources, repositoryPaths })
    buildSettingsTable(draft, repository)
    value DETECTED_TABLE_BUILDERS
generation/setup/template.ts
    findIgnoreNote(ignore, commandChecks)
    findSettingNote(key)
    hasPathRole(node)
    leaveOutUnreadSettings(template, configurations)
    listLocalRecords(written)
    listSettingValues(value, prefix)
    readTemplate(file, cwd)
    readTemplateBytes(file, cwd)
    splitIgnores(records, commandChecks)
    splitSettings(settings)
    splitTemplate(written)
generation/stale.ts
    CHECK_GENERATION.listStaleFiles(session, flags)
    CHECK_GENERATION.listWrittenGlobs(session)
    CHECK_GENERATION.writeStaleFiles(session)
    buildPlanDiff({ path, after }, onDisk)
    buildStaleWrite(files, plan, options)
    listStaleFiles(session, generated, options?)
    value CHECK_GENERATION
generation/write.ts
    deleteUnusedInstallations(session, writer, plans)
    deleteUnusedToolFolders(writer, paths)
    isTemporaryPath(path)
    listExpectedPaths(session, generated)
    listStrayPaths(session, expected, ownablePaths)
    planGeneratedWrites(session, generated, writer, reviewed?)
    writeEveryGeneratedFile(session, writer)
    writeGeneratedFiles(session, generated, writer)
main.ts
    addCommandDefinition(program, definition, helpWidth)
    addCommandDefinition.styleDescriptionText(text)
    buildArgument({ term, choices, defaultValue }, description)
    buildOption({ flags, choices, required, list, repeats }, description)
    buildProgram(onAction)
    buildProgram.formatHelp()
    buildProgram.writeErr()
    formatArgumentError(error, program, command)
    formatArgumentTerm(argument)
    formatCommanderSentence(error, command)
    formatExitCodes(rows, layout)
    formatInvalidValue(message, command)
    formatProgramHelp(program)
    isVersionRun(program, name)
    printFailure(error, program, options)
    runProgram(commandArguments, cwd)
    value COMMAND_DEFINITIONS
manifests/checks.ts
    assertCheckExists(checkId, commandChecks)
    findCheck(checkId, commandChecks)
    isRootOnlyCheck(configuration, check)
    listChecksById(configurations)
    value shipped
manifests/configs.ts
    getConfigName(file)
    getConfigTarget(scopePath, config, configs)
    getPointerPath(config, scopePath, folder)
    listNamedConfigs(configurations, name)
manifests/limits.ts
    value LIMIT_CHECKS
    value LIMIT_RULES_BY_CHECK
    value LIMIT_SETTING_RULES
    value checks
manifests/read.ts
    buildConfigurations(manifests)
    listRuleFiles(configuration)
    parseConfigurations(manifests)
    parseManifest(text, folder)
    readConfigurations()
    readNamingDefaults()
    value shipped
manifests/reference.ts
    formatDetectionConditions(detect)
    formatListCondition(kind, patterns)
    formatTag(tag)
    formatTagConditions(tags)
    listRuleReferences(configuration)
manifests/select.ts
    addRequiredConfigurations(walk, name)
    assertConfigurationsEditable(names)
    assertConfigurationsExist(names)
    expandSuggestions(names, detected)
    findRequirementChain(required, from, seen)
    listAlwaysSelected()
    listSourceConfigurations(configurations)
    listUnknownConfigurations(written)
    selectConfigurations(names)
manifests/tools.ts
    findCheckTool(configurations, check)
    findTool(configurations, name)
    getTool(configurations, name)
    listDistinctTools(configurations)
    listToolNames(configurations)
parsers/code/bash/commands.ts
    buildCommandCalls(commands, sourceRows?)
    decodeTrapBody(body)
    findSourceLine(node, sourceRows?)
    findSwallowingCommand(list)
    getLiteralArgument(argument)
    getLiteralPiece(piece)
    listScriptCommands(commands, traps)
    listSwallowedLines(syntaxRoot, traps)
    parseTrapScripts(commands, cache, resources)
parsers/code/bash/forms.ts
    isInterpreterRun(command)
    isScriptLevel(node)
    listDownloadRuns(syntaxRoot)
    listIfsWrites(syntaxRoot)
    listScriptForms(syntaxRoot)
    listSequenceLoops(syntaxRoot)
parsers/code/bash/functions.ts
    findFunctionNode(node)
    findHighestParameter(node)
    parseBashFunctions(syntaxRoot)
parsers/code/bash/script.ts
    listCodeLines(lines)
    parseBashScript(text, cache?)
parsers/code/bash/temporary-paths.ts
    addDirectRemovals(commands, temporaryPaths)
    addRemovals(removals, cleanup)
    buildScriptTemporaryPaths(syntaxRoot)
    findTemporaryPath(argument, owner, temporaryPaths)
    findVariableName(child)
    hasOneAllocation(writes, assignment)
    isTemporaryValue(assignment)
    listLocalNames(syntaxRoot)
    listRemovedPaths(command)
    listTemporaryPaths(syntaxRoot, commands, traps)
parsers/code/comments.ts
    buildComment(text, start, end, line)
    buildMarkdownHtmlSource(text)
    countCodeLines(piece, grammar, cache)
    countFileCodeLines(file, text, language, cache)
    countLinesOutside(text, ranges)
    countNodeCodeLines(node, grammar)
    dropOverlappingComments(comments)
    listDocstrings(owner)
    parseComments(path, text, tags, cache)
    parseComponentComments(text, path, cache?)
    parseGrammarComments(grammar, text, { source, cache })
    parseMdxComments(text, cache?)
    parseSqlComments(text)
    parseSqlFileComments(text, _path, cache)
    parseStyleComments({ grammar, source }, cache?)
    parseTomlComments(text, path)
    parseYamlComments(text)
    stripCommentEnd(text)
    value COMMENT_PARSERS
parsers/code/components.ts
    parseComponentSources(path, text, cache?)
    selectScriptGrammar(element)
parsers/code/composite-arrays.ts
    buildArraySource(text)
    replaceArrayTypes(text, pattern)
parsers/code/environment.ts
    ENVIRONMENT_REFERENCE_LISTERS.bash(syntaxRoot, { readerVariables })
    ENVIRONMENT_REFERENCE_LISTERS.python(syntaxRoot, { environmentFunctions })
    decodePythonKey(literal)
    expandEnvironmentExpression(node)
    findBoundProperty(element)
    findDeclarationBlock(node)
    findEnvironmentKeyNode(node)
    findEnvironmentKind(node, name, scopeNames)
    findReceiver(node)
    getCallKey(node, getters)
    getMemberKey(node)
    getPropertyKey(property)
    hasLiteralDefault(node)
    hasPythonDefault(keyNode)
    isPythonEnvironmentReference(node, names, accessIds)
    listBashEnvironmentReferences(syntaxRoot, readerVariables)
    listBoundNames(node)
    listDeclarationReferences(node)
    listEnvironmentImports(node)
    listJavascriptEnvironmentReferences(path, text, environmentFunctions, cache?)
    listPythonEnvironmentReferences(syntaxRoot, environmentFunctions)
    listPythonNames(syntaxRoot)
    listSwiftEnvironmentReferences(syntaxRoot)
    listTreeReferences(syntaxRoot, getters)
    value ENVIRONMENT_REFERENCE_LISTERS
parsers/code/grammars.ts
    buildParser(grammar)
    detectGrammar(file)
    getParser(grammar)
    parseSource(grammar, text, cache?)
    parseSource.[Symbol.dispose]()
    readGrammar(grammar)
    readLanguage(grammar)
    value PARSED_TREES
    value grammars
    visitParsedSources(sources, visit)
parsers/code/javascript.ts
    getStringLiteral(node)
    listJavascriptSources(path, text)
parsers/code/placed-queries.ts
    findExpressionStart({ text, body, masked }, from, expression)
    findQueryStart({ text, body, masked }, from, search)
    isQueryAt(text, start, query)
    keepPlaced(text, placed, previous, query)
    listBlankedRanges(text, start, query)
    listBodyStatements(text, statement, body, cache)
    listInputNames(statement)
    listLineStarts(text, body)
    listPlacedQueries(text, statement, body, cache)
    listSourceGroups({ variables, body, records, names })
    listSourceGroups.visit(statements, scope)
    placeNext(bodyText, from, source)
    placeSource(text, found, source)
    placeSources(bodyText, parsed)
parsers/code/plpgsql.ts
    buildStatement({ kind, fields }, names)
    createStatement(kind, fields, names)
    findFunctionBody(text, statement)
    getBodySource(statement)
    getExpression(value)
    getFunctionLanguage(statement)
    getNodeEntry(value)
    getStatementNode(value)
    listCatches(value, names)
    listChildNodes(value)
    listDatumNames(value)
    listNumberedReads(fields, names)
    listStatements(value, names)
    listStatusTargets(fields, names)
    listTargets(kind, fields, names)
    listVariables(datums, body)
    parseBlock(text)
    parsePlpgsql(text, cache)
    readVariable(datum)
    value PARSED_PLPGSQL
    visitFields(value, statement, names, line)
    walkStatements(statements)
parsers/code/python.ts
    findAbsoluteModule(dotted, search)
    findDocstring(owner)
    findModuleFile(folder, dotted, files)
    isDocstring(node, siblings)
    listAbsoluteImports(node, module, search)
    listFromImports(node, file, search)
    listFunctions(module)
    listImportedNames(node)
    listModuleImports(node, search)
    listPythonImports(syntaxRoot, file, search)
    listRelativeImports(node, prefix, file, search)
    parsePythonModule(path, text, cache)
    readPythonFiles(sources)
    value PARSED_PYTHON_FILES
parsers/code/sql-references.ts
    addRelations(names, value)
    listRelations(node, outer)
    listSqlReferences(body, inputs)
    listSqlReferences.visit(kind, value, outer)
parsers/code/sql.ts
    TOKEN_MATCHERS."'"(text, at)
    TOKEN_MATCHERS.'"'(text, at)
    TOKEN_MATCHERS.'-'(text, at)
    TOKEN_MATCHERS.'/'(text, at)
    TOKEN_MATCHERS.'\\'(text, at)
    TOKEN_MATCHERS.E(text, offset)
    buildReplacement(kind, text)
    findBlockCommentEnd(text, offset)
    findClosingBracket(masked, open)
    findDoubledQuoteEnd(text, offset, quote)
    findEscapedStringEnd(text, offset)
    findIdentifierEnd(text, offset)
    findLineEnd(text, offset, stops)
    findTokenEnd(text, offset, token)
    findVariableEnd(text, offset)
    listNodeFields(nodes, kind)
    listPostgresTokens(text)
    listPostgresTokens.append(start, end)
    listSqlStatements(source, statements)
    listSqlTokens(text)
    listTextOffsets(text, locations)
    matchColonToken(text, offset)
    matchDollarTag(text, offset)
    parsePostgres(text)
    parseSqlFile(text, cache)
    replacePsqlSyntax(text)
    value PARSED_SQL_FILES
    value TOKEN_MATCHERS
    walkSqlFields(table)
    walkSqlNodes(value)
parsers/code/standard-bodies.ts
    findStandardBody(file, statement)
parsers/code/swift.ts
    detectSwiftTags(path, text)
    getSwiftStringLiteral(node)
    isPrivateSwiftDeclaration(declaration)
    listSwiftCallArguments(call)
    listSwiftMemberCalls(cache, text)
    value SWIFT_MEMBER_CALLS
parsers/formats/cloudflare.ts
    addHeader(block, line)
    parseHeadersFile(text)
    splitContentLines(text)
parsers/formats/compose.ts
    parseComposeFile(path, text)
parsers/formats/dockerfile.ts
    readDockerInstructions(cache, path)
parsers/formats/dockerignore.ts
    listDockerignorePatterns(text)
parsers/formats/ini.ts
    parseEditorconfigSections(text)
parsers/formats/json.ts
    findInsertionIndex(properties, name)
    openJsonFile(path, text)
    openJsonFile.getText()
    openJsonFile.getValue(keys)
    openJsonFile.set(keys, value)
    openJsonFile.set.getInsertionIndex(properties)
    parseJsonFile(path, text)
    parseJsonFile(path, text, schema)
    parseJsonFile(path, text, schema?)
    parseJsonPositions(text)
parsers/formats/managed-blocks.ts
    addBlock(text, body, placement)
    findBlockBody(path, text)
    findBlockSpan(path, text)
    replaceBlock(path, text, block)
parsers/formats/markdown.ts
    getMarkdownRange(node)
    listCodeFences(text)
    listMarkdownTexts(text)
    listProseLines(text, isCommandFence)
    listProseLines.addLines(value, position, { isFenced })
parsers/formats/nginx.ts
    findProtectedUnitEnd(text, offset)
    findQuotedEnd(text, start)
    findUnitEnd(text, offset, stops)
    findWordEnd(text, offset)
    parseNginxDirectives(text)
    scanComment(text, offset)
    scanToken(text, offset)
    splitTokens(text)
parsers/formats/shared-files.ts
    parseSharedFile(path, text, extension)
parsers/formats/sitemap.ts
    listSitemapLocations(text)
    parseSitemapUrl(value)
parsers/formats/toml/edit.ts
    buildPatchedToml(previous, values, format)
    findCommentAnchor(syntax, comment)
    findTomlTable(document, options)
    insertTomlComments(comments, kind, keys)
    listAnchoredComments(syntax)
    openTomlFile(path, text)
    openTomlFile.getText()
    openTomlFile.getValue(keys)
    openTomlFile.set(keys, value)
    pairChangedComments(previous, reparsed)
    setTomlValue({ document, path, keys, value })
parsers/formats/toml/parse.ts
    parseTomlFile(path, text)
    parseTomlFile(path, text, schema)
    parseTomlFile(path, text, schema?)
parsers/formats/toml/syntax.ts
    addTomlRanges(node, lineStarts)
    buildTablePath(node, positions)
    getTomlRange(node)
    listNestedNodes(node, keys)
    parseTomlDocument(source)
    parseTomlSyntax(source, parsed)
parsers/formats/tool-output.ts
    parseToolOutput(tool, text)
    parseToolOutput(tool, text, schema)
    parseToolOutput(tool, text, schema?)
parsers/formats/translations.ts
    flattenMessages(value, prefix?)
    parseTranslationFile(path, text)
parsers/formats/yaml.ts
    parseYamlDocuments(path, text)
    parseYamlFile(path, text)
    parseYamlFile(path, text, schema)
    parseYamlFile(path, text, schema?)
    parseYamlPositions(text)
    parseYamlPositions.findPosition(offset?)
parsers/projects/dependencies.ts
    convertPythonDependencies(maps)
    detectPackageRuntimes(path, packageJson)
    listInstalledDependencies(manifest)
    listPythonDependencies(path, parsed)
    listPythonRequirements(path, parsed)
    parsePipfile(path, text)
    parsePyproject(path, text)
    parseRequirementName(requirement)
    parseRequirements(path, text)
    parseSwiftPackage(path, text, cache)
    readPackageJson(source, path, label?)
    value DEPENDENCY_FILE_PARSERS
parsers/projects/lockfiles.ts
    SPECIFIER_PARSERS.'bun.lock'(path, text)
    SPECIFIER_PARSERS.'package-lock.json'(path, text)
    SPECIFIER_PARSERS.'pnpm-lock.yaml'(path, text)
    findLockedPackageLine(text, name, version)
    findNearestLockfile(cache, folder, lockfiles)
    listBunUrls(document)
    listDownloadFields(value)
    listLockfileUrls(path, text)
    listUrlChildren(value)
    parseBunVersions(path, text, folder)
    parseLockfileDocument(path, text)
    parseNpmVersions(path, text, folder)
    parsePnpmProjectLock(path, text)
    parsePnpmVersions(path, text, folder)
    parseSpecifier([name, value])
    parseYarnLockfile(path, text)
    parseYarnVersions(path, text, specifiers)
    readBunIdentity(record)
    readLockedVersions(cache, folder, found)
    readLockedVersions.'yarn.lock'(path, text)
    value SPECIFIER_PARSERS
parsers/projects/pyproject.ts
    readPyproject(source, path)
    readPyproject(source, path, schema)
    readPyproject(source, path, schema?)
parsers/projects/swift-package.ts
    listPackageModules(cache, path, swiftFiles)
    selectDefaultFolder(folders, packageFolder, swiftFiles)
parsers/projects/tool-lockfiles.ts
    isPinLocked(packageManager, document, [name, version])
    listBunTarballs(packages)
    listLockedTarballs(packageManager, document)
    listNpmTarballs(packages)
    listPnpmTarballs(packages)
    listPythonPackageAddresses(lockfile)
    parseBunPackage(value)
    parseBunPackageName(key)
    parseDevelopmentDependencies(packageManager, workspace)
    parseRootDependencies(packageManager, document)
    parseToolLockfile(path, text, packageManager)
    parseUvLockfile(path, text)
    readSpecifiers(packageManager, dependencies)
parsers/projects/tsconfig.ts
    buildCompilerHost(root, scopePath, cache, options)
    buildTsconfigError(path, error)
    getPathsBase(options)
    listSourceFiles(root, scopePath, cache, config)
    parseTsconfig(path, text, host)
    parseTsconfig.readFile(file)
    readCompilerFile(root, path, cache)
    readLoadableTsconfig(root, path, cache)
    readReferencedProjects(root, path, cache)
    readTsconfig(root, path, cache)
    readTsconfig.readFile(file)
    readTsconfigProject(root, scopePath, files, cache)
    value PARSED_TSCONFIGS
parsers/projects/xcode/document.ts
    assertProjectToken(tokens, expected)
    buildProjectParseError(path, error)
    getElement(project, id)
    matchProjectToken(text, offset)
    parsePbxproj(path, text, cache)
    parseProjectArray(tokens)
    parseProjectDictionary(tokens)
    parseProjectDocument(text)
    parseProjectString(token)
    parseProjectValue(tokens)
    value PARSED_PBXPROJ_FILES
parsers/projects/xcode/sources.ts
    buildElementPath(project, id)
    buildGroupFolder(project, id)
    buildParentGroups(elements)
    buildTreeFolder(project, id, tree)
    listTargetFolders(project, id, target)
    listTargetSources(project, target)
    parseProjectSources(path, text, cache)
parsers/projects/xcode/targets.ts
    isStrictConfiguration(project, list)
    listConfigurations(project, list)
    parseBuildSettings(path, text, cache)
    parseBuildTargets(path, text, cache)
parsers/validation.ts
    formatZodIssue(issue)
    parseFileFields(path, value, schema)
    tryParseFile(parse)
reference.ts
    buildCommandReference(command)
    buildConfigurationsReference(shipped)
    listCloneInstalls()
    listJsonFields(schema)
    listToolSuppressions(configurations)
    readCliReference()
    value CLI_REFERENCE
repository/detection/configurations.ts
    buildScopeContents(files, dependencyFiles, scopePath)
    detectConditions(conditions, files, dependencyFiles)
    detectConfigurations(repository, scopePath?)
    findConfigurationEvidence(root, configuration, contents)
    findContentEvidence(root, detect, contents)
    findDependencyEvidence(detect, contents)
    findExtensionEvidence(detect, contents)
    findFilenameEvidence(detect, contents)
    findPathEvidence(detect, contents)
    findProjectEvidence(detect, contents)
    findRuntimeEvidence(detect, contents)
    findTagEvidence(detect, contents)
    value EVIDENCE_FINDERS
repository/detection/proposals.ts
    getConfigurationOrigin(name, sources)
    hasSourceOutsideScopes(request, configuration, scopeFolders)
    listDetectedAdditions(session)
    selectProposedConfigurations(request)
    selectRootConfigurations(request, detected, rootDetected)
    selectScopeConfigurations(request, evidence, rootNames)
repository/detection/scopes.ts
    detectScopeFolders(files, dependencyFiles)
    findProjectFolder(path, pattern)
    listProjectFolders(paths, configurations)
repository/files/classify.ts
    buildGeneratedPathRule(scopePath, configuration)
    buildTrackedFile(root, file, rules)
    detectFileKind(file, rules)
    detectManagedDocument(root, file)
    findAttributeKind(attributes)
    findConfiguredKind(path, rules)
    findGeneratedKind(path, prefix)
    holdsOnlyManagedBlock(path, text)
    isLicenseFile(path)
    listConfigurationGeneratedPaths(selected)
    listGeneratedPaths(files)
repository/files/conflicts.ts
    listConflictMarkerLines(text)
    listConflictedPaths(root, paths)
repository/files/gitignore.ts
    anchorPattern(pattern, folder)
    buildGitignoreMatcher(cache, trackedPaths)
    convertToGlob(pattern, folder)
    convertToIgnorePattern(glob)
    isIgnored(path, ignores)
    listGitignorePatterns(cache, trackedPaths)
    listIgnoreLines(text)
    readIgnoredPaths(root, paths, cancelSignal?)
repository/files/ownership.ts
    hasGeneratedFileHeader(files, path)
    hasGeneratedHeader(text)
    isGspotOwned(path, files, generatedPatterns)
repository/files/selection.ts
    addPluginExtensions(table, configurations)
    buildFileMatcher(table)
    buildSelectedFileMatcher(table, scope)
    buildSelectionMatcher(table, { configurations, path: scopePath, settings })
    fillSettingGlobs(glob, valuesByKey)
    listSelectedFiles(table, files, scope)
    listSourcePaths(files, endings)
repository/files/tags.ts
    isDockerfileName(base)
    listPathTags(path)
    listShebangTags(firstLine)
    listTaggedExtensions(...tags)
    parseShebang(firstLine)
    tagFile(file)
    tagTextFile(tags, firstLine)
repository/files/tracked.ts
    listSubmodulePaths(indexFiles)
    listTrackedFiles(root, index, untracked)
    readListedFile(root, path, { executables, tracked })
    readSymlinkFile(root, path, { isTracked })
    statLinkTarget(link, target)
repository/files/writes.ts
    openManagedKeysFile(path, onDisk, keys)
    planBlock(writer, path, body)
    planManagedKeys(writer, path, keys)
    planRemovals(writer, paths)
    planReplacements(writer, requests)
    removeBlock(path, onDisk)
    writeBatch(writer, plans)
    writePlans(writer, plans)
repository/git/attributes.ts
    buildAttributePattern(match, line, folder)
    decodeQuotedPattern(pattern)
    listSetPatterns(text, folder, names)
    mergeAttributes(tokens)
    parseAttributePatterns(text, folder)
    parsePathAttributes(text)
    readAuthoredLinguistPatterns(cache, paths)
    readGspotGeneratedPatterns(files)
repository/git/environment.ts
    buildGitEnvironment(cwd, command, explicit)
    readInheritedGitEnvironment(origin)
    readWorkTreeVariables(cwd, origin, isolated)
    value inheritedRepositories
    value localVariableReads
repository/git/output.ts
    decodeGitPath(record, unreadablePaths?)
    decodeGitPaths(output, unreadablePaths?)
    formatUnreadablePath(record)
    parseBlobSize(header, hash)
    parseGitBlobs(chunks, requestedIds)
    parseListingLine(match, schema)
    readBlobLine(stream)
    readNextChunk(stream)
    readStreamBytes(stream, size)
    stripIndexStages(indexFiles)
repository/git/run.ts
    buildGitError(commandArguments, result, advice?)
    readGitFlag(cwd, key)
    readGitLines(cwd, commandArguments, options)
    readGitPaths(cwd, commandArguments, options, unreadablePaths?)
    readGitSetting(cwd, key)
    readGitText(cwd, commandArguments, options)
    runGit(cwd, commandArguments, options, readStdout?)
    runGitBytes(cwd, commandArguments, options)
    writeHooksPath(root, path, cancelSignal?)
repository/projects/dependencies.ts
    findNearestPackageJson(dependencyFiles, scopePath)
    listNpmToolNames()
    listToolOnlyPackages(dependencyFiles)
    listUnparsedDependencyFiles(files, dependencyFiles)
    readDependencyFile(cache, file)
    readDependencyFiles(cache, files)
repository/projects/package-manager.ts
    buildPackageManagerField({ name, version, field, written })
    detectPackageManager(root, trackedPaths, files)
    findWrittenPackageManager(packageJson)
    parsePackageManagerField(written)
    readFirstPackageManager(root, trackedPaths, files)
repository/projects/pin.ts
    assertGspotPin(root)
    buildPinKeys(root, pinPath)
    findGspotPinMismatch(root, readTrackedPaths)
    findMiseFilePin(files, names)
    getMiseToolVersion(entry)
    listMiseFiles(folder, paths, names?)
    readGspotPin(root)
    readRootMiseFiles(root, names)
repository/projects/runner.ts
    buildInstallCommand(template, name, version?)
    buildStartRunner(name, root)
    selectStartRunner(root, trackedPaths)
repository/projects/workspaces.ts
    expandWorkspaceGlobs(root, workspaceFolder, file, globs)
    listPackageFiles(root, packageJsonPaths)
    listWorkspaceImportFolders(cache, folder, ordered)
    listWorkspaceMembers(cache, workspaceFolder?)
    listWorkspacePackages(root, workspaceFolder)
    listWorkspacePackages.isRoot()
    listWorkspacePackages.list()
    listWorkspaceSources(cache, scopePath, files)
    readWorkspaceFile(file, read)
    value WORKSPACE_MEMBERS
    value WORKSPACE_SOURCES
repository/read.ts
    listEmptyUntrackedFolders(root, cancelSignal?)
    listRepositoryFiles(cache, untracked?)
    readAttributes(root, paths)
    readRepository(cache, listing, { generatedPaths, scopes })
    readRepositoryRoot(start)
repository/reference.ts
    buildSetupReference()
repository/revisions/changes.ts
    findRemoteDefaultBranch(remoteRefs, remote)
    listRemoteRefs(root, cancelSignal?)
    readChangedPaths(root, compared, cancelSignal?)
    readDefaultRef(root, ref, cancelSignal?, remoteRefs?)
    readInvalidBase(root, compared, cancelSignal?)
    readMergeBase(root, compared, head, cancelSignal?)
    readTreeStatus(root, cancelSignal?)
    readTreeStatus.listPaths(column)
repository/revisions/copy.ts
    checkOutRawFiles(copyRoot, cancelSignal)
    checkOutRevision(root, copyRoot, revision, cancelSignal?)
    copyGitFolderHooks(root, copyRoot)
    createCopyRepository(root, copyRoot, source, cancelSignal)
    listUnchangedDependencies(root, installed, files, cancelSignal?)
    prepareScanCopy(root, copyRoot, cancelSignal)
    writeCopyIndex(copyRoot, files, cancelSignal)
repository/revisions/files.ts
    listCommittedPaths(root, paths, head, cancelSignal?)
    listCrlfIndexPaths(root, cancelSignal?)
    listRevisionFiles(root, source, cancelSignal?, unreadablePaths?)
    listUnstagedSetupPaths(root, cancelSignal)
    readCommittedTexts(root, isSelected, commit, cancelSignal?)
    readHead(root, cancelSignal?)
    writeIndexTree(root, cancelSignal?)
repository/revisions/push.ts
    addPushLine(search, pushed, line)
    addRevision(pushed, revision)
    assertCommitPresent(commits, hash)
    assertFastForward(search, line)
    assertFastForward.fill(message)
    buildRevision(search, line, hash)
    findPushSkipCause(root, revision, cancelSignal)
    listDefaultBranches(remoteRefs, remote)
    parsePushLine(line)
    readCommitMessages(root, commits, cancelSignal?)
    readComparison(search, line, hash)
    readPeeledCommits(root, lines, cancelSignal?)
    readPushBase(root, { ref, hash, cancelSignal, remoteRefs })
    readPushInput(cancelSignal)
    readPushedRange(root, cancelSignal?)
    readPushedRevisions(root, input, remote?, cancelSignal?)
    readSelectedCommits(root, commits, cancelSignal?)
    readShallowBoundaries(root, cancelSignal?)
repository/scopes.ts
    compareScopeDepth(left, right)
    isScopeCovered(paths, scopePath)
    listNestedScopePaths(scopes, scopePath)
    selectScope(path, scopes)
    selectScopePath(path, scopes)
    value scopeFolderSets
repository/setup/command-words.ts
    listCommandWords(command)
repository/setup/conflicts.ts
    hasTablePath(value, segments)
    hasToolSection(text, path, selector)
    listConfigurationConflicts(root, configuration, files)
    listConflictingConfigs(root, files, configurations)
    listReplacementConflicts(root, paths, replacement)
repository/setup/lint-commands.ts
    buildRow(place, command, search, words?)
    findCalledTool(command, search, seen?)
    findLine(text, needle, from?)
    listDocumentCommands(value, keys)
    listLintCommands(input)
    listMiseRunCommands(place)
    listMiseTasks(places)
    listOtherFormatScripts(input)
    listPackageRows({ place, manifest }, search)
    listUnparsedCiFiles(input)
    parseCommandDocuments({ file, text })
    parseDocumentRows(place, search)
    parseLineRows(place, search)
    parseMiseTaskRows(place, search)
    parsePreCommitRows(place, search)
    readDependencyRows({ root, pins })
    readOverlappingToolRows({ root, files, tools })
    readRootPackage(root)
repository/setup/mise-tasks.ts
    listFileTaskNames(path)
repository/setup/places.ts
    readCommandPlaces({ root, files })
repository/setup/read.ts
    detectCiProvider(root, paths)
    detectHookFolder(root, folder, hooksPath)
    isLfsHookScript(folder, name)
    listFolder(root, folder)
    listGitFolderHooks(root, folder)
    listHookFolders(root, hooksPath, folder)
    listHookTools(root)
    readHooks(repository)
    readHooksPathSetup(hooksPath, folder)
    readRepositorySetup(cache, repository)
schemas/commands/lookup.ts
    value [onCheckSchema, skippedCheckSchema]
    value checkExplanationSchema
    value checkIgnoreSchema
    value ciStateSchema
    value configurationExplanationSchema
    value configurationsListSchema
    value doctorReportSchema
    value doctorToolSchema
    value ignoreFieldsSchema
    value lintRuleExplanationSchema
    value listedCheckSchema
    value listedCheckShape
    value pathCheckShape
    value pathExplanationSchema
    value reasonRequirementSchema
    value settingExplanationSchema
    value settingsListSchema
schemas/commands/reports.ts
    value commandJsonSchemas
    value initReportSchema
    value installReportSchema
    value pushReportSchema
    value scanCategorySchema
    value scanReportSchema
    value settingsEditReportSchema
    value toolTimeSchema
schemas/configurations.ts
    value assetContentsSchema
    value cloneLocationSchema
    value denoLintOutputSchema
    value deptrySchema
    value docstringStyleSchema
    value edgeFunctionSchema
    value fileSchema
    value jscpdOutputSchema
    value linesSchema
    value lintSchema
    value localizableStringSchema
    value miseTasksSchema
    value packageDescriptionSchema
    value purgecssOutputSchema
    value pydoclintSchema
    value pydocstyleSchema
    value ruffSchema
    value secretSchema
    value startSchema
    value storageSchema
    value stringsFileSchema
    value summarySchema
    value supabaseProjectFileSchema
    value svelteFindingSchema
    value swiftCoverageSchema
    value taskSchema
    value taskValueSchema
    value toolDeptrySchema
    value toolSchema
    value trivyImageOutputSchema
    value vulnerabilitySchema
    value xccovSchema
schemas/engine.ts
    value checkStateSchema
    value errorSchema
    value errorTypeSchema
    value findingSchema
    value fixReportSchema
    value fixResultSchema
    value fixedFilesFields
    value knipOutputSchema
    value knipSymbolSchema
    value messageSchema
    value osvAdvisorySchema
    value osvAffectedSchema
    value osvEventSchema
    value osvGroupSchema
    value osvPackageSchema
    value osvRangeSchema
    value osvScannerReportSchema
    value osvScannerResultSchema
    value osvSourceSchema
    value ownersSchema
    value positionSchema
    value reportedCheckSchema
    value reportedTypoSchema
    value runReportSchema
    value semgrepOutputSchema
    value skipCauseSchema
    value spanSchema
    value valeAlertSchema
    value valeOutputSchema
schemas/generation.ts
    buildCarriedSchema(shape)
    value carryoverRowSchema
    value generatedFilesSchema
    value initFileRowSchema
    value initPlanSchema
    value leftOutSettingSchema
    value overridesSchema
    value prettierFields
    value prettierOptionsSchema
    value prettierSettingsSchema
    value printedRulesSchema
    value pyrightProjectSchema
    value pyrightScopeSchema
    value ruffOptionsSchema
    value ruffProjectSchema
    value ruffRuleFields
    value { shape: format }
schemas/manifests/checks.ts
    value checkFieldsSchema
    value checkFilesSchema
    value checkSchema
    value checkStageSchema
    value commandCheckFields
    value commandSchema
    value findingExitCodesSchema
    value generatorOutputSchema
    value outputFieldsSchema
    value outputSchema
schemas/manifests/fields.ts
    value conditionSchema
    value fileKindSchema
    value filesSchema
    value identifierCategorySchema
    value levelSchema
    value namingExceptionSchema
    value nonemptyStringSchema
    value operatingSystemSchema
    value regexSchema
    value sourcePathSchema
    value stringsSchema
    value writtenNamingExceptionSchema
schemas/manifests/manifest.ts
    value allLevelRulesSchema
    value categoryCasesSchema
    value clientEnvironmentSchema
    value commitlintTableSchema
    value configSchema
    value consumerNamesSchema
    value detectionSchema
    value forwardingFilesSchema
    value languageSchema
    value manifestSchema
    value namingTableSchema
    value pathContainerSchema
    value pointerSchema
    value rulesOffSchema
    value selectorSchema
    value wordListSchema
schemas/manifests/tools.ts
    value installerDefinitionSchema
    value installerFields
    value installerOptionsSchema
    value installerSchema
    value manifestToolSchema
    value minimumVersionSchema
    value miseInstallerSchema
    value overrideSchema
    value replacementKeySchema
    value replacementSchema
    value toolConditionSchema
    value toolSchema
schemas/parsers.ts
    buildDependencySections(section)
    value buildSchema
    value buildSettingsSchema
    value bunLockfileSchema
    value bunPackageSchema
    value composeSchema
    value configTableSchema
    value dependencyGroupSchema
    value dependencyGroupsSchema
    value dependencySectionsSchema
    value devEngineSchema
    value devEnginesSchema
    value groupIncludeSchema
    value importerSectionsSchema
    value miseLockfileSchema
    value miseVersionSchema
    value npmLockfileSchema
    value npmPackageSchema
    value npmToolLockSchemas
    value npmToolPackageSchema
    value packageJsonSchema
    value pbxRecordSchema
    value pbxprojSchema
    value pipfileSchema
    value plpgsqlFunctionSchema
    value plpgsqlResultSchema
    value pnpmLockfileSchema
    value pnpmToolPackageSchema
    value poetryGroupSchema
    value poetryToolSchema
    value projectTableSchema
    value pyprojectSchema
    value pythonDependenciesSchema
    value serviceSchema
    value stringListSchema
    value stringRecordSchema
    value stringValuesSchema
    value stringsSchema
    value toolSettingsSchema
    value tsconfigSchema
    value uvArchiveSchema
    value uvLockfileSchema
    value uvMetadataSchema
    value uvRequirementSchema
    value uvSourceSchema
    value workspacePackagesSchema
    value yarnPackageSchema
schemas/repository.ts
    value exactVersionSchema
    value gitFileSchema
    value gitIndexFileSchema
    value lintCommandSchema
    value lintCommandSourceSchema
    value miseToolsSchema
    value packageManagerPinSchema
    value packageManagerSchema
    value preCommitConfigSchema
    value preCommitHooksSchema
    value preCommitReposSchema
    value pushSkipSchema
    value workspaceGlobsSchema
schemas/settings/configurations.ts
    setConfigurationTableDescriptions(tables)
    value configurationTableSchemas
    value configurationTables
    value tableSettingSchemas
    value tableValuesSchema
    value toolTableSchemas
schemas/settings/fields.ts
    buildReasonedFields(schemas, definitions)
    type FormatFields
    value configurationNameSchema
    value destinationPathSchema
    value filePathSchema
    value formatFieldsSchema
    value formatOverrideFields
    value formatOverrideSchema
    value formatSchema
    value globSchema
    value namingCategorySchema
    value nonemptyPathsSchema
    value nonemptyStringsSchema
    value nonnegativeIntegerSchema
    value percentageSchema
    value relativePathSchema
    value removedConfigurationSchema
    value removedConfigurationsSchema
    value settingOriginSchema
schemas/settings/file.ts
    setTableDescriptions(shape)
    value commandCheckSchema
    value ignoreSchema
    value rootBody
    value rootSettingSchemas
    value scopeBody
    value scopeSchema
    value settingsSchema
    value { structure: rootStructure, json: rootJson, ...scopeTables }
schemas/settings/general.ts
    value generalTableSchemas
    value hooksSchema
schemas/settings/limits.ts
    addLimitLanguages(fields)
    value languageLimitFieldsSchema
    value languageLimits
    value limitFields
    value limitsSchema
schemas/settings/rules.ts
    buildRuleTableSchema(schema, checkId)
    formatRuleHelp(issue, checkId)
    value commitlintRulesSchema
    value commitlintSchema
    value commitlintValuesSchema
    value commitsSchema
    value eslintOptionsSchema
    value eslintPluginsSchema
    value eslintRulesSchema
    value firstEslintOptionSchema
    value pluginSourceSchema
    value stylelintOptionsSchema
    value stylelintPluginsSchema
    value stylelintRulesSchema
    value stylelintTupleSchema
    value stylelintValueSchema
schemas/settings/tables.ts
    validateImportRules(rules)
    value allowedPackageSchema
    value ciSchema
    value importRuleSchema
    value importRulesSchema
    value languageSchema
    value languageSchemas
    value licensesSchema
    value lists
    value namingSchema
    value pythonSchema
    value ruleFilesSchema
schemas/settings/tools.ts
    value eslintTableSchema
    value javascriptFields
    value javascriptSchema
    value markdownlintOptionsSchema
    value markdownlintRulesSchema
    value markdownlintSchema
    value ruffSchema
    value toolConfigurationSchemas
    value toolTables
    value toolsSchema
    value validationTargetSchema
schemas/tools.ts
    value installResultSchema
    value installedRuleSchema
    value installedRulesSchema
    value miseToolSourcesSchema
    value npmReleaseSchema
    value pypiReleaseSchema
    value ruffRuleListSchema
    value ruffRuleSchema
    value ruleDocumentationSchema
    value ruleExplanationSchema
    value toolInspectionSchema
    value uvIndexSchema
    value uvProjectSettingsSchema
    value uvSettingsSchema
    value valeRuleSchema
settings/available.ts
    addConfigurationSettings(availableSettings, configuration, level)
    addDefault(availableSettings, configuration, setting)
    addLanguageDefaults(availableSettings, configuration, settings)
    addSchemaSettings(settingsByConfiguration, schema, name)
    buildAvailableSettings(configurations, level)
    buildSettingsByConfiguration()
    buildSettingsByConfiguration.addSettings(schema, name)
    getBoundReason(name, definition)
    listConfigurationsOffering(setting)
    value ROOT_SETTINGS
    value SETTINGS_BY_CONFIGURATION
settings/ignores.ts
    formatArgumentSelector(root, cwd, selector)
    formatIgnoreCommand(verb, record, location?)
    listSelectorArguments(record, location)
    mergeIgnore(table, ignore)
    removeIgnores(table, options)
    removeRecordPaths(records, paths, isMatch)
    removeUnselectedIgnores(table, scopes)
settings/lookup.ts
    findChildSchema(schema, segment)
    findNamingParent(key)
    findSchemaAt(segments, root?)
    getSettingType(schema)
    getSettingValueType(schema, { isPath })
    unwrapFieldSchema(schema)
    unwrapSchemaPipes(schema)
    unwrapSetting(schema)
    value RECORD_FIELDS
settings/parse.ts
    buildSettings(parsed, written)
    parseAcceptedSettings(text)
    parseInlineValue(text)
    parseScalarWord(word, setting)
    parseSettingValue(values, setting)
    parseSettings(text, root, selecting?)
    parseWords(values, setting)
    removeRefusedPath(written, path)
    removeRefusedPaths(written, issues)
    safeParseSettings(text, root, selecting?)
settings/reference.ts
    buildAcceptedAlternatives(schema)
    buildAcceptedValues(schema)
    buildJsonSchema()
    buildJsonSchema.override({ zodSchema, jsonSchema })
    buildSettingNode(key, schema, variants)
    buildSettingsReference(configurations)
    childSchemas(schema)
    copySchemaExamples(zodSchema, jsonSchema)
    listSettingVariants(configurations)
    normalizeSchemaNode(zodSchema, jsonSchema)
settings/rules.ts
    formatRuleSettingRefusal(rule, settings)
    listRuleSettings(checkId, rule)
settings/scopes.ts
    assertCheckSelected(scopes, checkId)
    findParentScope(scopes, path)
    getRootScope(scopes)
    isConfigurationSelected(scopes, name)
    listRemovedConfigurations(settings)
    listSelectedConfigurations(scopes)
    listUnselectedIgnores(scopes, ignores)
    selectConfigurationsForScope(selected, scopePath)
settings/tables.ts
    buildPathIgnores(scopeSettings, check)
    buildScopeSettings(availableSettings, settings, configurations, scopePath)
    fillTableValues(tables, rows)
    getLimit(scopeSettings, key, language?)
    getTable(scopeSettings, name)
    listIgnoredRules(scope, checkId)
    listLimitVariantKeys(availableSettings)
    selectFormat(format, files, scopePath)
    value NAMING_VARIANT_KEYS
settings/toml/edit.ts
    addScopeTable(table, scopePath)
    buildEditedSettings(root, edit)
    deleteEmptyTables(tables, path)
    findWrittenTable(scopeTable, key)
    overlayFieldTable(target, key, value)
    overlayTable(target, source)
    removeFromList(table, key, values)
    removeKey(table, key)
    removeTableKeys(scopeTable, key, names)
    removeUnknownKeys(table, written, availableSettings)
    removeUnreadSettings(table, scopePath, sessionScopePaths)
    removeWrittenValues(parent, name, values)
    setKey(table, key, value)
    setSetting(scopeTable, change, setting, options)
    setSettingValue(scopeTable, change, setting, key)
settings/toml/file.ts
    readSettingsFile(root)
    readSettingsText(root)
    writeSettings(writer, text, previous)
settings/toml/text.ts
    addAfterLine(text, written, block)
    addRootKey(text, written, place)
    addSection(text, written, place)
    addTopLevelSetting(text, setting, order)
    buildSettingsText(template, written)
    findLineStart(text, blocks, block)
    findSettingLine(syntax, keys)
    formatTaploRow(text, value, layout)
    formatTaploValue(node, text)
    formatTaploValues(text, previous, layout)
    getTaploLayout(written)
    sortTable(table)
settings/validation/files.ts
    listFilePaths(settingsTable)
    listFilePaths.visit(value, location, role)
    listPluginRecords(table, path)
    readPathStats(files, path)
    validatePluginVersions(settings)
    validateRuleExcludes(exclude)
    validateRuleFilePaths(root, settings)
    validateScopePaths(root, settings)
settings/validation/keys.ts
    formatFieldSuggestions(prefix, near, keys)
    formatUnknownField(key, availableKeys)
    formatUnknownLimitSetting(key, settings)
    formatUnknownSetting(key, { available: availableKeys, offered })
    formatUnknownTable(key, availableKeys)
    formatWeakeningError(key, written, { setting, shipped })
    listUnsettledConflicts(availableSettings, settings, scopeAvailable)
    validateKeys(availableSettings, settings, scopeAvailable, alwaysAccepted)
    validateWrittenKey(key, table, { availableSettings, settings, scopePath, offered })
    validateWrittenReason(key, written, weakening)
settings/validation/messages.ts
    formatEmptyIgnorePaths(issue, path, syntax)
    formatFileValueError(schema, issue, value)
    formatNumberAdvice(schema)
    formatSettingValueError(value, setting, validation)
    formatSettingsErrors(errors, syntax, file)
    formatSettingsIssue(issue, syntax)
    formatUnknownKey(segments, key)
    formatValueAdvice(schema, setting, error)
    listSchemaKeys(segments)
settings/validation/reasons.ts
    isAddingWeakening(value, shipped)
    isLimitWeakening(direction, value, shipped)
    isReasonAccepted(reason)
    isWeakening(setting, value, shipped)
    validateFieldReasons({ field, key, child, keys })
    validateReason(where, reason, suggestion?)
    validateReasonTable(table, keys)
    validateReasonValue(reason, where, path, suggestion?)
    validateSettingReasons(schema, value, keys)
    validateSwiftTargets(settings, availableSettings)
settings/validation/rules.ts
    listRuleTables({ table, path })
    validateSettingRules(settings)
settings/validation/settings.ts
    validateCheckIds(settings)
    validateRemovedConfigurations(settings)
    validateSettings(settings, root, selecting?)
settings/values/inherit.ts
    findCategorySetting(availableSettings, language, category, name)
    findLanguageSetting(availableSettings, table, language, name)
    findSetting(availableSettings, key)
    findSettingDefault(availableSettings, settings, match, scopePath)
    findVariantSetting(availableSettings, table, language, rest)
    formatSettingSource({ kind, name }, writtenAs?)
    getSettingValue(availableSettings, settings, key, scopePath)
    listInheritedSettings(availableSettings, settings, scopePath)
    listPossibleKeys(availableSettings, match, key)
    mergeTable(inherited, table, { setting, key, possibleKeys })
    mergeValue(setting, inherited, found)
settings/values/paths.ts
    buildArgumentPaths(root, cwd, paths)
    buildScopePattern(pattern, scopePath)
    escapeLiteralPath(root, path)
    joinScopeSelector(path, scopePath, role)
    joinSettingPaths(key, value, scopePath, buildFolder?)
    mapNestedPaths(schema, value, visit, location)
    mapSettingPaths(schema, value, visit, location)
    mapTablePaths(schema, value, visit, location)
    visitWrittenPaths({ table, scopePath }, visit)
settings/values/written.ts
    findWrittenSetting(settings, key)
    isKeyGroup(availableSettings, key, value)
    isSettingEmpty(value)
    listApplicableTables(settings, scopePath)
    listWrittenKeys(settings, availableSettings)
system/cache.ts
    remember(cache, key, id, compute)
system/environment.ts
    buildSpawnEnvironment(overrides?)
    readCacheFolder()
    readSystemCacheFolder()
    value environment
system/errors.ts
    CheckStop.constructor(status, note, options?)
    GspotError.constructor(code, message, options?)
    type CheckStop
    type GspotError
system/files/bounded.ts
    buildBoundedPath(root, path, statParent?)
    buildWriteError(path, error)
    createFolder(folder)
    isSameContents(found, expected)
    normalizeFileMode(file)
    prepareParentFolder(folder)
    preparePath(root, path)
    readBoundedFile(root, path)
    readBoundedKeepingLinks(root, path)
    readRegularFile(absolutePath, stat, path)
    replaceBoundedFile(root, path, contents)
    writeTemporaryFile(path, contents)
system/files/folders.ts
    hasSymlinkPrefix(folder, pattern)
    listMatchingPaths(folder, patterns, ignored)
    measureFolder(path)
system/files/open.ts
    createBoundedFolder(root, path)
    deleteBoundedFile(root, path)
    deleteEmptyFolders(files, path)
    listBoundedFolder(root, path)
    openFiles(root)
    openFiles.deleteFolder(path)
    openFiles.deleteTree(path)
    openFiles.list(path)
    openFiles.read(path)
    openFiles.readCanonicalPath(path)
    openFiles.readKeepingLinks(path)
    openFiles.readStats(path)
    walkFiles(files, start, canEnter)
system/files/reads.ts
    decodeCachedText(source, bytes, label)
    decodeUtf8File(path, bytes, message?)
    readBytes(source, path)
    readBytes(source, path, options)
    readBytes(source, path, options?)
    readContainedPath(root, path)
    readContents(sourceRoot, paths)
    readFilePrefix(path, limit)
    readOptionalBytes(source, path, label)
    readRequiredContainedPath(root, path)
    readTrackedText(source, path)
    value UTF8_FILES
system/files/temporary.ts
    createTemporaryFolder()
    createTemporaryFolder.[Symbol.dispose]()
    deleteStaleTemporaryPaths(files, folder, pattern)
system/package/assets.ts
    listAssets(prefix)
    value packageFolder
system/package/runtime.ts
    getMinimumNodeVersion()
    validateRuntimeVersion(versions)
    value MINIMUM_NODE_VERSION
system/package/typescript.ts
    value requireModule
system/paths.ts
    buildArgumentPath(root, cwd, subject, argument?)
    findEnclosingFolder(path, folders)
    findLocalPath(folder, path)
    getBaseName(path)
    getExtension(path)
    includeParentFolders(paths)
    listEnclosingFolders(folder)
    readCanonicalPath(path)
    readUnlessMissing(read)
    splitSystemPath(path)
    stripTrailingSlashes(path)
system/patterns.ts
    buildFilenameMatcher(names)
    buildIgnoreMatcher(paths)
    buildPathMatcher(patterns, { dot }?)
    buildPathMatcher.isMatch(path)
    escapeGlobLiteral(text)
    includeFolderContents(patterns)
    value matcherCache
system/processes/programs.ts
    findProgramCommand(command, env)
    findRepositoryRoot()
    listExecutableNames(name)
    listProgramPaths(name, searchPath?)
    value executableLayout
    value programPaths
system/processes/run.ts
    buildExecaOptions(options, executable)
    buildSpawnResult(result, started, stop)
    findMissingExecutable(command, program, options, started)
    findUnstartedProcess(command, program, options, started)
    finishProcess(child, supervision, started, completion)
    formatOutputTail(result, emptyOutputText, options?)
    isExecutableFilePresent(executable, cwd)
    readOutputFiles(child, supervision, paths)
    readProcessOutput(child, options, readStdout)
    readProcessOutput.[Symbol.asyncIterator]()
    selectProcessEnd(stop, completion)
    spawnProcess(command, options)
    streamProcess(command, options, readStdout)
system/processes/signals.ts
    runCancelableCommand(runCommand, canceledMessage)
    runCancelableCommand.onSignal()
system/processes/stop.ts
    askGroupToStop(child, pid)
    findSignalRefusal(pid)
    isGoneGroupCode(error, { hasExited })
    isGroupGone(error, child)
    isGroupStillRunning(child)
    isProcessRunning(pid)
    killProcessTree(pid)
    killTrackedTree(child, termination)
    stopProcessTree(child, pid, termination)
    trackProcessTree(child, options)
    trackProcessTree.release(processFailure)
    trackProcessTree.startExitCleanup()
    trackProcessTree.stopOnAbort()
    trackProcessTree.stopTree()
system/tables.ts
    findValueAt(value, keys)
    getRequired(map, key, label)
    joinTables(tables)
    normalizeTables(value)
system/terminal.ts
    formatUnexpectedError(subject)
    muteOutput()
    muteOutput.[Symbol.dispose]()
    print(text)
    printError(failure)
    printResult(result)
    printUnexpectedError(error)
    printWarning(text)
    rewriteProgress(text)
    setOutputFromArguments(commandArguments)
    value options
    writePrintableLine(stream, text)
    writeProgress(text)
system/text/messages.ts
    formatCodeList(names)
    measureEditDistance(from, to)
    selectSimilarNames(name, names)
system/text/order.ts
    compareText(left, right)
system/text/positions.ts
    applyEdits(text, edits)
    getPosition(text, offset)
    replaceRanges(base, overlay, ranges)
tools/host-builds.ts
    findMissingBuild(tool, system)
    value host
tools/installers/credentials.ts
    assertCredentialFreeLockfile(lockfile, credentials, message)
    listUrlPasswords(url)
    redactInstallOutput(result, credentials)
    redactInstallOutput.redact(stream)
tools/installers/grammars.ts
    downloadGrammar(grammar, session, rerun)
    installGrammars(install)
    listRepositoryGrammars(install)
tools/installers/hooks.ts
    formatForeignHooks(hooks, session)
    formatHookLines(hooks, names)
    formatLefthookEntry(name)
    formatPreCommitLines(names)
    hasHookCommand(root, hook, name)
    installHooks(session, steps)
    listBrokenHooks(root, names)
    listHookNames(checks)
    planHooks(session)
    readHookRunnerStatus(session)
    readHookStatus(session, repository)
tools/installers/install.ts
    buildToolInstall(session, input)
    installTools(session, input)
    isEveryToolInstalled(install)
    listBrokenTools(install, tools, miseBinPaths)
    repairTools(install, tools, miseBinPaths)
tools/installers/mise.ts
    buildChecksummedLockfile(lockfile, pins, rerun)
    fillPlatformChecksum(platform, system, pin)
    fillVersionChecksums(version, pin)
    getMiseProject(install)
    installMiseTools(install)
    isLockedRelease(pin, locked)
    isMiseLockfileFresh(pins, lockfile)
    isReleaseAddress(address)
    reinstallMiseTools(install, pins)
    runMiseInstall(install, command)
    runMiseInstall.selectAdvice(result)
    runMiseLock(install, folder)
    selectInstallAdvice(result, rerun)
    selectMiseTools(install)
    writeMiseLockfile(install, project)
tools/installers/network/downloads.ts
    downloadArchive(session, download)
    prepareProxy()
    readBoundedBody(response, { url, name, limit })
    readBoundedResponse(session, request)
    readNetworkAdvice()
tools/installers/network/releases.ts
    listNpmReleases(pins, environment)
    listPythonReleases(pins)
    parseReleasePage(release, text)
    readReleaseAgeHold(install, output, releases)
    readReleasePage(install, release)
    readReleaseState(install, release)
tools/installers/npm/lockfiles.ts
    findPackageRegistry(name, environment)
    hasStandardNpmOrigins(packageManager, document, environment)
    isStandardTarball(tarball, environment)
    selectLockfileName(packageManager)
    stripBunRegistryUrls(lockfile, environment)
tools/installers/npm/package-manager.ts
    assertPackageManagerVersion(install)
    formatVersionFailure(result, name, pin)
    readToolPackageManager(session, steps)
    readVersionThroughMise(install, packageManager)
tools/installers/npm/project.ts
    assertSettingsFree(install)
    createNpmLockfile(install, toolProjectFile)
    installNpmTools(install)
    installUnlockedNpmTools(install)
    isNpmLockfileFresh(install)
    planNpmLockfile(install, toolProjectFile)
    runPackageManager(install, request)
tools/installers/npm/registry.ts
    buildSettingVariable(root, [key, value])
    listRegistryCredentials(environment)
    readNpmPath()
    readRegistryEnvironment(root)
    readRegistrySettings(root)
    validateRegistrySettings(config)
    writeNpmrc(settingsFolder, environment)
tools/installers/npm/release-age.ts
    buildReleaseAgeCommand(command, packageManager, days)
    writeBunReleaseAge(folder, days)
tools/installers/projects.ts
    findStaleMiseLockfile(files, configurations)
    findStaleNpmLockfile(files, packageManager, session)
    findStalePythonLockfile(files, configurations)
    findUvPath(install, miseBinPaths)
    installNpmProject(npm, lockfiles)
    installNpmToolProject(install)
    installPythonToolProjects(install, miseBinPaths)
    isEveryEnvironmentReady(install, miseBinPaths)
    isEveryLockfileFresh(install)
    isPythonLockfileFresh(install)
    listStaleLockfiles(session, generated)
    repairToolProjects(install, miseBinPaths, tools)
tools/installers/python/indexes.ts
    readPythonIndexSettings(root)
tools/installers/python/lockfiles.ts
    hasAllowedPythonOrigins(lockfile, indexes, minimumReleaseAge)
    hasLockedPythonPins(project, lockfile)
    isEveryAddressAllowed(lockfile, indexes)
    parseExactRequirements(lockedPackage)
tools/installers/python/project.ts
    installPythonProjects(install, executable)
    installPythonProjects.selectAdvice(result)
    installPythonTools(install, executable, flags?)
    listInterpreterArguments(install, cwd)
    listLockedPythonProjects(session)
    planPythonLockfile(install, toolProjectFile, executable)
    runUv(install, { runFolder, commandArguments, executable, config })
tools/installers/steps.ts
    runInstallStep(install, command, options)
    runRequiredInstallStep(install, command, options)
tools/installers/vale.ts
    downloadValePackages(install, folder)
    hasValePackages(root)
    installValePackages(install, miseBinPaths)
tools/pins.ts
    findMisePin(tool)
    findPackagePin(tool)
    getUvPin()
    listMisePins(configurations)
    listNpmProjectPins(session)
    listPackagePins(configurations)
tools/programs/inspect.ts
    buildInspectedTool(search, tool)
    buildInstallHelp(tool, inspection, toolCache, folders?)
    buildOutdatedInstallHelp(tool, inspection, folders)
    buildPackageInspection(inspected, path, found)
    buildProjectInstallHelp(folders, name)
    buildSystemInstallHelp(tool, inspection, folders)
    buildToolAvailability(tool, inspection, toolCache)
    findToolFolders(search)
    formatMissingProgram(tool, inspection, toolCache)
    formatUnavailableNote(tool, inspection, toolCache)
    isProjectDependency(folders, name)
    readExecutableInspection(inspected)
    readExecutablePathInspection(inspected, path)
    readPackageCommandInspection(inspected, command)
    readPackageInspection(inspected)
    readProjectExecutableInspection(inspected)
    readToolInspection(session, tool, cwd)
    readUncachedToolInspection(search, tool)
    selectSearchInspection(inspected, found, failure)
    value TOOL_LOOKUPS
tools/programs/locate.ts
    isExecutablePresent(files, root, path)
    listExecutablePaths(root, name, options)
    listRepositoryExecutablePaths(root, name, options)
    listSearchFolders(root, options)
    listSystemExecutablePaths(root, name, options)
tools/programs/mise.ts
    buildMiseTrust(root, project, rerun)
    findPythonSource(spawn)
    findRepositoryPython(root, cwd, options)
    formatMiseFailure(subcommand, result)
    readMiseBinPaths(root, toolNames, options)
    readToolBinPaths(session)
    value MISE_BIN_PATHS
    value MISE_PRESENCE
tools/programs/packages.ts
    findInstalledDependency(root, packageJsonPath, name)
    readToolCommandPrefix(root, tool, path)
    readToolProjectPackage(root, path)
tools/programs/versions.ts
    detectVersionState(found, want, minimum)
    findRunFailure(result, tool, text)
    findVersionAbove(root, start, name, read)
    findVersionFailure(result, tool, text, version)
    isBelowMinimum(found, minimum)
    parseVersion(text, tool)
    parseVersionOutput(tool, result, metadataVersion)
    readDistributionVersion(root, tool)
    readMetadataVersion(inspected, path)
    readPackageVersion(root, path, name)
    readToolVersion(inspected, path)
    runVersionCommand(inspected, path)
tools/project-files.ts
    buildMiseProject(configurations)
    buildToolProjects(session)
tools/python-environment.ts
    buildCopyPythonEnvironment(roots, scopePath)
    findActiveEnvironment()
    listCopyPythonArguments(tool, environment)
tools/replaced-tools.ts
    listReplacedTools(configurations)
tools/rules/explanations.ts
    canReadRuleExplanations(tool, rule)
    readLintRuleExplanation(root, tool, identifier, { timeoutSeconds, readMiseBinPaths, help })
    readManifestRuleExplanation(tool, identifier)
    readRuffRule(root, identifier, { timeoutSeconds, help })
    readRuffRuleCodes(root, timeoutSeconds)
    readSwiftlintRule(root, identifier, options)
    readValeRule(root, identifier)
    runRuffRule(root, selection, timeoutSeconds)
    value RULE_READERS
tools/rules/packages.ts
    assertInstalledPath(root, specifier, path)
    findImportEntry(root, name)
    findInstalledToolPath(root, specifier, subpath?)
    getRuleMetadata(rule, page)
    importInstalledTool(root, specifier)
    readEslintPluginRule(root, identifier)
    readInstalledMarkdownlintRules(root)
    readInstalledRule(root, tool, identifier)
    readMarkdownlintRule(root, identifier)
    readPackageRule(root, tool, identifier)
    readStylelintRule(installed, identifier)
tools/rules/pages.ts
    findRulePage(tool, rule)
    findRulePrefix(rule)
    isUnlistedRule(tool, rule)
tools/run.ts
    runTool(command, options)
tools/typescript-pin.ts
    pinProjectTypescript(configurations, session)
    readLockedTypescript(session)
    readProjectTypescript(session)
types/commands.ts
    type AnyCommandDefinition
    type ArgumentDefinition
    type CheckCommandJson
    type CheckExplanation
    type CheckFlags
    type CheckHook
    type CheckIgnore
    type CheckOptions
    type CiState
    type CleanHead
    type CommandDefinition
    type ConfigurationChange
    type ConfigurationExplanation
    type ConfigurationsListJson
    type ConfigurationsOptions
    type DoctorReport
    type DoctorStates
    type DoctorTool
    type EditContext
    type ExplainOptions
    type ExplainedSetting
    type Explanation
    type IgnoreFlags
    type IgnoreOptions
    type IgnoreTarget
    type InitFlags
    type InitJson
    type InstallCommandJson
    type LintRuleExplanation
    type OptionDefinition
    type PathExplanation
    type PushInput
    type PushReport
    type RawInput
    type ReasonFlags
    type RemoveOptions
    type ReportOptions
    type RevisionCheck
    type RevisionCheckResult
    type RevisionSource
    type ScanCategory
    type ScanInput
    type ScanReport
    type ScanSection
    type ScopeFlags
    type SetOptions
    type SettingExplanation
    type SettingReasonContext
    type SettingScope
    type SettingsEditContext
    type SettingsEditOptions
    type SettingsEditReport
    type SettingsListJson
    type UnsetOptions
types/configurations/framework.ts
    type AssetGlobImport
    type AssetSource
    type PurgecssConstructor
    type PurgecssRequest
    type SiteBuild
    type SitemapUrls
types/configurations/general.ts
    type AllowedPackage
    type CommitMessage
    type FindingPlace
    type FormatOverride
    type FormatSettings
    type LockedPackage
    type PathIndex
    type ProseRoute
    type ProseRouteBatch
    type ScopeFormat
    type SuppressionSyntax
    type TaskNames
    type Weakening
    type WrittenFormat
types/configurations/infrastructure.ts
    type ComposeDocuments
    type ComposeFiles
    type ComposeMatch
    type DockerIgnoredSource
    type ImageFinding
    type Mount
    type NginxMounts
    type WorkflowShapeMatch
types/configurations/javascript.ts
    type BlockWriter
    type CodeLanguage
    type ComponentElement
    type ComponentParser
    type ConfigurationBlocks
    type ConfigurationScopeBlocks
    type EslintBlock
    type EslintBlockBuilder
    type EslintBlockFields
    type EslintBoundaryFile
    type EslintBoundaryPolicy
    type EslintCall
    type EslintCallArgument
    type EslintFileGroups
    type EslintFileMatcher
    type EslintFileWriter
    type EslintFiles
    type EslintGlobals
    type EslintLanguageRules
    type EslintPlugins
    type EslintPresetSource
    type EslintReference
    type EslintRuleBlock
    type EslintRuleContext
    type EslintRuleModule
    type EslintRuleOptionBlock
    type EslintRuleOptions
    type EslintRuleReport
    type EslintRuntime
    type EslintScope
    type EslintSettings
    type EslintUnicornPlugin
    type JavascriptBlock
    type ListCounts
    type ListedPlugins
    type PathExpressions
    type PlannedEslintBlock
    type PlannedEslintFile
    type PluginRuleBlock
    type ScopeBoundaries
    type ScopeEslintSettings
    type ScopeOverride
    type SelectorBlock
    type SelectorPaths
    type SvelteAttribute
    type VueAttribute
types/configurations/language.ts
    type BashCommandForm
    type BodyCopy
    type CopiedBodies
    type CoverageOutput
    type CoverageRun
    type DeptryProject
    type FenceParser
    type FenceSyntaxError
    type FormatFenceParser
    type GrammarFenceParser
    type LayoutFinding
    type MarkdownlintFormatterInput
    type MarkupAttribute
    type PostgresRange
    type PydoclintOptions
    type PythonDocstringStyle
    type RowsFromClause
    type ScriptFile
    type SqlReplacement
    type SqlfluffFindingPlace
    type SqlfluffInput
    type SqlfluffSource
    type StylelintComponent
    type SwiftBuildOutput
    type SwiftBuildPaths
    type SwiftBuildPlan
    type SwiftBuildSetup
    type TsconfigProject
    type YamlAnchorToken
    type YamlFinding
types/configurations/library.ts
    type MessageFiles
    type ParsedMessage
types/configurations/naming.ts
    type BannedWord
    type CategoryLimits
    type CheckedIdentifier
    type CompiledException
    type FileIdentifiers
    type FileNames
    type FileNaming
    type Identifier
    type IdentifierRead
    type NamedCategory
    type NamedFile
    type NamingCase
    type NamingException
    type NamingSettings
    type ParsedNamingLanguageFields
    type PathContainer
    type SqlName
types/configurations/platform.ts
    type FunctionEntrypoint
    type SupabaseProjectFile
types/configurations/postgres.ts
    type CheckConstraint
    type CheckFunction
    type CheckedName
    type CommentLine
    type DatabaseFunction
    type DatabasePolicy
    type DatabaseRole
    type ForeignKey
    type FunctionBody
    type FunctionClause
    type FunctionDefinition
    type FunctionGrant
    type FunctionHeader
    type FunctionMove
    type InsertedRows
    type LayoutFormat
    type Location
    type Migration
    type MigrationBanner
    type MigrationLayout
    type MigrationRead
    type MigrationSection
    type MigrationSectionName
    type MigrationSession
    type MigrationSnapshot
    type MigrationStatement
    type MutableSchema
    type OuterComment
    type Paragraph
    type PostgresLayoutFinding
    type PublicCallDefaults
    type RenamedDeclaration
    type RewriteCompare
    type Schema
    type SchemaAlterations
    type SchemaState
    type SearchPathKind
    type SearchedText
    type Sections
    type SecurityOrder
    type ShapeContext
    type SourceLine
    type SplitGrant
    type SqlList
    type StatementApplier
    type StatementClauses
    type TableCalls
    type TableEntry
    type TableIndex
    type UnwrappedExpression
    type WrittenConstraint
    type WrittenLists
types/configurations/shared.ts
    type ConfigBuilder
    type ConfigOwner
    type ConfigText
    type DetectedTableBuilder
    type GeneratorOutput
    type GeneratorRun
    type IgnoreSection
    type IgnoreSyntax
    type LayoutEdit
    type PlannedConfig
    type RuleOptionsRun
    type SourcedConfig
    type SqlStatementVisitors
    type TypeScriptReferenceCopy
types/configurations/structure.ts
    type FolderChild
    type ImportOwners
    type ImportRuleLookup
    type ParsedSource
    type SwiftDeclarations
    type TopLevelFunction
types/engine.ts
    type BuiltInCheck
    type BuiltInCheckResult
    type BuiltInFix
    type CheckCode
    type CheckDescription
    type CheckFinding
    type CheckGeneration
    type CheckProgress
    type CheckResult
    type CheckRun
    type CheckRunOptions
    type CheckSession
    type CheckState
    type CheckStatus
    type CheckToolOptions
    type CommandArgument
    type CommandBatch
    type CommandCheckOptions
    type CommandFix
    type CommandLaunch
    type CommandLine
    type CommandLineOutput
    type CommandRun
    type CommandSetup
    type ConfigGeneration
    type CopyPaths
    type CopyPlan
    type DeclarationDependencies
    type Finding
    type FinishedRun
    type FixReport
    type FixResult
    type FixRounds
    type FixRun
    type FixerPlannedCheck
    type OsvPackage
    type OutputCheck
    type OutputParser
    type ParsedFindings
    type ParsingCheck
    type PlanAfterFixes
    type PlanInventory
    type PlanOptions
    type PlannedCheck
    type PrerequisiteFailure
    type PrettierPlugin
    type ReportedTypo
    type RevisionCopy
    type RevisionDependencies
    type Run
    type RunOptions
    type RunReport
    type RunResult
    type RunSelection
    type ScopePlanContext
    type SessionOptions
    type SettingReader
    type ShippedPlannedCheck
    type Skip
    type SkipCause
    type StageFilter
    type StaleFile
    type Substitutions
    type ToolOutput
    type ToolProcessResult
types/generation.ts
    type ActionPin
    type AgentsBlockContent
    type BuiltConfig
    type Carryover
    type CarryoverInput
    type CarryoverRow
    type CarryoverSection
    type CiReference
    type ComparedRules
    type ConfigBuildState
    type ConflictSearch
    type ConflictingConfigs
    type DetectionSummary
    type FormatSearch
    type FormatSources
    type FrozenLockfile
    type GeneratedFilesReport
    type GeneratedWritePlans
    type GitlabJob
    type InitFileRow
    type InitOptions
    type InitPlan
    type InitScan
    type JobCommand
    type LeftOutSetting
    type MarkdownlintConfig
    type OwnedConfig
    type OwnedSourceFile
    type Pipeline
    type PlannedInit
    type PlannedPointerField
    type PlannedSettings
    type PrettierOptions
    type PrettierScripts
    type PrettierStyle
    type PrintedRules
    type RuffOptions
    type RuffRuleInput
    type RuffRules
    type RuleComparison
    type RuleFile
    type RuleFileSection
    type RuleRead
    type RuleState
    type RuleTable
    type SettingsDraft
    type SettingsPlanInput
    type Template
    type ToolCarryoverInput
    type UsedNames
    type WrittenTable
    type WrittenTables
types/global.d.ts
    type GlobalMeta
types/main.ts
    type CheckReference
    type CliReference
    type CommandHelp
    type CommandReference
    type ConfigurationReference
    type InvalidValue
    type JsonField
types/manifests.ts
    type Check
    type CheckOutput
    type Config
    type ConfigTargets
    type Configuration
    type ConfigurationCheck
    type Group
    type InstallerPin
    type LimitCheck
    type ManifestSource
    type MiseInstaller
    type ParsedManifest
    type RequirementWalk
    type RuleFileReference
    type ShippedRuleFile
    type Tool
    type ToolInstallers
    type VersionedInstaller
    type WrittenConfiguration
types/npmcli.d.ts
    Config.constructor(options)
    Config.load()
    Config.validate()
    type Config
types/parsers.ts
    type BashForm
    type BlankedSql
    type BodySource
    type BodyStatement
    type BodyText
    type CodeBlock
    type CodeFence
    type CommandCall
    type CommentParser
    type ComponentBlock
    type ComposeDeclaration
    type Dependencies
    type DependencyFile
    type DependencyFileParser
    type DependencySections
    type DirectiveScan
    type DockerInstruction
    type DockerignorePattern
    type EditableFile
    type EditorconfigSection
    type EnvironmentImports
    type EnvironmentKind
    type EnvironmentNames
    type EnvironmentReference
    type FoundLockfile
    type GrammarName
    type GrammarSourceFiles
    type HeaderBlock
    type KeyPath
    type LocatedImport
    type LockedTarball
    type LockfileName
    type MarkdownNode
    type MatchedToken
    type NumberedLine
    type PackageJson
    type ParseCache
    type Parsed
    type ParsedHeadersFile
    type ParsedLanguage
    type ParsedPbxproj
    type ParsedTsconfig
    type ParserGrammars
    type PbxElement
    type PlacedQuery
    type PlpgsqlCatch
    type PlpgsqlFunction
    type PlpgsqlSource
    type PlpgsqlStatement
    type PlpgsqlVariable
    type PositionedYaml
    type PostgresToken
    type ProjectBuildSettings
    type ProjectBuildTarget
    type ProjectSources
    type ProjectTokens
    type ProseLine
    type Pyproject
    type PythonDependency
    type PythonFiles
    type PythonFunction
    type PythonModule
    type PythonSearch
    type ReaderNames
    type Removal
    type ScriptFunction
    type ScriptSyntax
    type ScriptTemporaryPaths
    type SitemapLocation
    type SourceComment
    type SourceFiles
    type SourceRange
    type SourceTree
    type SqlFile
    type SqlNodeFields
    type SqlReference
    type SqlStatement
    type SqlToken
    type StandardBody
    type StatementNode
    type SwiftMemberCall
    type SwiftModule
    type TargetFolder
    type TemporaryPath
    type TomlAnchoredComment
    type TomlBlock
    type TomlComment
    type TomlCommentMove
    type TomlCommentNode
    type TomlComments
    type TomlDocument
    type TomlKeyValue
    type TomlKind
    type TomlLocation
    type TomlPathNode
    type TomlSyntax
    type TomlTableOptions
    type TomlTablePositions
    type TomlTextChunk
    type TomlValue
    type TranslationMessage
    type TrapCleanup
    type TrapScript
    type TypeScriptProject
    type UvLockfile
    type XcodeProject
types/repository.ts
    type AttributePattern
    type ChangedPaths
    type CiProvider
    type CommandSearch
    type Comparison
    type ConfigurationChoices
    type ConfigurationEvidence
    type ConfigurationOrigin
    type ConfigurationRequest
    type ConfigurationSelection
    type ConflictingConfig
    type DetectionEvidence
    type FileClassification
    type FileKind
    type FileKindRules
    type FileTags
    type GeneratedPathRule
    type GitEnvironment
    type GitFile
    type GitIndexFile
    type GitLookup
    type GitStream
    type GitignoreMatcher
    type JsonValue
    type LintCommand
    type LintCommandPackage
    type LintCommandPlace
    type LintCommandSearch
    type ListedFile
    type ManagedKeys
    type MergeBase
    type MiseFile
    type MisePin
    type PackageManager
    type PackageManagerCommand
    type PackageManagerField
    type PackageManagerPin
    type ProposedConfigurations
    type PushBaseSearch
    type PushLine
    type PushRevision
    type PushSearch
    type PushedRevisions
    type ReplacementRequest
    type Repository
    type RepositoryHooks
    type RepositoryListing
    type RepositoryReadOptions
    type RepositorySetup
    type Revision
    type ScopeContents
    type ScopeFolder
    type SelectionScope
    type SetupReference
    type StartRunner
    type ToolPackageManagerName
    type TrackedFile
    type TreeStatus
    type UntrackedFiles
    type WritePlan
    type WrittenPackageManager
types/settings.ts
    type AcceptedSettingValues
    type AvailableSettings
    type CommandCheck
    type Defined
    type DetectedScopes
    type EditedSettings
    type IgnoreRecord
    type IgnoreRemoval
    type IgnoreSelector
    type ImportExtensionStyle
    type ImportRule
    type InheritedSetting
    type InheritedValue
    type LanguageLimitField
    type LanguageLimitSchemas
    type Level
    type NamingCategory
    type ParsedSettingValue
    type ParsedSettings
    type ParsedTools
    type PathVisitor
    type ReasonRequirement
    type ReasonedFieldDefinition
    type ReasonedFieldDefinitions
    type ReasonedFields
    type ReasonedValue
    type RemovedConfiguration
    type Scope
    type ScopeConfigurations
    type ScopeSettings
    type SelectedConfigurations
    type Setting
    type SettingDefault
    type SettingLanguage
    type SettingLocation
    type SettingMatch
    type SettingOrigin
    type SettingReference
    type SettingVariant
    type Settings
    type SettingsError
    type SettingsFailure
    type SettingsFile
    type SettingsTable
    type StructureSettings
    type TableSettings
    type TableValues
    type TaploLayout
    type TomlTable
    type ToolTableSchemas
    type UnselectedIgnore
    type WrittenKeyLookup
    type WrittenScopeTable
    type WrittenSetting
    type WrittenSettings
types/spdx.d.ts
    parse(expression)
types/system.ts
    type CancelableSpawnOptions
    type CanceledCommandJson
    type CommandFailureJson
    type CommandJson
    type CommandResult
    type ErrorCode
    type FileContents
    type Files
    type MissingKind
    type OutputState
    type PathBytes
    type ProcessEnd
    type ProcessTermination
    type ProcessTreeControl
    type ProcessTreeState
    type RunCache
    type RunningProcess
    type SpawnCompletion
    type SpawnOptions
    type SpawnResult
    type StdoutReader
    type TemporaryFolder
    type TextEdit
    type TextPosition
    type TextRange
types/tools.ts
    type ArchiveDownload
    type BrokenTool
    type DownloadSession
    type ExecutableList
    type ExecutableSearch
    type GeneratedFile
    type Generation
    type HookName
    type HookPlan
    type HookStatus
    type Host
    type InspectedTool
    type InstallResult
    type InstalledDependency
    type Lockfile
    type ManagedBlock
    type MiseBinPaths
    type MiseInstall
    type MiseToolPin
    type MiseTrust
    type NpmToolInstall
    type PackageManagerRequest
    type PackageManagerRun
    type PackagePin
    type PackagePins
    type ParsedToolVersion
    type ProcessFailure
    type PythonIndexSettings
    type PythonToolProject
    type RuleExplanation
    type RuleExplanationOptions
    type RuleExplanations
    type RuleToolSearch
    type ScopeCheck
    type Session
    type SessionBase
    type StaleLockfile
    type ToolAvailability
    type ToolFolderKind
    type ToolFolders
    type ToolInspection
    type ToolInstall
    type ToolLookupSession
    type ToolPackageManager
    type ToolProjectLockfileName
    type ToolProjectsInstall
    type ToolRelease
    type ToolRunOptions
    type ToolSearch
    type UvCommand
```

## Package scripts

`packages/cli/scripts`

```text
changelog.ts
    buildMaterial(version)
    formatBreaking(commits)
    formatChanges(commits)
    parseCommits(log)
    runGit(gitArguments)
    type Commit
    value BREAKING_PARAGRAPH
    value BREAKING_SUBJECT
    value CHANGE_SUBJECT
    value COMMIT_FORMAT
    value COMPARE_URL
    value FIELD_SEPARATOR
    value NO_SCOPE
    value RECORD_SEPARATOR
    value VERSION_PATTERN
    value root
    value run
notices.ts
    formatCredit({ author, repository })
    formatNotice(folder)
    main()
    readLicenseName(manifest)
    type Manifest
    value LICENSE_FILE
    value PACKAGE_FOLDER
pin-ages.ts
    readRelease(name, version)
    readReleases(pins)
    type PinRelease
    value LOOKUP_BATCH
    value cutoff
    value days
    value gspotPackages
    value pins
    value releases
    value run
    value young
```

## ESLint plugin

`packages/eslint-plugin/src`

```text
config/accessibility.ts
    value HEADER_SEPARATOR
    value HTML_ELEMENTS
    value LAYOUT_ROLES
    value MAXIMUM_COLUMN_SPAN
    value MAXIMUM_ROW_SPAN
    value TABLE_CELLS
    value TABLE_SECTIONS
config/assertions/evidence.ts
    value ASSERTION_CALLBACKS
    value ASSERTION_CALLEE
    value ASSERTION_DEPTHS
    value CHAI_TERMINALS
    value CHECKED_TEST_FRAMEWORKS
    value CHECKED_TEST_MODIFIERS
    value CHECKED_TEST_NAMES
    value CYPRESS_QUERIES
    value DONE_CALLBACKS
    value EVIDENCE_FRAMEWORKS
    value EXPECT_SETUP
    value GLOBAL_EXPECTS
    value GLOBAL_EXPECT_FRAMEWORKS
    value HTTP_EXPECTATIONS
    value HTTP_TESTING_MODULE
    value LITERAL_KINDS
    value NODE_TEST_NAME
    value PLAYWRIGHT_EXPECT
    value RUNNER_ASSERTION
    value SAFE_OPERANDS
    value SCRIPT_ASSERTIONS
    value SELECTOR_TEXT
    value STATEMENT_LINKS
    value STRING_CALLS
    value THEN_CALLBACK
    value TYPE_ASSERTION
config/assertions/matchers.ts
    value ASSERT_MESSAGE_INDEX
    value BARE_RECEIVERS
    value DEEP_MATCHERS
    value FRESH_PREDICATES
    value FRESH_VALUES
    value IDENTITY_STYLES
    value INVERTED_OPERATORS
    value JASMINE_SIZE_VERSION
    value JASMINE_VERSION_PACKAGES
    value LOCATOR_REFINEMENTS
    value LOCATOR_STATES
    value LOCATOR_VALUES
    value MATCHER_FAMILIES
    value MATCHER_TEMPLATES
    value NULLISH_KINDS
    value NUMERIC_MATCHERS
    value NUMERIC_NAME
    value OPEN_CATEGORIES
    value OPERAND_KINDS
    value STRICT_EQUALITY_OPERATORS
    value TEMPLATE_FIELD
    value TEXT_RECEIVER
    value THROW_EXPECTS
    value TYPE_CATEGORIES
    value VALUE_KINDS
config/assertions/styles.ts
    value ASSERTION_METHODS
    value ASSERTION_ROOTS
    value ASSERTION_WORDS
    value ASSERT_FUNCTION
    value CHAI_ASSERTION
    value CHAI_ASSERT_CHECKS
    value CHAI_COMPARISONS
    value CHAI_FRAMEWORKS
    value CHAI_PREDICATES
    value CYPRESS_ASSERTIONS
    value EXPECT_COMPARISONS
    value EXPECT_PREDICATES
    value EXPECT_ROOTS
    value EXPECT_STATIC_METHODS
    value EXPECT_STYLES
    value NODE_ASSERTION
    value NODE_ASSERT_CHECKS
    value ORDERED_ASSERTIONS
    value ORDERED_EXPECT_METHODS
    value UNCERTAIN_CHAI_PAIRS
config/aws.ts
    value ACCESS_CONTROL_PREFIX
    value ADDRESS_PEERS
    value ADD_METHOD
    value ADD_RESOURCE
    value ADMIN_PORTS
    value ALLOW_FROM
    value ALLOW_FROM_ANY_IPV4
    value ALL_PORTS
    value ALL_PROTOCOLS
    value ANY_PEERS
    value ANY_PRINCIPAL
    value ANY_PRINCIPALS
    value ARN_PRINCIPAL
    value BLOCK_ACLS_ONLY
    value BLOCK_PUBLIC_ACCESS
    value BLOCK_PUBLIC_ACCESS_KEYS
    value CDK_PROPS_POSITION
    value COMPUTE_INSTANCE
    value CONNECTION_OWNERS
    value DEFAULT_PORT_ANYWHERE
    value DEFAULT_PORT_FROM
    value EBS_VOLUME_CHECKS
    value EFS_CHECKS
    value ESCALATION_ACTIONS
    value ESCALATION_RESOURCE
    value GRANT_PUBLIC_ACCESS
    value INGRESS_RULE
    value JSON_PRINCIPAL_KEY
    value KMS_KEYS
    value METHOD_CHECKS
    value NO_AUTHORIZATION
    value OPEN_ADDRESSES
    value POLICY_CONSTRUCT_KEYS
    value POLICY_DOCUMENT_FROM_JSON
    value POLICY_FROM_JSON
    value POLICY_JSON_KEYS
    value POLICY_STATEMENT
    value POLICY_STATEMENTS_KEY
    value PORT_CONSTRUCT
    value PORT_RANGE
    value PRIVATE_SUBNETS
    value PUBLIC_ACCESS_CONTROLS
    value PUBLIC_NETWORK_CHECKS
    value PUBLIC_SUBNET
    value RDS_INSTANCE
    value RDS_KEYED_STORAGES
    value RDS_STORAGES
    value RESOURCE_CHAIN
    value RESOURCE_METHODS
    value REST_API
    value ROOT_RESOURCE
    value S3_BUCKET
    value S3_DEPLOYMENT
    value S3_TRANSPORT_CHECKS
    value S3_VERSIONING_CHECKS
    value SAGEMAKER_NOTEBOOK_CHECKS
    value SEARCH_DOMAINS
    value SEARCH_ENGINES
    value SECURITY_GROUP
    value SECURITY_GROUP_INGRESS
    value SINGLE_PORT
    value SNS_TOPIC_CHECKS
    value SQS_QUEUE_CHECKS
    value SUBNET_SELECTION_METHOD
    value TCP_PROTOCOLS
    value TCP_PROTOCOL_NAMES
config/collections.ts
    value ARRAY_CALLBACK_METHODS
    value ARRAY_FROM_METHOD
    value ARRAY_NAME
    value ARRAY_PROTOTYPE_NAMES
    value ARRAY_TYPE_NAMES
    value COLLECTION_TYPE_NAMES
    value ELEMENT_WRITE_OPERATORS
    value INDEX_OF_METHOD
    value KEY_WRITE_ARGUMENTS
    value READING_COLLECTION_METHODS
    value REDUCE_METHOD
    value VOID_TYPE
    value WRITING_COLLECTION_METHODS
config/comments.ts
    value BLANK
    value COMMENT_CODE
    value COMMENT_CODE_PATTERNS
    value COMMENT_DIRECTIVES
    value COMMENT_DOCUMENTATION
    value COMMENT_JSX_ATTRIBUTE
    value COMMENT_PARSER_OPTIONS
    value COMMENT_PARSE_ERRORS
    value DOCUMENTED_NODES
    value ESLINT_BLOCK_DIRECTIVE
    value ESLINT_LINE_DIRECTIVE
    value LEADING_COMMENT_LINE_BREAKS
    value LEADING_STAR
    value LINE_BREAK_GAP
    value STANDALONE_DOC_TAG
    value TOOL_DIRECTIVE_PREFIXES
    value TYPESCRIPT_DIRECTIVE
config/control-flow.ts
    value COMPLEX_TRY_STATEMENTS
    value DEFAULT_SWITCH_CASES
    value ERROR_CONSTRUCTOR_SUFFIX
    value INCREMENT_OPERATORS
    value LABEL_OWNERS
    value NEVER_TYPE
    value SMALL_SWITCH_CASES
    value SPLICE_METHOD
    value STEP_OPERATORS
    value SWITCH_CASES_OPTIONS_SCHEMA
config/cryptography.ts
    value CIPHER_FUNCTION
    value DIGEST_METHOD
    value HASH_FUNCTIONS
    value INSECURE_MODES
    value INSECURE_RANDOM_GENERATOR
    value JWT_FUNCTIONS
    value JWT_OPTIONS_ARGUMENT
    value KEY_PAIR_SELECTOR
    value MINIMUM_KEY_LENGTHS
    value MNEMONIC_FUNCTIONS
    value MODELESS_CIPHERS
    value NO_ALGORITHM
    value PLACEHOLDER_SECRET
    value PLACEHOLDER_SECRET_LENGTH
    value SECRET_ARGUMENTS
    value SECRET_PROPERTIES
    value SUBTLE_DIGEST
    value TRUNCATION_METHODS
    value WALLET_MODULES
    value WEAK_CIPHER_PREFIXES
    value WEAK_CURVES
config/functions.ts
    value ANY_TYPE
    value BARE_RETURN_BRANCH
    value BOOLEAN_UNION_MEMBERS
    value BOXED_STRING_NAME
    value BOXED_TYPE_NAMES
    value BRANCH_KEYS
    value CALL_NODES
    value CATCH_METHOD
    value CHAINED_USES
    value COMPARATOR_ARITY
    value CONSTRUCTOR_BODY_DEPTH
    value CRYPTO_ROUND_NAME
    value CRYPTO_STATE_SIZE
    value DECISION_NODES
    value DECISION_OPERATORS
    value DECLARATION_FILE
    value DEFAULT_FUNCTION_NESTING
    value DEFAULT_IDENTICAL_LINES
    value DIRECTIONAL_KEY
    value EARLY_EXIT_METHODS
    value EFFECT_CHILD_KEYS
    value EFFECT_ONLY_BRANCH
    value EFFECT_RETURN_BRANCH
    value EMPTY_RETURN_TYPES
    value EVENT_LISTENER_KEY
    value EXECUTABLE_DECLARATIONS
    value FUNCTION_NESTING_OPTIONS_SCHEMA
    value FUNCTION_TYPE_TEXT
    value HANDLING_PARENTS
    value IDENTICAL_FUNCTIONS_OPTIONS_SCHEMA
    value MINIMUM_RETURNS
    value NAMED_ARGUMENT_MINIMUM
    value NAMED_FUNCTION_SELECTOR
    value NON_EXECUTABLE_STATEMENTS
    value ONE_STATEMENT
    value PROMISE_NAME
    value PURE_METHODS
    value PURE_RECEIVER_SYMBOLS
    value REPLACE_METHOD
    value RETURN_DOC_TAGS
    value ROUTE_EXPORTS
    value ROUTE_MODULE
    value SANITATION_MEMBERS
    value SETTLE_ACTIONS
    value SETTLE_METHOD
    value SIDE_EFFECT_NODES
    value TEST_STRUCTURE_CALLS
    value TRANSPARENT_EXPRESSIONS
    value TRIVIAL_FUNCTION_OPTIONS_SCHEMA
    value TRIVIAL_FUNCTION_STATEMENTS
    value TRUE_TYPE
    value TYPED_VALUE_PARENTS
    value TYPE_DECLARATIONS
    value UNKNOWN_TYPE_NAMES
    value UNUSED_CALL_PARENTS
    value VALUE_CONTAINERS
config/logic.ts
    value BIGINT_ZERO
    value BINARY_FACTOR
    value BITWISE_JOINS
    value BITWISE_OPERATORS
    value COMPARISON_OPERATORS
    value CONDITION_PARENTS
    value DECIMAL_FACTOR
    value DECIMAL_LITERAL
    value EQUALITY_OPERATORS
    value FLOAT_ARITHMETIC_OPERATORS
    value FRACTION_MARKER
    value LOOSE_EQUALITY_OPERATORS
    value RANGE_OPERATORS
    value REPEATED_OPERATORS
    value UNIT_SHIFT_VALUES
config/networks.ts
    value ACCEPTED_RESULTS
    value ADDRESS_LITERAL_SELECTOR
    value ALLOWED_IP_ADDRESSES
    value ALLOWED_IP_PREFIXES
    value APPLICATION_HTTP
    value AUTHORITY_END
    value CERTIFICATES_CHECK
    value CLEAR_TEXT_CALL_CHECKS
    value CLEAR_TEXT_CONSTRUCT_CHECKS
    value CLEAR_TEXT_LISTENERS
    value CLEAR_TEXT_MESSAGES
    value EXEMPT_HOSTS
    value FTP_MODULE
    value HEXADECIMAL_OCTET
    value HEXADECIMAL_RADIX
    value IPV4_OCTETS
    value MAIL_SECURE_OPTIONS
    value MAIL_TRANSPORT
    value MAPPED_IPV4_PREFIX
    value NAMESPACE_HOSTS
    value NAMESPACE_PATHS
    value NETMASK_SUFFIX
    value OCTAL_OCTET
    value PROTOCOL_SEPARATOR
    value REQUIRED_TLS_FLAGS
    value SECURE_MAIL_PORT
    value SECURE_PROTOCOLS
    value SECURE_PROTOCOL_ALTERNATIVES
    value SENSITIVE_PORT_CHECK
    value TELNET_IMPORT
    value TELNET_REQUIRE
    value TLS_CHECKS
    value TLS_CONSTANTS_MODULES
    value TLS_OPTION_ARGUMENTS
    value TLS_VERSION_OPTIONS
    value WEAK_SSL_OPTION_ARGUMENTS
    value WEAK_TLS_VERSIONS
config/plugin.ts
    value BOOLEAN_TEXTS
    value DECIMAL_RADIX
    value DEPENDENCY_FIELDS
    value DRIVE_LETTER
    value FUNCTION_NODES
    value IMPORT_EQUALS_SELECTOR
    value IMPORT_SELECTOR
    value INEQUALITY_OPERATORS
    value MODULE_DECLARATION_NODES
    value MODULE_SEPARATOR
    value NODE_PREFIX
    value NUMERIC_SIGNS
    value NUMERIC_VALUE_TYPES
    value OCTAL_RADIX
    value PACKAGE_MANIFEST
    value PLUGIN_PREFIX
    value REPOSITORY_MARKER
    value REQUIRE_SELECTOR
    value TERMINATING_STATEMENTS
    value TRAILING_SLASH
    value TYPE_ASSERTION_NODES
    value UNBOUNDED_VERSIONS
    value UNDEFINED_NAME
    value UNTYPED_TYPES
    value UNWRAPPABLE_NODES
    value VERSION_ALTERNATIVES
    value VERSION_NUMBER
    value VERSION_OPERATORS
    value VERSION_PATTERN
    value VERSION_SIZE
    value VERSION_SPACES
    value VERSION_WILDCARD
    value VOLATILE_CALLS
config/react.ts
    value CACHING_HOOK
    value CLASS_OUTPUT_METHOD
    value COMPONENT_DECLARATION
    value COMPONENT_NAME
    value JSX_NODE_PREFIX
    value LEAKING_TYPES
    value NATIVE_LEAKING_TYPES
    value REACT_CLASS
    value REACT_REF_HOOK
    value REACT_STATE_HOOK
    value READONLY_MAPPED
    value READONLY_MEMBER
    value READONLY_UTILITY
    value REF_GUARD
    value SPACES
    value STATEFUL_FUNCTION_NAME
    value TIMER_FUNCTION
    value TIMER_WORDS
config/regex.ts
    value ANCHOR_KINDS
    value ANCHOR_PAIR
    value CHOICE_BASE
    value DEFAULT_REGEX_COMPLEXITY
    value DISTINCT_SUBJECTS
    value EMPTY_STRING_TEXTS
    value ENDING_PAIR
    value EXEC_METHOD
    value GROUPS_PROPERTY
    value INDICES_PROPERTY
    value LOOKAROUND_KINDS
    value LOOP_STATEMENTS
    value MATCH_METHODS
    value REGEXP_CONSTRUCTOR
    value REGEX_COMPLEXITY_OPTIONS_SCHEMA
    value STATEFUL_REGEX_METHODS
    value STRING_PATTERN_METHODS
config/security.ts
    value CHMOD_METHODS
    value ESCAPING_CALLS
    value ESCAPING_CONSTRUCTIONS
    value EVAL_FUNCTIONS
    value EXPLICIT_COMMAND
    value FILE_MODE_CONSTANTS
    value FILE_MODE_MODULE
    value MUSTACHE_ESCAPE
    value MUSTACHE_GLOBAL
    value OTHERS_MASK
    value PATH_COMMAND_METHODS
    value PUBLIC_TEMPORARY_FOLDERS
    value SCRIPT_URL
    value SQL_BUILDING_METHODS
    value SQL_FUNCTIONS
    value TEMPLATE_FUNCTIONS
    value TEMPORARY_ENVIRONMENT_VARIABLES
    value UMASK_FUNCTION
    value WINDOWS_TEMPORARY_FOLDERS
    value XML_PARSERS
config/servers.ts
    value ALLOW_ORIGIN_HEADER
    value AUTHENTICATE_FUNCTION
    value BODY_LIMIT_OPTIONS
    value BODY_PARSER_MODULE
    value BODY_SCHEMA_PARSERS
    value COMMAND_FUNCTION
    value COMMAND_INTERPRETERS
    value COOKIE_SECURITY_FLAGS
    value COOKIE_SESSION_MODULE
    value COOKIE_SET_OPTIONS_POSITION
    value CROSS_ORIGIN_MODULE
    value CSRF_CHANGING_METHODS
    value CSRF_MODULE
    value CSRF_SAFE_METHODS
    value DEBUG_MIDDLEWARE
    value DISABLED_SECURITY_HEADERS
    value EXPRESS_MODULE
    value EXPRESS_ROUTE_METHODS
    value FILE_FUNCTION
    value FILE_METHODS
    value FORMIDABLE_MODULE
    value INJECTED_APPLICATION
    value JSON_BODY_READ
    value MIDDLEWARE_METHOD
    value MIDDLEWARE_SELECTOR
    value MINIMUM_HSTS_AGE
    value MULTER_MODULE
    value NUMBER_CONVERTERS
    value OUTBOUND_FUNCTIONS
    value POWERED_BY_ARGUMENT_COUNT
    value POWERED_BY_FACTORIES
    value POWERED_BY_HEADER
    value POWERED_BY_MIDDLEWARE
    value REGENERATE_METHOD
    value REQUEST_FIELDS
    value REQUEST_NAMES
    value REQUEST_READERS
    value RESPONSE_CALL_ARGUMENT_COUNT
    value RESPONSE_NAMES
    value RESPONSE_TARGETS
    value ROUTE_CALLBACK_POSITION
    value SCHEMA_PARSERS
    value SERVER_FUNCTION
    value SESSION_MIDDLEWARES
    value SIZE_DEFAULTS
    value SIZE_LIMITS
    value SIZE_TEXT
    value SIZE_UNITS
    value SQL_METHODS
    value STATIC_MIDDLEWARE
    value UNSAFE_REFERRER_POLICIES
    value UPLOAD_MESSAGES
config/structure.ts
    value BARREL_DECLARATIONS
    value DECLARING_DEFAULT_EXPORTS
    value DEFAULT_BOUNDARY_FOLDERS
    value IMPORT_BOUNDARY_OPTIONS_SCHEMA
    value INDEX_BASENAMES
    value INDEX_EXPORTS
    value LOCAL_PREFIXES
    value MODULE_MOCK_METHODS
    value PACKAGE_NAME
    value PUBLISHED_PATH_FIELDS
    value REEXPORT_MODES
    value RELATIVE_SPECIFIER
    value RESOURCE_QUERY
    value RESTRICTED_SYNTAX_OPTIONS_SCHEMA
    value TRIVIAL_FILE_OPTIONS_SCHEMA
    value WORKSPACE_PROTOCOL
config/testing.ts
    value ALL_QUERY_METHOD
    value ASYNC_SUITE_FRAMEWORKS
    value ASYNC_SUITE_MODIFIERS
    value CALL_STEP
    value CONCRETE_TEST_MODIFIERS
    value CYPRESS_ACTIONS
    value DEBUG_METHODS
    value EARLY_RETURN_FRAMEWORKS
    value EARLY_RETURN_GUARD
    value EARLY_RETURN_MODIFIERS
    value EARLY_RETURN_OFF_FRAMEWORKS
    value EXCLUSIVE_TEST_NAMES
    value EXPLANATION_LETTER
    value JASMINE_PACKAGES
    value MARKED_TEST_MODIFIERS
    value MAXIMUM_TIMER_DELAY
    value MOCHA_CONSTRUCTS
    value MOCHA_SKIPPED_CALLS
    value PLAYWRIGHT_ACTIONS
    value PLAYWRIGHT_LOCATOR
    value PLAYWRIGHT_SUITE_MODES
    value PLAYWRIGHT_TEST_MODIFIERS
    value PRESENCE_MATCHERS
    value QUERY_ASSERTION
    value QUERY_METHOD
    value REMOVAL_CALLBACK
    value RUNNING_TEST_MODIFIERS
    value SIMILAR_TEST_FRAMEWORKS
    value SIMILAR_TEST_LIMITS
    value SIMILAR_TEST_NAMES
    value SKIPPED_TEST_CALLS
    value SKIP_FRAMEWORKS
    value TABLE_CALL
    value TABLE_FRAMEWORKS
    value TABLE_TEST_NAMES
    value TESTING_LIBRARY_DEBUGGERS
    value TESTING_LIBRARY_MODULES
    value TEST_AFTER_HOOK_NAMES
    value TEST_CALL_FRAMEWORKS
    value TEST_DECLARATIONS
    value TEST_FILE_EXTENSIONS
    value TEST_FILE_MARKERS
    value TEST_FILE_PATTERN
    value TEST_FOLDERS
    value TEST_FRAMEWORKS
    value TEST_KINDS
    value TITLED_TEST_DECLARATIONS
    value VITEST_MOCK_RECEIVERS
config/types.ts
    value ABSORBING_TYPES
    value ALIAS_MEMBER_LIMIT
    value ALIAS_USE_LIMIT
    value BOOLEAN_NAME
    value EMPTY_TYPE_NAMES
    value INTERFACE_DECLARATION
    value LIBRARY_PATH
    value LITERAL_UNION_MEMBERS
    value LITERAL_UNION_SIZE
    value NULLISH_TYPE_KEYWORDS
    value READONLY_STATIC_FILES
    value REDUNDANT_TYPE_KEYWORDS
config/utilities.ts
    value AXIOS_CANCEL_TOKEN
    value AXIOS_CONFIG_POSITIONS
    value AXIOS_DEPRECATIONS
    value CALLBACK_METHODS
    value CLONE_ADVICE
    value DEEP_CLONE_NAMES
    value JQUERY_GLOBALS
    value JQUERY_METHODS
    value JQUERY_ORIGINS
    value LIBRARY_NAMES
    value MEMOIZE_FUNCTIONS
    value METHOD_NAMES
    value MUTATING_CALL
    value NATIVE_REPLACEMENTS
    value NESTED_MEMBER_DEPTH
    value PATTERN_TEXT
    value SEARCH_METHODS
    value SHALLOW_CLONE_NAMES
    value SHORTHAND_ITERATEES
    value STRING_INCLUDES
    value STRUCTURED_CLONE_NAME
    value UTILITY_LIBRARIES
config/variables.ts
    value ARGUMENTS_NAME
    value BUILTIN_GLOBALS
    value IMMEDIATE_RETURN_DECLARATION
    value LOOP_BODY_PARENTS
    value MAGIC_NUMBER_OPTIONS_SCHEMA
    value RESERVED_DECLARATION_NAMES
    value SHADOWING_EXCEPTIONS
    value TABLE_CONSTRUCTORS
    value TRANSPOSED_UNARY_OPERATORS
    value UPSTREAM_RULE
config/vue.ts
    value GUARD_TESTS
    value VUE_CLASS_BASE
    value VUE_CLASS_DECORATORS
    value VUE_DEFINE_COMPONENT
    value VUE_ON_UPDATED
    value VUE_OPTION_PROPERTIES
    value VUE_PACKAGE
    value VUE_PROPERTY_DECORATORS
    value VUE_REACTIVE
    value VUE_REF
    value VUE_THREE
config/web.ts
    value ADD_LISTENER_SELECTOR
    value ALIASED_PATH
    value ALLOWED_ENVIRONMENT_NAMES
    value ANY_TARGET_ORIGIN
    value CLIENT_DIRECTIVE
    value CLIENT_ENVIRONMENT_OPTIONS_SCHEMA
    value COMPARED_EVENT_DEPTH
    value COMPARED_ORIGIN_DEPTH
    value CREATE_SCRIPT_SELECTOR
    value DANGEROUS_TAGS
    value DANGEROUS_URI_ATTRIBUTES
    value DOM_LIBRARY_FILE
    value ENVIRONMENT_GETTER
    value ENVIRONMENT_HOSTS
    value ENVIRONMENT_PROPERTY
    value EVENT_LISTENER_ATTRIBUTE
    value JQUERY_EVENT_MEMBER
    value LIST_FORMAT
    value MESSAGE_EVENT
    value MESSAGE_LISTENER_PROPERTY
    value NO_OPENER_FEATURE
    value ON_MESSAGE_SELECTOR
    value ORIGIN_MEMBER
    value POST_MESSAGE_SELECTOR
    value PUBLIC_PREFIXES
    value REMOTE_PREFIXES
    value SANITIZER_BYPASS_METHODS
    value SANITIZE_BOOLEAN_OPTIONS
    value SANITIZE_CONFIG_ARGUMENT
    value SANITIZE_FUNCTIONS
    value SANITIZE_LIST_OPTIONS
    value SCRIPT_TYPE
    value SERVER_DIRECTIVE
    value SERVER_ONLY_MODULE
    value URI_PATTERN_OPTION
    value VERSIONED_PATH
    value VITE_ENVIRONMENT_NAMES
    value WEB_URL
    value WINDOW_FEATURES_ARGUMENT
    value WINDOW_MEMBERS
    value WINDOW_OPEN_SELECTOR
    value WINDOW_RECEIVERS
    value WINDOW_TOKEN
language/checker.ts
    getTypeCategory(types, type)
    getTypes(context)
    getTypes.get(node)
    isThenable(types, node)
language/expressions.ts
    getExpressionValue(node, source, seen?)
    getLiteralValue(node, source)
    getOptionProperties(node, source, seen?)
    getOptionValue(options, key, source)
    getStaticString(node, source)
    isDynamicString(node)
    listArgumentValues(values, source, seen?)
    listInitialElements(node)
    listOptionLiterals(node, source, positions)
language/functions.ts
    findFunction(node, source)
    getFunctionNode(node)
    getLocalFunction(node, source)
    listFunctionAncestors(node, source)
    listReturnedValues(fn, source)
language/html-tables.ts
    buildCell(cell, block, rowSpan)
    buildTableGrid(table)
    fillColumns(row, columns)
    getCellName(child)
    getSpan(cell, name, maximum)
    getTableChild(child, block)
    getTableElement(child, block)
    isLayoutTable(element)
    listRowCells(row, block)
    listSpannedCells(cell, block)
    listTableRows(container, block)
    placeRow(row, columns)
    placeRows(rows)
language/jsx.ts
    getAttribute(element, name)
    getAttributeValue(value)
    getElementName(name)
    normalizeLiteral(value)
language/modules.ts
    buildSourceVisitors(checkSource)
    buildSourceVisitors.[IMPORT_EQUALS_SELECTOR]({ expression })
    buildSourceVisitors.[IMPORT_SELECTOR]({ source })
    buildSourceVisitors.[REQUIRE_SELECTOR](call)
    getBoundModule(node, source, seen)
    getCalledModule(node, source, seen)
    getDestructuredName(identifier, module)
    getImportSpecifier(node, module)
    getImportedName(node, source, seen)
    getInnerModule(value, source, seen)
    getMemberModule(node, source, seen)
    getMemberProperty(node, source)
    getModuleName(node, source, seen?)
    getQualifiedName(node, source)
    getRequiredModule(node)
    listImportedModules(source)
    value importCache
language/packages.ts
    listManifestFolders(context)
    listManifestPaths(context)
    readManifest(path)
    readManifestDependencies(path)
    readPackageFacts(context)
    value manifestCache
language/paths.ts
    findPathInFolder(folder, path)
    getRootFolder(context)
language/regex.ts
    buildRegexVisitors(check, source)
    buildRegexVisitors.inspect(node)
    getConstructorSource(node, source)
    getRegex(node, source)
language/syntax.ts
    getMemberRoot(node)
    getNextStatement(node)
    hasSameTokens(first, second, source)
    isTypeAlias(node)
    listBodyNodes(root, source)
    listChildren(node, visitorKeys)
    listCounterUpdates(update)
    listSiblingStatements(statement)
    unwrapExpression(node)
    value isModuleDeclaration
    value isUnwrappable
language/variables.ts
    findAssignedVariable(node, source)
    findMemberAssignment(node, source)
    getAssignedValue(variable)
    getOutermostMember(node)
    getStoredValue(reference, source)
    isAlias(node, scope)
    isGlobalName(node, name, source)
    isMemberWrite(member)
    listLocalVariables(source)
language/versions.ts
    buildCeiling(numbers, kind)
    bumpVersion(numbers, kind)
    compareVersions(left, right)
    getCeiling(comparator)
    isVersionAllowed(range, minimum)
    isVersionRequired(range, minimum)
    parseComparator(comparator)
libraries/assertions.ts
    getAssertChecks(name, styles)
    getAssertReceiver(callee)
    getChaiCall(node, styles)
    getChaiChain(node)
    getChaiPredicate(node)
    getCheckedCall(node, checks, report, values)
    getCypressCall(node, styles, source)
    getCypressChecks(chainer)
    getExpectAssertion(node, style)
    getExpectCall(node)
    getParameterOwner(node, source)
    getReceivedValue(node)
    isGlobalExpect(node, source)
    isNodeTestAssertion(node, source)
    isRunnerAssertion(node, name, styles, source)
    readAssertion(node, context)
    readAssertionKind(node, context)
    readAssertionStyles(context)
    value styleCache
libraries/aws.ts
    buildCdkTableVisitor(context, table, messageIds)
    buildCdkTableVisitor.NewExpression(node)
    checkCdkValue(source, target, check)
    getCdkArgument(source, result, position)
    getCdkName(source, node)
    getCdkProperty(source, result, key)
    getCdkPropertyTarget(source, child, key)
    getCdkResult(source, node)
    getPathStep(source, child, path, check)
    isAllowed(source, policy)
    isEmptyValue(node)
    isInvalidLiteral(value, check)
    isInvalidName(source, value, check)
    isUnresolved(source, node)
    listAllowStatements(source, node)
    listCdkIssues(source, node, check)
    listCdkStrings(source, result)
    listCdkTableIssues(source, node, table)
    listChildTargets(source, value, target)
    listDocumentStatements(source, document)
    listLiteralTargets(source, target, seen?)
    listPathTargets(source, target, path, check)
libraries/cryptography.ts
    getCallText(node, source)
libraries/react.ts
    getOwnerName(node)
    getStateDeclaration(node, source)
    getStateHook(identifier, source)
    isNamedFunction(node, pattern)
libraries/testing.ts
    getCalleeChain(callee)
    getCalleeName(callee, source)
    getImportedOrigin(definition)
    getMarkedTestCall(node, source)
    getOrigin(base, source)
    getRequiredOrigin(definition)
    getTestCall(node, source)
    isCypressChain(node, source)
    isFrameworkImported(context, frameworks)
    isFrameworkListed(context, frameworks)
    isFrameworkModule(module, frameworks)
    isLibraryName(node, name, source)
    isPlaywrightSuite(node)
    isTableTest(call, context)
    isTestRelatedPath(path)
    listCalleeSteps(callee)
    readTestTable(node, context)
    selectFramework(context, frameworks)
libraries/vue.ts
    isVueThreeUsed(context)
plugin.ts
    selectLevelRules(levels)
    value configPlugins
    value plugin
    value rules
registry/language-topics.ts
    value LANGUAGE_TOPICS
registry/topics.ts
    indexRules(rules)
    value TOPICS
rule.ts
    value createRule
rules/accessibility/embed-alternative-text.ts
    embedAlternativeText.create(context)
    embedAlternativeText.create.JSXElement(node)
    hasVisibleChildren(children)
    isHiddenElement(element)
    value embedAlternativeText
rules/accessibility/no-table-as-layout.ts
    noTableAsLayout.create(context)
    noTableAsLayout.create.JSXOpeningElement(node)
    value noTableAsLayout
rules/accessibility/table-header-reference.ts
    listBlocks(grid)
    listHeaderIds(cells)
    listHeaderIssues(grid)
    tableHeaderReference.create(context)
    tableHeaderReference.create.JSXElement(node)
    value tableHeaderReference
rules/accessibility/table-header.ts
    hasHeaderLine(grid)
    isSkippedTable(table)
    tableHeader.create(context)
    tableHeader.create.JSXElement(node)
    value tableHeader
rules/assertions/no-constant-assertions.ts
    getComparisonFinding(assertion, source)
    getIdentityFinding(assertion, source)
    getPredicateFinding(assertion, source)
    getValue(node, source)
    isEqualValue(left, right, assertion)
    isPredicateMet(assertion, value)
    noConstantAssertions.create(context)
    noConstantAssertions.create.'CallExpression, MemberExpression'(node)
    value noConstantAssertions
rules/assertions/no-cypress-then-assertions.ts
    getAssertionUse(expression, scope, source)
    getCallKind(node, kinds)
    getDeclarationUse(statement, scope, source)
    getLeafKind(node, kinds)
    getSafeKind(node, kinds)
    getThenCall(body)
    hasYieldedReference(node, yielded, source)
    isAssertionBody(body, parameter, source)
    isQueryChain(node, source)
    isReference(node)
    isRetriedQuery(node, source)
    isSafeArgument(argument, { isSelector, source })
    listChain(node)
    noCypressThenAssertions.create(context)
    noCypressThenAssertions.create.[THEN_CALLBACK](body)
    noCypressThenAssertions.create.[THEN_CALLBACK].fix(fixer)
    value noCypressThenAssertions
rules/assertions/no-incomplete-assertions.ts
    getIncompleteAssertion(node)
    getNext(node)
    isAssertionChain(node, roots)
    isAssertionRoot(node, roots)
    isExpectCall(node)
    isExpectStatic(node)
    listIncompleteAssertions(node)
    noIncompleteAssertions.create(context)
    noIncompleteAssertions.create.ExpressionStatement({ expression })
    value noIncompleteAssertions
rules/assertions/no-inverted-assertions.ts
    getAssertArguments(node)
    getExpectArguments(node)
    noInvertedAssertions.create(context)
    noInvertedAssertions.create.CallExpression(node)
    noInvertedAssertions.create.CallExpression.fix(fixer)
    value noInvertedAssertions
rules/assertions/no-mismatched-assertion-types.ts
    getCategories(types, type)
    getIncompatibility(types, received, expected)
    isStable(node, types, patched, source)
    noMismatchedAssertionTypes.create(context)
    noMismatchedAssertionTypes.create.'AssignmentExpression[operator="="][left.type="MemberExpression"][right.type=/^(?:Arrow)?FunctionExpression$/]'(node)
    noMismatchedAssertionTypes.create.CallExpression(node)
    value noMismatchedAssertionTypes
rules/assertions/no-misplaced-assertions.ts
    getPlacement(node, source)
    getStatement(node)
    isStatementLink(parent, child)
    noMisplacedAssertions.create(context)
    noMisplacedAssertions.create.'Program:exit'()
    noMisplacedAssertions.create.CallExpression(node)
    trackAssertion(node, context, state)
    value noMisplacedAssertions
rules/assertions/no-self-comparing-assertions.ts
    getChain(node)
    listAssertArguments(node)
    listChainArguments(node)
    noSelfComparingAssertions.create(context)
    noSelfComparingAssertions.create.ExpressionStatement({ expression })
    value noSelfComparingAssertions
rules/assertions/no-uncertain-chai-assertions.ts
    hasValues(link, pair)
    listChainLinks(expression)
    listUncertainPairs(links)
    noUncertainChaiAssertions.create(context)
    noUncertainChaiAssertions.create.ExpressionStatement({ expression })
    value noUncertainChaiAssertions
rules/assertions/prefer-matcher-assertions.ts
    canUseJasmineSize(context)
    getBinarySuggestion(node, { isPositive, source })
    getEqualitySuggestion(left, right, { isNegated, source })
    getFamily(assertion)
    getFields(assertion, suggestion, family, source)
    getIncludesSuggestion(node, { isPositive, source })
    getLocatorGetter(assertion, source)
    getLocatorMatcher(name, assertion, source)
    getLocatorSuggestion(assertion, source)
    getMatcherText(assertion, suggestion, { source, canUseSize })
    getMessage(assertion, family, source)
    getOperand(node, source)
    getSuggestion(assertion, source)
    getTemplateKey(assertion, { kind, family, canUseSize })
    isLocator(node, source, seen)
    isNumeric(node, source)
    preferMatcherAssertions.create(context)
    preferMatcherAssertions.create.CallExpression(node)
    preferMatcherAssertions.create.CallExpression.fix(fixer)
    value preferMatcherAssertions
rules/assertions/require-error-checks.ts
    requireErrorChecks.create(context)
    requireErrorChecks.create.'CallExpression[callee.type="MemberExpression"][callee.property.name="throw"]'(node)
    requireErrorChecks.create.'CatchClause[param.type="Identifier"]'(node)
    value requireErrorChecks
rules/assertions/require-test-assertions.ts
    executionChildren(node, source)
    getChainEnd(node)
    getCheckedTestCallback(node)
    getDoneUses(callback, source, doneUses)
    hasAssertion(node, search)
    hasCalleeAssertion(node, search)
    hasImportedAssertion(call, types)
    hasImportedAssertion.visit(node)
    isChaiPropertyAssertion(node)
    isEvidence(node, search)
    isHttpExpectation(node, types)
    requireTestAssertions.create(context)
    requireTestAssertions.create.'CallExpression:exit'(node)
    requireTestAssertions.create.[DONE_CALLBACKS](node)
    value requireTestAssertions
rules/assertions/valid-throw-assertions.ts
    checkThrowAssertion(context, node, types)
    getRejectionFix(assertion, node, source)
    getRejectionFix.fix(fixer)
    getThrowAssertion(node, source)
    getThrowExpect(callee, source)
    getWrapFix(assertion, types, source)
    getWrapFix.fix(fixer)
    isAsyncTest(node, source)
    isNonCallable(types, node)
    validThrowAssertions.create(context)
    validThrowAssertions.create.'CallExpression[callee.type="MemberExpression"][callee.property.name=/^toThrow(?:Error)?$/]'(node)
    value validThrowAssertions
rules/aws/aws-apigateway-public-api.ts
    awsApigatewayPublicApi.create(context)
    awsApigatewayPublicApi.create.'CallExpression:exit'(node)
    awsApigatewayPublicApi.create.NewExpression(node)
    awsApigatewayPublicApi.create.checkMethod(node)
    awsApigatewayPublicApi.create.findDefault(callee)
    findAuthorizationIssue(source, node, authorization, inherited)
    findDefaultAuthorization(source, node, position)
    getResourceMethod(name)
    stepResource(resource)
    value awsApigatewayPublicApi
rules/aws/aws-efs-unencrypted.ts
    awsEfsUnencrypted.create(context)
    value awsEfsUnencrypted
rules/aws/aws-iam-all-privileges.ts
    awsIamAllPrivileges.create(context)
    awsIamAllPrivileges.create.'NewExpression, CallExpression'(node)
    value awsIamAllPrivileges
rules/aws/aws-iam-privilege-escalation.ts
    awsIamPrivilegeEscalation.create(context)
    awsIamPrivilegeEscalation.create.'NewExpression, CallExpression'(node)
    findEscalation(source, { statement, keys })
    value awsIamPrivilegeEscalation
rules/aws/aws-iam-public-access.ts
    awsIamPublicAccess.create(context)
    awsIamPublicAccess.create.'NewExpression, CallExpression'(node)
    findPublicPrincipal(source, policy)
    value awsIamPublicAccess
rules/aws/aws-insecure-bucket-transport.ts
    awsInsecureBucketTransport.create(context)
    value awsInsecureBucketTransport
rules/aws/aws-open-admin-ports.ts
    awsOpenAdminPorts.create(context)
    awsOpenAdminPorts.create.'CallExpression, NewExpression'(node)
    isAdminPort(source, node)
    isAdminPortCall(source, node, name)
    isAdminPortOptions(source, node)
    isOpenPeer(source, node)
    listAdminAccess(source, node)
    listDefaultPortAccess(source, node, name)
    listGroupIngress(source, node)
    listOpenIngress(source, node)
    listOpenRanges(source, node)
    value awsOpenAdminPorts
rules/aws/aws-opensearchservice-domain.ts
    awsOpensearchserviceDomain.create(context)
    awsOpensearchserviceDomain.create.NewExpression(node)
    detectEngine(source, version, domain)
    value awsOpensearchserviceDomain
rules/aws/aws-public-bucket-grants.ts
    awsPublicBucketGrants.create(context)
    awsPublicBucketGrants.create.NewExpression(node)
    awsPublicBucketGrants.create.[`CallExpression > MemberExpression.callee[computed=false][property.name="${GRANT_PUBLIC_ACCESS}"]`](node)
    getAccessLevel(source, control)
    listAccessGrants(source, props, name)
    listReadGrants(source, props, name)
    value awsPublicBucketGrants
rules/aws/aws-public-instances.ts
    awsPublicInstances.create(context)
    awsPublicInstances.create.NewExpression(node)
    findPublicDatabase(source, options)
    findPublicInterface(source, options)
    findSubnetSelection(source, networkInterface)
    getCdkLiteral(result)
    isPrivateInterface(source, networkInterface)
    listPublicNodes(source, node)
    value awsPublicInstances
rules/aws/aws-rds-unencrypted-databases.ts
    awsRdsUnencryptedDatabases.create(context)
    awsRdsUnencryptedDatabases.create.NewExpression(node)
    findUnencryptedStorage(source, props)
    hasKmsKey(source, props)
    isUnreadable(source, value)
    listStorageIssues(source, node)
    value awsRdsUnencryptedDatabases
rules/aws/aws-s3-bucket-versioning.ts
    awsS3BucketVersioning.create(context)
    value awsS3BucketVersioning
rules/aws/aws-sns-unencrypted-topics.ts
    awsSnsUnencryptedTopics.create(context)
    value awsSnsUnencryptedTopics
rules/aws/aws-sqs-unencrypted-queue.ts
    awsSqsUnencryptedQueue.create(context)
    value awsSqsUnencryptedQueue
rules/aws/aws-unblocked-public-buckets.ts
    awsUnblockedPublicBuckets.create(context)
    awsUnblockedPublicBuckets.create.NewExpression(node)
    listBucketIssues(source, node)
    listUnblockedSettings(source, block)
    value awsUnblockedPublicBuckets
rules/aws/aws-unencrypted-notebooks.ts
    awsUnencryptedNotebooks.create(context)
    value awsUnencryptedNotebooks
rules/aws/aws-unencrypted-volumes.ts
    awsUnencryptedVolumes.create(context)
    value awsUnencryptedVolumes
rules/collections/no-element-overwrite.ts
    getCollectionWrite({ callee, arguments: values })
    getIndexWrite(expression, source)
    getKey(node)
    getKeyWrite(statement, source)
    hasTokens(value, expression, source)
    listOverwrites(statements, source)
    noElementOverwrite.create(context)
    noElementOverwrite.create.'Program, BlockStatement'(node)
    noElementOverwrite.create.SwitchCase(node)
    value noElementOverwrite
rules/collections/no-empty-collection.ts
    isCollectionRead({ identifier }, source)
    isElementWrite(member, source)
    isMemberRead(member, source)
    listEmptyReads(variable, source)
    noEmptyCollection.create(context)
    noEmptyCollection.create.'Program:exit'()
    value noEmptyCollection
rules/collections/no-in-misuse.ts
    noInMisuse.create(context)
    noInMisuse.create.BinaryExpression(node)
    value noInMisuse
rules/collections/no-positive-index-check.ts
    getSearchedArray({ left, right, operator })
    noPositiveIndexCheck.create(context)
    noPositiveIndexCheck.create.BinaryExpression(node)
    value noPositiveIndexCheck
rules/collections/no-unused-collection.ts
    isContentRead({ identifier }, source)
    isWriteOnlyCollection(variable, source)
    isWriteStatement(expression, identifier)
    noUnusedCollection.create(context)
    noUnusedCollection.create.'Program:exit'()
    value noUnusedCollection
rules/collections/no-void-array-callback.ts
    getCallback(call, types)
    getCallbackLocation(callback, source)
    getCallbackLocation.filter({ value })
    isArrayFrom(callee)
    isVoidCallback(callback, types)
    noVoidArrayCallback.create(context)
    noVoidArrayCallback.create.CallExpression(call)
    value noVoidArrayCallback
rules/collections/require-reduce-initial-value.ts
    requireReduceInitialValue.create(context)
    requireReduceInitialValue.create.CallExpression(node)
    requireReduceInitialValue.create.isArray(node)
    value requireReduceInitialValue
rules/comments/no-commented-code.ts
    balanceBraces(text)
    groupComments(comments)
    isCommentedCode(parser, text)
    isParsedAsCode(parser, text)
    isParser(value)
    listCodeLocations(parser, { first, last, comments })
    noCommentedCode.create(context)
    noCommentedCode.create.'Program:exit'()
    value noCommentedCode
rules/comments/no-comments-in-imports.ts
    buildCommentFix(source, comment, { first, last })
    buildRemovalRange(source, text, comment)
    getStatementOffset(node)
    isImportLike(node, sourceType)
    isLeading(text, comment, node, comments)
    isRequireStatement(node)
    isToolDirective(comment)
    listImportBlocks(body, sourceType)
    listMisplacedComments({ first, last }, body, text, comments)
    mergeCommentLines(source, text)
    noCommentsInImports.create(context)
    noCommentsInImports.create.Program(node)
    value noCommentsInImports
rules/comments/no-detached-doc-comments.ts
    findBlankRange(source, comment)
    isDocumented(source, token)
    noDetachedDocComments.create(context)
    noDetachedDocComments.create.Program()
    noDetachedDocComments.create.Program.fix(fixer)
    value noDetachedDocComments
rules/control-flow/max-switch-cases.ts
    maxSwitchCases.create(context, [maximum])
    maxSwitchCases.create.SwitchStatement(node)
    value maxSwitchCases
rules/control-flow/no-compound-case.ts
    hasCompoundCase(node)
    noCompoundCase.create(context)
    noCompoundCase.create.SwitchCase(node)
    value noCompoundCase
rules/control-flow/no-duplicated-branches.ts
    isMultiline(statements, source)
    isUniform(branches, source)
    listBranchIssues(node, source)
    listIfBranches(node)
    listRepeats({ branches, isChain }, source)
    listSwitchBranches(node)
    noDuplicatedBranches.create(context)
    noDuplicatedBranches.create.'IfStatement, SwitchStatement'(node)
    noDuplicatedBranches.create.ConditionalExpression(node)
    value noDuplicatedBranches
rules/control-flow/no-equal-loop-condition.ts
    getCounterTest(node)
    getLiteralNumber(node)
    getStart(init)
    getStep(update)
    isReadInBody(node, counter, source)
    isSimpleCount(node, test, source)
    noEqualLoopCondition.create(context)
    noEqualLoopCondition.create.ForStatement(node)
    value noEqualLoopCondition
rules/control-flow/no-ignored-catch.ts
    hasComplexTryBody(node)
    hasUnusedParameter(node, source)
    noIgnoredCatch.create(context)
    noIgnoredCatch.create.CatchClause(node)
    value noIgnoredCatch
rules/control-flow/no-misplaced-loop-counter.ts
    listAssignedNodes(node)
    listCallTargets(node)
    listDescendants(node, visitorKeys)
    listTestedNodes(test, source)
    listUpdatedNodes(update, source)
    noMisplacedLoopCounter.create(context)
    noMisplacedLoopCounter.create.ForStatement({ test, update, body })
    value noMisplacedLoopCounter
rules/control-flow/no-nested-switch.ts
    noNestedSwitch.create(context)
    noNestedSwitch.create.SwitchStatement(node)
    value noNestedSwitch
rules/control-flow/no-small-switch.ts
    getStatementCall(statement)
    isNeverCall(statement, discriminant, source, types)
    noSmallSwitch.create(context)
    noSmallSwitch.create.SwitchStatement(node)
    value noSmallSwitch
rules/control-flow/no-switch-case-labels.ts
    noSwitchCaseLabels.create(context)
    noSwitchCaseLabels.create.LabeledStatement(node)
    value noSwitchCaseLabels
rules/control-flow/no-unthrown-error.ts
    noUnthrownError.create(context)
    noUnthrownError.create.NewExpression(node)
    value noUnthrownError
rules/control-flow/no-updated-loop-counter.ts
    getStatementValue(statement)
    isInLoopUpdate(identifier, ancestors)
    isSkipAhead(identifier, ancestors)
    isSpliceOf(node, name)
    listBodyWrites(loop, source)
    noUpdatedLoopCounter.create(context)
    noUpdatedLoopCounter.create.ForStatement(loop)
    value noUpdatedLoopCounter
rules/cryptography/encryption-secure-mode.ts
    encryptionSecureMode.create(context)
    encryptionSecureMode.create.CallExpression(node)
    value encryptionSecureMode
rules/cryptography/hardcoded-secret-signatures.ts
    hardcodedSecretSignatures.create(context)
    hardcodedSecretSignatures.create.CallExpression(node)
    isHardcodedString(source, node)
    listSecretValues(node, name, source)
    listSecrets(node, source)
    value hardcodedSecretSignatures
rules/cryptography/insecure-jwt-token.ts
    findUnsignedUse(node, options, source)
    insecureJwtToken.create(context)
    insecureJwtToken.create.CallExpression(node)
    isUnsignedVerify(node, options, source)
    value insecureJwtToken
rules/cryptography/no-insecure-random.ts
    noInsecureRandom.create(context)
    noInsecureRandom.create.CallExpression(node)
    value noInsecureRandom
rules/cryptography/no-weak-cipher.ts
    noWeakCipher.create(context)
    noWeakCipher.create.CallExpression(node)
    value noWeakCipher
rules/cryptography/no-weak-hashing.ts
    detectIndexKind(index, missing)
    findMethodCall(node)
    getAlgorithm(source, node)
    hasOnlyTruncatedReads(source, name)
    isDigestTruncated(source, hash)
    isEntireCopy(source, { call, method })
    isPromiseTruncated(source, digest)
    isStoredTruncated(source, node)
    isTruncatedHash(node, name, source)
    isTruncating(source, node)
    noWeakHashing.create(context)
    noWeakHashing.create.'CallExpression[arguments.length>0]'(node)
    value noWeakHashing
rules/cryptography/no-weak-keys.ts
    noWeakKeys.create(context)
    noWeakKeys.create.[KEY_PAIR_SELECTOR](node)
    noWeakKeys.create.checkCurve(options)
    noWeakKeys.create.checkLengths(algorithm, options)
    value noWeakKeys
rules/cryptography/review-blockchain-mnemonic.ts
    findHardcodedPhrase(source, node)
    reviewBlockchainMnemonic.create(context)
    reviewBlockchainMnemonic.create.CallExpression(node)
    value reviewBlockchainMnemonic
rules/functions/no-boolean-parameters.ts
    findBooleanParameter(parameter)
    hasFixedSignature(node)
    isBooleanType(annotation)
    isTypedDeclaration(node)
    noBooleanParameters.create(context)
    noBooleanParameters.create.'FunctionDeclaration, FunctionExpression, ArrowFunctionExpression'(node)
    value noBooleanParameters
rules/functions/no-empty-return-value.ts
    hasReturnValue(declaration, source)
    isCallValueUsed(node)
    noEmptyReturnValue.create(context)
    noEmptyReturnValue.create.'Program:exit'()
    noEmptyReturnValue.create.CallExpression(node)
    value noEmptyReturnValue
rules/functions/no-excess-call-arguments.ts
    isEmptyFunction(declaration)
    noExcessCallArguments.create(context)
    noExcessCallArguments.create.'Program:exit'()
    noExcessCallArguments.create.CallExpression(node)
    noExcessCallArguments.create.Identifier(node)
    value noExcessCallArguments
rules/functions/no-identical-functions.ts
    countBodyLines(body, source)
    noIdenticalFunctions.create(context, [{ minLines }])
    noIdenticalFunctions.create.inspect(node)
    value noIdenticalFunctions
rules/functions/no-ignored-return.ts
    getPureMethod(callee, types, source)
    getReceiver(node, types)
    isIntended(method, node, types, source)
    noIgnoredReturn.create(context)
    noIgnoredReturn.create.'ExpressionStatement > CallExpression'(node)
    value noIgnoredReturn
rules/functions/no-inconsistent-function-call.ts
    findCalledVariable(node, source)
    noInconsistentFunctionCall.create(context)
    noInconsistentFunctionCall.create.inspect(node)
    value noInconsistentFunctionCall
rules/functions/no-invariant-returns.ts
    getEnclosingAction(identifier)
    getLiteral(node, source)
    getStableVariable(node, source)
    getVariableLiteral(node, source)
    isBranchBody(node)
    isChangedLater(reference)
    isInvariant(scope, source)
    isSameLiteral(values, source)
    isSameVariable(values, source)
    noInvariantReturns.create(context)
    noInvariantReturns.create.':function:exit'(node)
    noInvariantReturns.create.ReturnStatement(node)
    noInvariantReturns.create.leaveBranch(node)
    noInvariantReturns.create.onCodePathEnd()
    noInvariantReturns.create.onCodePathStart(codePath)
    noInvariantReturns.create.openBranch(node)
    noInvariantReturns.create.recordEffect(node)
    noInvariantReturns.create.trackSegment(segment)
    value noInvariantReturns
rules/functions/no-mixed-return-types.ts
    getFunctionLocation(node, source)
    getFunctionLocation.filter({ value })
    getNamedLocation(node)
    getTypeLabel(returned, types)
    hasMixedReturnType(signature, returned, types)
    isMixedFunction(node, values, types)
    isSanitation(returned, { checker })
    noMixedReturnTypes.create(context)
    noMixedReturnTypes.create.':function'()
    noMixedReturnTypes.create.':function:exit'(node)
    noMixedReturnTypes.create.ReturnStatement({ argument })
    value noMixedReturnTypes
rules/functions/no-nested-functions.ts
    isTestStructureCallback(node)
    noNestedFunctions.create(context, [{ threshold }])
    noNestedFunctions.create.':function'(node)
    value noNestedFunctions
rules/functions/no-selector-parameter.ts
    getSelector(node, source, types)
    hasSideEffects(node)
    isCallbackArgument(node)
    noSelectorParameter.create(context)
    noSelectorParameter.create.':function'(node)
    noSelectorParameter.create.'IfStatement:exit'(node)
    noSelectorParameter.create.ConditionalExpression(node)
    noSelectorParameter.create.Identifier(node)
    noSelectorParameter.create.IfStatement(node)
    value noSelectorParameter
rules/functions/no-swapped-arguments.ts
    findSwap(call, source, types)
    getIfCondition(node, source)
    getOperand(node, source)
    getParameterNames(call, source, types)
    getSwappedName(call, index, { names, parameters, types })
    isComparatorReversal(call, pair, source)
    isCompared(call, [first, second], source)
    isCryptoRotation({ callee, arguments: values }, parameters)
    isExcused(call, pair, source)
    listComparedSides(condition)
    noSwappedArguments.create(context)
    noSwappedArguments.create.inspect(call)
    value noSwappedArguments
rules/functions/no-trivial-functions.ts
    countStatements(node, visitorKeys)
    isContractMember(member, source)
    isEntryPoint(node, source, filename)
    isSharedDecision(node, source)
    listNamedFunctions(value, visitorKeys)
    noTrivialFunctions.create(context, [options])
    noTrivialFunctions.create.[NAMED_FUNCTION_SELECTOR](value)
    value isTransparentExpression
    value noTrivialFunctions
rules/functions/no-undefined-argument.ts
    isOptionalParameter(node, types)
    noUndefinedArgument.create(context)
    noUndefinedArgument.create.CallExpression(node)
    value noUndefinedArgument
rules/layout/no-adjacent-multiline-if.ts
    getPrecedingIf(node)
    noAdjacentMultilineIf.create(context)
    noAdjacentMultilineIf.create.IfStatement(node)
    value noAdjacentMultilineIf
rules/layout/no-detached-call.ts
    getDetachedCallToken(node, first, source)
    noDetachedCall.create(context)
    noDetachedCall.create.CallExpression(node)
    noDetachedCall.create.TaggedTemplateExpression(node)
    value noDetachedCall
rules/layout/no-nested-template-literals.ts
    noNestedTemplateLiterals.create(context)
    noNestedTemplateLiterals.create.TemplateLiteral(node)
    value noNestedTemplateLiterals
rules/layout/no-transposed-assignment.ts
    isAssignmentValue(node)
    noTransposedAssignment.create(context)
    noTransposedAssignment.create.UnaryExpression(node)
    value noTransposedAssignment
rules/layout/no-unenclosed-multiline-block.ts
    getLastBody(statement)
    isMisleading(owner, body, next)
    listUnenclosedStatements(statements)
    noUnenclosedMultilineBlock.create(context)
    noUnenclosedMultilineBlock.create.'Program, BlockStatement, TSModuleBlock'(node)
    value noUnenclosedMultilineBlock
rules/logic/no-bitwise-in-condition.ts
    isConditionTest(node, ancestors)
    isNumeric(node, types)
    noBitwiseInCondition.create(context)
    noBitwiseInCondition.create.'Program:exit'()
    noBitwiseInCondition.create.BinaryExpression(node)
    value noBitwiseInCondition
rules/logic/no-floating-point-equality.ts
    getNumber(node)
    isFloatingArithmetic(node, source, seen)
    isFloatingConstant(node, source, seen)
    isFloatingPoint(node, source, seen)
    isFractionDivision(node)
    isInexactLiteral(text)
    isRangeEquality(node, source, seen)
    noFloatingPointEquality.create(context)
    noFloatingPointEquality.create.BinaryExpression(node)
    noFloatingPointEquality.create.LogicalExpression(node)
    noFloatingPointEquality.create.SwitchCase(node)
    stripFactorsOfTwo(value)
    value noFloatingPointEquality
rules/logic/no-gratuitous-expressions.ts
    getFunctionScope(scope)
    getTestedName(node)
    isConditionOperand(node)
    isJsxGuard(node, source)
    isWrittenAround(variable, scope)
    listConjuncts(test)
    listDecidedVariables(tested, scope, source)
    listTestedNames(node, statement)
    noGratuitousExpressions.create(context)
    noGratuitousExpressions.create.':statement'(node)
    noGratuitousExpressions.create.':statement:exit'(node)
    noGratuitousExpressions.create.Identifier(node)
    noGratuitousExpressions.create.IfStatement({ test })
    value isConjunction
    value isNegation
    value noGratuitousExpressions
rules/logic/no-identical-operands.ts
    isComparedOperator(node)
    noIdenticalOperands.create(context)
    noIdenticalOperands.create.inspect(node)
    value noIdenticalOperands
rules/logic/no-negated-comparison.ts
    noNegatedComparison.create(context)
    noNegatedComparison.create.UnaryExpression(node)
    value noNegatedComparison
rules/logic/no-redundant-boolean.ts
    isRedundantBoolean(node)
    isRedundantLogicalBoolean(node, expression)
    noRedundantBoolean.create(context)
    noRedundantBoolean.create.Literal(node)
    value noRedundantBoolean
rules/networks/no-clear-text-protocols.ts
    findClearTextListener(source, node, listener)
    findListener(source, node)
    getClearTextProtocol(node)
    getHost(url)
    isClearTextFtp(source, node)
    isClearTextMail(source, node)
    isExemptUrl(url)
    isSecureOption(source, options, key)
    listCallIssues(source, node)
    listConstructIssues(source, node)
    listProtocolReports(node, protocol)
    noClearTextProtocols.create(context)
    noClearTextProtocols.create.CallExpression(node)
    noClearTextProtocols.create.NewExpression(node)
    noClearTextProtocols.create.[ADDRESS_LITERAL_SELECTOR](node)
    noClearTextProtocols.create.[TELNET_IMPORT](node)
    noClearTextProtocols.create.[TELNET_REQUIRE](node)
    value noClearTextProtocols
rules/networks/no-hardcoded-ip.ts
    convertEncodedAddress(address)
    isReportedAddress(address)
    noHardcodedIp.create(context)
    noHardcodedIp.create.Literal(node)
    value noHardcodedIp
rules/networks/unverified-certificate.ts
    unverifiedCertificate.create(context)
    unverifiedCertificate.create.CallExpression(node)
    value unverifiedCertificate
rules/networks/unverified-hostname.ts
    unverifiedHostname.create(context)
    unverifiedHostname.create.'Program:exit'()
    unverifiedHostname.create.CallExpression(node)
    value unverifiedHostname
rules/networks/weak-ssl.ts
    listFlags(source, node)
    listVersionIssues(options, source)
    value weakSsl
    weakSsl.create(context)
    weakSsl.create.CallExpression(node)
    weakSsl.create.NewExpression(node)
    weakSsl.create.checkFlags(options)
rules/promises/no-async-constructor.ts
    getConstructorStatement(ancestors)
    isAssignedToThis(call, statement)
    isLibraryPromiseSettle(call, types)
    noAsyncConstructor.create(context)
    noAsyncConstructor.create.CallExpression(node)
    value noAsyncConstructor
rules/promises/no-try-promise.ts
    detectPromiseUse(call, types)
    getChainedUse(node)
    isCatchCall(call)
    noTryPromise.create(context)
    noTryPromise.create.TryStatement(node)
    value noTryPromise
rules/promises/prefer-promise-shorthand.ts
    getExecutor(node)
    getSettleAction(node)
    getSoleExpression(body)
    preferPromiseShorthand.create(context)
    preferPromiseShorthand.create.NewExpression(node)
    value preferPromiseShorthand
rules/react/no-component-debounce.ts
    findComponentTimer(node, source, outputMethods)
    getComponentKind(callback, outputMethods)
    getGuard(statement)
    getRefTarget(call)
    isExempt(call, callback, source)
    isLazyRef(call, source)
    isReactClass(node, source)
    isRefCall(node, source)
    isRefVariable(ref, source)
    noComponentDebounce.create(context)
    noComponentDebounce.create.CallExpression(node)
    noComponentDebounce.create.[CLASS_OUTPUT_METHOD](node)
    value noComponentDebounce
rules/react/no-generated-keys.ts
    noGeneratedKeys.create(context)
    noGeneratedKeys.create.'JSXAttribute[name.name="key"] > JSXExpressionContainer.value'(node)
    value noGeneratedKeys
rules/react/no-leaked-jsx-number.ts
    listOperands(node)
    noLeakedJsxNumber.create(context)
    noLeakedJsxNumber.create.'JSXExpressionContainer > LogicalExpression[operator="&&"]'(node)
    noLeakedJsxNumber.create.'JSXExpressionContainer > LogicalExpression[operator="&&"]'.fix(fixer)
    value noLeakedJsxNumber
rules/react/no-self-state-update.ts
    noSelfStateUpdate.create(context)
    noSelfStateUpdate.create.'CallExpression[callee.type="Identifier"][arguments.length=1][arguments.0.type="Identifier"]'(node)
    value noSelfStateUpdate
rules/react/no-setter-in-component.ts
    isComponentBody(hook, node, source)
    noSetterInComponent.create(context)
    noSetterInComponent.create.'CallExpression[callee.type="Identifier"][arguments.length=1]'(node)
    value noSetterInComponent
rules/react/prefer-readonly-props.ts
    isMarkedReadonly(type)
    isReadonlyType(type, types)
    preferReadonlyProps.create(context)
    preferReadonlyProps.create.[COMPONENT_DECLARATION](node)
    preferReadonlyProps.create.[COMPONENT_DECLARATION].fix(fixer)
    traceReturnedValue(node, source)
    value preferReadonlyProps
rules/regex/max-regex-complexity.ts
    getDeepening(node)
    getDepth(node)
    maxRegexComplexity.create(context, [{ threshold }])
    scoreChoice(node, offset?)
    scoreRegex(regex)
    scoreRegex.onAssertionEnter(node)
    scoreRegex.onBackreferenceEnter()
    scoreRegex.onCapturingGroupEnter(node)
    scoreRegex.onCharacterClassEnter()
    scoreRegex.onGroupEnter(node)
    scoreRegex.onPatternEnter(node)
    scoreRegex.onQuantifierEnter(node)
    value maxRegexComplexity
rules/regex/no-ambiguous-anchors.ts
    getAnchors({ elements })
    isAmbiguous({ alternatives })
    isOuterAnchorOnly(anchors)
    noAmbiguousAnchors.create(context)
    value noAmbiguousAnchors
rules/regex/no-empty-repetition.ts
    canMatchEmpty(node)
    noEmptyRepetition.create(context)
    noEmptyRepetition.create.onQuantifierEnter(quantifier)
    value noEmptyRepetition
rules/regex/no-lazy-before-optional.ts
    noLazyBeforeOptional.create(context)
    value noLazyBeforeOptional
rules/regex/no-stateful-regex.ts
    getCalledRegex(node)
    getGlobalVariable(node, source)
    isLoopCondition(node, ancestors)
    isLoopExec(node, source)
    isReusedOnSubjects(uses, source)
    listReusedRegexes(calls, resets, source)
    noStatefulRegex.create(context)
    noStatefulRegex.create.'AssignmentExpression > MemberExpression.left'(node)
    noStatefulRegex.create.'CallExpression:exit'(node)
    noStatefulRegex.create.'Program:exit'()
    value noStatefulRegex
rules/regex/no-string-regex-pattern.ts
    noStringRegexPattern.create(context)
    noStringRegexPattern.create.CallExpression(node)
    value noStringRegexPattern
rules/regex/no-unknown-regex-group.ts
    getGroupNames(regex)
    getGroupNames.onCapturingGroupEnter(group)
    getMatchedRegex(value, source)
    getOwner(groups)
    getTarget(reader)
    listDestructuredNames(reader)
    listReadNames(groups)
    listUnknownGroups(node, source, matches)
    noUnknownRegexGroup.create(context)
    noUnknownRegexGroup.create.'AssignmentExpression[operator="="]'(node)
    noUnknownRegexGroup.create.MemberExpression(node)
    noUnknownRegexGroup.create.VariableDeclarator(node)
    noUnknownRegexGroup.create.record(target, value)
    traceRegex(node, source)
    value noUnknownRegexGroup
rules/security/disabled-auto-escaping.ts
    disabledAutoEscaping.create(context)
    disabledAutoEscaping.create.'AssignmentExpression[left.type="MemberExpression"]'(node)
    disabledAutoEscaping.create.CallExpression(node)
    disabledAutoEscaping.create.NewExpression(node)
    getReturnedValue(escape)
    isEscapingOff(source, node, settings)
    isIdentityFunction(source, node)
    value disabledAutoEscaping
rules/security/dynamic-templates.ts
    dynamicTemplates.create(context)
    dynamicTemplates.create.'CallExpression[arguments.length>0]'(node)
    isBuiltTemplate(template)
    isCompiledTemplateCall(source, node)
    value dynamicTemplates
rules/security/no-code-eval.ts
    getLeftmostText(node)
    noCodeEval.create(context)
    noCodeEval.create.'BinaryExpression[operator="+"]'(node)
    noCodeEval.create.'TemplateLiteral[expressions.length>0]'(node)
    noCodeEval.create.checkCall(node)
    value noCodeEval
rules/security/no-dynamic-sql-queries.ts
    noDynamicSqlQueries.create(context)
    noDynamicSqlQueries.create.'CallExpression[arguments.length>0]'(node)
    value noDynamicSqlQueries
rules/security/no-path-command.ts
    noPathCommand.create(context)
    noPathCommand.create.CallExpression(node)
    value noPathCommand
rules/security/no-public-file-permissions.ts
    getConstantMode(source, member)
    getLiteralMode(literal)
    getMode(source, node)
    noPublicFilePermissions.create(context)
    noPublicFilePermissions.create.CallExpression(node)
    noPublicFilePermissions.create.checkMode(node, allowed)
    value noPublicFilePermissions
rules/security/no-public-temporary-path.ts
    isPublicTemporaryPath(text)
    noPublicTemporaryPath.create(context)
    noPublicTemporaryPath.create.Literal(node)
    noPublicTemporaryPath.create.MemberExpression(node)
    value noPublicTemporaryPath
rules/security/xml-parser-xxe.ts
    value xmlParserXxe
    xmlParserXxe.create(context)
    xmlParserXxe.create.CallExpression(node)
rules/servers/max-request-size.ts
    getOptions(source, node)
    getSize(source, node)
    getUploadModule(source, node)
    isTooLarge(source, property, defaultSize, limit)
    listOversizedBodies(source, node)
    listOversizedFiles(source, node, limits)
    listOversizedForms(source, node)
    listOversizedNodes(source, node)
    listOversizedUploads(source, node)
    maxRequestSize.create(context)
    maxRequestSize.create.'CallExpression, NewExpression'(node)
    maxRequestSize.create.'Program:exit'()
    maxRequestSize.create.AssignmentExpression(node)
    parseSize(text)
    setFormSize(forms, node, source)
    value maxRequestSize
rules/servers/no-any-origin-policy.ts
    hasOpenOrigin(source, options)
    isCompared(identifier)
    isCopiedOrigin(source, call, request)
    isTestedArgument(identifier)
    isValidated(source, header)
    listCopiedOrigins(source, node)
    listPermissiveMiddlewares(source, node)
    listPermissiveNodes(source, node)
    listPermissiveServers(source, node)
    listResponseCalls(source, callback, method)
    noAnyOriginPolicy.create(context)
    noAnyOriginPolicy.create.CallExpression(node)
    value noAnyOriginPolicy
rules/servers/no-insecure-cookies.ts
    getCookieOptions(call, source)
    getCookiesOptions(call, source)
    noInsecureCookies.create(context)
    noInsecureCookies.create.CallExpression(node)
    value noInsecureCookies
rules/servers/no-powered-by-header.ts
    hasHeaderProtection(node, source)
    isHeaderDisabled(call, method, source)
    isProtected(variable, source, creationOffset)
    noPoweredByHeader.create(context)
    noPoweredByHeader.create.'Program:exit'()
    noPoweredByHeader.create.VariableDeclarator(node)
    value noPoweredByHeader
rules/servers/no-production-debug.ts
    noProductionDebug.create(context)
    noProductionDebug.create.[MIDDLEWARE_SELECTOR](node)
    value noProductionDebug
rules/servers/no-unchecked-request-data.ts
    findCallTarget(node, source)
    findMethodTarget(node, first)
    findModuleTarget(node, first, source)
    findResponseTarget(node)
    getCalledName(node, source)
    hasRootOption(node)
    isInterpretedCommand(node, source)
    isRequestRead(node)
    isTainted(node, source, seen?)
    isTaintedCall(node, source, seen)
    isTaintedVariable(identifier, source, seen)
    noUncheckedRequestData.create(context)
    noUncheckedRequestData.create.AssignmentExpression(node)
    noUncheckedRequestData.create.CallExpression(node)
    noUncheckedRequestData.create.NewExpression(node)
    value noUncheckedRequestData
rules/servers/no-unsafe-file-uploads.ts
    noUnsafeFileUploads.create(context)
    noUnsafeFileUploads.create.'CallExpression, NewExpression'(node)
    noUnsafeFileUploads.create.'Program:exit'()
    noUnsafeFileUploads.create.AssignmentExpression(node)
    noUnsafeFileUploads.create.checkFormidable(node)
    noUnsafeFileUploads.create.checkMulter(node)
    noUnsafeFileUploads.create.report(node, { hasFolder, keepsExtensions })
    setFormOption(form, property, value)
    value noUnsafeFileUploads
rules/servers/no-unsafe-security-headers.ts
    hasUnsafeReferrerPolicy(node, source)
    isApplication(identifier, source)
    listMiddleware(node, source, seen?)
    listUnsafeOptions(call, source)
    noUnsafeSecurityHeaders.create(context)
    noUnsafeSecurityHeaders.create.CallExpression(node)
    value noUnsafeSecurityHeaders
rules/servers/no-unvalidated-json-body.ts
    isParsedBy(node, parsers)
    isValidatedLater(wait, source)
    noUnvalidatedJsonBody.create(context)
    noUnvalidatedJsonBody.create.[JSON_BODY_READ](node)
    value noUnvalidatedJsonBody
rules/servers/require-csrf-middleware.ts
    findIgnoredMethod(source, node)
    requireCsrfMiddleware.create(context)
    requireCsrfMiddleware.create.CallExpression(node)
    requireCsrfMiddleware.create.checkRoute(node, method)
    value requireCsrfMiddleware
rules/servers/require-session-regeneration.ts
    findAuthenticatedCallback(source, node)
    isStateless(source, options)
    requireSessionRegeneration.create(context)
    requireSessionRegeneration.create.'Program:exit'()
    requireSessionRegeneration.create.CallExpression(node)
    value requireSessionRegeneration
rules/servers/static-before-session.ts
    checkMiddlewareOrder(context, node, names, session)
    findInjectedApplication(node)
    listMiddlewareNames(node, application, source)
    staticBeforeSession.create(context)
    staticBeforeSession.create.':function'(node)
    staticBeforeSession.create.':function:exit'()
    staticBeforeSession.create.VariableDeclarator(node)
    staticBeforeSession.create.[MIDDLEWARE_SELECTOR](node)
    value staticBeforeSession
rules/structure/import-boundaries.ts
    findAlias(importedPath, aliases)
    findBoundary(parentFolder, isBoundary)
    findEscapingImport(source, parentFolder, boundary)
    importBoundaries.create(context, [options])
    importBoundaries.create.fix(fixer)
    matchAlias(importedPath, pattern, target)
    replaceImportSource(fixer, node, importSource)
    value importBoundaries
rules/structure/no-index-imports.ts
    noIndexImports.create(context)
    noIndexImports.create.CallExpression(node)
    noIndexImports.create.checkSource(node)
    value noIndexImports
rules/structure/no-renamed-exports.ts
    findExportRename(node, sourceCode)
    findSourceName(node, local, sourceCode)
    listPropertyRenames(property)
    listRenamedValues(declarator, sourceCode)
    noRenamedExports.create(context)
    noRenamedExports.create.ExportNamedDeclaration(node)
    noRenamedExports.create.ExportSpecifier(node)
    value noRenamedExports
rules/structure/no-renamed-imports.ts
    isRepositoryModule(specifier, context)
    noRenamedImports.create(context)
    noRenamedImports.create.ImportSpecifier(node)
    value noRenamedImports
rules/structure/no-trivial-files.ts
    checkForwardingFile(context, node, statements, forwardingFiles)
    checkIndexFile(context, node, statements, limit)
    countDeclarations(statement)
    countExports(statement)
    isForwarding(statement, source)
    isPublishedFile(context)
    listBoundValues(statement)
    listPublishedPaths(value)
    noTrivialFiles.create(context, [options])
    noTrivialFiles.create.Program(node)
    value noTrivialFiles
rules/structure/restricted-syntax.ts
    isSelected(path, { files, ignores })
    restrictedSyntax.create(context)
    value restrictedSyntax
rules/testing/no-async-suite-callbacks.ts
    findFirstAwait(callback, source)
    getDroppingAwait(wait, source)
    getSuiteCallback(node, source)
    hasRegistrationAfter(callback, wait, source)
    isDroppingFunction(call, source)
    listDroppingCalls(callback, source)
    noAsyncSuiteCallbacks.create(context)
    noAsyncSuiteCallbacks.create.CallExpression(node)
    noAsyncSuiteCallbacks.create.reportAsync(callback)
    noAsyncSuiteCallbacks.create.reportKeyword(callback)
    noAsyncSuiteCallbacks.create.reportKeyword.fix(fixer)
    value noAsyncSuiteCallbacks
rules/testing/no-code-after-done.ts
    findCodeAfter(call, source)
    listDoneCalls(callback, source)
    noCodeAfterDone.create(context)
    noCodeAfterDone.create.CallExpression(node)
    value noCodeAfterDone
rules/testing/no-duplicate-test-rows.ts
    getRemoval(row, source)
    isLiteralData(node)
    listCopies(table, source)
    noDuplicateTestRows.create(context)
    noDuplicateTestRows.create.[TABLE_CALL](node)
    noDuplicateTestRows.create.[TABLE_CALL].fix(fixer)
    value noDuplicateTestRows
rules/testing/no-duplicate-test-titles.ts
    checkCall(node, titles, scan)
    checkTitle(node, titles, scan)
    getRunningCall(call, kind)
    noDuplicateTestTitles.create(context)
    noDuplicateTestTitles.create.CallExpression(node)
    noDuplicateTestTitles.create.report(node)
    scanCall(node, titles, scan)
    scanFunctionBody(node, titles, scan)
    value noDuplicateTestTitles
rules/testing/no-early-test-return.ts
    getRunningTest(node, source, framework)
    noEarlyTestReturn.create(context)
    noEarlyTestReturn.create.[EARLY_RETURN_GUARD](guard)
    value noEarlyTestReturn
rules/testing/no-empty-test-file.ts
    getChainName(node)
    isTitledDeclaration(name, call)
    noEmptyTestFile.create(context)
    noEmptyTestFile.create.'CallExpression, TaggedTemplateExpression'(node)
    noEmptyTestFile.create.'Program:exit'()
    value noEmptyTestFile
rules/testing/no-empty-test-table.ts
    isEmptyArray(node)
    isEmptyVariable(table, source)
    noEmptyTestTable.create(context)
    noEmptyTestTable.create.[TABLE_CALL](node)
    readsLength(node)
    value noEmptyTestTable
rules/testing/no-empty-test-titles.ts
    noEmptyTestTitles.create(context)
    noEmptyTestTitles.create.'CallExpression[arguments.0.type=/^(Literal|TemplateLiteral)$/]'(node)
    value noEmptyTestTitles
rules/testing/no-exclusive-tests.ts
    isCalled(node)
    noExclusiveTests.create(context)
    noExclusiveTests.create.'MemberExpression[computed=false][property.name="only"]'(node)
    noExclusiveTests.create.'MemberExpression[computed=false][property.name="only"]'.fix(fixer)
    value noExclusiveTests
rules/testing/no-fixed-test-waits.ts
    isFixedWait(node, source)
    isNumericDelay(node, source)
    noFixedTestWaits.create(context)
    noFixedTestWaits.create.CallExpression(node)
    value noFixedTestWaits
rules/testing/no-forced-ui-actions.ts
    getActionPosition(node, source, frameworks)
    hasLocatorQuery(node, source)
    noForcedUiActions.create(context)
    noForcedUiActions.create.'CallExpression[callee.type="MemberExpression"]'(node)
    value noForcedUiActions
rules/testing/no-nested-vitest-mock.ts
    noNestedVitestMock.create(context)
    noNestedVitestMock.create.'CallExpression[optional=false][callee.type="MemberExpression"][callee.optional=false][callee.object.type="Identifier"][callee.property.name="mock"]'(node)
    value noNestedVitestMock
rules/testing/no-overflowing-test-timeout.ts
    noOverflowingTestTimeout.create(context)
    noOverflowingTestTimeout.create.'CallExpression[callee.object.type="ThisExpression"][callee.property.name="timeout"]'(node)
    value noOverflowingTestTimeout
rules/testing/no-test-retries.ts
    getJestOrigin(node, source)
    noTestRetries.create(context)
    noTestRetries.create.'CallExpression[callee.object.type="ThisExpression"][callee.property.name="retries"]'(node)
    noTestRetries.create.'CallExpression[callee.type="MemberExpression"][callee.property.name="retryTimes"]'(node)
    value noTestRetries
rules/testing/no-ui-test-debugging.ts
    getRemoval(node, source)
    isDebugCommand(callee, source)
    noUiTestDebugging.create(context)
    noUiTestDebugging.create.CallExpression(node)
    noUiTestDebugging.create.CallExpression.fix(fixer)
    value noUiTestDebugging
rules/testing/no-unexplained-test-skips.ts
    findSilentSkip(callback, source)
    getNodeTest(node, source)
    isSilentSkip(member)
    isSkippedCall(call, framework)
    noUnexplainedTestSkips.create(context)
    noUnexplainedTestSkips.create.'CallExpression[arguments.length=2]'(node)
    noUnexplainedTestSkips.create.'CallExpression[arguments.length=3]'(node)
    noUnexplainedTestSkips.create.CallExpression(node)
    value noUnexplainedTestSkips
rules/testing/prefer-test-table.ts
    compareBodies(base, other, source)
    getComparableTest(node, call, source)
    getSimilarCall(node, { source, hasGlobals })
    hasRuleGlobals(context)
    listSimilarGroups(tests, source)
    listSimilarTests(base, others, source)
    mapLiterals(node, source, literals)
    preferTestTable.create(context)
    preferTestTable.create.'Program:exit'()
    preferTestTable.create.CallExpression(node)
    value preferTestTable
rules/testing/test-hooks-first.ts
    getSuiteBody(node, source)
    listMembers(body, source)
    listMisplacedHooks(members)
    testHooksFirst.create(context)
    testHooksFirst.create.CallExpression(node)
    value testHooksFirst
rules/testing/testing-library-queries.ts
    getQueryMismatch(node, source)
    getQueryTarget(node)
    getScreenQuery(node, source)
    isInsideWaitFor(node, source)
    testingLibraryQueries.create(context)
    testingLibraryQueries.create.[QUERY_ASSERTION](node)
    testingLibraryQueries.create.[QUERY_ASSERTION].fix(fixer)
    testingLibraryQueries.create.[REMOVAL_CALLBACK](node)
    testingLibraryQueries.create.[REMOVAL_CALLBACK].fix(fixer)
    value testingLibraryQueries
rules/types/no-redundant-optional.ts
    hasAliasedUndefined(node, types)
    hasWrittenUndefined(node)
    isLocalDeclaration(node, types)
    noRedundantOptional.create(context)
    noRedundantOptional.create.inspect(node)
    value noRedundantOptional
rules/types/no-useless-intersection.ts
    hasMembers(type, types)
    isLiteralUnion(node)
    isNormalizing(siblings, types)
    listIntersectionIssues(node, types)
    noUselessIntersection.create(context)
    noUselessIntersection.create.TSIntersectionType(node)
    value noUselessIntersection
rules/types/prefer-readonly-static.ts
    preferReadonlyStatic.create(context)
    preferReadonlyStatic.create.PropertyDefinition(node)
    value preferReadonlyStatic
rules/types/prefer-type-alias.ts
    findRepeatedType(nodes)
    preferTypeAlias.create(context)
    preferTypeAlias.create.'Program:exit'()
    preferTypeAlias.create.inspect(node)
    value preferTypeAlias
rules/types/prefer-type-guard.ts
    getCast(node)
    getComparedValue(node)
    getNegatedValue(node)
    getSoleReturn(statements)
    getTestedValue(node)
    preferTypeGuard.create(context)
    preferTypeGuard.create.inspect(node)
    value preferTypeGuard
rules/types/redundant-type-aliases.ts
    redundantTypeAliases.create(context)
    redundantTypeAliases.create.TSTypeAliasDeclaration(node)
    value redundantTypeAliases
rules/utilities/no-default-utility-imports.ts
    noDefaultUtilityImports.create(context)
    noDefaultUtilityImports.create.'ImportDeclaration[importKind!="type"]:has(ImportDefaultSpecifier):not(:has(ImportNamespaceSpecifier))'(node)
    value noDefaultUtilityImports
rules/utilities/no-shallow-clone-mutation.ts
    getCloneCall(target, source)
    getDominatingIsolation(prefix, mutation, source)
    getFreshIsolation(node, source)
    getNestedMemberRoot(node)
    getPriorIsolation(child, prefix, source)
    getStatementIsolation(statement, prefix, source)
    hasIsolatedPrefix(target, mutation, source)
    noShallowCloneMutation.create(context)
    noShallowCloneMutation.create.'AssignmentExpression, UpdateExpression, UnaryExpression[operator="delete"]'(mutation)
    noShallowCloneMutation.create.[MUTATING_CALL](mutation)
    noShallowCloneMutation.create.inspect(mutation, target)
    value noShallowCloneMutation
rules/utilities/prefer-native-axios.ts
    preferNativeAxios.create(context)
    preferNativeAxios.create.'MemberExpression[property.name="CancelToken"]'(node)
    preferNativeAxios.create.CallExpression(node)
    value preferNativeAxios
rules/utilities/prefer-native-jquery.ts
    isJquery(receiver, source)
    preferNativeJquery.create(context)
    preferNativeJquery.create.'CallExpression[optional=false][callee.type="MemberExpression"][callee.optional=false][callee.computed=false][callee.object.type="Identifier"]'(node)
    value preferNativeJquery
rules/utilities/prefer-native-lodash.ts
    findNativeReplacement(node, { source, types, year })
    getCollectionShape(collection, types)
    getLibraryCall(node, source)
    getMessageId(replacement)
    getShapedReplacement(method, node, source, types)
    getSyntaxShape(node)
    getTypeShape(node, types)
    hasCallback(argument, source)
    isDirectMember(callee)
    isPatternSearch(argument, source)
    preferNativeLodash.create(context)
    preferNativeLodash.create.CallExpression(node)
    value preferNativeLodash
rules/utilities/require-memoize-key.ts
    getMemoizedFunction(node, source)
    isMissingKey(keyFunction)
    requireMemoizeKey.create(context)
    requireMemoizeKey.create.CallExpression(node)
    value requireMemoizeKey
rules/variables/no-discarded-postfix.ts
    hasDiscardedUpdate(node, source)
    noDiscardedPostfix.create(context)
    noDiscardedPostfix.create.UpdateExpression(node)
    value noDiscardedPostfix
rules/variables/no-globals-shadowing.ts
    isShadowing({ name, isUnset })
    listFunctionNames(node)
    listNameSets(node)
    listNames(node)
    listShadowingNames(node)
    listVariableNames(node)
    noGlobalsShadowing.create(context)
    noGlobalsShadowing.create.':function, VariableDeclarator, CatchClause, AssignmentExpression, UpdateExpression'(node)
    unwrapPattern(node)
    value noGlobalsShadowing
rules/variables/no-keyword-declarations.ts
    listKeywordDeclarations(root)
    noKeywordDeclarations.create(context)
    noKeywordDeclarations.create.'Program:exit'(node)
    value noKeywordDeclarations
rules/variables/no-magic-numbers.ts
    findArrayPattern(node, child)
    isCallArgument(node)
    isConstantValue(node)
    isModuleConstant(declaration)
    isPatternSize(node)
    isSplitLimit(node)
    noMagicNumbers.create(context)
    noMagicNumbers.create.value(descriptor)
    value noMagicNumbers
    value require
rules/variables/no-redundant-assignment.ts
    addReference(reference, frame, flows, source)
    addToAssignment(assignment, reference, source)
    buildOutgoing(flow)
    getAssignedValues(value, state, scope)
    hasSameValues(first, second)
    indexIdentifiers(source, references, definitions)
    isExcludedWrite(reference, source)
    isLoopSetup(reference, value, source)
    isRepeatedValue(held, assigned)
    isReportable(reference, usages, source)
    isRewrite(value, reference)
    joinStates(states)
    listRedundantWrites(flow, usages, source)
    noRedundantAssignment.create(context)
    noRedundantAssignment.create.':matches(AssignmentExpression, VariableDeclarator[init])'(node)
    noRedundantAssignment.create.':matches(AssignmentExpression, VariableDeclarator[init]):exit'()
    noRedundantAssignment.create.'Program:exit'()
    noRedundantAssignment.create.Identifier(node)
    noRedundantAssignment.create.Program()
    noRedundantAssignment.create.onCodePathEnd()
    noRedundantAssignment.create.onCodePathSegmentEnd()
    noRedundantAssignment.create.onCodePathSegmentStart(segment)
    noRedundantAssignment.create.onCodePathStart(codePath)
    recordUsage(usages, variable, frame)
    solveFlows(flows)
    value noRedundantAssignment
rules/variables/prefer-immediate-return.ts
    getExitStatement(node)
    preferImmediateReturn.create(context)
    preferImmediateReturn.create.[IMMEDIATE_RETURN_DECLARATION](declaration)
    value preferImmediateReturn
rules/vue/no-vue-class-components.ts
    hasDecorator(decorators, names, source)
    isClassComponent(node, source)
    noVueClassComponents.create(context)
    noVueClassComponents.create.'ClassDeclaration, ClassExpression'(node)
    value noVueClassComponents
rules/vue/no-vue-mixins.ts
    noVueMixins.create(context)
    noVueMixins.create.'ObjectExpression > Property'(node)
    value noVueMixins
rules/vue/no-vue-updated-writes.ts
    getTarget(node, source)
    isChangedEachRun(node, target, source)
    isGuardStep(ancestor, child)
    isLoopingWrite(node, source)
    isTerminating(statement)
    isUpdatedOption(node, source)
    isVolatile(node, target, source)
    noVueUpdatedWrites.create(context)
    noVueUpdatedWrites.create.'Program:exit'()
    noVueUpdatedWrites.create.CallExpression(node)
    noVueUpdatedWrites.create.[VUE_OPTION_PROPERTIES](node)
    value noVueUpdatedWrites
rules/web/disabled-resource-integrity.ts
    disabledResourceIntegrity.create(context)
    disabledResourceIntegrity.create.[CREATE_SCRIPT_SELECTOR](node)
    getScriptSettings(variable)
    isVersionedRemoteUrl(value)
    selectIntegrityMessage(settings)
    value disabledResourceIntegrity
rules/web/dompurify-unsafe-config.ts
    dompurifyUnsafeConfig.create(context)
    dompurifyUnsafeConfig.create.CallExpression(node)
    formatListAction(key, value)
    formatValueAction(key, value)
    isDangerousName(kind, name)
    listUnsafeActions(config)
    value dompurifyUnsafeConfig
rules/web/no-any-origin-messages.ts
    isDelegate(listener, event)
    isDomReceiver(source, types, node)
    isEventVerified(source, identifier, jqueryEvents)
    isInIfStatement(node)
    isMemberVerified(source, member, jqueryEvents)
    isNameCompared(source, logical, levels)
    isOriginVerified(source, listener, event)
    isUnionVerified(source, member, jqueryEvents)
    isWindow(source, types, node)
    noAnyOriginMessages.create(context)
    noAnyOriginMessages.create.[ADD_LISTENER_SELECTOR](node)
    noAnyOriginMessages.create.[ON_MESSAGE_SELECTOR](node)
    noAnyOriginMessages.create.[POST_MESSAGE_SELECTOR](node)
    noAnyOriginMessages.create.checkListener(node, report)
    value noAnyOriginMessages
rules/web/no-client-environment.ts
    getMemberName(member)
    listEnvironmentNames(node)
    listGlobalEnvironmentReads(source)
    listHostEnvironmentReads(host, source)
    listPropertyReads(property, source)
    noClientEnvironment.create(context, [options])
    noClientEnvironment.create.'Program:exit'()
    noClientEnvironment.create.MemberExpression(node)
    noClientEnvironment.create.reportPrivateRead(node, publicNames)
    value noClientEnvironment
rules/web/no-unsafe-sanitizer-bypass.ts
    getSanitizerProperty(node, source)
    isLiteralSanitizerValue(node, source, seen?)
    noUnsafeSanitizerBypass.create(context)
    noUnsafeSanitizerBypass.create.CallExpression(node)
    value noUnsafeSanitizerBypass
rules/web/require-noopener.ts
    requireNoopener.create(context)
    requireNoopener.create.[WINDOW_OPEN_SELECTOR](node)
    requireNoopener.create.getText(node)
    value requireNoopener
rules/web/require-server-only.ts
    requireServerOnly.create(context)
    requireServerOnly.create.Program(node)
    requireServerOnly.create.isRuntimeImport(statement)
    value requireServerOnly
types/accessibility.ts
    type HeaderIssue
    type JsxAttributeValue
    type PlacedRow
    type TableBlock
    type TableCell
types/assertions.ts
    type AssertedValue
    type Assertion
    type AssertionChain
    type AssertionChecks
    type AssertionComparison
    type AssertionFinding
    type AssertionKind
    type AssertionPredicate
    type AssertionSearch
    type AssertionStyle
    type AssertionStyles
    type CallbackScope
    type ChaiChain
    type ChainLink
    type ComparisonAssertion
    type CompilerNode
    type ConstantFinding
    type ExpectCall
    type MatcherSuggestion
    type OrderedArguments
    type PlacementState
    type ThenCall
    type ThrowAssertion
    type UncertainPair
types/aws.ts
    type AdminAccess
    type CdkFinding
    type CdkIssue
    type CdkLiteralTarget
    type CdkPathResult
    type CdkPropertyCheck
    type CdkResult
    type CdkTarget
    type PolicyKeys
    type PolicyStatement
    type PublicGrant
    type StorageIssue
types/control-flow.ts
    type Branch
    type BranchSet
    type DecidedVariable
    type SwitchCasesOptions
    type TestedName
types/functions.ts
    type CheckedSignature
    type ParameterNames
    type PromiseUse
    type ReturnScope
    type SwappedPair
    type TrivialFunctionsOptions
types/plugin.ts
    type CallNode
    type CheckedType
    type CounterUpdate
    type FileContext
    type FunctionNode
    type ImportSource
    type LocalFunction
    type MemberAssignment
    type MemberCall
    type PackageFacts
    type RuleContext
    type RuleDocs
    type TypeCategory
    type TypeChecker
    type TypeReader
    type VersionCeiling
types/security.ts
    type CallText
    type ClearTextListener
    type ClearTextReport
    type ClientEnvironmentOptions
    type EscapingSetting
    type IntegrityMessage
    type MethodCall
    type RequestDataCall
    type RequestDataTarget
    type ScriptSettings
    type SizedForm
    type UploadForm
types/structure.ts
    type CommentGroup
    type ImportBlock
    type ImportBoundariesOptions
    type RelativeImport
    type RenamedValue
    type RestrictedSyntaxOptions
    type TrivialFilesContext
    type TrivialFilesOptions
types/testing.ts
    type CalleeChain
    type EarlyReturnFramework
    type QueryUse
    type SimilarTest
    type SkipFramework
    type SuiteMember
    type TableCall
    type TestCall
    type TestCallee
    type TestFramework
    type TestOrigin
    type TitleScan
    type UiFrameworks
types/utilities.ts
    type Isolation
    type LibraryCall
    type NativeMessageId
    type NativeReplacement
    type StateHook
types/variables.ts
    type AssignedValues
    type AssignmentFrame
    type GroupRead
    type KeyWrite
    type MagicNumbersOptions
    type NameSet
    type NamedNode
    type PathFrame
    type SegmentFlow
    type ValueState
```

## Website

`docs/src`

```text
changelog.ts
    changelogLoader.load(context)
    readReleaseDates(folder)
    splitReleases(text)
    value changelogLoader
components/Button.astro
    type Props
    value classes
    value { kind, href, size, chevron, class: className, ...attributes }
components/ChecksTable.astro
    value { checksTable }
components/Chip.astro
    type Props
    value words
    value { text, command }
components/CopyButton.astro
    type Props
    value { label, text }
components/Icon.astro
    type Props
    value { name, size, ...attributes }
components/InitCommands.astro
components/InlineText.astro
    type Props
    value spans
    value { text }
components/InstallPill.astro
    type Props
    value first
    value options
    value { menuId, manager }
components/JsonFields.astro
    type Props
    value tables
    value { command, links }
components/ListRows.astro
    type Props
    value hidden
    value shown
    value { rows, more, label }
components/PageLink.astro
    type Props
    value { href, class: className }
components/PathText.astro
    type Props
    value segments
    value { text }
components/Pill.astro
    type Props
    value { state }
components/ReleaseCover.astro
    type Props
    value cover
    value covers
    value { version, width, loading }
components/SetupPromptButton.astro
components/StackLogo.astro
    type Props
    value color
    value { hex, path }
    value { name, size }
components/Tile.astro
    type Props
    value image
    value images
    value { art, size, alt, loading }
components/TitleLines.astro
    type Props
    value { lines }
components/frame/FeaturesPanel.astro
components/frame/Footer.astro
components/frame/Header.astro
    type Props
    value { variant }
components/frame/IntegrationsPanel.astro
components/frame/Layout.astro
    type Props
    value canonical
    value description
    value image
    value { title }
components/frame/Lockup.astro
components/frame/Menu.astro
components/frame/Panel.astro
    type Props
    value { id, label }
components/home/Agents.astro
    value agentsText
components/home/Checks.astro
    value { commits, fixes }
components/home/Hero.astro
components/home/Intro.astro
    type Props
    value { id, lines, lead, art, align }
components/home/Section.astro
    type Props
    value { labelledby }
components/home/Strict.astro
components/home/Tools.astro
components/mocks/AgentSession.astro
    type Props
    value { app, request, steps, result, prompt }
components/mocks/Annotation.astro
    type Props
    value after
    value before
    value start
    value { file, lines, line, finding }
components/mocks/CheckRun.astro
    type Props
    value { title, head, note, label, rows }
components/mocks/CommitMessage.astro
    type Props
    value { file, label, lines, line, finding }
components/mocks/ExplainView.astro
    type Props
    value explanation
    value parts
    value { command, check, rule, terms }
components/mocks/FileView.astro
    type Props
    value lineNumbers
    value { code, lang, label, marks, numbers }
components/mocks/FixStream.astro
    type Props
    value { command, run, state, label, lines }
components/mocks/LevelSwitch.astro
    type Props
    value rows
    value selected
    value { command, label, levels, checks }
components/mocks/ListWindow.astro
    type Props
    value shown
    value { title, label, groups }
components/mocks/MockCard.astro
    type Props
    value { label, class: className }
components/mocks/RuleTree.astro
    type Props
    value [first]
    value folders
    value rows
    value { project, label, agents, settings, rules }
components/mocks/Runbook.astro
    type Props
    value numbers
    value prompt
    value runbook
    value { promptTitle, promptLabel, copyLabel, file, label, excerpt, promptWidth, excerptWidth }
components/mocks/SetupWindow.astro
    type Props
    value configurations
    value settings
    value stacks
    value unknown
    value { languages, languagesLabel, copyLabel, links }
components/mocks/StagedFiles.astro
    type Props
    value lists
    value { hook, groups, waiting, files }
components/mocks/Timeline.astro
    type Props
    value { rows }
components/mocks/TomlEditor.astro
    type Props
    value marks
    value { name, code, label, copyLabel, markedKeys }
components/mocks/Window.astro
    type Props
    value hasFooter
    value hasTabs
    value { file, title, copy }
components/sections/Closing.astro
    type Props
    value { manager }
components/sections/Columns.astro
    type Props
    value { title, columns }
components/sections/Divider.astro
components/sections/ListColumns.astro
    type Props
    value { columns }
components/sections/PageHero.astro
    type Props
    value { art, title, lead, action }
components/sections/Split.astro
    type Props
    value { title, text, link, mirror }
components/starlight/Footer.astro
components/starlight/Head.astro
    value { title }
components/starlight/Header.astro
components/starlight/MenuFooter.astro
components/starlight/MobileMenuToggle.astro
components/starlight/PageTitle.astro
    value section
    value { entry, sidebar }
    value { title, description }
components/starlight/RuleRedirect.astro
    value id
    value link
components/starlight/Sidebar.astro
    value changelog
    value place
    value { sidebar }
    value link
    value tree
components/starlight/TableOfContents.astro
    value toc
components/starlight/TreeList.astro
    type Props
    value items
    value { entries, depth, place }
components/starlight/TwoColumnContent.astro
    value { editUrl }
components/starlight/theme/Provider.astro
    value choices
    value choice
    value isLight
    value theme
components/starlight/theme/Select.astro
    ThemeSwitch.connectedCallback()
    ThemeSwitch.connectedCallback.applyChoice(choice)
    type ThemeSwitch
config/changelog.ts
    value CHANGELOG_LOADER_NAME
    value CHANGELOG_PAGES
    value COMMIT_HASH
    value COMMIT_LIST
    value NOTES_HEADING
    value RELEASE_HEADING
    value RELEASE_TITLES
    value SENTENCE_END
    value SUMMARY_SENTENCES
    value TAG_PREFIX
config/features/mocks.ts
    value ANNOTATION
    value COMMIT_MESSAGE
    value DIFF_RUN
    value EXPLAIN_VIEW
    value LEVEL_SWITCH
    value PRE_PUSH
    value RULE_TREE
    value SETUP_RUNBOOK
    value STAGED_FILES
    value WORKFLOW_FILE
config/features/pages.ts
    value CHECKS_COLUMN
    value DOCS_PAGES
    value FEATURE_PAGES
    value GUIDES_TITLE
    value QUICKSTART_LINK
    value [HOOKS_FEATURE, AGENTS_FEATURE, CHECKS_FEATURE, CI_FEATURE]
config/frame.ts
    value ART_DENSITIES
    value CHANGELOG_URL
    value CHIP_BREAK
    value CLOSING
    value DOCS_HOME_URL
    value FEATURES
    value FILE_GAP
    value FOOTER_COLUMNS
    value FOOTER_LABEL
    value FOOTER_LEGAL
    value HEADER_LABELS
    value INSTALL_COMMAND_SEPARATOR
    value LOCKUP_MARK
    value MARKDOWN_BLOCK_START
    value MARKDOWN_KEPT_LINE
    value MARKDOWN_LIST_MARKER
    value MARKDOWN_UNWRAPPED
    value MENU_FOOTER_LINKS
    value MENU_LABELS
    value MOCK_WORD
    value NOT_FOUND
    value PILL_LABELS
    value RULE_OPENING
    value SETUP_PROMPT
    value SETUP_PROMPT_LABELS
    value SKIP_LINK_LABEL
    value TILE_ART_SCALE
    value TOML_ARRAY_INDENT
    value TOML_LINE_WIDTH
config/home/mocks.ts
    value AGENTS_FILE
    value AGENT_SESSION
    value COMMIT_TIMELINE
    value FIX_STREAM
    value IGNORE_FILE
    value SETUP_LANGUAGES
config/home/sections.ts
    value AGENTS_SECTION
    value CHECKS_SECTION
    value HERO
    value HERO_ART_WIDTHS
    value HOME_PAGE_TITLE
    value RECORD_SECTION
    value SETUP_SECTION
    value STRICT_SECTION
    value TOOLS_SECTION
    value [HOOKS_FEATURE, AGENTS_FEATURE, CHECKS_FEATURE]
config/icons.ts
    value ICONS
    value ICON_STROKE_WIDTH
    value ICON_VIEW_BOX
config/integration/pages.ts
    value INTEGRATION_PAGES
config/integration/timelines.ts
    value INTEGRATION_TIMELINES
config/integrations.ts
    value FIRST_SENTENCE
    value INTEGRATIONS
    value INTEGRATIONS_INDEX
    value INTEGRATION_SECTIONS
    value LIST_ROWS
    value RULE_EXCERPT
    value RULE_FILE_FOLDER
    value RULE_FILE_SECTION
    value SPLIT_SIDES
    value checkIdSchema
    value configurationNameSchema
    value findingSchema
    value integrationPageSchema
    value settingValueSchema
    value settingsTableSchema
    value settingsTablesSchema
config/logos.ts
    value CONTRAST_OFFSET
    value HEX_CHANNEL
    value HEX_RADIX
    value LOGOS
    value LOGO_MIN_CONTRAST
    value LOGO_TEXT_COLOR
    value LUMINANCE_WEIGHTS
    value SRGB_CHANNEL_MAX
    value SRGB_GAMMA
    value SRGB_LINEAR_LIMIT
    value SRGB_LINEAR_SLOPE
config/markdown-copies.ts
    value MARKDOWN_ASIDE_CLASS
    value MARKDOWN_CODE_FRAME
    value MARKDOWN_CODE_TITLE
    value MARKDOWN_FILE
    value MARKDOWN_HEADINGS
    value MARKDOWN_OPTIONS
    value MARKDOWN_PAGE_STATUS
    value MARKDOWN_SKIPPED
    value MARKDOWN_TITLE_PROPERTY
    value MARKDOWN_TRAILING_LINE
    value PAGE_FILE
config/reference.ts
    value ALL_FILES_LABEL
    value ALWAYS_SELECTED_MESSAGE
    value ANGLE_BRACKETS
    value BANNED_NAME_MESSAGE
    value CATEGORY_PLACEHOLDER
    value CHECKS_DESCRIPTION
    value CHECKS_HEADING
    value CHECKS_OPENING
    value CHECK_FIX_MESSAGE
    value CHECK_NEEDS_LABELS
    value CHECK_RUN_LABELS
    value CI_BASE_ROWS
    value COMMANDS_DESCRIPTION
    value COMMANDS_OPENING
    value COMMAND_JSON_FIELDS
    value CONDITION_SEPARATOR
    value CONFIGURATIONS_DESCRIPTION
    value CONFIGURATIONS_OPENING
    value CONFIGURATION_TITLE_LABEL
    value CONFIG_FILES_HEADING
    value DEFAULTS_HEADING
    value DEFAULT_OPTION_DESCRIPTION
    value DEFINITION_HEADING
    value DOCS_SOURCE_NAME
    value ENVIRONMENT_VARIABLES
    value ENVIRONMENT_VARIABLES_HEADING
    value ERROR_DESCRIPTIONS
    value ESLINT_FIX_MESSAGE
    value EXAMPLE_MESSAGE
    value EXIT_CODES_HEADING
    value EXIT_CODE_HEADING
    value GITHUB_BASE_LABELS
    value GITLAB_BASE_LABELS
    value GLOBAL_OPTIONS_HEADING
    value HELP_HEADING
    value IGNORED_PATHS_HEADING
    value INSTALLED_HEADING
    value LANGUAGE_PLACEHOLDER
    value LEVEL_ADVICE
    value LEVEL_ROWS
    value LEVEL_SUGGESTION
    value LINT_RULES_HEADING
    value LISTED_VALUES_LIMIT
    value LITERAL_CONSTRUCTS
    value LOCAL_FILES_MESSAGE
    value MINOR_HEADING_LEVEL
    value MONOREPOS_SCOPE_MESSAGE
    value NO_CONFIG_MESSAGE
    value OPTION_FLAG
    value PAGES_FOLDER
    value PURPOSE_HEADING
    value REASONED_VALUE_LABEL
    value REFERENCE_FOLDERS
    value REFERENCE_IDS_KEY
    value REFUSED_FORM_LABEL
    value REFUSED_SUPPRESSION_MESSAGE
    value RULES_OFF_HEADING
    value RULE_FILES_HEADING
    value RULE_FILE_HEADING
    value SCHEMA_TYPE_LABELS
    value SECTION_HEADING
    value SELECTED_HEADING
    value SELF_INSTALL_LABEL
    value SENTENCE_END
    value SETS_HEADING
    value SETTINGS_DESCRIPTION
    value SETTINGS_HEADING
    value SUBSECTION_HEADING_LEVEL
    value SUPPRESSIONS_CHECK
    value SUPPRESSION_FORMS_HEADING
    value TABLE_HEADING_LEVEL
    value TOOLS_VERSIONS_HEADING
    value TOPIC_DESCRIPTION_END
    value TOPIC_LABELS
    value TOP_LEVEL_ANCHOR
    value TOP_LEVEL_HEADING
    value TURN_OFF_HEADING
    value TYPE_INFORMATION_MESSAGE
config/scripts.ts
    value COPY_MESSAGES
    value COPY_RESET_DELAY
    value DEFAULT_THEME
    value HEADER_SCROLL_OFFSET
    value INSTALL_OPTION_SELECTOR
    value PANEL_CLOSE_DELAY
    value PANEL_HOVER_QUERY
    value TAB_SELECTOR
    value THEME_SCHEME_QUERY
    value THEME_STORAGE_KEY
config/setup.ts
    value ADD_COMMANDS
    value BEFORE_YOU_START
    value CLI_SPECIFIER
    value DOCUMENTATION
    value EVALUATION
    value EVALUATION_HEADING
    value EVALUATION_PROMPT
    value EVALUATION_START
    value GSPOT_PACKAGES
    value LANGUAGE_CONFIGURATIONS
    value LANGUAGE_LIST
    value LANGUAGE_PROGRAMS
    value LLMS_OPENING
    value MISE_HOST_LIST
    value OVERVIEW
    value REFERENCE_INDEX
    value RELEASE_AGE
    value RELEASE_AGE_EXCLUSIONS
    value RELEASE_AGE_HEADING
    value RELEASE_AGE_REFUSALS
    value RELEASE_AGE_SNIPPETS
    value SETUP
    value SETUP_RUNBOOK
    value START_COMMANDS
    value SUPPORT
config/site.ts
    value CANVAS_COLOR
    value CODE_LANGUAGE_TITLES
    value CODE_SEGMENT_CLASS
    value CODE_SEGMENT_END
    value CODE_SEGMENT_HYPHEN
    value CODE_SEGMENT_MAX_LENGTH
    value CODE_THEME
    value CODE_THEME_LIGHT
    value CODE_WRAP_CHARACTER
    value DESCRIPTION_META
    value DOCS_FOOTER_LABELS
    value EDIT_URL
    value FAVICON
    value GIT_LOG_BYTES
    value HTML_ESCAPES
    value HTML_SPECIAL_CHARACTER
    value INLINE_CODE_SPAN
    value MERMAID_THEME
    value NPM_URL
    value OPEN_GRAPH
    value OPEN_GRAPH_CODE
    value OPEN_GRAPH_HEADING
    value OPEN_GRAPH_IMAGE_META
    value OPEN_GRAPH_LINE_BREAK
    value OPEN_GRAPH_MARKUP
    value OPEN_GRAPH_TABS
    value OVERVIEW_LABEL
    value PAGE_SOURCES
    value PAGE_TITLE_ID
    value RELEASES_URL
    value REPOSITORY_URL
    value SCROLL_FADE_CLASS
    value SIDEBAR
    value SIDEBAR_LOGOS
    value SITE_ICONS
    value SITE_TITLE
    value SOURCE_GROUP
    value SOURCE_PATTERN_SPECIAL
    value TABLE_BOX_CLASS
    value TABLE_HEADING_TAGS
    value THEME_CHOICES
    value THEME_SWITCH_LABEL
    value TITLE_DELIMITER
content.config.ts
    buildDocsSource()
    buildDocsSource.load(context)
    buildGuideIndex(context)
    value collections
    value configurationNameSchema
    value guideSchema
contrast.ts
    measureContrast(color, background)
env.d.ts
markdown-copies.ts
    buildTagConverters(page)
    buildTagConverters.aside(state, node)
    buildTagConverters.div(state, node)
    buildTagConverters.pre(_, node)
    convertPage(html, url)
    markPage(page)
    type HastElement
    type MdastNode
    value markdownCopies
    writeMarkdownCopies({ dir })
mock-text.ts
    excerptFile(text, { lines, width })
    excerptMarkdown(text, { lines, width })
    findBlockEnd(viewLines, lines)
    formatSettingsFile({ configurations, tables })
    formatTomlLine(key, value)
    readBlock(lines, start)
    wrapMarkdown(text, width)
    wrapWords(text, width)
open-graph.ts
    planCard(dist, file, assets)
    selectCardTopic(file, assets)
    value ART_FOLDER
    value PLAYWRIGHT_CLI
    value SANS_FONT
    value openGraphImages
    writeOpenGraphImages({ dir })
page-dates.ts
    buildSitemap(root)
    buildSitemap.serialize(page)
    findPageTime(pathname, times)
    readFileTimes(root)
pages/404.astro
pages/[integration].astro
    getStaticPaths()
    type Props
    value [timelineText, timelineLabel]
    value description
    value docsColumn
    value docsLabel
    value examplesLabel
    value hasPlugins
    value hasRules
    value heroTitle
    value lintGroups
    value lintLabel
    value lintText
    value lintTitle
    value listColumns
    value mirrored
    value pageTitle
    value pluginsText
    value ruleCopyLabel
    value ruleFile
    value ruleFileLabel
    value ruleText
    value runsText
    value runsTitle
    value sections
    value settingsLabel
    value splits
    value stage
    value timelineRows
    value { integration, facts, docsHref }
    value { name, slug, logo }
    value { page, settingsFile, checks, timeline, examples, lint, rule }
pages/agents.astro
    value [prompt, rules, session]
    value { title, art, heading, lead, docs, sections, columns }
pages/changelog/[version].astro
    getStaticPaths()
    type Props
    value [description]
    value shownDate
    value { Content }
    value { release }
    value { version, summary, date }
pages/changelog/index.astro
    value dates
    value entries
    value releases
    value versions
pages/checks.astro
    value [levels, fixes, explain]
    value { title, art, heading, lead, docs, sections, columns }
pages/ci.astro
    value [pipeline]
    value [workflow, changes, annotations]
    value { title, art, heading, lead, docs, sections, columns }
pages/gspot.schema.json.ts
    GET()
pages/hooks.astro
    value [staged, push, message]
    value { title, art, heading, lead, docs, sections, columns }
pages/index.astro
pages/llms.txt.ts
    GET()
pages/manifest.webmanifest.ts
    GET()
pages/setup.md.ts
    GET()
reference/checks.ts
    buildCheckIndex()
    formatCheckRequirements(needs)
    formatCheckRun(reference)
    formatCheckSection(reference)
    formatCheckTable(checks)
    formatRuleTable(reference)
    formatSuppressionComment(suppression)
    formatTurnOff(reference)
reference/commands.ts
    buildCommandPage()
    formatChoices(value)
    formatCommand(command)
reference/configurations.ts
    buildConfigurationPage(configuration, guides)
    buildConfigurationPages(guides)
    formatConfigurationGuide(name, guides)
    formatLintRulesOff(configuration)
    formatRuleFiles(configuration)
    formatSelection(configuration)
    formatToolVersion(configuration, tool)
    listInstalledSections(configuration)
    listWrittenFiles(configuration)
reference/eslint-plugin.ts
    buildPluginPages()
    buildTopicPage(label, rules)
    formatPluginPresets()
    formatRuleConfigs(name)
    formatRuleOptions({ schema, defaultOptions })
    formatRuleSection(rule)
    formatTopicIndex(topic, label, rules)
reference/integrations.ts
    assertSettings(page)
    buildIntegrationFacts(slug)
    listExamples(page, stack)
    listLevelAll(configurations, stack)
    listLintRules(page, configurations)
    listSelectedConfigurations(names)
    readStackRuleFile(configurations)
    readTimelineStage(page, selected)
    type Configuration
reference/json-output.ts
    buildJsonRows(command, fields, links)
    buildJsonTables(command, links?)
reference/markdown.ts
    buildReferencePage(title, description, body)
    buildTableRow(cells)
    formatConfigurationLink(name, check?)
    formatHeadingHtml(title, level, anchor)
    formatSection(title, body, level?, anchor?)
    formatTable(header, rows)
    formatText(text)
    value MARKDOWN_OPTIONS
reference/rule-files.ts
    buildRuleIndex(targets)
    findRuleConfiguration(target)
    readRuleFile(target)
reference/settings.ts
    buildSettingHeading(key, kind)
    buildSettingsPage()
    formatAcceptedValue(accepted)
    formatDefaults(variants)
    formatLanguageDefaults(variants)
    formatPresence({ required, default: schemaValue, variants })
    formatReasonedValue({ alternatives })
    formatScopeSection(node)
    formatSetting(node)
    formatSettingKeys(nodes, headingLevel)
    formatSettingLink(key)
    formatSettingTable(node, headingLevel)
    formatVariantSection(node, headingLevel)
    getSettingHeading(key)
route-data.ts
    dropTitleOnlyContents(route)
    removeDescriptionBackticks(route)
    value onRequest
scripts/copy.ts
    value status
    value timers
scripts/fade.ts
    markOverflow(region)
    value observer
scripts/header.ts
    value header
scripts/install.ts
    selectInstallOption(option, pill)
scripts/panels.ts
    openOnHover(trigger, panel)
    openOnHover.close(event)
    openOnHover.open(event)
    value hover
scripts/tabs.ts
    MOVES.ArrowLeft(index, count)
    MOVES.ArrowRight(index, count)
    MOVES.End(_, count)
    MOVES.Home()
    selectTab(tab)
    value MOVES
sidebar.ts
    buildSidebarList(entries, depth, place)
    buildTreeGroup(group, place)
    findSidebarPlace(sidebar, pathname)
social-image.ts
    buildSocialImageUrl(pathname, site)
types/frame.ts
    type ArtFile
    type ButtonKind
    type FeatureLink
    type FooterColumn
    type HeaderVariant
    type IconName
    type Integration
    type LogoName
types/mocks.ts
    type AgentStep
    type CheckRunRow
    type CodeLine
    type FileExcerpt
    type FileLanguage
    type FileRow
    type FixLine
    type ListGroup
    type ListRow
    type MockFinding
    type MockSpan
    type PillState
    type SetupFramework
    type SetupLanguage
    type SetupSettings
    type StagedFile
    type TimelineDetail
    type TimelineRow
    type TomlValue
types/pages.ts
    type ConfigurationGuide
    type IntegrationFacts
    type IntegrationPage
    type IntegrationRoute
    type IntegrationSlug
    type OpenGraphAssets
    type OpenGraphCard
    type ReferencePage
    type Release
    type ReleaseRoute
    type SidebarEntry
    type SidebarPlace
    type SidebarTreeGroup
    type SidebarTreeLink
    type TimelineStage
types/reference.ts
    type AcceptedSettingValues
    type CheckNeed
    type JsonField
    type JsonTable
    type SectionLinks
    type SettingReference
    type SettingVariant
    type Suppression
types/sections.ts
    type FeatureCell
    type FeaturePage
    type GuideColumn
    type PageLink
    type SplitSection
    type ToolMark
```

## Test support

`tests/setup`

```text
cli/checks.ts
    getBuiltInCheck(checkId, selection?)
    planSandboxCheck(session, checkId, options?)
    runSandboxCheck(root, checkId, options?)
    runSandboxChecks(sandbox, options)
    value SHIPPED_RUN
cli/commands.ts
    assertRefusalWithoutWrites(root, commandArguments, error)
    listFindingRows(report)
    parsePassingReport(output)
    readSuppressionResults(root, paths, reported)
    runGspot(cwd, commandArguments, environment?, options?)
    runGspotStep(sandbox, commandArguments)
    runPushCommand(root, command, stdin)
    value CLI_BIN
cli/generated-files.ts
    getManifestTarget(configuration, file)
    getRuleFilePath(configuration, file)
    getSandboxConfigPath(session, tool, scopePath?)
    readGeneratedFile(settings, path, files)
cli/init.ts
    applySandboxInit(root, options?)
    planSandboxInit(root, options?)
cli/manifests.ts
    buildConfiguration(name, { tables })
    getShippedCheck(checkId)
cli/matchers.ts
    captureRejection(promise)
    matchFields(shape)
cli/naming.ts
    readScopeNamingSettings(text, scopePath?)
cli/pipelines.ts
    runPipelineScript(provider, pipeline, options)
cli/samples.ts
    assertCheckSample(sandbox, sample, listChecks?, cleanSource?)
    listReportedChecks(sandbox, sample)
    runCheckOnChanges(sandbox, changes)
cli/settings.ts
    buildSandboxSettings(configurations, options?)
    validateSettingsText(text, root?)
    value BASH_SYNTAX_CHECK
    value BASH_SYNTAX_PUSH_CHECK
    value BASH_SYNTAX_RECORD
cli/sql.ts
    writeSqlProject(root, dialect, source)
cli/supabase.ts
    prepareSupabaseStaleTypes(root, answers, options?)
    prepareSupabaseStaleTypes.runCheck()
cli/swift.ts
    prepareSwiftCheck(sandbox, checkId, files?)
    redirectCacheFolder()
cli/tools.ts
    buildNpmToolInstall(session)
    buildPythonToolFiles(tool)
    buildToolLockfiles(configurations)
    fakeNpmPackage(root, npmPackage)
    fakeNpmTool(root, tool)
    fakeToolExecutables(names)
    fakeToolExecutables.findVersionPin(command)
    readToolProjectFiles(root, packageManager)
    serveGrammar(request)
eslint/lint.ts
    listLintFindings(eslint, root, files, rules)
    listLintMessages(eslint, file, rule)
    prepareEslint(root, options?)
    readEslintRules(eslint, files)
eslint/rule-tester.ts
    buildTypedRuleTester()
    createPackageRoot(manifests)
    value commonjsRuleTester
    value ruleTester
    value typedRuleTester
programs/checks/arguments.ts
    value isEqual
    value isIncluded
    value { values, positionals }
programs/checks/contents.ts
    value paths
    value reports
programs/checks/dependency.ts
    value modulePath
    value pair
    value separator
    value { isPassing }
    value { values }
programs/checks/eslint-plugin.ts
    value commonjs
    value findings
programs/checks/replacement.ts
    value [text, replacement, ...paths]
programs/checks/search.ts
    value contents
    value found
    value reports
    value text
    value { values, positionals }
programs/checks/staged.ts
    value bytes
    value isExecutable
    value isIsolated
    value { values }
programs/checks/stylelint.ts
    value [stylesheet]
    value findings
    value result
    value stylelint
programs/fakes/generator.ts
    value [output]
    value state
programs/fakes/git.ts
    value checkouts
    value git
    value { own, call }
    value { values }
programs/fakes/mise.ts
    value { own, call }
    value { values }
programs/fakes/package-bin.ts
programs/fakes/site-build.ts
    value pairs
    value { values }
programs/fakes/swift.ts
    value { own, call }
    value { values }
programs/fakes/tool.ts
    findStopCode()
    steps.'stdout-hex'(hex)
    steps.'write-hex'(pair)
    steps.append(pair)
    steps.delete(path)
    steps.line(line)
    steps.mark(mark)
    steps.record(path)
    steps.stderr(text)
    steps.stdout(text)
    steps.text(text)
    steps.write(pair)
    value option
    value steps
    value stopCode
    value { values, positionals }
    waitForFiles()
programs/fakes/xcodebuild.ts
    value bundle
    value exitIndex
    value isTestRun
programs/processes/assets.ts
    value text
programs/processes/cli.ts
    value [option, marker, ...markedCall]
    value call
    value { runProgram }
programs/processes/command.ts
    value [command, ...commandArguments]
    value result
programs/processes/descendant.ts
    value descendant
    value { values }
programs/processes/modules.ts
    value modules
programs/processes/node-version.ts
    value [version, bin, ...cliArguments]
programs/processes/output.ts
    value text
    value { values }
programs/processes/process-group.ts
    value [exitCode]
programs/processes/revisions.ts
    value [timeoutSeconds, reportPath]
    value gitFolder
    value gitFolderOutput
    value hash
    value head
    value headOutput
    value index
    value indexed
    value isHeadKept
    value nested
    value reports
    value root
    value workingBytes
programs/processes/sigterm.ts
    cleanUp()
    value [answer]
    value timer
runner/integration.ts
    value launcherFolder
    value registry
    value resources
    value toolFolders
    value toolPaths
    value work
runner/npm-registry.ts
    answerRegistryRequest(request, registry)
    buildPackageDocument(packed, tarball)
    runNpmPack(workFolder, declarations)
    startNpmRegistry(workFolder, options?)
    startNpmRegistry.fetch(request)
runner/prepare.ts
    installTestTools()
    value paths
runner/run-folder.ts
    linkGrammars(cache)
    prepareRunFolders(resources)
    value REPOSITORY_ROOT
    value SHARED_GRAMMARS
    value TEST_RUN_FOLDER
runner/test-tools.ts
    value folder
    value pins
    value session
runner/unit.ts
    value resources
sandboxes/changes.ts
    changeSandbox(sandbox, changes)
    changeSandbox.restore()
    deleteLeftover(root, path)
    listIgnoredFiles(root)
    writeChanges(root, changes)
    writeSandboxChanges(sandbox, changes)
sandboxes/create.ts
    createSandbox(plan)
    createSharedSandbox(plan)
    createSharedSandbox.run(cwd, commandArguments)
    pinSandboxNpm(root)
    prepareInstalledSandbox(root, plan)
    prepareInstalledSandbox.run(cwd, commandArguments)
    runGspotInit(sandbox, options)
    writeSandbox(root, plan)
    writeUninstalledSandbox(root, plan)
sandboxes/node-modules.ts
    linkInstalledModules(modulesFolder)
    linkPackages(modulesFolder, names)
    linkTypescript(modulesFolder)
    listPackageNames(modulesFolder)
    value FOLDER_LINK_TYPE
    value testModules
    value toolModules
    value workspaceModules
sandboxes/projects/gspot.ts
    createGspotProject()
    createGspotProject.run(cwd, commandArguments)
    value isolatedEnvironment
sandboxes/projects/python.ts
    createPythonProject(root, options)
sandboxes/repositories.ts
    createGitSandbox(files, options?)
    prepareNestedRepository(root)
    preparePushRepository(root)
system/environment.ts
    overrideEnvironment(variables)
    overrideEnvironment.[Symbol.dispose]()
    setEnvironmentVariables(environment, changes)
    value environment
system/fakes.ts
    fakeCommands(match?, spawn?)
    fakeCommands.[Symbol.dispose]()
    fakeExecutableLookup(path)
    fakeExecutableLookup.lookUp(name, options?)
    fakePackageFolder(folder)
    fakePackageFolder.[Symbol.asyncDispose]()
system/files.ts
    readTree(root)
system/git.ts
    commitAll(cwd, message?)
    markExecutable(cwd, path)
    readHeadCommit(cwd)
    runGitStep(cwd, commandArguments, environment?)
    writeIndexEntries(cwd, source, path, stages)
system/platform.ts
    hasLinuxDocker()
    value isLinux
    value isMacos
    value isWindows
system/processes.ts
    captureChild(child)
    captureChild.[Symbol.asyncDispose]()
    isRunning(pid)
    limitCommand(command, options)
    readCommandResult(result, limited)
    spawnBlockingCommand(command, options)
    spawnChild(command, options)
    spawnCommand(command, options)
    waitForExit(pid)
    waitForFile(path)
system/programs.ts
    readCallRecords(log)
    splitProgramArguments()
    writeLauncher(target, command)
    writeProgramCommand(folder, path, program, ...programArguments)
system/terminal.ts
    captureTerminal()
    fakeTerminals(terminals)
```
