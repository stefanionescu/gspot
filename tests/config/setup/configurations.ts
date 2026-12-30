import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { VALE_PACKAGE_FOLDERS } from '#cli/config/tools/vale.ts';
import { GITLEAKS_IGNORE_FINDING } from '#cli/config/configurations/secrets.ts';

// ansible
export const COMMAND_PLAYBOOK = `---
- name: Deploy the service
  hosts: all
  tasks:
    - name: Restart the service
      ansible.builtin.command: systemctl restart test
      changed_when: true
`;

// ci jobs
export const GITHUB_CI_SETTINGS = `[ci]
enabled = true
provider = "github"
`;
export const LINUX_PIPELINE = {
    version: '1.2.3',
    node: 'node@22.0.0',
    packageManager: { name: 'npm' as const, version: '11.10.1' },
    operatingSystems: ['linux' as const],
    projectInstall: [],
    testChecks: [],
};

// foreign key indexes
export const ORDER_KEYS = {
    sql: 'CREATE TABLE orders.orders (id bigint PRIMARY KEY, currency_code text REFERENCES orders.currencies (code), customer_id bigint, CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES orders.customers (id));\n',
    findings: [
        {
            line: 1,
            fingerprint: 'orders.orders(currency_code)',
            message:
                'orders.orders(currency_code) has no qualifying full index. Start the index with all foreign key columns or use a unique key made only of those columns.',
        },
        {
            line: 1,
            fingerprint: 'orders.orders(customer_id)',
            message:
                'orders.orders(customer_id) has no qualifying full index. Start the index with all foreign key columns or use a unique key made only of those columns.',
        },
    ],
} as const;

// git hooks
const BIN_FOLDER_START = { program: 'node', launcher: 'node_modules/.bin/gspot', prefix: [] } as const;
export const START_COMMANDS = [
    { manager: 'npm', packageManager: 'npm@11.10.1', ...BIN_FOLDER_START },
    {
        manager: 'yarn',
        packageManager: 'yarn@4.13.0',
        program: 'yarn',
        launcher: 'bin/yarn',
        prefix: ['exec', '--', 'gspot'],
    },
    {
        manager: 'mise',
        packageManager: undefined,
        program: 'mise',
        launcher: 'bin/mise',
        prefix: ['exec', '--', 'gspot'],
    },
] as const;

// github actions
export const CALLER_WORKFLOW = `on: workflow_dispatch
jobs:
  caller:
    uses: $/.github/workflows/called.yml
`;

// gitleaks
export const IGNORE_FILE_FINDING = { file: '', message: GITLEAKS_IGNORE_FINDING.message } as const;

// import rules
export const APP_RULE_FILES = { 'src/app/main.ts': 'export const main = 1;\n' } as const;
export const IMPORT_RULE_TABLE = `[[import_rule]]
name = "core"
paths = ["src/core/**"]

[[import_rule]]
name = "store"
paths = ["src/store/**"]
can_import = []

[[import_rule]]
name = "app"
paths = ["src/app/**"]
can_import = ["core"]
`;

// nextjs
export const NEXT_MESSAGES = {
    'messages/en.json': `{
    "home": { "title": "Home", "greeting": "Hello {name}" }
}
`,
    'messages/de.json': `{
    "home": { "title": "Start", "greeting": "Hallo {name}" }
}
`,
} as const;

// project documents
export const LICENSE = `MIT License

Copyright (c) 2026 Alex Garcia
`;
export const README = `# Test

A sandbox that holds documents and nothing else.

## Requirements

- git

## Setup

\`\`\`bash
git clone https://example.com/example.git
\`\`\`

## Usage

Open the guide and read it from the top.
`;

// settings tables
export const LOCAL_PLUGIN_TABLES = `[[tools.eslint.plugins]]
name = "local"
path = "tools/lint/plugin.mjs"
rules = { "no-forbidden" = [] }
`;
export const MISSING_SQL_SCOPE_MESSAGE =
    'db selects sql for sql/sqlfluff. Restore the missing folder db or change its scope in gspot.toml.';
