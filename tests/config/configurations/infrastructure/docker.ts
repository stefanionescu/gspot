// Docker Compose
export const COMPOSE_SOURCES = [
    {
        name: 'a local build beside a registry image',
        source: 'services: {app: {build: ., image: example/web:dev}, proxy: {image: nginx:1.27.2}}',
    },
    {
        name: 'duplicate services with interpolation and unrelated images',
        source: 'x-example: {image: unrelated:1}\nservices: {app: {image: nginx:1.27.2}, copy: {image: nginx:1.27.2}, env: {image: "${IMAGE}"}, local: {build: .}}\n',
    },
] as const;
export const NGINX_COMPOSE = 'services: {app: {image: nginx:1.27.2}}\n';
export const PRIVILEGED_COMPOSE = `services:
    agent:
        image: example/agent:1.0.0
        privileged: true
        volumes:
            - /var/run/docker.sock:/var/run/docker.sock
            - type: bind
              source: /run/docker.sock
              target: /run/docker.sock
        security_opt:
            - seccomp:unconfined
`;
export const RESTRICTED_COMPOSE = `services:
    api:
        image: example/api:1.0.0
        privileged: false
        volumes:
            - ./data:/var/lib/api
        security_opt:
            - no-new-privileges:true
`;

// dockerignore files
const REQUIRED_DOCKERIGNORE = `.git
.env
**/coverage/**
**/.env
**/.env.*
**/.dev.vars
**/.dev.vars.*
`;
export const DOCKERIGNORE_CASES = [
    {
        name: 'each scope lists the folders of its own configurations',
        configurations: ['docker'],
        options: { level: 'all', rules: true, scopes: [{ path: 'app', configurations: ['python'] }] },
        files: {
            Dockerfile: 'FROM scratch\n',
            '.dockerignore': REQUIRED_DOCKERIGNORE,
            'app/Dockerfile': 'FROM scratch\n',
            'app/.dockerignore': REQUIRED_DOCKERIGNORE,
        },
        findings: [{ file: 'app/.dockerignore', rule: 'missing-entry', entry: '**/__pycache__/**' }],
    },
    {
        name: 'a Dockerfile-specific ignore',
        configurations: ['docker'],
        options: { level: 'all' },
        files: {
            Dockerfile: 'FROM scratch\n',
            'Dockerfile.dockerignore': REQUIRED_DOCKERIGNORE,
        },
        findings: [],
    },
    {
        name: 'a Compose build context with a nested Dockerfile',
        configurations: ['docker'],
        options: { level: 'all' },
        files: {
            'compose.yaml': 'services: {app: {build: {context: project, dockerfile: docker/Dockerfile}}}\n',
            'project/docker/Dockerfile': 'FROM scratch\n',
            'project/.dockerignore': REQUIRED_DOCKERIGNORE,
        },
        findings: [],
    },
    {
        name: 'a partial override retaining the same service context',
        configurations: ['docker'],
        options: { level: 'all' },
        files: {
            'compose.yaml': 'services: {app: {build: {context: project}}}\n',
            'compose.override.yaml': 'services: {app: {build: {dockerfile: docker/Dockerfile}}}\n',
            'project/docker/Dockerfile': 'FROM scratch\n',
            'project/.dockerignore': REQUIRED_DOCKERIGNORE,
        },
        findings: [],
    },
    {
        name: 'an unrelated ignored service beside a missing service ignore',
        configurations: ['docker'],
        options: { level: 'all' },
        files: {
            'compose.yaml': 'services: {affected: {build: {context: affected}}, other: {build: {context: other}}}\n',
            'compose.override.yaml': 'services: {affected: {build: {dockerfile: Dockerfile}}}\n',
            'affected/Dockerfile': 'FROM scratch\n',
            'other/Dockerfile': 'FROM scratch\n',
            'other/.dockerignore': REQUIRED_DOCKERIGNORE,
        },
        findings: [{ file: 'affected/Dockerfile', rule: 'missing-file', entry: '**/coverage/**' }],
    },
    {
        name: 'a Dockerfile named with a suffix and no ignore file',
        configurations: ['docker'],
        options: { level: 'all' },
        files: {
            Dockerfile: 'FROM scratch\n',
            'Dockerfile-dev': 'FROM scratch\n',
        },
        findings: [
            { file: 'Dockerfile', rule: 'missing-file', entry: '**/coverage/**' },
            { file: 'Dockerfile-dev', rule: 'missing-file', entry: '**/coverage/**' },
        ],
    },
    {
        name: 'a specific ignore taking precedence over the general ignore',
        configurations: ['docker'],
        options: { level: 'all' },
        files: {
            Dockerfile: 'FROM scratch\n',
            '.dockerignore': REQUIRED_DOCKERIGNORE,
            'Dockerfile.dockerignore': '.git\n',
        },
        findings: [{ file: 'Dockerfile.dockerignore', rule: 'missing-entry', entry: '**/coverage/**' }],
    },
] as const;

// Trivy
export const TRIVY_IMAGE_FINDINGS = [
    {
        file: 'compose.yaml',
        line: 1,
        rule: 'CVE-example',
        message: 'nginx:1.27.2: CVE-example (example)',
    },
] as const;
export const TRIVY_REPORT =
    '{"SchemaVersion":2,"ArtifactName":"nginx:1.27.2","Results":[{"Target":"nginx","Vulnerabilities":[{"VulnerabilityID":"CVE-example","PkgName":"example"}]}]}';
export const TRIVY_REGISTRY_FAILURE = {
    code: 1,
    stdout: TRIVY_REPORT,
    stderr: 'FATAL registry authentication failed',
} as const;
