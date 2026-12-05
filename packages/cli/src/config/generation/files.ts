import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { COPIES_FOLDER } from '#cli/config/repository/git.ts';

// config targets
export const CONFIG_SCOPES_FOLDER = 'scopes';
export const OVERRIDES_PLACEHOLDER = '{overrides_json}';
export const TARGET_MODULE_PLACEHOLDER = '{target_module}';
export const TARGET_PLACEHOLDER = /\{target_(?:json|module)\}/gu;
export const TS_EXTENSION = '.ts';

// file writes
export const LEADING_PATH_SEGMENTS = 2;

// ignored paths
export const BUILD_OUTPUT_FOLDERS: ReadonlySet<string> = new Set(['.build', 'DerivedData']);
export const BUILD_OUTPUT_PATTERNS = ['dist/', 'build/', 'coverage/'] as const;
export const GSPOT_FOLDER_PATTERNS = [`${GSPOT_FOLDER}/**`, `${COPIES_FOLDER}/**`] as const;

// stale files
export const DIFF_CONTEXT_LINES = 3;
export const ON_DISK_LABEL = 'on disk';

// write notes
export const CHANGE_LABEL_WIDTH = 9;
export const HOOKS_CHANGED_NOTE = 'Git hooks changed. Run gspot install.';
export const STALE_LOCKFILE_NOTE =
    'The tool lockfile is absent or stale. Run gspot install; until then gspot/generated-files fails on it.';
export const TOOLS_CHANGED_NOTE =
    'The tools changed. Run gspot install; until then gspot/generated-files fails on the tool lockfile.';
