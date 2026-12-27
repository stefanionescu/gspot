# Gspot review and change plan

Use commit `74328a05a9` as the baseline. This file records findings and proposed changes. It does not authorize a
release, a deploy, or edits to another repository.

## How to use the review

The 26 December review covers the CLI, the ESLint plugin, the site, automation, package contents, and tests.
Git excludes the local `plan/` folder. Open `plan/index.html` offline.
Search by path, function, parameter, command, check, rule, or change. Follow a result to the source.

| Question                                                        | Folder under `plan`   | Start with                                                |
| --------------------------------------------------------------- | --------------------- | --------------------------------------------------------- |
| What changes first and how do I prove the fix?                  | `changes`             | `dependencies.md` and the linked function diagrams        |
| How does a command reach a check, writer, or tool?              | `system` and `state`  | `interfaces.md` and the transition tables                 |
| Which files, callbacks, signatures, and arguments are involved? | `map`                 | `files.md` and the `contracts` folder                     |
| Which tests accepted broken behavior?                           | `tests`               | `experiments.md`, `status.md`, `reach.md` and `matrix.md` |
| Which text, buttons, widths, and links change on each route?    | `design`              | `product.md` and `SPEC.md`                                |
| What happened to the earlier recommendations?                   | `audit` and `history` | `decisions.md` and `workflows.md`                         |

The source inventory includes this plan, tracked files, and nonignored source files. It excludes the local review
folder and installed dependencies. The 8 December map described `a2abf8d023`. Another 78 commits changed
356 paths. The new maps replace those drafts.

The review rebuilds from the current source and the evidence in `plan/`. Use the audit to trace each earlier
finding to its current assessment.

The history covers 4,923 commits from 16 September to 21 December. The old implementation ledger stops before `2f6cc76f0d`.
That commit counts stopped services and missing dependencies separately. Keep that behavior and its tests.

The tag `v0.4.9` points to `cf9d7ed8ae`. The current source still prints 0.4.9 but includes eight later commits.
Use the commit ID when reproducing these results. The published version alone cannot identify this build.

The 108 work items name the current owners and the result each change needs. The interface review follows 222
functions to 2,212 direct calls. The 276 diagrams include 104 state machines with separate proposed
versions of 79 machines. The local viewer includes callbacks and unresolvable calls. A reference from a
registry, framework, or external caller can keep a function in use even if no direct call appears.

The local review maps 178 earlier findings, 120 questions, 90 cleanup proposals, and 224 historical changes to
current code or a decision. In the local `tests` folder, use `controls.md` for the small reproductions. Review the reasons for
a reversal before proposing the same change again.

## What to fix first

