import { GROUPED_PBXPROJ } from '#tests/config/setup/configurations.ts';
import { LOGO_CONTENTS_PATH } from '#tests/config/configurations/shared.ts';

// asset catalogs
export const ASSET_SETTING_CASES = [
    {
        title: 'An Info.plist image name',
        path: 'Info.plist',
        text: '<plist><dict><key>UIImageName</key><string>AccentColor</string></dict></plist>\n',
    },
    {
        title: 'A root Xcode project setting',
        path: 'App.xcodeproj/project.pbxproj',
        text: '{ objects = { CONFIG = { isa = XCBuildConfiguration; buildSettings = { ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = AccentColor; }; }; }; }\n',
    },
    {
        title: 'A root xcconfig setting',
        path: 'Build.xcconfig',
        text: 'ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = AccentColor\n',
    },
] as const;
const LOGO_IMAGE = 'App/Assets.xcassets/Logo.imageset/logo.png';
export const LOGO_IMAGE_SET = {
    contents: LOGO_CONTENTS_PATH,
    image: LOGO_IMAGE,
    missingFinding: {
        file: LOGO_CONTENTS_PATH,
        line: 1,
        rule: 'missing-image',
    },
    files: {
        [LOGO_CONTENTS_PATH]: '{"images":[{"filename":"logo.png"}]}\n',
        [LOGO_IMAGE]: new Uint8Array([0, 1, 2]),
        'App/Home.swift': 'let logo = Image("Logo")\n',
    },
} as const;

// entitlements
export const ALLOWED_ENTITLEMENTS = `[xcode]
allowed_entitlements = ["root-capability"]
[[scope]]
path = "app"
[scope.xcode]
allowed_entitlements = ["nested-capability"]
[[scope]]
path = "app/child"
[[scope]]
path = "sibling"
`;
export const ENTITLEMENT_SCOPE_RESULTS = [
    { scope: '', status: 'passed' },
    { scope: 'app', status: 'passed' },
    { scope: 'app/child', status: 'failed' },
    { scope: 'sibling', status: 'passed' },
] as const;

// project resources
export const INVALID_RESOURCE_DOCUMENTS = [
    { check: 'xcode/xcstrings', path: 'Localizable.xcstrings', text: 'null' },
    { check: 'xcode/assets', path: 'App/Assets.xcassets/Logo.imageset/Contents.json', text: '{' },
] as const;
export const PARTLY_TRANSLATED_STRINGS = {
    sourceLanguage: 'en',
    version: '1.0',
    strings: {
        Hello: { localizations: { fr: { stringUnit: { state: 'translated', value: 'Bonjour' } } } },
        Goodbye: {},
    },
};
export const SINGLE_FILE_PBXPROJ = GROUPED_PBXPROJ.replace('files = (B1, B2,);', 'files = (B2,);').replace(
    'fileSystemSynchronizedGroups = (SYNC,);',
    '',
);
export const XCODE_PROJECT_RESOURCES = `// !$*UTF8*$!
{
    objects = {
        P = { isa = PBXProject; mainGroup = G; targets = (T,); buildConfigurationList = PL; };
        G = { isa = PBXGroup; children = (); sourceTree = "<group>"; };
        PL = { isa = XCConfigurationList; buildConfigurations = (PD,); };
        PD = { isa = XCBuildConfiguration; name = Debug; buildSettings = { }; };
        T = { isa = PBXNativeTarget; name = App; buildPhases = (S,); buildConfigurationList = TL; };
        TL = { isa = XCConfigurationList; buildConfigurations = (TD,); };
        TD = { isa = XCBuildConfiguration; name = Debug; buildSettings = { SETTINGS }; };
        S = { isa = PBXShellScriptBuildPhase; name = Lint; PHASE };
    };
    rootObject = P;
}
`;
