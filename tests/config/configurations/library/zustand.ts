const STORE_SOURCE = `import { create } from "zustand";
import { readFile } from "node:fs";
import { createStore } from "zustand/vanilla";
export const store = create(() => ({ readFile, value: createStore(() => ({})) }));
`;
export const ZUSTAND_FILES = {
    'package.json': '{"name":"restricted-imports","private":true,"type":"module","dependencies":{"zustand":"5.0.8"}}',
    'src/widget.js': STORE_SOURCE,
    'src/store.js': STORE_SOURCE,
} as const;
export const ZUSTAND_SETTINGS = `[javascript]
banned_imports = [{ name = "node:fs", message = "Use the storage service." }]
[zustand]
store_files = { value = ["**/store.js"], reason = "This test sets the allowed locations explicitly." }
`;