export const NPM_CHECK_IGNORES = `[[ignore]]
check = "json/v8r"
reason = "This sandbox exercises tools without JSON schema checks."
[[ignore]]
check = "format/editorconfig-checker"
reason = "This sandbox exercises tools without the npm editor checker."
[[ignore]]
check = "format/prettier"
reason = "This sandbox exercises tools without the npm formatter."
`;
export const OPENAPI_DOCUMENT_SETTINGS = `[openapi]
document = "openapi.json"
generate_command = ["bun", "generate.ts"]
`;
export const XCODE_PROJECT_SETTINGS = `[swift]
xcode_project = "App.xcodeproj"
xcode_scheme = "App"
`;

// spelling
export const TYPO = {
    the: 'teh',
    color: 'colour',
    receive: 'recieve',
    whether: 'wether',
    word: 'wrod',
    spelling: 'speling',
    select: 'SELEC',
} as const;

// storage policies
export const TWO_BUCKETS = {
    config: `[storage.buckets.avatars]
public = false

[storage.buckets.shows]
public = true
`,
    findings: [
        {
            file: 'supabase/config.toml',
            line: 1,
            rule: 'bucket-policy',
            fingerprint: 'storage.buckets.avatars',
            message: 'storage.buckets.avatars has no policy on storage.objects in any migration.',
        },
        {
            file: 'supabase/config.toml',
            line: 1,
            rule: 'bucket-policy',
            fingerprint: 'storage.buckets.shows',
            message: 'storage.buckets.shows has no policy on storage.objects in any migration.',
        },
    ],
} as const;

// stylelint
export const STYLELINT_PACKAGE_JSON = `{
  "name": "native-project",
  "private": true,
  "type": "module",
  "stylelint": {"rules":{"property-no-unknown":null}}
}
`;

// vale
export const EMPTY_VALE_INI = 'Packages =\n';
export const PREVIOUS_BYTES = 'previous bytes\n';
export const VALE_INSTALLED_FILES = Object.fromEntries(
    VALE_PACKAGE_FOLDERS.map((folder) => [`${GSPOT_PATHS.valePackages}/${folder}/.keep`, '']),
);
export const VALE_PACKAGES_INI = 'StylesPath = ../../vale\nPackages = Google, write-good, proselint, alex, Harper\n';

// xcode projects
export const BUILD_SETTINGS_PBXPROJ =
    '{rootObject=P;objects={P={isa=PBXProject;};D={isa=XCBuildConfiguration;buildSettings={SDKROOT=macosx;SWIFT_VERSION=6.0;};};};}';
export const GROUPED_PBXPROJ = `// !$*UTF8*$!
{
    rootObject = P;
    objects = {
        P = {isa = PBXProject; mainGroup = MAIN; targets = (T,); };
        MAIN = {isa = PBXGroup; children = (FIRST, SECOND, ROOT, SYNC,); sourceTree = "<group>"; };
        FIRST = {isa = PBXGroup; name = "Display name"; path = "First Group"; children = (VIRTUAL,); sourceTree = "<group>"; };
        VIRTUAL = {isa = PBXGroup; name = "Virtual display"; children = (F1,); sourceTree = "<group>"; };
        SECOND = {isa = PBXGroup; path = Second; children = (F2,); sourceTree = "<group>"; };
        ROOT = {isa = PBXFileReference; path = Root.swift; sourceTree = SOURCE_ROOT; };
        F1 /* duplicate name */ = {isa = PBXFileReference; path = Shared.swift; sourceTree = "<group>"; };
        F2 = {isa = PBXFileReference; path = Shared.swift; sourceTree = "<group>"; };
        B1 = {isa = PBXBuildFile; fileRef = F1; };
        B2 = {isa = PBXBuildFile; fileRef = ROOT; };
        SOURCES = {isa = PBXSourcesBuildPhase; files = (B1, B2,); };
        T = {isa = PBXNativeTarget; buildPhases = (SOURCES,); fileSystemSynchronizedGroups = (SYNC,); };
        SYNC = {isa = PBXFileSystemSynchronizedRootGroup; path = Synced; sourceTree = "<group>"; exceptions = (EXCEPT,); };
        EXCEPT = {isa = PBXFileSystemSynchronizedBuildFileExceptionSet; target = T; membershipExceptions = (Excluded.swift,); };
    };
}
`;
