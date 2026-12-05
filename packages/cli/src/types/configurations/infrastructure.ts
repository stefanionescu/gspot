import type { Node, Scalar } from 'yaml';
import type { TrackedFile } from '#cli/types/repository.ts';
import type { CheckFinding } from '#cli/types/engine/run.ts';
import type { ComposeDeclaration } from '#cli/types/parsers.ts';
import type { WORKFLOW_SHAPE_RULES } from '#cli/config/configurations/github-actions.ts';
import type { INSTRUCTION_RULES, SERVICE_SECURITY_RULES } from '#cli/config/configurations/docker.ts';

export type WorkflowShapeHit = { kind: keyof typeof WORKFLOW_SHAPE_RULES; node: Scalar };

export type DockerIgnoredSource = { line: number; source: string };

export type ComposeFiles = { last: TrackedFile; before: TrackedFile[] };

export type ComposeDocuments = {
    findings: CheckFinding[];
    declarations: ComposeDeclaration[];
    contexts: Map<string, string[]>;
};

export type ImageFinding = Pick<CheckFinding, 'rule' | 'message'>;

export type InstructionPattern = { name: string; hit: keyof typeof INSTRUCTION_RULES; pattern: RegExp };

export type Mount = { path: string; source: string; target: string; text: string };

export type NginxMounts = { configs: Array<Pick<Mount, 'source' | 'target'>>; certificate: string; key: string };

export type ComposeHit = { kind: keyof typeof SERVICE_SECURITY_RULES; node: Node };
