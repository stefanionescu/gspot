import type { RuleExplanations } from '#cli/types/tools.ts';
import { SYNTAX_EXPLANATIONS } from '#cli/config/configurations/shared.ts';
import { GSPOT_FOLDER, NODE_MODULES, GIT_METADATA_NAME } from '#cli/config/system.ts';
import type { InstructionPattern } from '#cli/types/configurations/infrastructure.ts';

// compose check
export const COMPOSE_CHECK = 'docker/compose';
export const COMPOSE_FILE_FLAG = '-f';
export const COMPOSE_OVERRIDE = /^(?<base>compose|docker-compose)\.[^.]+\.ya?ml$/u;

// dockerignore check
export const COPY_FROM_FLAG = '--from=';
export const DOCKERIGNORE_PATTERNS = [GIT_METADATA_NAME, '.env'] as const;
export const DOCKER_RULES = {
    missingFile: 'missing-file',
    missingEntry: 'missing-entry',
    ignoredSource: 'ignored-source',
    secret: 'secret',
} as const;
export const DOCKERIGNORE_EXPLANATIONS = {
    [DOCKER_RULES.missingFile]: {
        description: 'Each Dockerfile has an ignore file, beside it or in its build context.',
        why: 'Without one, the build sends `.git`, `.env`, and other local files to the builder.',
        fix: 'Add a `.dockerignore` that lists `.git`, `.env`, and the paths that the configurations mark local.',
        example: 'A `Dockerfile` without `.dockerignore` or `Dockerfile.dockerignore` reports `missing-file`.',
    },
    [DOCKER_RULES.missingEntry]: {
        description: 'The ignore file lists `.git`, `.env`, and the local paths of the selected configurations.',
        why: 'A path that the ignore file leaves out can end up in the image.',
        fix: 'List each path that the finding names in the ignore file.',
        example: 'A `.dockerignore` without `.env` reports `missing-entry`.',
    },
    [DOCKER_RULES.ignoredSource]: {
        description: 'No `COPY` names a source that the ignore file excludes.',
        why: 'The builder never receives an excluded path, so the build fails or the image lacks the file.',
        fix: 'Remove the path from the ignore file, or remove it from the `COPY`.',
        example: '`COPY dist/ ./` with `dist` in `.dockerignore` reports `ignored-source`.',
    },
    ...SYNTAX_EXPLANATIONS,
} as const satisfies RuleExplanations;
export const EXCLUDE_ALL_LINES: ReadonlySet<string> = new Set(['*', '**', '**/*']);
export const IGNORE_PATTERN_FORMS = [
    ['', ''],
    ['**/', ''],
    ['', '*'],
    ['**/', '*'],
] as const;

// generated config
export const HADOLINT_FAILURE_THRESHOLD = 'style';
export const TRIVY_SKIPPED_FOLDERS = [NODE_MODULES, GSPOT_FOLDER, GIT_METADATA_NAME] as const;

