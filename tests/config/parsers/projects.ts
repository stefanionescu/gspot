import { GROUPED_PBXPROJ } from '#tests/config/setup/configurations.ts';

// lockfiles
export const LOCKED_VERSION_CASES = [
    {
        name: 'npm root',
        file: 'package-lock.json',
        folder: '',
        text: '{"packages":{"":{"dependencies":{"react":"^18.3.0","react-dom":"18.3.1"}},"node_modules/react":{"version":"18.3.1"},"node_modules/react-dom":{"version":"18.3.1"},"node_modules/old-chart/node_modules/react":{"version":"17.0.2"}}}',
    },
    {
        name: 'npm workspace',
        file: 'package-lock.json',
        folder: 'app',
        text: '{"packages":{"":{"dependencies":{"react":"17.0.2"}},"app":{"dependencies":{"react":"^18.3.0","react-dom":"18.3.1"}},"node_modules/react":{"version":"17.0.2"},"app/node_modules/react":{"version":"18.3.1"},"node_modules/react-dom":{"version":"18.3.1"}}}',
    },
    {
        name: 'Bun root',
        file: 'bun.lock',
        folder: '',
        text: '{"workspaces":{"":{"dependencies":{"react":"^18.3.0","react-dom":"18.3.1"}}},"packages":{"react":["react@18.3.1"],"react-dom":["react-dom@18.3.1"],"old-chart/react":["react@17.0.2"]}}',
    },
    {
        name: 'Bun workspace',
        file: 'bun.lock',
        folder: 'app',
        text: '{"workspaces":{"":{"dependencies":{"react":"17.0.2"}},"app":{"name":"web","dependencies":{"react":"^18.3.0","react-dom":"18.3.1"}}},"packages":{"react":["react@17.0.2"],"web/react":["react@18.3.1"],"react-dom":["react-dom@18.3.1"]}}',
    },
    {
        name: 'pnpm workspace',
        file: 'pnpm-lock.yaml',
        folder: 'app',
        text: `importers:
  .:
    dependencies:
      react: {specifier: 17.0.2, version: 17.0.2}
  app:
    dependencies:
      react: {specifier: ^18.3.0, version: 18.3.1}
    devDependencies:
      react-dom: {specifier: 18.3.1, version: 18.3.1(react@18.3.1)}
packages:
  react@17.0.2: {}
  react@18.3.1: {}
  react-dom@18.3.1: {}
`,
    },
    {
        name: 'pnpm 12 lock of the package manager and the project',
        file: 'pnpm-lock.yaml',
        folder: '',
        text: `---
lockfileVersion: '9.0'
importers:
  .:
    packageManagerDependencies:
      pnpm: {specifier: 12.16.1, version: 12.16.1}
packages:
  pnpm@12.16.1: {}
---
lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      react: {specifier: ^18.3.0, version: 18.3.1}
      react-dom: {specifier: 18.3.1, version: 18.3.1(react@18.3.1)}
packages:
  react@18.3.1: {}
  react-dom@18.3.1: {}
`,
    },
    {
        name: 'Yarn classic',
        file: 'yarn.lock',
        folder: '',
        text: `# yarn lockfile v1

"react@^18.0.0", "react@^18.3.0":
  version "18.3.1"
"react@17.0.2":
  version "17.0.2"
"react-dom@18.3.1":
  version "18.3.1"
`,
    },
    {
        name: 'Yarn Berry workspace',
        file: 'yarn.lock',
        folder: 'app',
        text: `__metadata:
  version: 8
"react@npm:^18.0.0, react@npm:^18.3.0":
  version: 18.3.1
"react@npm:17.0.2":
  version: 17.0.2
"react-dom@npm:18.3.1":
  version: 18.3.1
`,
    },
] as const;
export const PACKAGE_LINE_CASES = [
    {
        name: 'its name entry in a TOML lockfile, after a package that depends on it',
        text: '[[package]]\nname = "app"\ndependencies = [\n    { name = "strict" },\n]\n\n[[package]]\nname = "strict"\nversion = "1.0.0"\n',
        expected: 8,
    },
    {
        name: 'its node_modules entry in an npm lockfile, after the dependency list and a scoped package of the same name',
        text: '{\n"packages": {\n"": { "dependencies": { "strict": "1.0.0" } },\n"node_modules/@scope/strict": {},\n"node_modules/strict": {\n"version": "1.0.0"\n}}}\n',
        expected: 5,
    },
    {
        name: 'the line that holds its name and its version',
        text: '# strict is pinned below\nstricter==1.0.0\nstrict==1.0.0\n',
        expected: 3,
    },
    {
        name: 'the first line that holds its name when no line holds the version',
        text: '__metadata:\n  version: 8\n"strict@npm:^1":\n  checksum: none\n',
        expected: 3,
    },
    { name: '1 when the lockfile does not write the name', text: '{}\n', expected: 1 },
] as const;

// project dependencies
export const PACKAGE_FIELDS = {
    name: 'example-package',
    dependencies: { next: '16.0.0' },
    'simple-git-hooks': null,
    customSettings: { enabled: true },
} as const;
export const SWIFT_DEPENDENCY_CALLS = `import PackageDescription
let package = Package(
    dependencies: [
        .package(url: "https://example.com/live.git", from: "1.0.0"),
        /* .package(url: "https://example.com/removed.git", from: "1.0.0") */
        .package(path: "../local")
    ],
    targets: [
        .binaryTarget(name: "Vendor", url: "https://example.com/Vendor.xcframework.zip", checksum: "abc")
    ]
)
let example = """
.package(url: "https://example.com/documentation.git", from: "1.0.0")
"""
`;

// swift packages
export const INTERPOLATED_TARGET_PACKAGES = [
    {
        argument: 'name',
        path: 'Package.swift',
        text: String.raw`// swift-tools-version:5.9
import PackageDescription
let suffix = "Pro"
let package = Package(
    name: "App",
    targets: [
        .target(name: "App\(suffix)"),
        .target(name: "Core"),
    ]
)
`,
        files: ['Sources/App/View.swift', 'Sources/Core/Model.swift'],
        names: ['Core'],
    },
    {
        argument: 'path',
        path: 'Package.swift',
        text: String.raw`// swift-tools-version:5.9
import PackageDescription
let group = "Shared"
let package = Package(
    name: "App",
    targets: [
        .target(name: "Core", path: "Sources/\(group)/Core"),
        .target(name: "Model"),
    ]
)
`,
        files: ['Sources/Core/Core.swift', 'Sources/Model/Model.swift'],
        names: ['Model'],
    },
] as const;

// xcode projects
export const FIRST_GROUP_SWIFT_PATH = '/repo/First Group/Shared.swift';
export const PROJECT_SYNTAX_CASES = [
    { name: 'quoted keys', source: GROUPED_PBXPROJ.replace('rootObject = P;', '"rootObject" = P;') },
    {
        name: 'comments inside arrays',
        source: GROUPED_PBXPROJ.replace(
            'files = (B1, B2,);',
            'files = (B1, /* first source */ B2, // second source\n);',
        ),
    },
] as const;
