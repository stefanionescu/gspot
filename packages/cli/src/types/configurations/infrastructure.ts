import type { Node, Scalar } from 'yaml';
import type { CheckFinding } from '#cli/types/engine.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import type { ComposeDeclaration } from '#cli/types/parsers/formats.ts';
import type { SERVICE_SECURITY_RULES } from '#cli/config/configurations/docker.ts';
import type { WORKFLOW_SHAPE_RULES } from '#cli/config/configurations/github-actions.ts';

export type WorkflowShapeMatch = { kind: keyof typeof WORKFLOW_SHAPE_RULES; node: Scalar };

export type DockerIgnoredSource = { line: number; source: string };

export type ComposeFiles = { last: TrackedFile; before: TrackedFile[] };

export type ComposeDocuments = {
    findings: CheckFinding[];
    declarations: ComposeDeclaration[];
    contexts: Map<string, string[]>;
};

export type ImageFinding = Pick<CheckFinding, 'rule' | 'message'>;

export type Mount = { path: string; source: string; target: string; text: string };

export type NginxMounts = { configs: Array<Pick<Mount, 'source' | 'target'>>; certificate: string; key: string };

export type ComposeMatch = { kind: keyof typeof SERVICE_SECURITY_RULES; node: Node };
