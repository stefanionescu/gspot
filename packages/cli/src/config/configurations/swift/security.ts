import type { CheckFinding } from '#cli/types/engine.ts';
import type { RuleExplanations } from '#cli/types/tools.ts';

export const LOG_FUNCTIONS: ReadonlySet<string> = new Set(['print', 'NSLog', 'os_log']);
export const LOG_METHODS: ReadonlySet<string> = new Set([
    'trace',
    'debug',
    'info',
    'notice',
    'warning',
    'warn',
    'error',
    'fault',
    'critical',
    'log',
]);
export const PLIST_READ_EXPRESSION = /^Bundle\.main\.(?:infoDictionary\??|object)$/u;
export const PRIVACY_LABEL = 'privacy';
export const PUBLIC_PRIVACY = '.public';
export const SECRET_PLIST_KEY = /Secret|Password|PrivateKey/u;
export const SECRET_VALUE = /^(?:[a-z_]\w*\.)*\w*(?:token|password|secret|credential)\w*$/iu;
export const SECRET_WORD = /token|password|secret|credential/iu;
export const SQLITE_FUNCTIONS: ReadonlySet<string> = new Set([
    'sqlite3_exec',
    'sqlite3_prepare',
    'sqlite3_prepare_v2',
    'sqlite3_prepare_v3',
    'sqlite3_prepare16',
    'sqlite3_prepare16_v2',
    'sqlite3_prepare16_v3',
]);
export const SWIFT_SECURITY_RULES = {
    keychain: 'keychain-accessible-always',
    weakHash: 'weak-hash-algorithm',
    log: 'secret-in-log',
    defaults: 'secret-in-userdefaults',
    plist: 'secret-in-plist',
    sqlInterpolation: 'sql-interpolation',
} as const;
export const SQL_INTERPOLATION_FINDING = {
    rule: SWIFT_SECURITY_RULES.sqlInterpolation,
    message: 'Write `?` in the SQL text, and pass the value with a `sqlite3_bind` function.',
} as const;
export const SWIFT_SECRET_FINDINGS = {
    log: {
        rule: SWIFT_SECURITY_RULES.log,
        message: 'The log may write a token, password, or credential. Redact it.',
    },
    defaults: {
        rule: SWIFT_SECURITY_RULES.defaults,
        message: 'UserDefaults stores this secret unencrypted. Keep it in the Keychain.',
    },
    plist: {
        rule: SWIFT_SECURITY_RULES.plist,
        message: 'Info.plist ships this secret unencrypted in the app. Read it from the Keychain.',
    },
} as const;
export const SWIFT_SECURITY_EXPLANATIONS = {
    [SWIFT_SECURITY_RULES.keychain]: {
        description: 'No Keychain item uses `kSecAttrAccessibleAlways`.',
        why: 'Anyone with the device can then read the item, even while it is locked.',
        fix: 'Use `kSecAttrAccessibleWhenUnlocked`, or a stricter class that fits the item.',
        example: '`kSecAttrAccessibleAlways` in the query of a Keychain item reports `keychain-accessible-always`.',
    },
    [SWIFT_SECURITY_RULES.weakHash]: {
        description: 'No code hashes with MD5 or SHA-1.',
        why: 'Attackers can make two inputs with the same MD5 or SHA-1 hash.',
        fix: 'Switch to `SHA256` or `SHA512` of CryptoKit.',
        example: '`Insecure.MD5.hash(data: payload)` reports `weak-hash-algorithm`.',
    },
    [SWIFT_SECURITY_RULES.log]: {
        description: 'No log call writes a token, password, secret, or credential in public.',
        why: 'Logs reach crash reports, consoles, and support tools that many people can read.',
        fix: 'Leave the value out of the log, or mark it with `privacy: .private`.',
        example: '`print("token: \\(authToken)")` reports `secret-in-log`.',
    },
    [SWIFT_SECURITY_RULES.defaults]: {
        description: 'No code stores a token, password, secret, or credential in `UserDefaults`.',
        why: 'Any process that reads the preferences file of the app sees the value in plain text.',
        fix: 'Save the value with the Keychain Services API.',
        example: '`UserDefaults.standard.set(token, forKey: "authToken")` reports `secret-in-userdefaults`.',
    },
    [SWIFT_SECURITY_RULES.plist]: {
        description: 'No code reads a secret, password, or private key from `Info.plist`.',
        why: 'Anyone who downloads the app can open its `Info.plist` and read the value.',
        fix: 'Fetch the secret at run time, and keep it in the Keychain.',
        example: '`Bundle.main.object(forInfoDictionaryKey: "ApiSecret")` reports `secret-in-plist`.',
    },
    [SWIFT_SECURITY_RULES.sqlInterpolation]: {
        description: 'No SQLite call runs SQL text built by string interpolation.',
        why: 'A value pasted into the SQL text can end the statement and add one of its own.',
        fix: 'Write `?` in the SQL text, and pass each value with a `sqlite3_bind` function.',
        example:
            '`sqlite3_exec(db, "DELETE FROM notes WHERE id = \\(id)", nil, nil, nil)` reports `sql-interpolation`.',
    },
} as const satisfies RuleExplanations;
const WEAK_HASH = {
    rule: SWIFT_SECURITY_RULES.weakHash,
    message: 'MD5 and SHA-1 are broken. Use SHA-256 or stronger from CryptoKit.',
} as const;
export const UNSAFE_SWIFT_NAMES: ReadonlyMap<string, Pick<CheckFinding, 'rule' | 'message'>> = new Map<
    string,
    Pick<CheckFinding, 'rule' | 'message'>
>([
    [
        'kSecAttrAccessibleAlways',
        {
            rule: SWIFT_SECURITY_RULES.keychain,
            message: 'This Keychain class opens the item on a locked device. Choose the class the item needs.',
        },
    ],
    ['Insecure.MD5', WEAK_HASH],
    ['Insecure.SHA1', WEAK_HASH],
    ['CC_MD5', WEAK_HASH],
    ['CC_SHA1', WEAK_HASH],
]);
export const USER_DEFAULTS_DECLARATION = /\b(\w+)\s*[:=]\s*UserDefaults\b/gu;
export const USER_DEFAULTS_RECEIVER = /^UserDefaults\b/u;