// instructions check
export const EXEC_FORM_START = /^\[\s*"(?<program>[^"]+)"/u;
export const INSTRUCTION_MESSAGES = {
    lockfile: 'This install can rewrite the lockfile. Use `npm ci`, or the frozen or locked flag of the tool.',
    pipedDownload: 'Do not pipe a download into a shell. Download a pinned file, check it, then run it.',
    nginxTag: 'Pin nginx to a full version, such as `nginx:1.27.3-alpine`.',
    shellEntrypoint: 'Run the program as the first `ENTRYPOINT` element, so that it receives the stop signal.',
    secondIndex: 'Install from one index, through `--index-url`, instead of adding a second one.',
    remoteAdd: 'Pass `--checksum=sha256:<hash>` to this `ADD`, or download the file in a `RUN` and check its hash.',
    dockerSocket: 'Do not give the container the Docker socket. A process that reads it controls the host.',
} as const;
/**
Instructions that a pattern of their text reports: an `ADD` of a URL without `--checksum`, and the Docker socket as a
`VOLUME`.
*/
export const INSTRUCTION_PATTERNS: readonly InstructionPattern[] = [
    { name: 'ADD', hit: 'remoteAdd', pattern: /^(?!.*--checksum=).*\bhttps?:\/\//u },
    { name: 'VOLUME', hit: 'dockerSocket', pattern: /docker\.sock/u },
];
export const INSTRUCTION_RULES = {
    lockfile: 'lockfile-install',
    pipedDownload: 'piped-download',
    nginxTag: 'nginx-tag',
    shellEntrypoint: 'shell-entrypoint',
    secondIndex: 'extra-index-url',
    remoteAdd: 'remote-add',
    dockerSocket: 'docker-socket',
} as const;
export const INSTRUCTION_EXPLANATIONS = {
    [INSTRUCTION_RULES.lockfile]: {
        description: 'No `RUN` installs packages in a way that can rewrite the lockfile.',
        why: 'The image then holds other versions than the lockfile records.',
        fix: 'Install with `npm ci`, `pnpm install --frozen-lockfile`, or the locked mode of the package manager.',
        example: '`RUN npm install` reports `lockfile-install`; `RUN npm ci` does not.',
    },
    [INSTRUCTION_RULES.pipedDownload]: {
        description: 'No `RUN` pipes a download into a shell or an interpreter.',
        why: 'Nobody can review a script that runs as it downloads, and a cut-off download runs half a script.',
        fix: 'Fetch a fixed version to a file, compare its checksum, and run the file.',
        example: '`RUN curl -fsSL https://example.com/install.sh | sh` reports `piped-download`.',
    },
    [INSTRUCTION_RULES.nginxTag]: {
        description: 'A `FROM` of nginx pins a full version tag or a digest.',
        why: 'A floating tag such as `nginx:alpine` changes the server on the next build.',
        fix: 'Use a tag with major, minor, and patch versions, or pin the digest.',
        example: '`FROM nginx:1.27-alpine` reports `nginx-tag`; `FROM nginx:1.27.3-alpine` does not.',
    },
    [INSTRUCTION_RULES.shellEntrypoint]: {
        description: 'An `ENTRYPOINT` in exec form starts the program itself, not a shell.',
        why: 'The shell then runs as process 1, and it does not pass the stop signal to the program.',
        fix: 'Name the program as the first element, such as `ENTRYPOINT ["node", "server.js"]`.',
        example: '`ENTRYPOINT ["sh", "-c", "node server.js"]` reports `shell-entrypoint`.',
    },
    [INSTRUCTION_RULES.secondIndex]: {
        description: 'No `RUN` installs Python packages from a second index.',
        why: 'pip takes the highest version from either index, so anyone can win with a public package of the same name.',
        fix: 'Serve every package from one index, such as a proxy of the public index, and pass it with `--index-url`.',
        example: '`RUN pip install --extra-index-url https://pypi.example.com/simple app` reports `extra-index-url`.',
    },
    [INSTRUCTION_RULES.remoteAdd]: {
        description: 'An `ADD` of a URL checks the hash of what it downloads.',
        why: 'Without a hash, a changed or replaced file on the server goes into the image unnoticed.',
        fix: 'Add `--checksum=sha256:<hash>` to the `ADD`, or download the file in a `RUN` and compare its hash.',
        example: '`ADD https://example.com/tool.tar.gz /opt/` reports `remote-add`.',
    },
    [INSTRUCTION_RULES.dockerSocket]: {
        description: 'No `VOLUME` names the Docker socket.',
        why: 'A process that reads the socket starts containers with any mount, so it controls the host.',
        fix: 'Remove the socket. Give the job that needs Docker its own builder or a rootless daemon.',
        example: '`VOLUME /var/run/docker.sock` reports `docker-socket`.',
    },
} as const satisfies RuleExplanations;
export const LOCKED_INSTALLS: Readonly<Record<string, { verbs: string[]; flags: string[] } | undefined>> = {
    pnpm: { verbs: ['install', 'i'], flags: ['--frozen-lockfile'] },
    bun: { verbs: ['install', 'i'], flags: ['--frozen-lockfile'] },
    yarn: { verbs: ['install'], flags: ['--frozen-lockfile', '--immutable'] },
    uv: { verbs: ['sync'], flags: ['--frozen', '--locked'] },
};
export const NGINX_IMAGE = /(?:^|\/)nginx$/u;
export const NPM_INSTALL_VERBS: ReadonlySet<string> = new Set(['install', 'i']);
export const PATCH_LEVEL_VERSION = /^\d+\.\d+\.\d+/u;
export const SECOND_INDEX_FLAG = /^--extra-index-url(?:=|$)/u;

// service-security check
export const DOCKER_SOCKET = /docker\.sock(?::|$)/u;
export const SERVICE_SECURITY_MESSAGES = {
    privileged: 'Remove `privileged`, and add only the capabilities this service needs with `cap_add`.',
    dockerSocket: 'Do not mount the Docker socket. A process that reads it controls the host.',
    unconfined:
        'Keep the default seccomp, AppArmor, and SELinux profiles, or name a profile that allows what you need.',
} as const;
export const SERVICE_SECURITY_RULES = {
    privileged: 'privileged-container',
    dockerSocket: 'docker-socket',
    unconfined: 'unconfined-profile',
} as const;
export const SERVICE_SECURITY_EXPLANATIONS = {
    [SERVICE_SECURITY_RULES.privileged]: {
        description: 'No Compose service runs with `privileged: true`.',
        why: 'A privileged container sees every device of the host, so one bug in the service gives the host away.',
        fix: SERVICE_SECURITY_MESSAGES.privileged,
        example: 'A service with `privileged: true` reports `privileged-container`.',
    },
    [SERVICE_SECURITY_RULES.dockerSocket]: {
        description: 'No Compose service mounts the Docker socket.',
        why: 'A process that reads the socket starts containers with any mount, so it controls the host.',
        fix: SERVICE_SECURITY_MESSAGES.dockerSocket,
        example: 'A volume `/var/run/docker.sock:/var/run/docker.sock` reports `docker-socket`.',
    },
    [SERVICE_SECURITY_RULES.unconfined]: {
        description: 'No Compose service turns off its seccomp, AppArmor, or SELinux profile.',
        why: 'These profiles block the system calls and files that an escape from the container needs.',
        fix: SERVICE_SECURITY_MESSAGES.unconfined,
        example: '`security_opt: [seccomp:unconfined]` reports `unconfined-profile`.',
    },
} as const satisfies RuleExplanations;
export const UNCONFINED_OPTION = /^(?:(?:seccomp|apparmor)[:=]unconfined|label[:=]disable)$/u;

// trivy-image check
export const TRIVY_CONFIG_FILE = 'trivy';
export const TRIVY_FINDINGS_EXIT_CODE = 10;
export const TRIVY_IMAGE_COMMAND = [
    'trivy',
    'image',
    '--quiet',
    '--format',
    'json',
    '--scanners',
    'vuln,secret',
    '--exit-code',
    String(TRIVY_FINDINGS_EXIT_CODE),
    '--config',
] as const;