| Area            | Decision or evidence                                                                                                                                               | Details                                                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docs navigation | Keep **Next steps**. Fix selection at the bottom and straighten the indicator. Chromium missed the final target on 96 of 139 scrollable desktop pages with a list. | [Contents list](#1-fix-the-contents-list)                                                                                                                                                     |
| Homepage        | Reserve seven lines at normal desktop and tablet sizes. Keep **Agent rules** as the only link in that section.                                                     | [Dimensions and controls](#2-fit-the-homepage-examples)                                                                                                                                       |
| Wording         | Use **What gspot checks**. Remove both count claims. Name the action and its result on every page.                                                                 | [Website](#5-rewrite-the-public-pages) and [guides](#6-edit-the-guides-page-by-page)                                                                                                          |
| SQL             | Use 120 columns in fresh projects. Preserve explicit widths. Keep the fixes for the original reports and correct the new failures below.                           | [Width](#3-set-the-sql-line-length), [backend examples](#4-verify-the-backend-reports), and [migrations](#10-replay-migrations-accurately)                                                    |
| Correctness     | Protect files first. Catch checks that return success without doing the work. Fix incorrect permission results before optimizing the replay.                       | [CLI](#7-fix-checks-that-can-pass-without-doing-their-job), [settings](#8-make-a-setting-mean-the-same-thing-everywhere), and [ESLint fixes](#11-prevent-eslint-fixes-from-changing-behavior) |
| Maintenance     | Keep the existing layer order. Share decisions that have several copies. Make a failed setup or registry lookup stop before a write.                               | [Installation](#9-make-setup-and-settings-edits-predictable), [architecture](#12-simplify-the-architecture), and [release tasks](#13-protect-the-release-and-build-tasks)                     |
| Tests           | Start with the corrected sample helper. Require a real second run. Prove each new test catches the failure.                                                        | [Test audit](#14-strengthen-the-tests) and [verification](#15-verify-each-change)                                                                                                             |

### Highest priority failures

1. Protect users' files. An [ESLint fix](#protect-statements-and-test-cases-first) moved a call inside an `if`.
   SQLFluff [edited a frozen migration](#protect-migrations-and-index-checks). An
   [interrupted fixer](#preserve-bytes-on-failure) left partial output behind.
2. Stop [incorrect passes](#resolve-the-selection-once). Syncpack skipped two conflicting packages in a child
   project. The [migration reader](#keep-one-record-per-routine) missed public execution after a valid
   `ALTER FUNCTION`. A [base comparison](#check-the-working-copy-when-comparing-against-a-base) missed an
   unstaged synthetic secret that a normal check caught.
3. Fix the [test helper](#require-the-corrected-run-to-run-the-check) before relying on it for these regressions.
   Removing the entire corrected result still left 132 unit tests green.
4. Before the next release, distinguish a [failed registry lookup](#13-protect-the-release-and-build-tasks) from an
   unpublished version. The test used local doubles and never contacted a registry to publish.

## Order of work

1. Reproduce the failures with the current build. Strengthen the test helper. Begin the CLI work with file safety
   and incorrect passes. Keep each failing example with the code that needs to change.
2. Fix the contents list, the browser icon, the homepage examples, and the setup links. These changes can ship independently of the
   CLI.
3. Correct the SQL parser input, automatic edits, and settings before describing their behavior in the reference.
   Apply the backend checks to a disposable copy. Keep the decisions about its existing exceptions separate.
4. Fix the other behavior that the review found. Add a test that fails on the old behavior before moving any code.
5. Simplify the implementation in small changes. Keep changes to behavior separate from moves and renames.
6. Rewrite each page at its source. Check the rendered site, the text that agents read, and the examples together.
7. Run the verification steps at the end. Leave publishing separate.

A **failure** below has a reproducer. A **risk** names a path to test before changing it. A **choice** records a
design or wording decision. Keep the evidence with each change so a reviewer can check it without the audit tools.

## 1. Fix the contents list

### Draw one straight line

**Failure.** The desktop links have a 4 px corner radius. Starlight sets it on each link in
`TableOfContentsList.astro`. The border that `docs/src/styles/docs.css` adds to the same links follows each
rounded corner. The result is a row of hooks, including on wrapped links.

1. Set `border-radius: 0` on the desktop contents links. Keep a continuous 1 px line on the inline start edge at
   every depth. Indent the text with padding. Do not indent the line.
2. Use `--color-hairline` for the track and `--color-text` for the active segment and label. This gives a nearly
   white segment in the dark theme and a dark segment in the light theme. Preserve the keyboard focus outline.
3. Test consecutive, nested, and wrapped rows in both themes. Align their left edges. Check for zero radius and no
   gaps. Keep the mobile menu and the navigation on the left independent of this style.

### Select the last heading at the end

**Failure.** The last heading has a link. Starlight watches a strip only 53 px tall under the header. On Quickstart
at 1440 by 900 the strip covers 96 to 149 px.

At the end of the page, `#next-steps` stops
332 px from the top. The coding agent section stays selected, even after a click. Firefox stops at 329 px.

The script in `docs/src/components/starlight/TableOfContents.astro` observes changes to `aria-current` and scrolls
the link into view. It never chooses the heading. Changing that observer's margin cannot fix the selection.

The existing `docs:audit` task passed all 752 combinations of 188 routes and four widths. It checks layout,
images, requests, and console errors. It does not scroll to the end or compare the active link to a heading.

The measurements below use the built site in Chromium. Wait for the fonts and move to three quarters of a viewport
above the end. Scroll to the bottom. After three animation frames compare the current link with the last target.

| Viewport in pixels | Scrollable pages with contents | Wrong final link | No room to scroll |
| ------------------ | -----------------------------: | ---------------: | ----------------: |
| 1440 by 900        |                            139 |               96 |                 0 |
| 768 by 1024        |                            132 |               95 |                 7 |
| 390 by 844         |                            139 |               60 |                 0 |

Fresh loads in Chromium, Firefox and WebKit produced the same three counts. A second Chromium run loaded each
page at desktop width and resized it first to tablet and then to phone width.

An immediate reading gave 96, 89
and 96. Waiting 375 milliseconds after each resize restored 96, 95, and 60. The extra phone failures were
temporary. The bottom selection bug persisted. Test both immediate and settled states after rotation or a
change to the root font size.

The run covered all 142 docs routes. Copy settings, spelling, and upgrade have no list. Keep the title only exclusion
in `docs/src/route-data.ts`.

The tablet uses the mobile list. At 768 by 1024 its strip ends at 201 px and the
Quickstart heading stops at 396 px. Quickstart passes on the phone. Use other pages to catch mobile failures.

A second probe replaced the two Starlight controllers in a disposable browser page. One local controller
updated both lists. Chromium, Firefox and WebKit each selected the final target on all 410 scrollable page
and viewport combinations. The title became current at the top and stayed current on all seven short pages.
With the radius reset, the desktop links had no gaps or horizontal misalignment.

All nine Quickstart navigation runs passed a direct link, keyboard activation, Back, Forward, and End. Both
themes kept a straight indicator. The live site still needs the fix. Repeat these assertions against the real
component and check focus, Escape, links without scripts, and mobile menu behavior.

1. Extend `docs/scripts/audit.ts` and `docs/scripts/page-checks.ts` to test the visible list. Check keyboard
   activation, a direct link, page end, return to the first heading, and browser history. Capture the initial
   screenshot before changing the scroll position. Reset the page before the next check.
2. From `docs/src/components/starlight/` run `touch PageSidebar.astro`. Use the new wrapper to control both lists.
   Replace the `TableOfContents` override in `docs/astro.config.ts` with `PageSidebar`. When
   `Astro.locals.starlightRoute.toc` exists, render both lists from its `items`.
3. Import the local `TableOfContents.astro` from the wrapper for the nested links. Use a local element for the
   shared controller. Keep the existing sidebar wrappers, breakpoints, scroll padding, menu label, summary, current
   heading text, and heading links.
4. Replace the old element selectors in `docs.css` with the local ones. Remove the mutation observer.
5. Choose the last listed heading at or above the header offset in document order. Measure the visible header and
   closed menu bar. Deduct neither the open menu nor a hidden bar. Keep the title state above the first heading.
6. At the bottom select the last target if the document has more than one pixel of scroll range and at most one
   pixel remains.
7. Clamp overscroll. Recompute on upward scroll. A page that fits at load must never start on its last heading
   merely because the scroll range is zero.
8. Honor a listed fragment on direct load, link activation, and history navigation, including two anchors that stop
   at the same scroll position.
9. Clear that preference on the next user scroll. Preserve the URL on passive scrolling. Keep `#_top` and links
   without JavaScript working.
10. Batch scroll and resize reads in one animation frame. Recompute after fonts, images, and article size changes.
    Update only when the selected target changes.
11. Disconnect listeners and observers when the element leaves the page. Set exactly one `aria-current="true"` per
    list for a selected heading.
12. Scroll only the list container when a selected row falls outside its visible area. Never move the article or
    focus during passive scrolling.
13. Keep native menu toggling, Escape, focus return, and closing on link activation. Test a long reference page with
    nested headings and a short page at both ends of the scroll range.

**Choice.** Keep **Next steps** on Quickstart. It groups four useful destinations and readers can link to it.
Make each link name the task it starts. Removing this heading only moves the bug to the previous heading.

### Give keyboard users a distinct name for each table

1. **Failure.** `buildTableBox` in `docs/astro.config.ts` labels a scrollable table with the closest heading or
   its column headers. The arguments, options and exit code tables for `gspot check` all have the same name.
2. The migration guide and release notes for 0.2.0, 0.3.6 and 0.4.3 also have repeated table names. The browser
   saw the problem at desktop, tablet and phone widths on all five pages.
3. Use the command and table purpose, for example **gspot check options**. For a release, name what changed,
   such as **Renamed checks** or **Renamed lint rules**. Keep historical statements unchanged. For migration
   use **Lint rule groups** and **Matching lint settings**.
4. Keep table semantics and keyboard focus. The 15 trials kept the same tab stops and gave each region a distinct name.
5. Check the accessibility tree on all routes. Open and close the menu. See `markup.md` for labels and validator counts.

### Make the browser icon transparent

Keep the existing blue and orange mark. All 188 HTML pages reference `docs/public/favicon.ico`. The 142
Starlight pages use the setting in `docs/astro.config.ts`. The other 46 pages use
`docs/src/components/frame/Layout.astro`. Its size hint advertises only 32 px.

The icon file has three frames. Although each has an alpha channel, the 16 px frame has no fully transparent pixels.
Only 8 pixels are fully clear at 32 px and 28 at 48 px. All three frames include the dark blue tile.
Use the transparent 84 px artwork that `docs/src/components/frame/Lockup.astro` already displays.

1. Rebuild just the tab icon from `docs/src/assets/art/mark.webp`. Use ImageMagick from the root. Preserve the
   transparent exterior and smooth edges. Recoloring the background leaves a fringe.

    ```sh title="Build and inspect the browser icon"
    magick docs/src/assets/art/mark.webp -background none -alpha on -type TrueColorAlpha \
        -define icon:auto-resize=48,32,16 docs/public/favicon.ico
    magick identify -format '%wx%h %[channels] %[opaque]\n' docs/public/favicon.ico
    ```

2. Expect three frames with transparency. Compare each edge and its surroundings with the source at that size.
   The old file already has an alpha channel. Check the `UI-06` preview for a visible center and no navy square
   on either background.
3. Remove the fixed `sizes="32x32"` from the icon link in the site layout. Keep `FAVICON`, the URL, the touch
   icon, the manifest icon, and the social artwork. Check the built site for exactly one browser icon per page.
4. Test both templates at normal and double scale in fresh and warm profiles. Check the response bytes. Keep
   the current policy of one day of freshness and seven days of stale responses during revalidation.

## 2. Fit the homepage examples

### Reserve the space the code needs

**Failure.** In `docs/src/components/mocks/SetupWindow.astro` the file has a 300 px minimum above the desktop
breakpoint and no minimum below it. Node.js needs about 150 px for its five rows and padding. Next.js needs
282 px for eleven rows. Reducing the minimum alone saves only 18 px before the longest example grows the window.

The measurements below include the frame, tabs, footer, and borders. The prototype changed only the example text
and local styles in a browser. It used all 15 examples across seven languages, with fonts loaded.

| Width at the normal font size |              Current outer height | Proposed outer height | Reserved code rows |
| ----------------------------- | --------------------------------: | --------------------: | -----------------: |
| 1024 px and wider             |                            413 px |                307 px |                  7 |
| 640 to 1023 px                |                     201 to 421 px |                333 px |                  7 |
| 390 px                        | Varies, with horizontal scrolling |                355 px |                  8 |
| 320 px                        | Varies, with horizontal scrolling |                377 px |                  9 |

1. In `docs/src/config/home/mocks.ts` set the Next.js configuration list to `["nextjs"]`. Its manifest requires
   TypeScript, React, and React DOM. Keep the example's explicit formatting choices.
2. Omit the `javascript.import_extension` entry from the Next.js, React, Astro, Svelte, and Vue examples. Their
   manifests already select `extensionless`. Opening fresh projects with both forms gave the same selected
   configurations, effective settings tables, and checks. Keep these assertions with the example data.
3. Keep the shared TOML writer and its wrapping limit. The longest revised example occupies seven rows. Use the file
   view font and line height. Let the tallest file set the height for all examples.
4. Seven rows at about 22 px plus two 20 px insets require about 194 px. Remove the 300 px minimum and the
   breakpoint that resets it. Leave the grid item at `min-block-size: auto`.
5. At narrow widths allow visual wrapping only inside this demo. Keep the original text for selection and copy. Use
   `pre-wrap`, `overflow-wrap: anywhere`, and a hanging gutter.
6. Reserve a line for empty rows. At 390 px, 13 of the 15 original examples had a horizontal scrollbar. The wrapping
   prototype had none.
7. For scripted pages make `.setup` a grid. Put each `.setup-panel` in the same cell below the language list. Give
   the panel its available width up to its existing maximum.
8. Stretch each window to its panel. Give the window three rows for the tabs, code, and footer. Place every
   `.setup-file` in the middle row. Scope the change to `SetupWindow.astro` so other mock windows retain their
   sizes. Use `auto 1fr auto` for the rows.
9. Keep `hidden` as the tab state in `docs/src/scripts/tabs.ts`. For this demo only, give hidden panels a layout box
   with `visibility: hidden`. Keep them inert. Preserve the existing fallback that displays all examples without
   JavaScript.
10. In `docs/src/scripts/copy.ts` exclude any `pre` with an ancestor that has `hidden` before calling
    `checkVisibility()`. Search only inside the clicked window. The original handler copied the wrong sample in
    eight of 15 cases under the proposed grid.
11. Verify the clipboard after switching language and framework with the keyboard. Compare against the original
    TOML, including line breaks. Keep the existing copy path for unrelated windows and explicit button text.
12. In the browser audit switch every tab. Assert at most one pixel of variation within each viewport, no clipping,
    no overflow inside `pre` and no overlap with the footer.
13. Compare the tallest file with its contents. A large fixed box passes a stability test alone. Check each width
    while growing and shrinking the viewport.
14. Leave the grid minimum automatic. With `min-block-size: 0`, shrinking WebKit from a wide viewport left too
    little room for wrapped lines. The Django example reached 82 px into the footer area at 360 px with larger text.
15. Below 36 rem of window width, reserve 36 px for line numbers and 12 px at the end. Keep 52 px and 24 px on
    wider windows.

Three engines tested 15 examples at 25 widths from 320 to 1,920 px. Each ran at two text sizes in both text
directions. Each run widened and then narrowed the viewport. That gave 9,000 measurements
of the current component and 9,000 of the proposed grid.

The grid kept one height per layout. Every line
fit, including after shrinking the window. The probe changed only the rendered page.

Chromium and WebKit measured 306.78 and 332.78 px on desktop and tablet. Firefox measured 306.88 and 332.88 px.
With a 20 px root font, seven rows need outer heights near 345 and 371 px. At 320 px the larger text needs
ten rows. Treat the numbers as checks on the layout, never as fixed pixel heights. Check Safari on a device
separately.

At 768 by 1024 the keyboard probe used Home and ArrowRight to select each language and framework. It used Enter
on Copy and recorded the text sent to a clipboard substitute. Excluding hidden ancestors matched the selected
TOML in all 15 cases in each engine. No test wrote to the system clipboard.

### Keep one action for agent rules

In `docs/src/components/home/Agents.astro` keep the **Agent rules** link and the file preview's own copy control.
Delete the setup address, its copy button, and the `.setup-url` styles. In `docs/src/config/home/sections.ts` remove
`setupUrl`, `setupUrlText`, and `setupUrlLabel`. Remove the `cliPackage` import that supplied the address.

Keep the setup instructions available from the main setup flow and the agent guide. Check both tab order and
visible labels.

## 3. Set the SQL line length

**Decision.** Use 120 columns for SQL in new projects without an explicit width. Existing settings belong to
the project. This is the formatter target for a line, separate from the size limits on files and functions.

| Input to the current CLI                                | Effective width | Evidence                                                              |
| ------------------------------------------------------- | --------------: | --------------------------------------------------------------------- |
| SQL configuration with no format table                  |             120 | `PRINT_WIDTH_DEFAULT` in `packages/cli/src/config/settings/fields.ts` |
| Fresh project with `q.sql`                              |              80 | `planInit` wrote a root width and an indent only override             |
| Fresh project with `.pgsql` and `.psql`                 |              80 | The override contained both patterns and only the indent              |
| Fresh SQL project with a root EditorConfig width of 140 |             140 | The imported width won                                                |
| Backend at `cdd76140`                                   |             160 | Both `gspot.toml` and the generated SQLFluff config specify it        |

The 100 in `packages/cli/src/config/settings/file.ts` is an example. Changing it leaves every measurement above
unchanged.

An in memory test changed only the SQL entry in `FORMATTER_DEFAULTS`. The three SQL extensions then resolved to
120 in new projects. A mixed project kept 80 for the other files. The explicit root width of 140 still won.

**Failure.** Changing only the SQL default breaks imported file settings. `readScopeFormat` currently emits
the imported overrides before the defaults. The last matching rule wins. At 80 the SQL override often omits the
width because it equals the base. At 120 it writes the width and replaces the imported value.

| Input to a clean setup                                 | Today | Change only the number | Apply the SQL fallback before file overrides |
| ------------------------------------------------------ | ----: | ---------------------: | -------------------------------------------: |
| One SQL extension, tested separately for all three     |    80 |                    120 |                                          120 |
| TypeScript, Swift, Python and all three SQL extensions |    80 |                    120 |                                          120 |
| EditorConfig for all files                             |   140 |                    140 |                                          140 |
| EditorConfig for SQL alone                             |   100 |                    120 |                                          100 |
| Prettier override for SQL alone                        |   105 |                    120 |                                          105 |
| EditorConfig root 140 and SQL 95                       |    95 |                     95 |                                           95 |
| EditorConfig root 160                                  |   160 |                    160 |                                          160 |
| SQL 100 and PGSQL 110 in the same folder               |   110 |                    120 |                                          110 |

The last row still loses one choice. A single SQLFluff file cannot represent both. Treat that row as a conflict.
The test ran the actual generator, then SQLFluff LT05 on lines one column below, at, and above each emitted limit.
Only the third line failed. The experiment changed the default and precedence in a disposable checkout.

**Decision.** Keep the general Prettier width for files formatted by Prettier. A global Prettier width of 99
left SQL at its separate default in every run. An explicit SQL override takes precedence. A root EditorConfig
width applies to SQL too.

1. In `tests/suites/unit/cli/generation/setup/format/overrides.test.ts` extend the mixed Python, Swift, SQL, and
   TypeScript case. It currently compares only the paths. Compare the resolved SQL width and indent, the other
   languages, and the actual serialized override. Prove it fails at 80 first.
2. In `packages/cli/src/config/generation/setup.ts` use `PRINT_WIDTH_DEFAULT` as the SQL entry of
   `FORMATTER_DEFAULTS`. Keep the Prettier, Python, and Swift entries independent. Keep the spacing and indent
   choices.
3. In `packages/cli/src/generation/setup/format/overrides.ts` keep the SQL fallback separate from imported
   values. In `prettier.ts` emit it before matching file overrides in `readScopeFormat`. Preserve the current
   precedence of Ruff and shell selections. Test a child scope and `init --from` too.
4. Retain only patterns that match files. Do not change unrelated file types.
5. In `packages/cli/src/settings/tables.ts` test how `selectFormat` resolves the three SQL patterns against a scope.
   One SQLFluff config serves a scope.
6. If file patterns in one scope request incompatible SQL widths, report the conflict. Name the settings to separate
   into scopes.
7. Compare `max_line_length` in the generated `sqlfluff.cfg` from
   `packages/cli/src/configurations/language/sql/generate.ts` with the width in
   `packages/cli/src/configurations/database/postgres/checks/layout/rewrite.ts`. Keep an explicit
   `postgres.comment_width` ahead of the SQL width in `comment-layout.ts`.
8. In `tests/suites/integration/configurations/language/sql/style.test.ts` run SQLFluff on breakable statements of
   119, 120, and 121 columns. Only the last gets LT05. Use an explicit 100 and 160 as controls.
9. Check a list that fits exactly, a longer list, and a second fix with no change in the Postgres layout suite.
10. Update `docs/src/content/docs/docs/sql.mdx` to name the width setting, precedence, and scope. Read the numeric
    default from the schema on the reference page.
11. Generate the config in a fresh fixture with `gspot init`. Regenerate an existing fixture with `gspot install`
    and compare its explicit settings before and after.

## 4. Verify the backend reports

### Separate the nine reports

The review used the built CLI from the baseline and SQLFluff 4.4.0 in a disposable checkout of backend commit
`cdd76140`. It removed the two affected file exceptions and 49 SQL directives there, leaving the application and
its real settings alone. The directives comprised 13 pairs for RF02 and RF03, four RF02 lines, 18 AM09 lines
and one LT01 line.

| Report                 | Result on the current code                                                                                                      | Next change                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1. Named parameters    | The 142 migrations produced no RF02 or RF03 after removing those directives. Parameter substitution created four AL03 findings. | Replace the substitution for linting. Keep a real unqualified column beside each valid parameter in the test. |
| 2. Planning offsets    | Plain `OFFSET 0` passed. One AM09 remains on a real `LIMIT 1` in `create_orders`.                                               | Keep the limit warning. Recognize the other literal zero forms below.                                         |
| 3. Qualified operators | The PostGIS expression passed without LT01. A forced capitalization fix preserved `OPERATOR (extensions.&&)`.                   | Handle embedded comments and preserve the location of following findings.                                     |
| 4. Temporary file      | `bash/script-layout` passed on the backend remote library `session.sh` without its `mktemp-trap` exception.                     | Retire only that exception after the consuming project uses the fix. Keep the separate library rule.          |
| 5. Branch map          | `businesses.get_branch_map` reached the reader with 86 code lines and 20 statements. No missing declaration was found.          | Keep a regression for the parser fallback and a count of the final signatures.                                |
| 6. SQL `RETURN`        | All 102 bodies had positive line counts and one statement.                                                                      | Keep the measurement. Decide on the policy for long queries separately.                                       |
| 7. `BEGIN ATOMIC`      | Of 20 bodies, 16 had one statement and four had two. All had positive line counts.                                              | Keep both checks. Test an empty body, a third statement, nested `CASE` and comments.                          |
| 8. Savepoints          | The reminder test parsed. Its remaining LT14 is an inline `ORDER BY`, separate from savepoint syntax.                           | Break the clause onto its own line in the backend test and remove the whole file exception together.          |
| 9. `ANY ($2)`          | A lowercase `select` forced an edit. Only its case changed. `ANY ($2)` and `EXISTS (SELECT 1)` survived and both checks passed. | Keep that regression. Test combined fixes and refusal cases below.                                            |

The migration run reported four AL03, eight LT14, and one AM09. The eight layout findings come from queries
inside order functions. Check them against the extracted query and its actual source before proposing any edit.
SQLFluff alone reads a quoted function body as a string. Its silence there does not prove that a layout finding
from a second pass is wrong.

The function count includes 781 functions and two procedures. The parser returned 783 definitions, 783 final
signatures and no file errors. The 661 quoted bodies comprise 600 PL/pgSQL and 61 SQL bodies. No routine
had zero body lines or a missing statement count. On this snapshot the direct parser also accepted all files.
Keep the composite array fixture for older failing inputs in `packages/cli/src/parsers/code/composite-arrays.ts`.

`postgres/function-size` passed with the backend's configured limits and two specific size exceptions.
`postgres/trivial-functions` reported exactly the 122 standard bodies. This is the effect of measuring them.
A long query can still be one statement. Do not turn the result into 122 blanket ignores or a demand to inline
public functions, trigger targets, and permission boundaries.

### Fix the SQL copies first

Work in `packages/cli/src/configurations/language/sql/`. Put the minimized inputs in
`tests/config/integration/postgres.ts` and exercise the real tool in
`tests/suites/integration/configurations/language/sql/postgres.test.ts`.

1. **Failure.** `copies.ts` changes a one letter parameter to a digit. A SQL function with `a INT` and
   `RETURN a = 3` becomes a constant comparison. Gspot reports ST10 where raw SQLFluff reports nothing.
2. In `public.is_file_list` the two projections of `p_files` and `p_key` become expressions that require aliases. A
   derived table with `SELECT p_id, p_name` and a column alias list reproduces AL03 without the backend.
3. Keep original identifier tokens in the lint input. Build ranges from each function's own parameter declarations
   and single field references. Suppress only RF02 and RF03 anchored to a matched reference.
4. Check RF03's consistency choice with mixed real and parameter references. Recompute it on the remaining column
   references if the parameter changed the chosen style. Never drop a whole select list or every name starting with
   `p_`.
5. Cover case folding, quoted identifiers, repeated names in other routines, an unnamed input, `OUT`, `INOUT`, a
   table result, an alias with the same spelling, and a qualified column.
6. Compare runs with a real missing alias and a real constant comparison. Keep AL03 and ST10 for those controls.
7. **Gap.** `SQLFLUFF_BODY_RULES_OFF` drops RF01, RF02 and RF03 for the whole quoted body pass. A joined query
   containing both `p_id` and undeclared `p_unknown` produced no reference warning.
8. Pass the routine's scope to `listPlacedQueries`. Reenable the qualification checks first for quoted SQL, then for
   PL/pgSQL with its local declarations and loop variables. Keep dynamic statements outside this static claim.
9. **Failure.** `listPlanningOffsets` accepts only the literal spelling matched by `OFFSET_ZERO`.
   `OFFSET /* plan */ 0`, `OFFSET (0)` and `OFFSET 00` still get AM09. Read the integer value and absence of a row
   limit from the same parsed select.
10. Anchor AM09 at the keyword. Keep it for parameters, positive offsets, finite limits, and fetches. Test an
    outer limit around an unbounded query.

    `OFFSET 0 ROWS` clears AM09 today but gives a parse error. Accept it. Treat `LIMIT ALL` as unbounded.
    [PostgreSQL query syntax](https://www.postgresql.org/docs/17/sql-select.html) permits both forms.

11. **Failure.** `buildWord` collapses multiline syntax onto one line. Put `SAVEPOINT` and its name on separate
    lines. Gspot places the two lowercase selects from lines four and seven on lines three and five.
12. A multiline operator moved a later finding back two lines. Preserve the line breaks, including CRLF, and
    translate columns back through each replacement. Test a Unicode identifier before the edited span.
13. Replace the operator spelling regex with token boundaries for the qualified operator. An inline block comment
    between the dot and `&&` produced LT01 and a refused fix. Preserve its exact text.
14. Include quoted schemas, adjacent operators, strings, comments, multiple savepoints, rollback with and without
    `SAVEPOINT` and release. Keep a malformed savepoint as a parse error. A bad later statement must not hide the
    earlier valid statement.
15. **Risk.** In `fix.ts`, `restoreSql` counts replacements after parsing. `listUnsafeFiles` compares counts by
    file, rule, and message. Exchanging a finding for an identical one elsewhere can pass that comparison.
16. Check restored tokens against the original statement and compare findings by their mapped source range. Require
    every placeholder once. Verify the original statement order and original spelling of protected text.
17. Share the main and body lint paths between `checks.ts` and the verification of a candidate fix. Include the
    keyword edits on the same candidate.
18. Reject the write on a new finding, a new parse error, a lost token, a tool failure, or cancellation. Report the
    exact refused file. Keep independent safe files writable.
19. Run both check orders and each check alone. Force a real fix, compare bytes, run both checks again, then run a
    second fix.
20. Compare the changed file list and the exit status as well as the findings. Include two identical messages at
    different sites, a file with an existing violation, a quoted body, and one unrelated SQL dialect.

### Protect migrations and index checks

1. **Failure.** With `postgres.frozen_through = "all"`, `postgres/statement-layout` left a sample migration alone
   and `sql/sqlfluff --fix` changed `select 1` to `SELECT 1`. The two plans disagree on writable files.
   `edited-migrations.ts` also compares committed forward text even when the version cutoff is `none`.
2. Distinguish three sets in `packages/cli/src/configurations/database/postgres/checks/migrations.ts`. Replay every
   applicable forward migration to build the schema. Use the configured cutoff for historical style findings.
3. Exclude both committed forward text and frozen versions from writes. Share the eligibility decision with the SQL
   and keyword fixers through their plan inputs. Keep ordinary SQL files writable.
4. Test staged and unstaged files, a base revision, an added file, deletion, an explicit cutoff, `all` and `none`.
   Include a changed rollback section, a separate `.down.sql` and SQL outside the migrations folder. An automatic
   edit must never create an `edited-migrations` failure.
5. **Policy.** `b2da710618` accepted certain partial indexes. `a34d5924bf` deliberately restored the rule that
   excludes every partial index. Keep the current policy unless the project chooses to relax it. The earlier
   review called this a missed implementation. That classification was wrong.
6. **Wording.** `postgres/foreign-key-indexes` can claim no index starts with the key even when a partial index
   does. Say that the check found no qualifying full index. Explain the existing exception by foreign key.
   Do not tell a reader that PostgreSQL cannot use the index.
7. **Evidence.** On PostgreSQL 14.24 and 17.12 the nullable key lookup used the `WHERE parent_id IS NOT NULL`
   index in generic and custom plans. With `WHERE active` it used a sequential scan.

    Keep both controls in `postgres.sql`. See [PostgreSQL partial indexes](https://www.postgresql.org/docs/17/indexes-partial.html).
    Any future exception needs a proof for the exact predicate. Test key order, composite keys, renames,
    drops, unrelated predicates, and uniqueness.

8. **Choice.** Keep the statement count exact. In
   `packages/cli/src/configurations/database/postgres/checks/functions/trivial.ts` distinguish optional helper
   functions from database entry points that callers cannot inline. Start with trigger and event trigger targets.
9. Add a failing fixture with a real trigger and a control helper of identical length.
10. Keep complex single queries visible until the project defines a policy for them. Replace the unconditional
    deletion advice with a check of callers, grants, and external use.

### Other reports from backend work

The earlier discussions also raised two questions about which files a check reads. The review followed them
with 32 local Git and CLI comparisons. See [the directory scan](#limit-directory-scans-to-selected-files) for
ignored paths and [the comparison baseline](#show-which-settings-the-check-compares) for removed import rules.
The first led to a separate missed finding in a base comparison. The tests used local Git fixtures.

### Adopt the fixes in the backend

Use a disposable checkout for the comparison. First run with the current project settings. Then remove only one
family of exceptions at a time there. Verify clean and failing controls.

Keep existing comments in committed migrations. Keep the reason for the unordered `LIMIT 1`. Keep the unrelated RF04
policy and the size exceptions separate. The next backend change needs the fixed CLI, a clean reminder test, and a
review of the 122 new findings before it removes the two obsolete file exceptions.

## 5. Rewrite the public pages

### Name the work the reader wants to do

Keep **Checks** in navigation, in the reference and beside `gspot check`. A check is one task that gspot runs.
A rule describes one condition. A finding is a problem the check reports. Use **What gspot checks** for the
overview and **Checks reference** for the list. Do not use the count as the name of either page.

The old headline counts every catalog entry. The subtitle counts entries whose tool list is empty. A reader still
cannot see which checks run on their project. Keep totals only beside a filter or inventory where the count answers
a question. Remove the count calculations from `docs/src/config/frame.ts`, `docs/src/config/features/pages.ts` and
`docs/src/config/home/sections.ts` where the new text replaces them.

Use **your project** for the code the reader is working on. Name a language or framework when it matters.
Use **repository** for Git operations and **scope** only after explaining how a folder gets separate settings.
Keep tool names, command output, and setting names exact. Keep the first sentence of `README.md` and the package
description unchanged.

### Homepage

Use the following text in `docs/src/config/home/sections.ts`. Let headings wrap naturally. Keep an explicit
break only if it reads correctly at the narrowest viewport. A heading split across spans still needs spaces in
its accessible name and Markdown copy.

| Section        | Heading                         | Text                                                                                                                                                         |
| -------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hero           | Check code before you commit    | gspot sets up linters, formatters, and Git hooks for your project. It also writes instructions for your coding agent.                                        |
| Tool logos     | Tools by language               | Choose a language to see which tools gspot runs.                                                                                                             |
| Setup          | Configure gspot in `gspot.toml` | `gspot init` detects your languages and frameworks. It imports supported settings and removes the tool configs it replaces. Commit those files before setup. |
| Commit         | Check staged changes            | The commit hook checks the files you stage. If it finds a problem, the report tells you where to look and how to fix it.                                     |
| Staging detail | Work in progress                | Stage part of a file and the hook checks that version. Your other edits stay in your working tree.                                                           |
| Fix detail     | Apply fixes                     | Run `gspot check --fix <file>` to apply available fixes and check the result. Review the diff before you stage it.                                           |
| Agents         | Rules for your coding agent     | gspot lists your project's rules in `AGENTS.md`. Each entry tells the agent when to read the rule file.                                                      |
| Exceptions     | Explain an exception            | Use `gspot ignore` with `--reason` to record why a finding can stay. Limit the exception to the file or rule that needs it.                                  |
| Overview       | How gspot works                 | Omit the introductory sentence. Start with the tasks below.                                                                                                  |
| Closing        | Set up gspot                    | Keep the package manager control. Link to Quickstart for the steps after installation.                                                                       |

In `docs/src/config/frame.ts` keep the menu labels **Hooks**, **Agent rules**, **Checks**, and **CI**. Use
**Check staged files and pushed commits**, **Give your agent project rules**, **See what gspot checks and fixes**,
and **Run checks in your pipeline** as the descriptions. Give the footer links the same names as their destinations.

Use the following nine short descriptions for the overview cards. Keep the links on the tasks, with one
destination per card.

| Card                   | Text                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| Tool versions          | Commit the lockfiles in `.gspot/` so other clones install the same tool versions.                              |
| Check levels           | Start with `basic`. Choose `all` to add checks such as naming and file length.                                 |
| Try gspot              | Run `npx @gspothq/cli scan` to check a temporary copy. Review the report before setup.                         |
| Continuous integration | Run gspot in your pipeline or generate a GitHub or GitLab workflow.                                            |
| Secrets                | Gitleaks scans changes for secrets before you commit and push.                                                 |
| Dependencies           | OSV-Scanner checks locked dependencies for known vulnerabilities.                                              |
| Types                  | Type checks run before you push. The tools depend on your project.                                             |
| Formatting             | Set indentation, quotes, and line width in `[format]`. Use an override for files that need different settings. |
| Understand a finding   | Run `gspot explain <check>` to see an example and the suggested fix.                                           |

### Feature pages

Edit `docs/src/config/features/pages.ts`, its examples in `docs/src/config/features/mocks.ts` and the shared closing
in `docs/src/config/frame.ts`. Keep the examples near the text that explains them. Replace **In the docs** and the
repeated setup pitch with links named for the next task. Use the headings and sentences below.

| Page        | Heading                     | Text                                                                                                                       |
| ----------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Checks      | What gspot checks           | gspot can flag an unused import, a leaked secret, or a database table without row level security.                          |
| Checks      | Choose a level              | `basic` covers common errors, security, and formatting. `all` adds stricter rules for naming, size, and structure.         |
| Checks      | Apply automatic fixes       | `gspot check --fix` applies available fixes and runs the checks again. Review the remaining findings and the diff.         |
| Checks      | Find out why a check failed | Run `gspot explain <check>` for the rule, an example, and a fix. Pass a file path to see which checks read it.             |
| Hooks       | Git hooks                   | gspot checks staged changes, commit messages, and the commits you push. A failed check stops that Git operation.           |
| Hooks       | Before a commit             | The hook reads the staged version of each file. Leave unfinished edits unstaged.                                           |
| Hooks       | Before a push               | The push hook runs project checks such as type checks and tests. See the report for the branch and commit it checked.      |
| Hooks       | Commit messages             | The message hook flags private paths and invalid issue references. Edit the message and retry the commit.                  |
| Agent rules | Rules for coding agents     | `AGENTS.md` tells your agent which rules apply to a task and which checks to run.                                          |
| Agent rules | Set up with an agent        | Give your agent the setup instructions. Review the scan and choose a check level before it changes your project.           |
| Agent rules | Find the right rule file    | A React project gets `REACT.md`. If only one folder uses Tailwind, the Tailwind instructions name that folder.             |
| Agent rules | Check the staged changes    | The agent runs `gspot check --staged --only commit` before it finishes. It asks before ignoring a finding.                 |
| CI          | Run gspot in CI             | Add gspot to an existing pipeline or generate a workflow for GitHub or GitLab.                                             |
| CI          | Generate a workflow         | Run `gspot set ci.enabled true`. Review the generated workflow and commit it with the settings.                            |
| CI          | Check a pull request        | `gspot check --base <ref>` selects changed files. Project checks can read a wider scope. The test job runs the full suite. |
| CI          | Find a failure on GitHub    | Open the failed step for the full report. GitHub also shows annotations beside affected lines.                             |

Use **Checks reference**, **Fix findings**, **Explain a check**, **Run hooks locally**, **Read the agent rules**
and **Configure CI** as link text. Keep **Setup prompt** on the page that explains agent setup.
Use **Quickstart** for a manual install. Preserve the precise setup link where an agent needs to fetch it.

Remove the promise that every damaging fix is undone. `isBrokenByFix` in `packages/cli/src/engine/run/fixes.ts`
needs a supported grammar, a clean original parse, and a new syntax error. It cannot detect changed behavior or
every new lint error.

Remove the claim that a scan changes nothing. A scan checks a copy of project files. It can install tools and run
project configuration. Put that warning before the scan command in Quickstart.

### Integration pages

All 15 routes use `docs/src/pages/[integration].astro`, `docs/src/config/integrations.ts`,
`docs/src/config/integration/pages.ts`, `docs/src/config/integration/timelines.ts` and
`docs/src/reference/integrations.ts`. Change the shared text once. For a framework, use **Check React projects** as
the pattern. For a language, use **Check Python code**. Use the actual name on each page. Use
**Check PostgreSQL migrations**, **Check Dockerfiles and Compose files**, and **Check GitHub Actions workflows** for
those tasks.

| Route              | Opening text                                                                                                            |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `/astro/`          | ESLint checks component markup and accessibility. `astro check` reports type errors before you push.                    |
| `/django/`         | Semgrep flags request data in redirects and file paths. Ruff and basedpyright check the Python code.                    |
| `/docker/`         | Check Dockerfiles for build errors and Compose services for settings such as privileged access.                         |
| `/fastapi/`        | Ruff checks FastAPI routes. Semgrep flags debug mode and responses that expose exception text.                          |
| `/github-actions/` | Check workflow syntax, action versions, and token permissions before you commit.                                        |
| `/javascript/`     | ESLint checks JavaScript. Knip finds unused files and exports.                                                          |
| `/nextjs/`         | ESLint checks pages and components. Next.js generates route types before TypeScript checks the app.                     |
| `/postgres/`       | SQLFluff checks SQL. Squawk reports risky migration changes. gspot checks grants and row level security.                |
| `/python/`         | Ruff lints and formats Python. basedpyright checks types. deptry compares imports with declared dependencies.           |
| `/react/`          | Check hook calls, component code, and accessibility. gspot also checks that React and React DOM versions match.         |
| `/supabase/`       | Check database migrations, storage policies, and Edge Functions. Explain any function that disables token verification. |
| `/svelte/`         | ESLint checks Svelte components. `svelte-check` reports compiler, accessibility, and type errors.                       |
| `/swift/`          | SwiftLint checks the code. SwiftFormat formats it. Periphery looks for unused declarations.                             |
| `/typescript/`     | ESLint checks the code. TypeScript checks types. Knip reports unused exports.                                           |
| `/vue/`            | ESLint checks Vue templates and accessibility. `vue-tsc` checks component types before you push.                        |

1. Replace **What gspot runs for React** with **Setup and checks**. For React use "gspot looks for React in your
   dependencies. This example shows the settings and checks for one project." The displayed settings are examples.
2. A fresh init depends on the files and settings it finds. Use the same data on every page that shows that example.
3. Replace **Stopped at the commit** and **Stopped at the push** with **A failed commit** and **A failed push**.
   Show what failed, what changed, and the next passing run. Keep the hook name and stage from the manifest.
4. Use **Example findings**, **ESLint rules**, **Agent instructions**, and **Settings**. Delete introductions that
   repeat the heading. Explain only the relevant rule, where to change it and the effect.
5. Name each overflow link for the integration. For React use **See all React checks** and
   **See all React settings**. Skip an empty section and its link. Distinguish a setup guide from a configuration
   reference in the link text.
6. Validate every sample through a session. Keep the existing configuration, stage, and named rule validation.
7. Check the actual level and file selection. For tools without an explanation table, validate the rule against
   actual tool output. Label an illustrative report as an example. Never present invented output as a live run.

## 6. Edit the guides page by page

The source folder is `docs/src/content/docs/docs/`. Each row gives the file, proposed title, opening sentence,
and a specific edit. Use the opening once. Write a distinct search description when the page already starts with
that sentence. Keep the URL. Preserve existing fragment IDs when changing a heading that another page links to.

### Getting started and daily use

| File                  | Title                          | Opening                                                                           | Edit                                                                                                                                                                       |
| --------------------- | ------------------------------ | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.mdx`           | What gspot does                | gspot runs checks on your code and writes instructions for your coding agent.     | Offer two routes first, **Try it on a copy** and **Set it up**. Move the language list below them.                                                                         |
| `quickstart.mdx`      | Quickstart                     | Scan a copy of your project, review the result, then set up the checks you want.  | Replace the opening language inventory with a support link. Put prerequisites and the trust warning before the first command. Put the config deletion warning before init. |
| `install.mdx`         | Install gspot                  | In a fresh clone, install the project dependencies and run `gspot install`.       | Give existing clones their own first link. Keep version requirements in the generated list. Separate registry problems and removal from normal setup.                      |
| `setup-prompt.mdx`    | Set up with a coding agent     | Your agent scans a copy first. Review the report and choose a level before setup. | Say what the agent installs, removes, and commits before the copy button. Show where to review the diff.                                                                   |
| `concepts.mdx`        | How checks work                | A configuration selects checks for a language, framework, or tool.                | Follow one file from detection to a finding. Use the example to define levels, stages, and scopes.                                                                         |
| `compare.md`          | Compare gspot with other tools | Start with the tools that already run in your project.                            | Compare who installs the tools, owns configuration, starts hooks, and runs CI. Keep citations next to each claim. Drop rankings and repeated product introductions.        |
| `run-checks.md`       | Run checks                     | Run `gspot check` to see what needs attention.                                    | Start with one failure. Show how to read it, explain it, apply a fix, and check again. Separate file selection from project checks.                                        |
| `hooks.md`            | Git hooks                      | Git runs different checks when you commit, write a message, and push.             | Show the hook, its input, and the matching local command in one table. Put existing hook managers and large files afterward.                                               |
| `ci.mdx`              | Run checks in CI               | Choose an existing pipeline or let gspot generate a workflow.                     | Split the two paths at the start. Show what the base revision selects, which jobs still run in full, and how to repair generated file drift.                               |
| `coding-agents.md`    | Give agents project rules      | Read `AGENTS.md` to find the rules for a task.                                    | Show one managed entry and one project rule outside the managed block. Keep agent support and how to disable rules in separate sections.                                   |
| `editors.md`          | Set up your editor             | Point your editor at the tool settings that gspot generates.                      | Group tools by automatic discovery or an explicit path. Give a command to verify each type of setup.                                                                       |
| `upgrade.mdx`         | Upgrade gspot                  | Update the package or mise pin, then regenerate the project files.                | Keep the diff review, local push checks, and rollback steps in order. Explain which caches remain outside Git.                                                             |
| `troubleshooting.mdx` | Troubleshooting                | Start with the first failed check or command in the report.                       | Use the actual status or error as each heading. Follow it with the cause, the shortest repair, and a command to confirm it.                                                |

In Quickstart keep the four final links. Use **Choose a level**, **Run and fix checks**, **Change settings**,
and **Give agents project rules**. Point the first at the levels heading in Concepts.

### Settings and reference guides

| File                 | Title                      | Opening                                                                                 | Edit                                                                                                                                        |
| -------------------- | -------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `gspot-toml.md`      | Change settings            | Run `gspot list settings` to see the settings that apply to your project.               | Keep one change, its effect, and the command to undo it together. Show when a new install is necessary.                                     |
| `copy-settings.md`   | Copy settings              | Pass another project's `gspot.toml` to `gspot init --from`.                             | Show `init --from` and what the report leaves out. Do not invent a contents list for a single task.                                         |
| `migrate.md`         | Migrate existing linters   | Commit your tool configs before gspot replaces them.                                    | Group the report by settings kept, files removed, and scripts that still need edits. Keep the recovery command next to the removal warning. |
| `monorepos.md`       | Configure a monorepo       | Give a folder its own tools or settings with a scope.                                   | Use one root and two folders to show inheritance, file ownership, and a local override.                                                     |
| `lint-rules.md`      | Configure lint rules       | Set rule options in `gspot.toml`. The level decides which rules run.                    | Show how to inspect the rule before changing an option. Distinguish setting a rule from ignoring one finding.                               |
| `ignore.md`          | Ignore a finding           | Fix the problem when you can. Otherwise, record the narrowest exception and its reason. | Order examples from one line to a rule across files. Give the matching removal command beside each record.                                  |
| `import-rules.md`    | Restrict imports           | Define which folders can import code from each other.                                   | Use the same pair of files for a permitted and a rejected import. Explain ordering before advanced exceptions.                              |
| `command-checks.md`  | Add a custom check         | Run a project command and show its errors in the gspot report.                          | Follow one example from file selection to output, exit status, and an optional fixer.                                                       |
| `generated-files.md` | Generated files and caches | Commit the generated settings and hooks. Keep local tool installs out of Git.           | Separate tracked files, local installs, and shared caches. Explain the effect of each cleanup command before it runs.                       |
| `json-output.mdx`    | Read JSON output           | Add `--json` to read a command result from standard output.                             | Show a successful check and a command error. Keep field names in generated tables. Distinguish an empty result from a skipped check.        |

The last two files sit in the `reference` subfolder.

### Language and tool guides

| File                        | Title                               | Opening                                                                            | Edit                                                                                                                      |
| --------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `astro.mdx`                 | Check Astro components              | ESLint checks markup and accessibility. Run `astro check` for type errors.         | Show one component error and the command that catches it. Separate lint rules from the compiler.                          |
| `bash.mdx`                  | Check shell scripts                 | ShellCheck finds shell mistakes. shfmt formats scripts.                            | Explain the narrower Zsh support. Pair the cleanup rule with a working trap that removes a file and logs the result.      |
| `css.mdx`                   | Check CSS                           | Stylelint checks CSS files and styles in Vue, Svelte, and Astro components.        | Explain that Prettier formats SCSS and Stylelint skips it. Keep Tailwind and CSS modules separate.                        |
| `django.md`                 | Check Django views                  | Semgrep flags unsafe uses of request data in Django views.                         | Show a redirect and a safer target. Link to the generated rule list.                                                      |
| `expo.mdx`                  | Check Expo apps                     | Expo Doctor checks the project setup. ESLint checks the code.                      | Separate project diagnostics from public environment variables.                                                           |
| `express.md`                | Check Express services              | ESLint flags request data in SQL text and stack traces in responses.               | Lead with one handler and its finding. Move the rule inventory into the reference.                                        |
| `fastapi.md`                | Check FastAPI routes                | Ruff checks route declarations. Semgrep checks settings and responses.             | Give one routing example and one configuration example.                                                                   |
| `flask.md`                  | Check Flask routes                  | Semgrep checks Flask routes and application settings.                              | Lead with the debug setting and show the location of the rule.                                                            |
| `html.mdx`                  | Validate HTML                       | Check markup with html-validate and find inline scripts and event handlers.        | Separate markup errors from script restrictions. Put the rule override last.                                              |
| `javascript-typescript.mdx` | JavaScript and TypeScript           | ESLint checks the code. TypeScript checks types. Knip finds unused code.           | Show how the runtime changes imports and which projects use the compiler. Keep a paired import example.                   |
| `nestjs.md`                 | Check NestJS services               | Enable `experimentalDecorators` and `emitDecoratorMetadata` in your tsconfig.      | Explain what gspot writes when no tsconfig exists. Show how ESLint finds a missing provider.                              |
| `nextjs.mdx`                | Check Next.js apps                  | Generate route types before checking the app with TypeScript.                      | Name the command gspot runs and the effect of skipping build errors.                                                      |
| `python.mdx`                | Check Python projects               | Install the project dependencies before running the type checks.                   | Introduce Ruff, basedpyright, deptry, and pydoclint at the task each performs. Keep one example for a missing module.     |
| `react.mdx`                 | Check React components              | ESLint checks components and hook calls.                                           | Distinguish React DOM requirements from the base React rules. Put version mismatches before advanced level differences.   |
| `react-native.md`           | Check React Native apps             | Check component code and list rendering with ESLint.                               | Give a mobile example. Omit web accessibility claims from this page.                                                      |
| `sql.mdx`                   | Check SQL and PostgreSQL migrations | Choose the SQL dialect before you run SQLFluff.                                    | Separate SQL formatting from migration safety. Explain the width, body forms, and freeze policy from sections 3 and 4.    |
| `svelte.mdx`                | Check Svelte components             | `svelte-check` reports compiler, type, and accessibility errors.                   | Show which errors arise before a push and which ESLint catches at commit.                                                 |
| `swift.mdx`                 | Check Swift projects                | Choose a Swift package or an Xcode project before configuring the build.           | Put platform requirements ahead of commands. Separate analyzer, warnings, test files, and coverage.                       |
| `vue.mdx`                   | Check Vue components                | `vue-tsc` checks types in Vue components. ESLint checks the templates.             | Pair one template error with its correction. Keep the rule list in the reference.                                         |
| `dependencies.mdx`          | Check dependencies                  | Check locked packages for known vulnerabilities and review registry hosts.         | Show a vulnerable package and an unexpected host separately. Give the repair for each.                                    |
| `licenses.mdx`              | Check package licenses              | The license check sends package names and versions from your lockfile to deps.dev. | Show `gspot add licenses` and `licenses.allowed` together. Explain when the check skips. Show a single package exception. |
| `markdown.mdx`              | Check Markdown                      | Check Markdown formatting, links, and code examples.                               | Name the file types and the checks on fenced code. Keep syntax extensions in a separate section.                          |
| `prose.mdx`                 | Check prose                         | gspot flags ambiguous dates. Level `all` adds writing rules.                       | Replace the abstract style summary with a sentence before and after editing.                                              |
| `security.mdx`              | Check for secrets                   | Gitleaks scans changes for secrets before you commit and push.                     | Keep the response to an exposed credential first. Explain false positives and Semgrep separately.                         |
| `site.mdx`                  | Check a static site                 | Check the built site for missing pages and unused styles.                          | Move framework detection below the first build example. Show a site served below a path.                                  |
| `spelling.mdx`              | Check spelling                      | Check names, comments, and documentation for spelling mistakes.                    | Pair a typo with a project term that belongs in the allowed words list.                                                   |
| `testing.mdx`               | Run project tests                   | Before a push, gspot runs the tests for each project with changes.                 | Separate test discovery, test execution, and coverage. Give a missing test file and a failed test as distinct examples.   |

### Generated pages and other surfaces

The build produced 188 HTML pages. It contained 142 docs pages, 15 integrations, four features, the homepage,
25 changelog pages, and a 404 page. The docs comprise 50 hand written pages and 92 generated references.

All internal targets in 25,766 anchor elements resolved. This check did not request external sites. Each page
had one top level heading, unique IDs, and a description. All 187 regular pages had a Markdown copy with one
top level heading outside code blocks. All 144 distinct site targets in `llms.txt` resolved.

1. **Failure.** The overview and docs pages share 11 browser titles. They cover Astro, Checks, CI, Django, FastAPI,
   Next.js, Python, React, Svelte, Swift, and Vue.
2. Give the feature pages task titles. Use the patterns **React checks** for an integration and **React guide** for
   a guide. Insert the correct name for each subject.
3. Seven descriptions repeat across 20 pages. In `docs/src/reference/eslint-plugin.ts` use the topic label in
   `buildTopicPage`. For accessibility, use "Check labels, embedded content, and table headings in markup."
   Remove `TOPIC_DESCRIPTION_END` from `docs/src/config/reference.ts` after its last use.
4. In `docs/src/pages/404.astro` give the page its own description and remove the unused package import.
5. Use **Page not found**, **Check the address or look up the topic in the docs**, **Open docs**, and **Home**. Keep
   it out of the sitemap and Markdown links. Verify the deployed status separately.
6. In `docs/src/config/changelog.ts` use **Release notes** and **Read release notes** followed by the version. Keep
   each existing version, date, link, and historical claim.
7. Make the index title name the user action or change. Leave the release notes in `CHANGELOG.md` and write no new
   entry for this review.
8. Keep `docs/src/content.config.ts` as the source of generated routes. In `docs/src/reference/commands.ts` open
   with "Find the options, examples, and exit codes for each command." Put the shortest working command above the
   flags and the errors after them.
9. In `docs/src/reference/settings.ts` use "Find a setting, its default, and where you can change it." Group by
   table and show units, inheritance, and a required reason next to the key. Keep key fragments stable.
10. In `docs/src/reference/checks.ts` use "Find when each check runs and what it reports." Keep the check ID, stage,
    level, and one outcome in the index. Put the example and repair in the detail page.
11. In `docs/src/reference/configurations.ts` use "Choose a language or tool to see its checks and settings." Keep
    the 64 detail pages generated from manifests. Give each one a direct guide link where a guide exists.
12. In `docs/src/reference/eslint-plugin.ts` keep the index and 23 topic pages. Group each rule by what it flags, a
    failing example, the correction, and options. Preserve rule IDs, diagnostic messages, and defaults.
13. In `docs/src/config/setup.ts` and `docs/src/pages/llms.txt.ts` separate scanning from setup. Put the project
    access, downloads, and review steps before changes. Explain when the instructions ask for a level, replace
    files, and create a commit. Keep the published setup address working.
14. In `README.md` keep one short install path and links to Quickstart, migration, and reference pages. Keep the npm
    description intact.
15. Check the site header, footer, search result, social title, code copy label, screen reader text, and Markdown
    equivalent for each changed page.
16. Add the title, description, canonical URL, fragment, and Markdown copy checks to `docs/scripts/audit.ts`. Parse
    links as links. The literal missing file in the broken link example is code. Do not report it as a navigation
    defect.

The 163 check records all have a summary, explanation, example, and help. Fifteen summaries exceed 30 words.
Shorten the `summary` in each owning `manifest.toml` as below. Keep detailed conditions in the rule explanation
and test the effects on both `gspot explain` and the generated page.

| Check                            | Suggested summary                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------- |
| `docker/instructions`            | Finds build instructions that change lockfiles, run downloaded code, or use unsafe package sources. |
| `github-actions/workflow-shape`  | Checks job timeouts, runner versions, shell commands, and the reasons for allowing failures.        |
| `sql/keywords`                   | Checks PostgreSQL keyword case and spacing in SQL and PL/pgSQL.                                     |
| `structure/import-rules`         | Reports imports between layers that the project forbids and files outside the declared layers.      |
| `structure/long-files`           | Reports files that exceed the line limit for their language.                                        |
| `postgres/edited-migrations`     | Finds changes to committed migrations and statements that can conceal a different database state.   |
| `postgres/grants`                | Reports unsafe grants and functions that expose privileged access.                                  |
| `postgres/definer-search-path`   | Checks the search path and required explanation for a `SECURITY DEFINER` function.                  |
| `postgres/function-shape`        | Checks how functions delimit their bodies and structure PL/pgSQL blocks.                            |
| `postgres/function-declarations` | Checks search paths and the declarations that each function needs.                                  |
| `postgres/sections`              | Checks the order of migration sections and the statements under each heading.                       |
| `postgres/statement-layout`      | Checks line breaks and indentation in migration statements.                                         |
| `postgres/grant-order`           | Checks the order of grant groups, privileges, and columns.                                          |
| `postgres/list-layout`           | Checks where long lists and JSON key and value pairs wrap.                                          |
| `postgres/comment-layout`        | Checks comment width, spacing, and blank lines in migrations.                                       |

All 15 integration examples opened with the default level. Their listed checks and timeline checks appeared in the
configured set. This alone does not prove that the example selects the right files. Keep the stage validation in
`docs/src/reference/integrations.ts`. Compare the page with a CLI session. Keep a single settings reader.

### Make the CLI and the instructions agree

1. In `packages/cli/src/config/commands/help.ts` include missing environments among the reasons `doctor` exits
   with findings. In the verbose `explain` example show the longer rule explanation. Show skipped counts beside
   the empty `checks` array and the corresponding verbose row.
2. In `docs/src/reference/commands.ts` and the generated JSON guide keep the actual field names. Show separate
   examples for a rule ID and a finding fingerprint. Quote an empty option value in errors. `check --only=`
   currently prints two spaces in place of the rejected value.
3. In `packages/cli/src/configurations/infrastructure/docker/` remove the manifest suggestion to use `cap_add`.
   Follow `DOCKER.md` and show how to remove the feature that needs privilege. Both levels rejected
   `privileged: true` and accepted the capability example.
4. `TESTING.md` asks for a reason above a skipped test. The Jest and Vitest presets can prohibit disabled tests
   outright. Say when a skip is available and when to use a platform-specific job or fixture instead. Verify each
   example against its selected preset.
5. In `SQL.md` limit dollar-quote advice to bodies that use a string. Give an example of `RETURN` and another of
   `BEGIN ATOMIC`. Use one explanation in the PostgreSQL instructions and link to the SQL guide.
6. Use **Enabled in `recommended` and `all`** or **Enabled only in `all`** in the ESLint rule template. Pair
   **Assertions in tests** with the page title **Assertions in tests · ESLint rules**.
7. `topics.tsv` gives 23 descriptions. `copy.tsv` covers 64 configuration introductions.
   Check all 188 proposed route titles and descriptions for duplicates.

## 7. Fix checks that can pass without doing their job

The source inventory covers 2,300 files, including tests, automation, project files, and this plan. It records
14,825 function bodies including 10,394 callbacks, 16,363 parameter declarations and 64,156 calls, constructor
uses and tagged templates. Of those sites, 17,327 resolve to implementations, 984 resolve to contracts,
45,696 resolve outside the mapped implementations as library calls and 149 lack signatures in the first scan.
Checking those calls in full Astro templates resolves 75 more. Inspect runtime dispatch, generated code, and shell
entry points before removing a function.

The local `components.md` map tracks 303 component uses separately. It connects all 135 declared inputs to the
code that reads them and traces the 15 slot outlets. Start with `SetupWindow.astro` to see which page supplies
the labels, settings, and examples. The map shows possible keys for each spread. Check the selected values in a
rendered page before removing a key.

Start with the following cases. They affect which bytes get checked, whether a check runs, or whether a fix
leaves a damaged file behind. Each reproducer uses a disposable Git repository.

### Check the working copy when comparing against a base

**Failure.** A tracked file had a synthetic token only in the working copy. A normal run caught it. A comparison
against `HEAD` reported success for both secret checks. Staging the same file brought the finding back. A reverse
control caught the token in the index after the working copy became clean.

1. In a disposable Git project, commit a clean file. Use a synthetic sample from the Gitleaks tests. Put it only
   in the working copy. Compare the following commands with Gitleaks 8.30.1 installed.

    ```sh title="Compare the working copy and the base selection"
    gspot check --only secrets/gitleaks-staged --json --verbose
    gspot check --only secrets/gitleaks-staged,secrets/gitleaks-pushed --base HEAD --json --verbose
    ```

2. Today the first exits one and the second exits zero. In `packages/cli/src/repository/revisions/changes.ts`,
   `readChangedPaths` selects the edited path. In `packages/cli/src/configurations/general/secrets/checks.ts`,
   `checkGitleaksStaged` asks Git for staged bytes. `checkGitleaksPushed` returns a pass without a scan when
   there are no new commits. Neither reads this working copy edit.
3. First [limit the directory scan](#limit-directory-scans-to-selected-files). On a working copy comparison with
   a base, use that reader on the selected current files. Retain the index scan. Give an explicit `--staged` run
   only index bytes. Keep each committed range separate, including a secret that a later change removed.
4. Combine completed results using `mergeCheckResults` in `packages/cli/src/engine/results.ts`. Keep errors,
   cancellations and missing programs visible. Deduplicate only exact matches from the same check, scope, file,
   rule, location, and fingerprint. Keep secrets redacted in every output. Distinguish an empty range from a scan.
5. Require both commands to catch the working copy sample. Test the reverse split, matching
   file versions, a path alongside a base, a deletion, an untracked file, a committed range, and a clean control.
6. Check status, input source, and findings in the JSON. Verify the requested tool ran on each intended input.

### Limit directory scans to selected files

**Failure.** A command naming one clean file still read an ignored file. A raw directory run found the synthetic
tokens in both files. The CLI reported only selected findings, but it passed the whole directory to the tool.
The earlier timing estimate depends on the checkout. The verified problem is the extra read.

1. Compare `packages/cli/src/commands/check/tree.ts` and `packages/cli/src/engine/plan/checks.ts`. A positional
   path can live in the run options while `session.selection` is absent. Preserve the final intersection from
   `buildNarrowedPaths` for the directory scan. For a full run, start with the eligible listed files.
2. In `packages/cli/src/engine/plan/files.ts` carry the selected list to this check. The one-file fixture
   reported a five-file plan and ran `gitleaks dir` on the root. `keepListedFindings` removes findings after the
   scan. It cannot prevent the tool from reading that directory.
3. Use `createCopy(session, paths, [])` in `packages/cli/src/engine/copies/files.ts` for a private tree containing
   just the selected regular files. Preserve their relative names and bytes. Never follow links outside the
   selection. Report unrepresentable names or copy failures. Give `runCommandCheck` the copy root and file list.
4. Keep the original configuration, the existing Git attributes checks and the separate `.gitleaksignore` check.
   Restore command paths in reports. Dispose of the copy on success, error, and cancellation. Read no dependencies.
5. Assert the input tree, working directory, and arguments directly. Include a forced tracked file under an
   ignored folder, an unselected tracked sibling, a binary file, a symlink, and a decomposed Unicode name.
6. Check redaction and existing path exclusions. Compare a small and large ignored directory. Access times on the
   reviewed machine confirmed the extra read, but some filesystems disable them. See `selections.md`.

### Isolate the input

1. **Failure.** In `packages/cli/src/commands/check/staged.ts` the fast path checks for unstaged changes to tracked
   files. It hides untracked paths from the listing but lets subprocesses see those files on disk.
2. In the reproduction a command that looked for `local.txt` passed without it, failed with it, and passed after an
   unrelated unstaged edit forced a copy. The index stayed identical.
3. Require the same clean input for in place reads as `packages/cli/src/commands/check/push.ts`. Make a copy when
   untracked files can affect a tool.
4. Include a new config, an unreadable path, a file with both staged and unstaged changes, and a clean checkout.
   Compare the files the subprocess actually opens, the report, and the unchanged working tree.
5. **Failure.** In a Python project at level `all` with a committed `uv.lock`, stage a handwritten
   `requirements.txt` and a script containing `pip install requests`. Full `python/pip-installs` found both. Staged,
   explicit path, and base selections skipped the check with "No matching files."
6. In the Python manifest separate the locked project condition from the files that trigger the check. Include
   requirements, scripts, Dockerfiles, and lockfile changes.
7. In `pip-installs.ts` use the scope inventory to establish that a lock exists. Test generated requirements,
   comments, deletion, and a sibling scope without a lock.
8. **Risk.** `packages/cli/src/engine/session.ts` builds generated path rules from declared scopes before
   `packages/cli/src/repository/read.ts` discovers all project folders. Classify generated files against the final
   scope list.
9. Test a workspace member with an implicit scope and the same member declared explicitly. Neither can lint its own
   tool output.

### Check the dependency folder itself

1. **Failure.** A TypeScript project with one third-party dependency and a broken `node_modules` link passes
   `findMissingDependencies`. A copy omits that installation. The probe in `dependencies.ts`
   uses one real `typescript/tsc` plan per case. It checks the prerequisites without invoking the compiler.

    | Entry at `node_modules` | Prerequisite today | Copy today | Required in both |
    | ----------------------- | ------------------ | ---------- | ---------------- |
    | Absent                  | Missing            | Omitted    | Missing          |
    | Directory               | Accepted           | Listed     | Available        |
    | Link to a directory     | Accepted           | Listed     | Available        |
    | Broken link             | Accepted           | Omitted    | Missing          |
    | Regular file            | Missing            | Listed     | Missing          |
    | Link to a file          | Accepted           | Listed     | Missing          |
    | Link to itself          | Accepted           | ELOOP      | Missing          |

2. In `packages/cli/src/engine/copies/dependencies.ts` use one directory test for both readers. Follow a link
   to an installed folder. Reject missing targets, nonfolders, and cycles. Propagate unrelated read errors.
3. In `packages/cli/src/engine/run/prerequisites.ts` apply that test to the scope and its ancestors. Keep the
   exemption for projects with no outside dependency. A valid hoisted installation still counts.
4. Extend `tests/suites/unit/cli/engine/run/prerequisites.test.ts` and
   `tests/suites/unit/cli/engine/copies/dependencies.test.ts` with
   the seven cases and a child using the parent installation. Verify the tool never starts without its input.

### Resolve the selection once

1. **Failure.** In `packages/cli/src/engine/plan/checks.ts`, `skipReplacedChecks` runs before the explicit skip
   filter. A Vue project with TypeScript still skips `typescript/tsc` after `--skip vue/vue-tsc`. Its note claims
   the removed check runs. Apply exclusions before computing replacements. Test Vue, Svelte, and Next.js.
2. Test a disabled replacement, a missing tool, an empty file set, and a skipped dependency. Preserve the actual
   cause.
3. A replacement note must point to a selected check in that scope. A failed dependency must remain visible even
   when its dependent check skips.
4. **Failure.** Pass a commit stage command check to `--hook commit-msg --only notes` with a message file. Repeat
   with `--hook pre-push` and a valid ref update.
5. Both returned zero without running the requested check. Reject incompatible stages during argument validation.
   Return an argument error before reading hook inputs.
6. **Failure.** From the notes folder, `gspot explain task.txt` listed commit message checks as active readers of
   the text file. Share the input kind and scope filters between explain and execution.
7. Show message and history checks only for their own inputs. Test a normal file, a deletion, a scoped path, and an
   unknown check.
8. **Failure.** Select JavaScript only under `packages`. Put `kleur` 4.1.0 and 4.1.1 in two child packages. With
   Syncpack and its config present, `gspot check --only dependencies/syncpack --verbose` counted both files, skipped
   the check, and exited zero.
9. Selecting JavaScript at the root as well produced two `SameRangeMismatch` findings and exit one. The package
   files were identical. In `packages/cli/src/engine/plan/skips.ts`, `findConfigurationSkip` looks only at the root
   for this check. Compare how `findEmptySetting` considers child scopes.
10. For `runs = "once"`, evaluate the condition over the scopes the check reads. Keep a per scope check local. Use
    the same result for tool selection, generated settings, and skip reasons.
11. Extend `tests/suites/integration/configurations/general/dependencies.test.ts`. Require both findings with only
    the child selected and with both scopes selected. Require a skip with neither selected and a pass with matching
    versions.
12. Keep the difference between requested stage, selected check IDs, selected files, and scope inputs explicit in
    `packages/cli/src/types/engine.ts`. Parse `--only commit` and `--only push` at the command boundary.
13. Pass a stage and a list of IDs separately. Never treat an empty plan as proof that a named check ran.

### Explain which files start a check

1. **Failure.** Configure `site.build_command` to run a Node script that fails on a marker in an HTML file under
   `src`. Add the marker and stage that file. Of the site checks, `gspot explain` listed only `site/unused-assets`
   for that path.
2. Run `gspot check --only site/build --verbose --json` on the path, on staged files, and on the full project. The
   build read the marked file and failed all three times. Each result reported `fileCount` of zero.
3. In `packages/cli/src/engine/plan/files.ts`, `listProjectMatches` and `listDeletedTriggers` inherit the
   configuration filter only for languages. Both `buildCheckedFileMatcher` and `listCheckFiles` inherit it for every
   group. The site configuration's detection patterns miss ordinary HTML.
4. Distinguish files that identify a project from files that start a check. Describe the files available to a
   project command separately. Use one selection rule in the planner, explain, generated settings, and report
   counts.
5. Explain when a path triggers a whole project build. Report the selected input count without claiming to know
   every file an external command opened. Keep ordinary HTML as a build trigger.
6. Extend `tests/suites/integration/configurations/framework/site.test.ts` with a root page, a child project, a
   deletion, and an unrelated path. Compare the explanation, selected paths, actual build invocation, and report for
   each.

### Preserve bytes on failure

1. **Failure.** A command fixer wrote the word `incomplete` to a text fixture and paused. Interrupting that
   subprocess run returned 130 and status `canceled`.
2. The file still contained the partial output and the aggregate changed list included it.
   `packages/cli/src/commands/check/fixes.ts` calls every file in that list fixed.
3. In `packages/cli/src/engine/run/fixes.ts` separate attempted edits from accepted edits. Isolate external fixers
   on a copy where the tool supports it.
4. For an in place fixer capture bytes and mode before it starts. On cancellation or failure discard its partial
   results. Never undo a concurrent user edit.
5. Validate the candidate before replacing each original. Compare the current bytes to the captured bytes before
   writing.
6. If they differ, leave them untouched and report a conflict. Cover interruptions after the first file, a deletion,
   a newly created file, and a second concurrent edit.
7. Handle an expected launch or config error around each fixer, including `prepareCommandLaunch`. Record a failed
   result for that check. Continue independent work. Propagate an internal invariant failure. Exercise a missing
   generated config and a tool that writes before failing.
8. When `runFixerRounds` reaches its limit with pending work, report the checks and files that still disagree.
   Exercise opposing fixers and an already stable pair. Require a second run with no change for a successful fix.
9. Keep the original parse guard where it works. Test an unsupported grammar and a file with a preexisting parse
   error.
10. A syntactically valid change can still break a check. Compare the before and after finding sets for the affected
    checks, starting with the SQL pair in section 4.
11. Test a tool crash, a valid empty result, a timeout, and cancellation separately. Preserve the child status,
    the selected parser and the CLI outcome in the report.

### Interpret options and command exits consistently

1. **Failure.** `gspot set level --reason --json` consumes the last token as the reason. The missing-value
   diagnostic still becomes JSON. With `--reason=--json` the same error goes to standard error as text.
2. In `main.ts` decide output from real options. Preserve JSON for a valid global option even when another argument
   fails. Test required operands, the end-of-options marker, repeated flags, and options before the command.
3. **Failure.** With `exit_codes = [1]`, a child that exits 1 and prints `[]` causes the following CLI outcomes.
   The commands used a single selected SQL file. Each column therefore describes the same input.

| Child response                         | Batch with `{files}` | Single file with `{file}` | Required outcome                            |
| -------------------------------------- | -------------------: | ------------------------: | ------------------------------------------- |
| JSON with one finding                  |                    1 |                         1 | 1 with the exact finding                    |
| JSON with no records                   |                    2 |                         1 | 1 with a useful fallback finding            |
| No output when JSON is required        |                    2 |                         2 | 2 with the parse cause                      |
| Malformed JSON                         |                    2 |                         2 | 2 with the parse cause                      |
| No output with the default text reader |                    2 |                         1 | 1 when the status explicitly means findings |

In `packages/cli/src/engine/run/tool-runs/` parse first. For a custom check, honor an explicitly declared finding
code when parsing succeeds. If no record names a file, identify the command and batch without inventing a line.
Keep genuine crash detection for shipped tools. In the control with output format `none`, statuses 0, 1, and 2
already stayed distinct. Test each shape in the command guide and in the integration suite.

### Cancel the waits inside discovery

**Risk.** `readToolPackageManager` for an unpinned version and `readMiseBinPaths` pass a timeout without the
active cancellation signal. `planInit` can enter Swift grammar verification the same way. A user who interrupts
a run may still wait for these steps.

Test each with a controlled blocking child or download. Pass the signal
through discovery, wait for owned children, and check for partial output. Keep timeout and cancellation distinct.

## 8. Make a setting mean the same thing everywhere

### Resolve values at the owning scope

1. **Failure.** In a child scope named `pkg`, setting `test_files = ["extra/**"]` discarded the shipped test
   patterns. The repeat case produced one child pattern with the implicit root and 11 with the identical ten
   patterns written at the root.
2. Writing the same default at the root made the child extend it instead. `mergeTable` in
   `packages/cli/src/settings/values/inherit.ts` drops values with a default or configuration origin before merging.
3. Honor the documented additive behavior for scoped test files. Keep replacement for a root list where documented.
4. Test a default root, an explicit root, an empty list, and a grandchild. Check the actual matcher and generated
   files as well as the values printed by `list settings`.
5. **Failure.** Setting `limits.max_file_lines` to 90 still returned 2,000 for SQL. `listPossibleKeys` drops the
   general key when a language has a shipped default.
6. Its comment explains only the case of a looser general value. Test a smaller and a larger maximum and the
   opposite direction for a minimum.
7. **Choice.** Apply the stricter of a written general limit and a shipped language limit until the user explicitly
   sets that language.
8. Keep the reason for a weaker explicit choice. Use the same precedence in the setting reference, generated tool
   options, built in checks, and `gspot explain`.
9. **Failure.** With a root sentence limit of 25 and a scoped limit of 40, the scope reported 40.
   `buildGeneratedFiles` produced one Vale sentence rule with 25.
10. Mark the setting as root only while Vale uses one root config. Reject the scoped value with its supported
    location. Check sibling prose settings against their generated rules.
11. Audit other settings by the consumer that reads them. Keep one definition for root only values and use it in
    parsing, command edits, list, explain, and generation. A settings page must never advertise a scoped value that
    the only consumer ignores.
12. In `packages/cli/src/configurations/language/python/generate.ts` compare Ruff's test patterns with the scope's
    `test_files`. The pytest coverage generator already reads them. Test custom paths and exclusions against the
    real tools. Preserve the difference between recognizing a test file and asking pytest to discover one.
13. In `configurations/language/javascript` remove the independent reconstruction of Knip entry files if the
    resolved scope already contains the same list. Compare a root entry plus a nested entry and a negated pattern
    before deleting the second path.

### Resolve written paths and diagnose the correct scope

1. **Failure.** Scope `app` prefixes the default `404.html` exclusion with both scope and build folder.
   Explicit `site.allowed_unlisted_pages` entries only worked with both prefixes in the value.

    | Value for `extra.html`        | Sitemap finding for the extra page |
    | ----------------------------- | ---------------------------------- |
    | Filename alone                | Yes                                |
    | Build folder and name         | Yes                                |
    | Scope, build folder, and name | No                                 |

2. Pass the effective build directory to `joinSettingPaths` for authored values as well as defaults. Document paths
   relative to the build output. Detect existing prefixed paths and explain any ambiguous migration. Test a custom
   build folder, sibling sites and a change to an inherited build location.
3. **Failure.** With a missing SQL scope folder, `check --only sql/keywords` suggests adding SQL at the root.
   Adding it locally says the scope is absent. `explain` works. Restoring the folder and file lets the check pass.
4. Preserve the declared owner separately from its availability. Name the missing folder and offer to restore it
   or change its settings. Apply this to check and ignore errors. Keep shipped help readable.
5. An empty `scope.0.path` produces three messages for one field. A nested `level` says the key does not exist.
   Report one actionable path error and point to the root for a known root-only key. Keep separate errors for two
   bad paths, an unsupported configuration, and a misspelling.

### Show which settings the check compares

**Choice.** Keep `gspot/weakenings` at push. The old complaint about a removed import rule has two outcomes.
Removing a live rule fails before commit, when explicitly checking staged settings, and on a simulated push.

After the commit, the ordinary check compares the current file with the new `HEAD`. The check skips with cause
`condition` and the command exits zero. Comparing it to the previous tip still reports `import-rule`.

1. In `packages/cli/src/config/configurations/gspot.ts` change `WEAKENING_UNCHANGED_NOTE` to identify the
   comparison. In `packages/cli/src/configurations/general/gspot/checks/weakenings.ts` show a committed change
   hint only when the default local baseline applies. Never assume a particular remote.
2. In `docs/src/content/docs/docs/hooks.md` show how to supply the previous tip. On a one-commit fixture with
   a parent, `gspot check --only gspot/weakenings --base HEAD^ --verbose` must report the removed rule.
3. Feed the same old and new tips to the pre-push handler. Require the same finding without a network push.
   Compare unchanged settings, an empty range, and a real history error separately.

### Keep literal paths from hiding sibling findings

**Failure.** Create two SQL files with the same `SELECT 1 = ANY($2);` spacing error. Put one in a folder named
`{a,b}` and the other in `b`. A positional check finds the correct file.

An ignore fixture using the selector
from `buildArgumentPaths` hides the finding in `b` and retains the finding in `{a,b}`. An explicitly escaped
literal gives the correct result. This is an exception applied to the wrong file.

1. In `packages/cli/src/settings/values/paths.ts`, `escapeLiteralPath` currently checks only parentheses and
   square brackets before trying the real prefix. Use the [shared escape function](#escape-literal-glob-fragments-once)
   on the longest existing literal prefix, including brace components. Keep leading exclusions and intentional
   pattern tails. Continue to accept patterns without an existing literal counterpart.
2. In `packages/cli/src/commands/ignore.ts` check for an existing name containing a star or question mark. The
   bare wildcard selected both files. Refuse conflicting interpretations before writing. Show how to escape the
   literal or specify the wider glob.
3. In `packages/cli/src/commands/unignore.ts` preserve removal by stored spelling after deletion. When two records
   match, show both spellings and leave the document alone. Document the distinction in
   `docs/src/content/docs/docs/ignore.md`. Leave existing settings untouched.
4. Repeat the 35 CLI comparisons in `literals.md`. The positional check selected the target in all seven cases.
   The scope validator already refuses a vertical bar, star, and question mark. Preserve that constraint.
5. Verify both commands from a subfolder. Assert the saved bytes, the remaining sibling finding, the reason, and
   exit status.

### Make exceptions as narrow as their reasons

1. **Risk.** The root `gspot.toml` contains 24 distinct ignore records. The `gspot/weakenings` record names the
   entire `import-rule` category for a single plugin dependency.
2. An unrelated future allowance matches the same rule. Add a test that accepts one edge and still reports a second
   edge.
3. In `packages/cli/src/configurations/general/gspot/checks/weakenings.ts` report the affected import rule and new
   permission as the finding identity. Distinguish the category from the target in the ignore matcher. Keep the
   record's reason tied to that target. Ask before changing the existing exception.
4. **Risk.** Removing invalid fields while reading previous settings can turn a restricted ignore into an
   unrestricted one.
5. In `packages/cli/src/settings/parse.ts` drop an invalid comparison record as a unit or report why the comparison
   failed. Never compare the current paths to an invented wildcard.
6. Test two identical ignores and two overlapping path lists. Reject the exact duplicate and explain which earlier
   record already covers it. Keep disjoint paths and reasons. Distinguish an omitted list, an empty list, a positive
   path, and an exclusion.
7. **Choice.** The licenses schema documents that an empty `licenses.allowed` disables the check. Treat this
   transition as a weakening in the settings comparison.
8. Give it a reason like disabling the configuration. Compare the empty list behavior separately for dependency
   registries and Docker registries.
9. Define the direction of numeric weakening on the setting itself. Use it in edits and comparison. Include
   maximums, minimums, the trivial function threshold, and moving between levels with different coverage defaults. A
   setting name prefix is insufficient to infer the direction.
10. Keep an exception for real framework entry points, license text, deliberately invalid fixtures, and externally
    fixed file names only as narrow as the input requires.
11. The three Astro `GET` routes and the spelling fixture have concrete callers or assertions. Preserve those
    controls.
12. Removing four `site/html-validate` exceptions in memory produced 1,477 element content findings, 638 missing
    button types, 330 button text findings, and 693 landmark findings. The generated settings missed all four
    local negative controls. The restored rules caught all four.

    Distinguish mutually exclusive responsive
    elements from real duplicate table names. Narrow exceptions to the responsible template or upstream markup.

13. Review the five advisory exceptions against the locked dependency graph and the installed scanner before
    removal. Record the path that still requires the affected package.
14. Never conclude that an advisory is irrelevant solely because its package is transitive. Do not add new ignores
    during this work.

## 9. Make setup and settings edits predictable

### Plan before writing

1. **Failure.** Give a project an authored `.editorconfig` and run `gspot set format.print_width 101`. The command
   returns 2 and leaves the authored file intact, but saves 101 in `gspot.toml`.
2. An existing workflow produces the same result for `gspot set ci.enabled true`. A malformed agent block already
   fails before either write. Keep that control.
3. In `packages/cli/src/commands/edits.ts` call the shared planning step before `writeSettings`.
   `packages/cli/src/generation/write.ts` already separates `planGeneratedWrites` from applying replacements, keys,
   blocks, and removals. Use that plan for edits, init, and install. Avoid planning the same output twice.
4. Check ownership, conflicting destinations, and invalid markers before the first write. Compare both the settings
   bytes and the entire tree after a refusal.
5. Keep a recovery message for an actual I/O failure after writing begins. Name the paths written, the failed
   destination, and the repair command.
6. **Failure.** Set the SQL dialect to `mysql`. Remove SQL with a reason, then add SQL. The configuration returns
   without the dialect.
7. In `packages/cli/src/config/commands/help.ts` and the removal report say "Adding the configuration again uses its
   defaults. Restore previous settings from Git." List the settings the command removes.
8. **Failure.** The setup planner accepted a project pin of 0.4.5 while running the audited version. `selectPin`
   stops at the presence of a pin.
9. Compare the version before planning any deletion. Reuse the existing pin check. Cover no pin, a matching pin, an
   incompatible pin, and an unreadable manifest.
10. **Failure.** `init --configurations sql` on a project containing Python writes only SQL. On that result
    `gspot/detected-configurations` asks to add Python immediately. Before writing, list omitted detections with
    their evidence. Resolve the selection or require explicit removal reasons. Never invent reasons.
11. Keep scan and init on the same detection, version, and settings path. A scan must state the level and
    configurations it previewed.
12. Expose the same selection when previewing a custom setup. Preserve the list of skipped checks and warn when a
    scan cannot model the requested run.

### Check the pin, file ownership, and repair report

1. **Failure.** A root manifest pins the current CLI. Add an untracked `package-lock.json` with a root importer
   resolving 0.4.5. The command rejects the current version. A malformed local lock stops both check and doctor.
   A clean clone gives a different answer.
2. In `packages/cli/src/repository/projects/pin.ts` use the same tracked inventory for resolution and the repair
   command. The TypeScript reader already filters lockfiles. Test absence, an untracked lock, the same file
   staged, an exact pin, a range, and a conflicting mise entry. Keep errors for tracked invalid locks.
3. **Failure.** The conflict check reports a text `.sqlfluff` whether staged or ignored. With bytes `ff fe 00`
   both files pass. In `packages/cli/src/repository/setup/conflicts.ts` the literal fallback tests UTF-8 before it knows whether
   the tool owns the whole file.
4. Check existence first. Decode only to inspect shared keys and sections. Keep symlink and overwrite refusals.
   Test init and a settings edit with a conflicting neighbor. Expect both to leave every byte intact.
5. **Failure.** On a fresh SQL and TypeScript fixture, `unset limits.max_file_lines` with no explicit value says
   `No change`. The JSON reports 96 files written and two updated. The immediate repeat wrote and updated zero.
6. Preserve the setting-specific `changed` field. Say "The setting was already unset." Report generated repairs
   separately. Test a real setting edit, a repair, a second clean run, and a failed preflight.

### Unify generation and installation

1. In `packages/cli/src/engine/session.ts` keep repository discovery separate from downloading a missing Swift
   grammar. A read of settings or help must work with an empty cache and the network disabled.
2. Download and verify grammars at install or at the first operation that actually requires them. Test both paths.
3. Derive the host tool set in `packages/cli/src/tools/installers/install.ts`. Init, install, and scan all compute
   `listHostCheckTools(session)`. Remove the redundant input from the three commands and the install types. Use the
   same selected tools for `doctor` and missing tool reports.
4. In `packages/cli/src/tools/host-builds.ts` every production caller passes `host` to `findMissingBuild`. Read the
   platform there. Remove the unused architecture value and its type field after checking test fakes. Keep actual
   platform exclusions and tests for unsupported builds.
5. The package manager code reads `CI_NODE` for local installs too. Decide on the runtime contract once. If the tool
   project requires its own Node.js version, name it for that purpose.
6. Never present that version as the project's runtime. Test the local and CI launchers with different valid project
   pins.
7. **Risk.** Run install twice with foreign hooks, no mise, a stale npm project, and a repaired tool lockfile.
   Compare file bytes, executed commands, installed tools, and the report.
8. Do not count another readiness check as a fresh install. Leave foreign hooks in place and explain how to activate
   gspot.
9. In `packages/cli/src/commands/doctor.ts` distinguish a missing executable, an incompatible version, a stale
   generated config, a missing dependency, and an unconfigured repository. Reuse the checks that actually block a
   run. Report which repair command applies. Keep diagnosis free of installs and rewrites.
10. **Risk.** Exercise an upgrade where a managed destination disappears from the current manifests. Compare
    `packages/cli/src/generation/configs/owned.ts` with `packages/cli/src/generation/write.ts`. Remove a former
    target only with proof of ownership. Keep an authored file at that path and report the conflict.
11. Reuse the install result for tool readiness, failures, and the list of commands that actually ran. Keep a single
    reason for a failed step. Distinguish a planned step from an executed one in the JSON reference. Preserve
    existing public field names.
12. In `packages/cli/src/generation/builders/ci/` test that a changed tool pin invalidates the appropriate cache in
    both providers. Avoid broad cache deletion. Compare the key inputs before changing them. Keep the GitHub push
    matrix distinct from the manual release matrix.

### Describe the actual prerequisites

1. `MISE_MINIMUM_VERSION` advertises 2026.12.0 in the reference and checksum recovery advice. The reference
   constant alone does not enforce a minimum. Either check the selected executable before using the feature
   or call it a recommendation. Test missing, older, and supported versions.
2. When setup reads existing rules, `packages/cli/src/generation/setup/carryover/rules.ts` uses `PRINT_TIMEOUT_SECONDS`, currently 60. Distinguish that early read from commands governed by `tool_timeout_seconds`. Document when each starts.
3. In install help name the registries subject to the age limit. Test npm, Python, and a separate binary download.
   Distinguish pinned tools, the Python environment, and JavaScript dependencies the user still needs to install.

### Review the CLI scripts

All three files in `packages/cli/scripts/` have a caller. Keep the separate build, release check, and changelog
tasks. Each script needs a focused correction. These probes used local fixtures and invoked no release task.

| Script and caller                       | Observed failure                                                                                                                                             | Change and test                                                                                                                                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pin-ages.ts` from the release task     | A fake npm returned a string with an invalid date for every version. The script returned zero. `Date.parse` produced `NaN` and the age comparison was false. | Reject a nonfinite timestamp before comparing. Name the package and version. Test missing, malformed, young, boundary, and old times. Keep the batch limit and package exclusions.                        |
| `changelog.ts` from `release:changelog` | A failed `git describe` with exit 128 made the script treat an unrelated old fix as release material. `runGit` converts every numeric failure to absence.    | Distinguish a missing target tag from a failed lookup. List reachable release tags to detect a real first release. Surface the original Git error. Test first, tagged, upcoming, and broken history.      |
| `notices.ts` from `build:cli`           | An empty `licenses` array and no license file yielded a successful output with a blank license field.                                                        | Trim and discard empty names and texts. Require a usable value or notice. Sort matching files and package keys. Test scoped and nested packages, multiple notices, and a package with no usable metadata. |

1. For changelog material, keep the human written release notes. Derive the comparison location from package
   metadata. Parse each subject once. Keep the breaking change section independent of the ordinary categories.
   Reject malformed records instead of inventing empty hashes and subjects.
2. For notices, distinguish equal duplicate package inputs from two different notice texts under one package key. Do
   not silently overwrite a different notice in the map. Preserve attribution, verbatim license text, and the case
   variants of license filenames.
3. For publish dates, keep the registry response validation. A registry response is external input. Keep malformed
   responses, registry failures, and a genuinely young release distinguishable in the error text.
4. Put local doubles and fixtures under the test runner. In `tests/suites/integration/` run `mkdir -p scripts` and
   `cd scripts`. Then run `touch changelog.test.ts notices.test.ts pin-ages.test.ts`.
5. Exercise the scripts as programs. Use only a temporary Git history, a fixture metafile, and a local npm double.
   Never tag, publish, or deploy.

## 10. Replay migrations accurately

Use `packages/cli/src/configurations/database/postgres/checks/` for the changes below. The examples use one
migration under `migrations` and the Postgres and SQL configurations. Test the public checks as well as the
result of the replay. Findings need the original file, statement, signature, location, and rule.

### Report syntax errors in a selected check

1. **Failure.** Put `CREATE FUNCTION public.invalid( RETURN BAD;` in the migration. Request only `postgres/grants`
   and `postgres/definer-search-path`. Both skip. The command exits zero. Adding `postgres/migration-order` produces
   one syntax finding and exit one.
2. In `migrations.ts` move ownership of syntax findings to the shared migration read. Keep the existing check as
   their reporter when selected.
3. When it is absent, give the first selected consumer the finding. Use plan order so completion order never changes
   the report.
4. In `migration-order.test.ts` and the command tests cover each consumer alone, both together, and the full plan.
   Test an explicit skip of the order check.
5. Report the syntax error once per affected scope. Do not claim success for a check with incomplete input.

### Keep one record per routine

Use this pair as the fixture at level `basic`. Repeat it with `public.run(INT)` in the second statement.

```sql
CREATE FUNCTION public.run(k INT) RETURNS INT LANGUAGE sql RETURN k + 1;
ALTER FUNCTION public.run SECURITY DEFINER;
```

1. **Failure.** With the argument list, `postgres/grants` finds public execution. Without it, the check passes. The
   search path check attributes the change to `public.run()` and loses the request for a reason at creation. The
   replay still has `public.run(int4)` as an invoker.
2. In `packages/cli/src/configurations/database/postgres/checks/schema/functions.ts` replace the separate lookup in
   `applyAlterFunction` with a shared signature resolver. Follow the
   [PostgreSQL rule for omitted arguments](https://www.postgresql.org/docs/18/sql-alterfunction.html). Resolve the
   unique visible match. Preserve the distinction between `()` and an absent argument list.
3. Route grants, revokes, renames, moves, and drops through the resolver. Keep a bulk grant on all routines
   distinct.
4. Report an ambiguous name without changing every overload. Preserve the existing handling of an external function
   when a migration does not contain its creation.
5. In `grants.test.ts` and `definer-search-path.test.ts` compare the explicit and implicit results. Add two
   overloads, a real zero argument function, an `OUT` argument, a procedure, and a function in another schema.
6. Preserve the reason at creation and the search path finding at the change.
7. At `all` the public execution finding appears with either spelling in the paired fixture. The omitted signature
   still drops `definer-reason`. The combined command can exit one in every case. Assert the separate grants row,
   exact signature, reason, rule, and source line at each level.

The isolated PostgreSQL 14.24 and 17.12 runs both changed the only matching function to `SECURITY DEFINER`
when the statement omitted the signature. The caller still had execution rights. After adding a second overload, the
same statement failed with SQLSTATE `42725`. The replay must distinguish these cases.

### Apply defaults to the creating role

1. **Failure.** Run `ALTER DEFAULT PRIVILEGES FOR ROLE audit_other REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;` in the
   fixture before `SET ROLE app_owner;`.
2. Create a function with `SECURITY DEFINER`. The grants check now passes for both `app_owner` and `audit_other`.
   Without the revoke it reports public execution.
3. In `applyDefaultFunctionPrivileges` key defaults by creator before schema. Track the current role in the schema
   state. Follow
   [PostgreSQL default privileges](https://www.postgresql.org/docs/18/sql-alterdefaultprivileges.html). Apply
   unqualified changes to the current role. Never use another role's revoke as evidence of restricted access.
4. Track `SET ROLE`, `RESET ROLE`, and transaction scope for `SET LOCAL ROLE`. Give an unknown session owner a
   distinct identity.
5. Surface unresolved ownership if it changes a result. Keep explicit grants and privileges across
   `CREATE OR REPLACE`. Start over after drop and recreate.
6. Add global and schema grants, a second role, an unrelated schema, and two functions created on either side of a
   revoke. Compare the fixtures with the privileges on a disposable PostgreSQL instance. Keep database access out of
   the unit suite.

The same database probe revoked default execution only for a second creator. A new function owned by the
current creator stayed executable by another role. A function created as the second creator did not.
This confirms that the two passing grant checks above hide different effective privileges.

### Separate policy inspection from table exposure

1. **Failure.** In the row-level security check, an absent or empty `postgres.client_schemas` list skips policy
   inspection. The separate policy naming check can still fail. With `["public"]`, a private table avoids the
   table exposure finding but its policy receives missing-role and openness findings.
2. **Choice.** Use the list for table and view exposure. Inspect explicit policies independently, including when
   the list is empty. Describe these scopes in the manifest. Do not assume a missing list exposes public tables.
3. **Failure.** With an explicit role and row security, `USING (true)` on `SELECT` reports `open-policy`.
   Both `INSERT` with `WITH CHECK (true)` and `UPDATE` with `USING (false) WITH CHECK (true)` pass.
4. In `packages/cli/src/configurations/database/postgres/checks/access/row-level-security.ts` inspect each applicable clause and its own rationale. Use the clause's
   source position. Include separate create and alter statements, a read-only policy, an insert-only policy,
   two explicit clauses and an inherited condition. Avoid duplicate findings for the same implicit clause.
5. In `policies.json` use the four operation fixtures. Add two otherwise identical schemas and compare
   the policy rows with no selected clients, one client, and both clients. Keep the policy name assertion separate.

### Make an intentional unused argument possible

1. **Failure.** For a PL/pgSQL input named `p_keep` the shape check reports `unused-parameter`. Renaming it to
   `_p_keep` as advised clears the finding and triggers `naming/identifiers` rule `case`.
2. In `packages/cli/src/configurations/general/naming/checks/languages/sql.ts` use the existing `ignoredPrefix` mechanism for one
   intentional argument prefix. Still validate the rest of the name. Keep ordinary variables and table names out
   of the exception. Share the contract with `packages/cli/src/configurations/database/postgres/checks/functions/shape.ts` and the written instructions.
3. Test the pair through both named checks. Add a used parameter, a bare underscore, a second prefix, a mixed-case
   suffix and an unrelated table. Keep SQL-language bodies as separate controls for the PL/pgSQL analysis.

### Use one migration version grammar

1. **Failure.** The file reader accepts `V1.2__run.sql`. The settings schema refuses `V1.2` with exit two. With a
   cutoff of `1`, `1_title.sql` freezes but `1_9items.sql` remains editable. The parser consumes part of the
   description as another number.
2. In `packages/cli/src/config/configurations/postgres/migrations.ts` and
   `packages/cli/src/config/settings/tables.ts` derive the two patterns from one version grammar. Accept dotted
   components. Reserve numeric underscore components for an unambiguous version ending or a double underscore
   separator. Keep ordinary single underscore descriptions outside the version.
3. In `migrations.ts` normalize each component once for comparison. Test a timestamp, leading zeros, a Prisma
   folder, `V1_2__init.sql`, `V1.2__init.sql`, `1_9items.sql`, and a component beyond the safe integer range.
   Compare ordering, duplicate detection, and the freeze cutoff on the same names.
4. Before changing how any existing file sorts, compare the old and new results on real project names. Report
   ambiguous names with both interpretations. Do not silently reorder committed migrations. Document the grammar in
   `docs/src/content/docs/docs/sql.mdx`.

### Share the replay and state its limits

The instrumented CLI parsed the 142 migrations once. It called the body reader four times and rebuilt the
same schema 11 times on the same array. The run covered 11 Postgres checks and the Supabase bucket check.
It excluded migration ordering, other layout checks, and external tools.

1. **Measurement.** In a disposable bundle, reusing the replay lowered the median of six runs from 1,588
   milliseconds to 1,473 milliseconds. The experiment alternated the order. All reports matched after excluding
   timing. Recheck memory and timings on an idle machine before shipping.
2. For identical inputs, share a read only result per session and ordered migration list. Keep location and error
   handling in the consumer. Recompute after edits. Compare full, frozen, selected, and scoped runs for identical
   findings, elapsed time, and peak memory.
3. In `bodies.ts` rename `frozen` to `includeFrozen`. The true value reads both sets. Change the calls in
   `dynamic-sql.ts`, `shape.ts`, `size.ts`, and `trivial.ts` together. Keep the selected definitions separate from
   the full schema that resolves them.
4. **Contract.** `constraint-names.ts` and `policy-names.ts` check creation. A rename can leave a name that fails
   the same convention. Test a rename alone and a rename back. Report any new violation at the rename. Preserve the
   rule for frozen creations.
5. **Copy.** In `packages/cli/src/configurations/platform/supabase/manifest.toml` replace "Every storage bucket has
   a policy" with "Check that a policy names each bucket in the Supabase project file." `storage-policies.ts` reads
   declared buckets. It cannot verify buckets created only by SQL or prove access.
6. Keep the cascade and index replay that already works. Dropping a referenced table with `CASCADE` removed the
   child foreign key in the fixture.
7. Renaming an index and dropping it by the new name left no stale index. Keep those as controls when sharing state.

## 11. Prevent ESLint fixes from changing behavior

The packaged plugin exposes 180 rules. Six declare a fix. The following results come from running each of the
six through ESLint's `Linter.verifyAndFix` on a test file. Keep the safe fixes. Report a finding without a fix
when a rewrite can change control flow, discard work, or produce invalid code.

### Protect statements and test cases first

Use `packages/eslint-plugin/src/rules/testing/` and the matching files in
`tests/suites/unit/eslint-plugin/rules/testing/`. Assert the initial diagnostic, the whole corrected source,
and a clean parse. For an unsafe edit, assert `output: null` and compare the original bytes.

1. **Failure.** `no-ui-test-debugging.ts` changes `if (ready) await page.pause(); save();` into
   `if (ready) save();`. A loop can also absorb the next statement. With `else save();` the output does not parse.
2. In `getRemoval` permit statement deletion only from a statement list. Keep a single branch, loop body, label, or
   value in place. Test both arms of a conditional, a loop with a following call, a block, an awaited expression,
   and assignment.
3. **Failure.** `screen.debug(increment())` and `cy.get("a").debug(increment()).click()` both lose `increment()`.
   With a call argument or a comment in the removal range, withhold the edit. Retain the positive control for
   `cy.get("a").debug().click()`.
4. **Failure.** In `no-duplicate-test-rows.ts` run `test.each([1, (1)])("n", () => {})`. The fixer removes the
   opening parenthesis and the value, leaving `[1, )]`. It also deletes a comment before a repeated element and
   drops the second call in `[nextCase(), nextCase()]`.
5. Restrict automatic deletion to repeated static literals and literal data without spreads, calls, getters,
   computed keys, or comments. Repeated calls do not prove duplicate values. Compare the entire element between
   separators. Decline a fix if the range excludes grouping tokens.
6. Test consecutive copies, trailing commas, holes, arrays, objects, comments, and getters. Run the result through
   the parser and a second fix. Assert that a second call to `nextCase` survives. Preserve the existing two
   independent duplicate groups test.
7. **Failure.** In `testing-library-queries.ts` declare `const getByText = "getByText"`.
   `expect(screen[getByText]("Ok")).not.toBeInTheDocument()` becomes a read of the undeclared identifier
   `queryByText`. In `getScreenQuery` limit identifier replacement to direct properties. Cover both assertion and
   removal callbacks. Preserve the positive control for `screen.getByText`.

### Preserve source text

1. **Failure.** With an alias mapping `@/*` to `src/*`, `import-boundaries.ts` rewrites a module name containing an
   escaped `\u000a` into a literal newline inside a quoted string. ESLint then refuses to parse it. A normal path
   ending in `?raw` survives.
2. In `packages/eslint-plugin/src/rules/structure/import-boundaries.ts` preserve the original quote and encode
   control characters in the replacement. Refuse the edit if the replacement cannot preserve the name. Compare the
   parsed module name and resource query after a second parse. Test quotes and backslashes too.
3. **Failure.** On Windows line endings, `no-comments-in-imports.ts` introduces a lone newline above the imports.
   `no-detached-doc-comments.ts` introduces one before a documented declaration. In
   `packages/eslint-plugin/src/rules/comments/` copy the local line ending into both replacements.
4. Test both line endings, a leading file comment, a compiler directive, and a lint directive in the two matching
   rule tests. Assert exact output.
5. Keep the existing protection for a directive tied to the next line. Run both comment rules together and require
   an unchanged second pass.

### Reject tests that run no assertions

1. **Failure.** In a Jest project `it("x", () => { save(); })` reports `missing`. Put
   `const unused = () => expect(a).toBe(3)` in that callback. The warning disappears without calling it. An
   assertion under `if (false)` also hides the warning.
2. In `packages/eslint-plugin/src/rules/assertions/require-test-assertions.ts` stop the ordinary walk at nested
   function boundaries. Follow known calls through the existing function resolver. Skip branches with a provably
   false condition. Keep cycle protection and tests for real callbacks, helpers, and asynchronous assertions.
3. Test an imported helper whose only assertion text occurs in a comment or string. `getImportedText` supplies
   declaration text to a pattern. Inspect actual call nodes before treating the helper as evidence. Describe the
   limits of static inference in the rule explanation.
4. **Failure.** `no-empty-test-table` reports `test.each([])("x", x => expect(x).toBe(1))`. An imported callback in
   `test.each([])("x", run)` suppresses the finding. Reading `rows.length` before passing an unchanged empty array
   does too.
5. In `packages/eslint-plugin/src/libraries/testing.ts` separate table recognition from finding the callback body.
   Both table rules can inspect an array without that body. In `no-empty-test-table.ts` distinguish a read of the
   length from a write or an escape. Keep unknown mutations conservative.
6. Test an imported callback, a local function, a suite, a read, a push, an unknown mutating call, and an unrelated
   object with an `each` method.
7. Cover Bun, Jest, and Vitest. Use the rule tests before the CLI fixture so any failure identifies the responsible
   layer.

## 12. Simplify the architecture

### Keep the dependency order

The map includes 1,802 code files, 78 Astro components or pages, and 30 `.mdx` documents. The 9,304 internal
value imports form no cycle. Counting 1,629 type imports as well gives 10,933 edges and four groups of
mutually dependent files. No value import goes from an earlier CLI layer to a later one. Static analysis
can miss dynamic registration.

1. Keep the CLI layer order. The largest type group joins 13 settings files across values, schemas, types, scopes,
   and ignores.
2. The other three join parser types with code constants, manifest types with tool schemas, and engine types with
   engine values and schemas.
3. Keep the imports erased at runtime. On the next settings change, separate normalization from the schema modules
   that call it.
4. Infer types from the schema. Do not add a second manually maintained settings type to remove a type cycle. Test
   the emitted module graph separately.
5. Narrow `can_import` in `gspot.toml` after checking unresolved aliases. The mapped `cli-types` code needs only
   `settings`. Remove `main`, `cli-types`, and `tests-setup` from `tests-config`. The mapped `tests-types` imports
   use only `system`, `parsers`, `settings`, and `engine`.

    The docs layer also lacks a direct `plugin-types`
    import in this snapshot. The shipped lookup found 24 unused explicit grants across these four owners.

    See `permissions.md` for every permission, path match, and project exception. Check the seven docs
    and root entry points outside the patterns separately from the nine generated tool modules.

6. Keep the docs access to `main`. The alias in `docs/astro.config.ts` resolves `@gspothq/cli/reference` directly to
   `packages/cli/src/reference.ts`. The new map follows that alias. Test refusals for a forbidden type
   import and an ordinary import. Regenerate the boundary config in section 15.
7. In `packages/cli/package.json` the `gspot-source` condition points at that source file. The package file list
   excludes it. Treat this as a workspace interface.
8. Resolve it from the workspace for both Astro and TypeScript. Remove the published condition only after both
   resolve without it.
9. Verify a packed install through the CLI and the plugin. Keep the public package metadata export. The published
   CLI needs no public documentation API. Avoid moving a source tree into the package to satisfy an internal docs
   import.

### Remove duplicated decisions

1. **Risk.** Eight production sites and `tests/setup/cli/checks.ts` each resolve check code. Each looks up the ID,
   then reconstructs the fallback for `generator_outputs`. A new kind of check can run in one command and disappear
   from another.
2. Give `packages/cli/src/configurations/registry.ts` one resolver. Keep the duplicate key check in `joinTables`.
   Give registered checks precedence over the generator fallback. Build the fallback object once with its
   explanations. Preserve undefined for a command check without built in code.
3. Replace the lookups in `packages/cli/src/commands/check/tree.ts`, `packages/cli/src/commands/scan/scan.ts`, and
   `packages/cli/src/commands/scan/report.ts`. Keep the engine's injected selector for test doubles.
4. Replace the rest in `packages/cli/src/commands/explain/check.ts`, `packages/cli/src/commands/explain/rule.ts`,
   `packages/cli/src/commands/ignore.ts`, `packages/cli/src/commands/set.ts`, and `packages/cli/src/reference.ts`.
   Use the same resolver in the test setup. Keep an independent test for each kind of result.
5. Keep the explicit registries. In `packages/eslint-plugin/src/plugin.ts` reject a duplicate rule name before
   `Object.fromEntries` can overwrite it. Keep the file to topic comparison in
   `tests/suites/unit/eslint-plugin/plugin.test.ts`.
6. In `packages/cli/src/parsers/code/sql.ts` collapse the identical `E` and `e` escaped string matchers. Normalize
   only that dispatch key. Test both forms after whitespace and after a word character. Preserve the original source
   offsets and spelling.
7. In `packages/cli/src/parsers/code/comments.ts` remove the default empty options object from
   `parseGrammarComments`. All 11 callers pass options with `cache`. Keep `source = text` because the markup and
   Markdown callers can supply a mask. Allow an absent cache value where the caller has none.
8. Define stage names, their hook inputs, and the ordinary pair of stages once at the manifest layer. Derive
   `STAGE_FILTERS`, `REPORT_STAGES`, `CHECK_STAGES`, and the installed hook arguments from those names. Keep the
   argument parser's accepted hook names narrower than the installed hooks.
9. In `packages/cli/src/config/engine.ts` keep the public meaning of `all` in a report. It names commit and push
   together. Manual checks and the message hook retain different inputs. Compare the help, generated hooks, plan,
   text report, and JSON for every stage.
10. The CLI repeats the `UNQUOTED_ARGUMENT` test in 36 places. Nine occur in `github.ts`, `gitlab.ts`,
    `installs.ts`, and `jobs.ts` under `packages/cli/src/generation/builders/ci/`. Use one shell argument encoder
    for those nine. Keep display text and template escaping distinct.
11. Put the error codes in `packages/cli/src/config/system.ts`. Derive `ErrorCode` in
    `packages/cli/src/types/system.ts`. Expose the list through `CLI_REFERENCE`. In the JSON reference, check that
    every code has one explanation. Describe the generic unexpected error and the optional verbose stack.
12. The Postgres manifest repeats the same migration path table in 19 checks. The Supabase storage check uses the
    same pattern and adds `config.toml`. Give these checks an explicit shared selector for migrations. Keep the
    extra input local to Supabase.
13. Resolve the selector at the owning scope. Exercise a custom folder, a deleted migration, and a sibling project.
    Keep detection separate from check inputs as in section 7. Compare selections before and after the move.

### Escape literal glob fragments once

1. In `packages/cli/src/system/patterns.ts` add `escapeGlobLiteral(text: string): string`. Use the existing
   `GLOB_SPECIAL_CHARACTERS` in `packages/cli/src/config/system.ts`. Escape only the literal fragment that the
   caller selected. Keep pattern syntax and the decision about where a pattern starts at each caller.
2. Use `rg -n GLOB_SPECIAL_CHARACTERS packages/cli/src` to find all 35 substitutions in 24 files. The full call
   list with test counts is in `literals.md`. The 34 callbacks and the replacement string in
   `packages/cli/src/generation/configs/pointers.ts` produced identical bytes on 33,489 sample pairs.
3. Replace the substitutions across discovery, file selection, settings, generation, and individual configurations.
   Remove redundant imports. Check both sides of `joinScopeSelector` and `buildScopePattern` and each consumer's
   own matching rules. Keep caller-specific negation and suffix handling.
4. Eighteen replacement callbacks had no observed test entry. A plain folder never triggers the callback.
   Use a literal `[ui]` beside `u` and `{a,b}` beside `b`. Verify the generated configuration, included files and
   exclusions with the real tools. Share the existing behavior before changing literal-path selection.

### Name files and values for their jobs

1. **Choice.** In `packages/cli/src/configurations/language/sql/` run `git mv copies.ts sqlfluff-input.ts`. Keep
   SQLFluff adaptation separate from the working tree copies in the engine. Change imports in `checks.ts` and
   `fix.ts`. Use `SqlfluffInput` for `SqlCopy` and `buildSqlfluffInput` for `buildSqlCopy`.
2. In `packages/cli/src/types/configurations/language.ts` distinguish the original source, lint input, and protected
   replacement ranges. Move invocation of the tool out of the range builder after the fixes in section 4. Keep a
   single invocation path for checking and verifying a fix.
3. In `packages/cli/src/types/settings.ts` keep the distinction between a discovered folder, a resolved `Scope`, and
   its `ScopeSettings`. Name values that carry only configuration names accordingly. Use `path` on a scope and
   `scopePath` for the path alone. Keep public JSON fields stable.
4. Reserve "managed file" for output that install owns. Use "generated source" for output of the project's own
   generators. Keep stored keys and check IDs stable. In help and diagnostics say which program writes the file and
   which input to edit.
5. `IMPORT_RULE_CATEGORY` contains an opening quote. `formatRefusedImport` adds the closing quote. The current
   message includes both quotes.
6. Replace this cross module dependency with a complete label at the display boundary. Preserve the literal category
   used by ESLint templates. Test braces and quoted names.
7. Rewrite the comment on `openSession` in `packages/cli/src/engine/session.ts`. State which caller owns disposal
   when a session borrows resources, and which root the tool cache uses during a staged check.
8. Remove "Open a session on a folder." Keep the reason for Swift grammar repair beside its actual owner.
9. In `packages/cli/src/configurations/database/postgres/checks/schema/functions.ts` replace the comment that
   describes a unique match as permission to touch every overload. In `standard-bodies.ts` keep the byte offset
   explanation. In `inherit.ts` keep the distinction between lists that merge and lists that replace.
10. **Choice.** Revise the blanket advice to inline every short function where two callers need one policy. Start
    with the resolver above.
11. Test shared domain logic, single use forwarding, interface methods, and generated entry points. Keep the writing
    rule, structure check, and ESLint rule consistent.
12. Do not pad functions to get past a rule. Of 4,005 product functions outside callbacks, 1,876 have one direct
    call and no other indexed reference. A single caller can still need a named policy or a boundary around I/O.
13. The map found 25 product exports with no indexed external reader and eight read only in tests. Trace template,
    package, route, and generated consumers first. A missing reader alone never justifies deletion.
14. Keep values with one subject together. Of the 77 files with at least 255 code lines, 29 are product code,
    43 are tests and five are supporting files.
    `packages/cli/src/types/parsers.ts`, `packages/cli/src/types/engine.ts`, and
    `packages/cli/src/config/configurations/sql.ts` are near the limit.
15. Split by input format, run stage, or check only when the next change demands it. Avoid a folder per constant.

### Keep entry points and remove obsolete explanations

1. **Failure.** A one-assert Python test, a Protocol member and an initializer each received advice to inline the
   function. The runner or language uses the declaration. In `configurations/general/structure/checks/` recognize
   the entry point by syntax and role. A short private helper beside it must still report.
2. The Bash change in `177f9b970d` protects `main` with helpers. The two-function fixture reports the helper on
   line 3 and leaves `main` alone. Keep that control, a bare script and a script containing only `main`. Verify
   `bash/script-layout` as well as `structure/trivial-functions`.
3. In `packages/cli/src/configurations/language/swift/checks/runners.ts` the comment above `parseOutputFindings` still credits
   `parseOutput` after the caller absorbed its logic. Explain why absolute paths need a root and remove the obsolete name.
4. Treat the 56 exact token groups, 25 similar groups, and 132 unread parameter slots in the local `derived` folder
   as review candidates. Include callback arity, implementation contracts, and annotations in the proof. Combine
   repeated decisions after tracing all callers. Leave separate tests for different expected behavior.

## 13. Protect the release and build tasks

These probes used copies of individual shell functions with local stand ins for Git and npm. They ran no
release, publish, or deployment task. The 38 controls in the local `scripts.md` include the three TypeScript
scripts. Repeat them before any future release.

1. **Failure.** In `.mise/tasks/release/_default` a failed `npm view` lets `assert_version_raised` return success
   without comparing code. In `.mise/tasks/release/publish` the same failure reaches the publish branch. The local
   double recorded that request when the lookup returned three.
2. Distinguish an existing version, a confirmed absent version, and a failed lookup. Continue to publication only
   for confirmed absence.
3. Refuse a timeout, denied access, invalid data, or registry failure. Keep the package and version in the message.
   Never log a credential.
4. **Failure.** `push_tag` returns success when local and remote tag targets differ. It compares existence. Resolve
   the local commit and both remote tag forms before the first push.
5. Check the CLI tag against the intended release commit. Keep an unchanged plugin already on npm at its original
   commit.
6. Validate both tags before changing either. Stop on conflicts and name the two revisions. Never replace or force a
   tag.
7. Keep `release:check-ci` and the separate commit check in the publish task. Add a dirty source check before
   building a package for publication.
8. In the new integration scripts folder from section 9 run `touch release.test.ts`. Run the extracted decision
   functions with fixtures for version lookup, tag resolution, and workflow results.
9. Disable network access in the test. Record calls using doubles and assert that no write command follows a failed
   prerequisite.
10. Keep the build tasks for the CLI bundle, selector process, notices, and ESLint plugin. Build the
    same checkout twice.
11. Compare the packed file names, executable mode, and notice text. Repeat with an absent license file and a stale
    output to test the failure paths.
12. Preserve the separation in `.github/workflows/tests.yml` between push and manual runs. Check that both unit
    shards, all six integration shards, and both end to end shards form disjoint complete file lists.
13. A local run does not establish CI success on another operating system.
14. Keep `.github/workflows/gspot.yml` under generator control. Test workflow changes at the generator, then run
    `gspot install`. In `.mise/tasks/docs/deploy` keep a failed indexing notification distinct from a failed deploy.
    Exercise that distinction with local doubles only.

### Check every external read before the first write

1. **Failure.** `create_release` treats exit three from `gh release view` like a missing release. The substitute
   recorded a create request. When the view command succeeded, it recorded none. Distinguish confirmed absence
   from a failed read before the first tag or release change.
2. A local `git rev-parse` failure with exit 128 triggered a tag request before the remote read failed. A
   successful lookup with different tag targets returned zero. Resolve both targets, including peeled tags,
   and stop if either is unavailable for an unknown reason.
3. `assert_run_passed` already refused failure, cancellation, and a failed lookup. Keep those controls.
4. Validate successful registry output too. The package check treated an exit zero with an unexpected version
   string as proof the requested version exists. Test the lookup for each package before either publish step.
5. The notice generator also accepted a whitespace-only license and an empty text file. Two directories for
   the same package and version with different terms produced only the second text. A duplicate with identical
   terms must appear once.
6. Both offline package builds produced the same 187 CLI files and five plugin files. All 192 content hashes
   and modes matched. The CLI executable kept mode `0755`. Keep the contents check separate from compression
   metadata and from the malformed-input tests.

## 14. Strengthen the tests

### Start with the tests that accepted broken code

The inventory covers all 692 test files at the baseline. It found 2,394 test definitions before expanding
tables, helpers, and rule cases. The runs below used disposable copies. Each experiment changed one behavior
and restored it afterwards. A surviving test may cover a different path. Verify that it exercises the changed input.

| Deliberate break                                                       | What stayed green                                                      | What detected the break                                        |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------- |
| Replace the corrected result in `assertCheckSample` with an empty list | 132 tests in the 11 unit files using the helper                        | Removing the failing result instead broke the translation case |
| Change the SQL setup width from 80 to 57                               | All 170 setup and init tests in 18 files                               | Changing the SQL tag instead broke the override case           |
| Return no planning offsets                                             | All 46 SQL unit tests                                                  | The AM09 integration test failed                               |
| Replace a one letter parameter with `!`                                | All 46 SQL unit tests and the four Postgres SQLFluff integration tests | Removing the parameter handling entirely broke a SQL unit test |
| Return no body copies                                                  | Three of six body integration tests                                    | The body query, join, and expression cases failed              |
| Throw from `checkSqlfluff` before checking anything                    | The same three body integration tests                                  | The other three cases failed                                   |
| Return no findings before Periphery runs                               | The case for one shared build passed                                   | Two other tests in the Swift cache and Periphery files failed  |

The repeat run included a control. Deleting the failing result broke 15 cases in the 11 files. Deleting
the corrected result broke none. Those 15 cases specifically relied on the helper. The other 117 passing
cases in those files are not all evidence against it.

A second experiment removed every passing row from the CLI JSON in six integration files. The exit code
and totals stayed unchanged. Five cases caught the change, 43 passed, and the runner skipped the Linux image case.

The passing group includes the four site output variants, both Swift build tests, the vocabulary correction,
the Markdown correction, and the npm repair case. Some other cases in that group never required a passing row.
Keep the controls that failed. Require results only for checks the test claims ran.

### Distinguish a successful check from a skip

A separate experiment covered all 262 integration cases. The unchanged control matched the normal run. In
`packages/cli/src/engine/run/report.ts` the probe changed successful rows into `no-files` skips before computing
totals. Ordinary JSON omits such rows. The tools still ran and the files still changed.

The modified run passed 204 cases, failed 56, and skipped two. The probe reached 154 cases. Of those, 98 still
passed. The local `status.md` records the original check IDs, scopes, file counts, outcomes, and decisions for
all 203 registrations. Count a table invocation only when its callback reached the modified code.

| Affected cases                               | What to do                                                                                                                 |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 29 passed through `assertCheckSample`        | Change the helper once. Verify all 17 integration registrations in 15 files.                                               |
| 56 other cases passed with a missing success | Check the successful report at 47 registrations in 27 files. Rerun with the expected row replaced by a skip.               |
| 13 passed on independent evidence            | Keep the file, Git, hook and finding assertions. The change affected an edit report or a neighboring check.                |
| 56 rejected the change                       | Preserve them as controls. When several rows changed, repeat with a single check and scope before crediting one assertion. |

1. Start with `tests/suites/integration/configurations/framework/astro.test.ts`. The final command requests JSON
   and checks only the exit code. Require both `javascript/eslint` and `astro/astro-check` to pass in the root
   scope. Keep the failing type assertion and the exact Prettier output.
2. In `tests/suites/integration/configurations/database/postgres.test.ts` check the fix process exit. Parse both
   reports. After the edit require the four layout checks and SQLFluff. In the Squawk case prove the child
   passed while the root failed. Check both after correcting the root.
3. In `tests/suites/integration/configurations/testing/vitest.test.ts` the absence of the copied test marker can
   mean that no tests ran. Create a separate marker in a real test at the root and in the child. Require both
   markers and both passing rows. Keep the marker for the copy absent.
4. For `sql/sqlfluff` require the expected scope on each clean dialect run. Assert both SQLFluff and
   `sql/keywords` on the first and second fixes. Keep the byte and second change list checks.
5. For the site and push checks, zero selected source files can be correct. Match the intended site output or
   revision. A blanket check for a positive file count rejects valid work.
6. Check the ESLint fix process exit as well as the preserved doc comment. Keep separate tests for the file
   contents and the clean report when an edit is the purpose of the case.

### Require the corrected run to run the check

1. In `tests/setup/cli/samples.ts`, `assertCheckSample` filters out every passing row, then compares the corrected
   remainder with an empty array.
2. A missing run and a run of the wrong check can pass. All 15 observed unit samples returned a real corrected row
   before the experiment.
3. Change the sample result contract in `tests/types/setup.ts` first. Return the report and exit status from both
   listers. In `runCheckOnChanges` compare the process status with the JSON status before reading `checks`. Request
   detailed rows when ordinary output omits the required evidence.
4. For the failing input require the expected ID, scope, and named findings. Expect exit one. Require that ID and
   scope to pass on the corrected input with no findings and exit zero. Reject an error, cancellation, unexpected
   skip, or missing row.
5. For a correction that deliberately removes the last input, state that expectation in its fixture. Check the
   removal and the exact absence or skip reason.
6. Do not make every sample accept an empty result. Separate a no input correction from a correction that leaves a
   clean file.
7. Exercise the helper with missing rows, another ID, a different scope, a wrong file, a tool error, and mismatched
   exit codes.
8. Cover finding order only where order is a contract. Verify all 29 uses across 11 unit files, 15 integration
   files, and one end to end file.
9. Keep `runSandboxCheck` for ordinary findings. It already checks status. For shared sessions check that
   `getBuiltInCheck` receives a plan for its own check. A promise resolving to no findings cannot prove that the
   intended program ran.

### Repair the weak assertions

1. In `tests/suites/integration/configurations/language/sql/bodies.test.ts` change the three absence tests for
   `INTO` gaps, variables, and trigger names. Check the command result, status, and selected file. Pair each
   negative assertion with a real mistake inside the same kind of body.
2. In `postgres.test.ts` compare the exact file, rule, line, column, and fixability of each relevant finding. RF02
   currently compares only columns.
3. AM09 compares only lines. Check the extra AL03 and ST10 cases in section 4. Preserve the existing exact byte and
   second run checks.
4. In `tests/suites/unit/cli/configurations/language/sql.test.ts` assert the prepared input and mapped finding for
   one letter, quoted, and ordinary parameters. Assert the offset decision for nested selects. Keep actual SQLFluff
   behavior in integration. Repeat the two broken versions above.
5. In `overrides.test.ts` compare the resolved settings, generated SQLFluff value, and unaffected language values as
   described in section 3. Repeat the value change to 57. The strengthened test must fail before changing the target
   to 120.
6. In `tests/suites/unit/cli/configurations/language/swift/checks/cache.test.ts` the shared build case hands the
   build plan to both checks. Plan `swift/periphery` separately on the same session. Require one build, one scan,
   and the same index store.
7. In the concurrent Swift case assert the number of builds and scans as well as maximum concurrency. A missing
   consumer can leave the maximum at one.
8. Cover a failed build and a successful retry in a fresh session. Repeat the early return to prove the test catches
   it.

### Exercise each parser on a failing input

A second unit and integration run logged the check ID, result, and rule names at `runCheckCode` in a temporary
checkout. The counts below are distinct checks. A finding means the function returned at least one diagnostic. A
pass means it returned a passing result at least once. A check can appear in both.

| Checks                                      | Ran | Returned a finding | Returned a pass |
| ------------------------------------------- | --: | -----------------: | --------------: |
| Unit                                        | 147 |                120 |             116 |
| Integration                                 | 106 |                 72 |             101 |
| Both suites combined                        | 163 |                163 |             151 |
| Built in checks across both suites          |  90 |                 90 |              81 |
| Checks with an output parser in integration |  43 |                 42 |              42 |

The trace covers execution before the final report filters. The integration probe instruments the child
bundle. Separate end-to-end runs are outside the trace. A mixed input can test valid and invalid cases in one failing run. Counting calls cannot show whether a
test verifies the right result.

1. For `javascript/biome` the integration trace found only a pass. Its unit test uses a real Biome binary and
   verifies the rule, file, and line in both scopes. Keep that coverage.
2. In `tests/suites/integration/configurations/language/javascript/` run `touch biome.test.ts`. Use
   `assertCheckSample` with `runCheckOnChanges`. Run `gspot check --only javascript/biome` on a function over the
   configured complexity limit and again after simplifying it.
3. Require `lint/complexity/noExcessiveCognitiveComplexity` on the original line in the expected scope. Require that
   scope to pass on the second run. A parser that discards every finding must fail this test.
4. In `tests/suites/integration/configurations/general/prose/styles.test.ts` keep the two word findings and ignored
   comment. Rewrite only line three of the message. Run the message hook again. Require `prose/commit-message` to
   pass and check the exit code both times.
5. Eight assertions across six integration files flatten all findings and expect an empty list. An empty report also
   satisfies them. In the child vocabulary case in `styles.test.ts` require successful Vale and typos rows for the
   child after the correction.
6. In `tests/suites/integration/installers/npm.test.ts` assert the final generated files check and its exit code.
   Keep the lockfile byte comparison. Matching bytes alone cannot prove the final check ran.
7. Apply the same row check to the site output cases, the Markdown correction, the Docker image correction, and the
   three Swift build results. Keep the object timestamp and project file comparisons. Test a skipped rerun as a
   negative control.
8. For `structure/long-files` all 35 unit results contain findings. Add an exact limit case beside the existing one
   line over case. Run both with LF and CRLF. Test `python/function-size` at its boundary too.
9. For `python/pip-installs` require a locked project that passes after the edit. Keep the unlocked skip separate.
   For `agents/nested-files` and `cloudflare/redirects` verify a corrected file in the same selected scope.
10. Keep valid cases in mixed fixtures for `supabase/verify-jwt`, `supabase/service-role-key`, `swift/security`, and
    `xcode/xcstrings`. Require an exact list of findings there. Only add a separate clean run when the correction
    changes selection or parsing.
11. For `expo/expo-doctor` check the corrected project against the same pinned doctor. For `docker/trivy-image` use
    the existing clean image in Linux CI. A missing Docker daemon on macOS gives no evidence about that path.

### Fix the integration runner

1. **Failure.** `tests/setup/runner/prepare.ts` installs pnpm 10.34.6 alongside the selected mise tools. Its call to
   `mise bin-paths` omits that extra pin. The next process found pnpm 9.9.0. The installer refused it because the
   release hold requires at least 10.16.0.
2. `tests/setup/runner/integration.ts` also adds a binary folder under the checkout.
   `packages/cli/src/system/processes/programs.ts` excludes local paths for pnpm. Keep that protection. Build one
   list of versioned tool requests and pass it to both installation and binary lookup.
3. In `tests/suites/integration/installers/npm.test.ts` compare the resolved pnpm version against the declared test
   dependency before `writeNpmProject` records it. Exercise an older executable after the pin on the path and an
   environment without a global pnpm. Check both the initial and fresh clone installs.
4. Adding the missing request just to the temporary runner's binary lookup made all six installer tests pass with
   the original environment.
5. No global package upgrade is necessary. This reproduces a local failure. Identify any remote failure by workflow,
   revision, job, and log before attributing it to this cause.
6. Keep the distinction between test entry points visible. `createSharedSandbox` runs the source CLI under Bun.
   Replacing the built bundle left both SQL integration files green.
7. Breaking the source failed the relevant tests. Keep explicit Node checks of the packed CLI in the end to end
   suite.

### Keep useful duplication and remove noise

1. Seven integration callbacks reduce to the same body after whitespace normalization. They call the shared sample
   helper with different inputs for Svelte, Vue, OpenAPI, SQL style, Swift, TypeScript, and Supabase. Keep the
   distinct tool contracts. Consolidate the assertion in the helper.
2. The first scan found 43 definitions without a direct untyped `expect`. Of these, 28 use the shared sample helper.
   Six check refusal without writes.
3. The rest use typed assertions or helpers for quickstart, stale files, and process cleanup. Do not delete them on
   a text search.
4. Keep the "some shipped rule file names a setting" guard in
   `tests/suites/unit/cli/generation/builders/rule-files.test.ts`. It prevents an empty table from passing the next
   test without executing a row. Apply the same guard to tables computed from manifests and the file tree.
5. In `tests/suites/unit/cli/generation/generate.test.ts` share the parser per format across `.ini` and `.cfg`, JSON
   and web manifests, and the two YAML extensions. Keep a case for every extension and a broken input for every
   parser. Avoid separate callbacks with identical bodies.
6. In `tests/suites/unit/cli/configurations/general/repository.test.ts` split the 62 line local files case by scope
   ownership, known files, and files without a checker. Keep one mixed scope case for interactions. Put its common
   input tree in the matching test config.
7. In `tests/suites/unit/cli/configurations/general/structure/function-order.test.ts` move the long inline table to
   `tests/config/configurations/general/structure/code.ts`. Keep one named row per language and ordering case. A 66
   line table is different from a 66 line test procedure.
8. In `tests/suites/integration/configurations/infrastructure/docker.test.ts` separate the broken Trivy
   configuration from image findings and the clean image. Share the expensive image setup. Keep the linked worktree
   test and the package upgrades intact where each step depends on the previous result.
9. Ignoring literals as well as whitespace gave 20 candidate groups with 47 bodies of at least 90 characters each.
   That scan also groups cases with different validation paths. Inspect what each input proves before combining
   rows.
10. In `tests/suites/unit/cli/repository/projects/pin.test.ts` use a table for space and tab indentation. Keep the
    exact expected bytes in each row. A pin that reformats the manifest must fail.
11. In `tests/suites/unit/cli/generation/builders/ci/installs.test.ts` share the Next.js workspace setup between
    Yarn and Bun. Specify the full expected lines separately for `yarn exec` and `bun x --no-install`. Never compute
    the expected line with the builder under test.
12. Keep the two refusals in `tests/suites/unit/cli/commands/ignore/builtin-rules.test.ts`. The checks that support
    fingerprints validate a different set of values. Compare the reason for each refusal and verify that the files
    did not change.

### Restore the entire sandbox

1. **Failure.** `tests/setup/system/git.ts` trims Git output. A leading space in the first ignored filename
   disappears before `changeSandbox` reads it. Files with one or two leading spaces survived cleanup. Cleanup handled a normal
   name, an embedded newline, and a space before the extension.
2. For null-delimited results use `decodeGitPaths` in `tests/setup/sandboxes/changes.ts`. Trim only a single
   line terminator from scalar output. Use a separate status check for an unborn branch instead of accepting any exit one.
3. In the sandbox tests compare file bytes, mode, tracked state and the full ignored-path list before and after a
   change, including an exception during the callback. Reuse the exact five names in `sandbox.json`.
4. The earlier harness-test removal in `2b8b822968` left this contract unprotected. Add a focused round-trip test.
   Do the same for the missing corrected result. Avoid snapshots of the internal sequence of Git calls.

### Cover the gaps in the rule cases

The runner expanded 192 rule suites covering all 180 names. It recorded 951 valid inputs and 799 invalid ones.
No exact duplicate appeared within a rule after comparing source, options, filename context, and parser settings.
The same text in two frameworks, file types, packages, or compiler modes can be a useful contrast.

1. Of 799 invalid inputs, 604 specify no expected line. Add locations to multiline cases where a file has two
   similar expressions or several findings.
2. For a fixer, check the exact replacement. Keep a single line assertion when only one token can match.
3. Only 43 invalid cases specify an output, including explicit refusals. Target the six fixable rules in section 11.
   Test an unsafe edit beside a safe one. A report with the right count and the wrong edit must fail the case.
4. Twenty invalid inputs expect at least four diagnostics. Start with `aws-open-admin-ports` at nine,
   `max-request-size` at eight, and `no-clear-text-protocols` at seven. Give each independent condition a named row
   with a passing neighbor. Keep one mixed example per rule to catch duplicate reports.
5. Keep the distinct package and parser cases for `no-default-utility-imports` and `no-commented-code`. Require a
   reason for a duplicate only when the complete execution context matches. A different test title alone does not
   justify the same input and expectation.

### Follow the test into the function

The local viewer connects each source test to the functions it entered and each function to the tests that
entered it. Use `reach.md` in the tests review for the complete list. These counters ran only in a disposable
clone. The original unit and integration outcomes and assertion totals held.

| Observation                                      |    Result |
| ------------------------------------------------ | --------: |
| Passing unit and integration callbacks           |     5,733 |
| Table inputs matched by row identity             |     2,066 |
| Child CLI processes linked to the launching test |       436 |
| Distinct test and function pairs                 | 1,947,609 |
| Measured CLI and plugin bodies                   |     9,022 |
| Entered by both suites                           |     4,448 |
| Entered only in the unit suite                   |     4,301 |
| Entered only in the integration suite            |        99 |
| No entry during those callbacks                  |       174 |

Count a body once per test even if it ran several times. The trace starts inside the callback. A module can
initialize a value before any test starts. The plugin file had four bodies executed in file coverage and zero
during these callbacks. Keep the five packed cases, the browser tests, and the script checks separate.

The trace included 190 of the 222 functions named as change owners. Four had no entry. The reference and
preset builders run during import or a separate build. Test their exported results. For `buildOpenApiTable`
test discovery itself before setting the path. A successful Spectral run with a configured path bypasses that decision.

The 174 bodies span 79 files. Their individual decisions are in `entry-review.tsv`. Start with the 73 bodies that need
different input. Check 82 initialization paths through their exports, six platform paths on their hosts, and six
error or process cleanup paths in isolation. Review the remaining seven against their callers.

1. In `tests/suites/unit/cli/configurations/database/postgres/checks/layout/sections.test.ts` cover the seven
   missing visitors. Compare a materialized view with `CREATE TABLE AS`. Drop, rename, and move objects of
   different kinds.
2. Update and delete ordinary rows and rows in `storage.buckets`. Change a role setting with and
   without the data API prefix. For each input assert the wrong section, rule, and line, then move it to the right
   section and require a clean run.
3. For `packages/cli/src/configurations/infrastructure/openapi/generate.ts` discover two documents in separate
   scopes with the sibling first. Require the local relative path and a control with no document. Deliberately
   choose the first document globally in a test copy. Require the sibling case to fail.
4. Exercise the `pascal-extension` naming policy on a valid name, an empty part, and a lowercase part. Pass nested
   positive and negated bucket conditions through the Supabase check.
5. Keep operator text inside a string and a comment alongside a live SQL operator. Assert the exact input to
   the formatter and the restored bytes.
6. Before testing `findEmptySetting` on a root check, inspect the catalog. All nine checks with `when.setting` run
   per scope. No shipped check selects its `once` or `history` fallback. Review that logic with the
   [Syncpack repair](#resolve-the-selection-once). Avoid a product test that requires a nonexistent configuration.
7. Change one selection at a time in the test copy. Require the affected case to fail and its neighbor to keep
   passing. Check what the 40 callbacks without an entry verify through files, initialization, or external tools.

### Distinguish cases that share a title

The runner executed rows out of order. The probe matched the source input and its recorded row number, stripped
the temporary marker, then compared the original names, groups, and skip results. This gives 5,700 unique case
matches. The viewer shows all candidates for the remaining 33. Keep each distinct input.

1. Give the 22 RuleTester cases in `fixtures.md` a name that identifies the version, framework, parser, or path.
2. In `tests/suites/unit/cli/commands/doctor/hooks.test.ts` name the two rows **with the Bun executable installed**
   and **without the Bun executable installed**. The current output leaves the format marker in both titles.
3. In `tests/suites/unit/cli/configurations/language/python/generate.test.ts` distinguish **Pydantic dependency**
   from **no Pydantic dependency**. Both rows select Python alone.
4. In `tests/suites/unit/cli/engine/run/tool-runs/output/tool-patterns.test.ts` distinguish **pytest coverage
   below the limit** from **pytest collected no tests**. The fixtures use exit codes one and five.
5. In `tests/suites/unit/cli/parsers/projects/xcode/document.test.ts` name the parser in each row. Use **project
   sources** and **build settings**.
6. In `tests/suites/unit/cli/repository/projects/workspaces.test.ts` distinguish **parent path**, **absolute
   path** and **negated parent path** in the three nested package cases.
7. Repeat with a different seed. Require distinct file, group, and title combinations at each registration. A
   repeated implementation path does not make the underlying inputs interchangeable.

### Cover code the unit run did not execute

Line counts below refer to source files present in the local coverage report. They exclude the generated
plugin bundle. They measure execution. They cannot establish that an assertion checked the right behavior.

| Source        | Files in report |        Lines hit | Lines missed |
| ------------- | --------------: | ---------------: | -----------: |
| CLI           |             584 | 49,336 of 50,012 |          676 |
| ESLint plugin |             226 | 16,018 of 16,031 |           13 |

1. The unit report misses 186 lines in the shipped `eslint-functions.ts`. Run the generated module in a consumer
   fixture with two roots, an alias, an ignored folder, and an actual broken import.
2. Check the emitted ESLint result before treating this as a missing unit test.
3. In `packages/cli/src/generation/builders/ci/github.ts` the report misses 20 lines. Exercise a custom setup
   command with a space, a quote, and an empty argument. Check argument boundaries in the generated GitHub and
   GitLab jobs. Include a workspace with an install per project.
4. In SQL input adaptation the run misses 19 lines. Cover savepoint masking, refusal, and multiline source maps
   before adding additional real tool fixtures. The integration tests can catch different failures.
5. Three files have 16 misses each. In `packages/cli/src/commands/check/fixes.ts` test concise and verbose failed
   fixer output. In `packages/cli/src/system/processes/stop.ts` verify Windows child cleanup on Windows. In
   `packages/cli/src/tools/installers/vale.ts` test failed extraction and cleanup with a local archive.
6. The commits check and Python project installer each miss 14 lines. Test an invalid message in the middle of a
   pushed range. Test the generated uv invocation and its error path. Match the reported commit or project, process
   result, and cleanup.
7. The plugin misses include malformed regex handling and loop bodies in `no-unenclosed-multiline-block`. Exercise a
   malformed pattern and both `for` variants. Keep the higher priority on the incorrect fixes that already execute
   in a covered function.
8. The report omits entry points such as `bin.ts`, the CLI reference, the selector subprocess, and some shipped
   config modules.
9. Keep the packed package tests, docs build, script fixtures, and browser assertions. A percentage for the
   instrumented files says nothing about an absent file.

### Baseline results

| Run on the reviewed revision                            | Passed | Skipped | Failed | Detail                                         |
| ------------------------------------------------------- | -----: | ------: | -----: | ---------------------------------------------- |
| Unit with coverage                                      |  5,473 |       7 |      0 | 620 files, 9,595 assertions, seed `1747272084` |
| Integration with the original environment               |    259 |       2 |      1 | The pnpm case above                            |
| Integration with the pinned pnpm first on the test path |    260 |       2 |      0 | 68 files, 953 assertions                       |
| End to end with the pinned tool path                    |      5 |       0 |      0 | Four files, 46 assertions                      |

The repeat run used two workers and unit seed `61226087`. It passed 5,738 cases and skipped nine.
All ten local shards matched the complete runs by file, line, class, test name, and outcome. Each of the
692 files appeared in exactly one shard. See `shards.md` for the file lists.

The XML report counted 888 integration assertions and 19 end to end assertions. The console counted 953 and 46. Running the six concurrent cases serially recovered the difference of 65 and 27. Their checks are real.
The 1,750 RuleTester cases use a different assertion mechanism. Never delete a test on its XML count alone.

RuleTester points every result at one of two harness lines. Matching the file, group, and case title identifies
1,728 inputs uniquely. The remaining 22 share ten titles within a group. Keep those cases. Name each one after
the framework, version, or file that differs. Check the ten groups in `fixtures.md` against the next run.

The local runs used the built packages and the suite preloads on macOS. They used fewer workers than CI.
The unit skips cover platform and filesystem behavior. The two integration skips require Linux Docker for
the image scan and Nginx syntax check. Run those in a suitable Linux job. Keep skips separate from passes.

The workflow review covers 1,012 retained runs on `main` from September through December. It counts the final
visible attempt of 351 tests runs and 661 gspot runs. The [failed Ubuntu integration job](https://github.com/stefanionescu/gspot/actions/runs/50781421974)
expected an Astro type error and got a tool crash instead. Commit `74328a05a9` removed the forced runtime dependency
and updated the test lock. Keep the assertion on the real type error. Check the clean report separately.

Both push workflows for the baseline finished successfully. The
[tests run](https://github.com/stefanionescu/gspot/actions/runs/50799298728) has ten successful Ubuntu jobs. The
[gspot run](https://github.com/stefanionescu/gspot/actions/runs/50799298698) also passed. These jobs cover the
baseline. The [thirty successful manual jobs](https://github.com/stefanionescu/gspot/actions/runs/48304876460)
cover the earlier `v0.4.9` commit. Run that matrix again on the eventual release candidate.

## 15. Verify each change

Run from the repository root in a disposable checkout. Use the project's pinned tools. The steps below are for
the implementation. This review changes the plan and local review materials. No version bump, release, or deployment belongs here.

### Check the source and generated files

1. Start a new checkout with `mise install`, `mise run setup`, and `mise exec -- gspot install`. Record
   `git status --short` before changing sources. A clean checkout prints no paths.
2. Use `mise run build` to regenerate the CLI bundle, selector, notices, and plugin. The final outputs
   under the two package folders are `gspot.js`, `selector-process.js`, `THIRD-PARTY-NOTICES.md`, and
   `plugin.js`. The command exits zero.
3. After source changes to managed settings, use `mise exec -- gspot install`. Inspect
   `.gspot/configurations/javascript/eslint/eslint.mjs` for import boundaries and `.github/workflows/gspot.yml` for
   workflow changes. Check `AGENTS.md` and the generated rule files after a rules change.
4. Run install a second time. Expect no new writes. Review `git diff` and `git status --short`. Keep an unrelated
   generated change out of the patch. Change the source if a generated file differs. Do not patch managed output by
   hand.

### Check behavior

| Command                                                                                         | Passing result                                                                                                |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `mise run test unit`                                                                            | No failures. Each new regression fails with the corresponding old behavior restored.                          |
| `mise run test integration ./tests/suites/integration/configurations/language/sql`              | SQLFluff runs on actual fixtures. No failures, unexpected skips, or second edits.                             |
| `mise run test integration ./tests/suites/integration/configurations/database/postgres.test.ts` | Real migration tool output matches the expected findings and files.                                           |
| `mise run test integration ./tests/suites/integration/configurations/language/bash.test.ts`     | The shell suite passes, including real tool output.                                                           |
| `mise run test integration ./tests/suites/integration/installers/npm.test.ts`                   | The pinned manager runs even with an older host pnpm. All installer cases pass.                               |
| `mise run test integration`                                                                     | No failures. Every new script test runs. Check the reason for each platform skip.                             |
| `mise run test e2e`                                                                             | The packed CLI and plugin install in fresh projects. Hooks find the bad input and accept the corrected input. |

Run each affected configuration's integration file before pushing its implementation. For the backend comparison
use the same commits and directives as section 4. Compare exact findings against the original run and account
for each difference. No check can pass merely by inspecting zero expected inputs.

### Check the published text and layout locally

1. Run `mise run docs:build`. Expect a successful build in the docs output folder. Check the HTML, each `index.md`,
   `llms.txt`, `setup.md`, and the settings schema. Compare titles, headings, descriptions, fragments, sidebar
   entries, and copyable examples across the outputs.
2. Run `mise run docs:audit --widths 390,768,1024,1440`. Expect zero failures at each width and in `report.md`.
   Inspect the screenshots in the audit folder.
3. Include the first and last links in both themes. Repeat the end and return tests on all pages that have a list.
4. Check 320 px, 20 px root text, 200 percent zoom, reduced motion, keyboard only, and scripts disabled. Check
   Chromium, Firefox, and Safari.
5. Compare actual contents, copied text, frame heights, and tab order. Keep the existing screenshots as references.
   Do not replace the supplied originals.
6. Check the tab icon at all three sizes. Verify transparent edges on a light and a dark tab, and check both page
   layouts. Compare the manifest and touch icon against the baseline bytes.
7. Follow the homepage install path and each primary action. Run copied commands in fresh projects. Compare the
   example settings with the generated settings and the selected checks. Keep the owner's first README sentence and
   the CLI package description unchanged.

### Refresh the supporting evidence

Run these commands from the repository root with the local review folder present.

```sh title="Rebuild and verify the local review"
mise exec -- bun plan/map/scripts/main.ts
mise exec -- node plan/map/scripts/diagrams.cjs
mise exec -- python3 -B plan/map/scripts/verify.py
mise exec -- node plan/map/scripts/verify-view.cjs --all
```

1. Expect zero syntax issues. The rebuild checks file contents, change references, and state transitions.
2. Expect every diagram to render, every internal link to resolve, and the file and parameter counts to agree.
3. Expect the viewer to open each record and pass keyboard, navigation, diagram, and width checks.
4. Rerun the disposable probes in `plan/tests/probes/` against the same commit.
   Mark the fixed controls and update the state transitions, copy, and task status together.

### Check the patch

1. Stage only the reviewed files. For this review stage `PLAN.md` with `git add`. Run `git diff --cached --check`
   and expect no output. Use `git diff --cached --stat` to confirm the file list.
2. Run `mise exec -- gspot check --staged --only commit`. Expect a passing summary and exit zero. Review the patch
   and any skipped checks before any separately authorized commit.
