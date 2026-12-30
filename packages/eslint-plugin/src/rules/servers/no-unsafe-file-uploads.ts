import { createRule } from '../../rule.ts';
import type { CallNode } from '../../types/plugin.ts';
import type { UploadForm } from '../../types/security.ts';
import { getQualifiedName } from '../../language/modules.ts';
import { getExpressionValue, getOptionProperties } from '../../language/expressions.ts';
import { findAssignedVariable, findMemberAssignment } from '../../language/variables.ts';
import { MULTER_MODULE, UPLOAD_MESSAGES, FORMIDABLE_MODULE } from '../../config/servers.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

function setFormOption(form: UploadForm, property: string, value: TSESTree.Expression): void {
    if (property === 'uploadDir') form.hasFolder = true;
    else if (property === 'keepExtensions')
        form.keepsExtensions = value.type === AST_NODE_TYPES.Literal && value.value === true;
}

export const noUnsafeFileUploads = createRule<[], 'folder' | 'extension' | 'extensionAndFolder'>({
    name: 'no-unsafe-file-uploads',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags `formidable` forms that omit `uploadDir` or set `keepExtensions: true`. It also reports `multer.diskStorage` without a `destination`.',
            why: 'An uploaded file that lands in a shared folder, or that keeps an extension such as `.html` or `.js`, can be served or run by the server.',
            fix: 'Set an upload folder that the server never serves, and give stored files a name and extension that the server chooses.',
            example:
                'The call `formidable({ keepExtensions: true })` reports `extensionAndFolder`. Use `formidable({ uploadDir: "/var/uploads" })`.',
        },
        schema: [],
        messages: {
            folder: 'Restrict the folder of uploaded files.',
            extension: 'Restrict the extension of uploaded files.',
            extensionAndFolder: 'Restrict the extension and the folder of uploaded files.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        const forms = new Map<TSESLint.Scope.Variable, UploadForm>();
        const report = (
            node: TSESTree.Node,
            { hasFolder, keepsExtensions }: Pick<UploadForm, 'hasFolder' | 'keepsExtensions'>,
        ): void => {
            const key = `${String(hasFolder)},${String(keepsExtensions)}`;
            const messageId = Object.hasOwn(UPLOAD_MESSAGES, key) ? UPLOAD_MESSAGES[key] : undefined;
            if (messageId) context.report({ node, messageId });
        };
        const checkFormidable = (call: CallNode): void => {
            const variable = call.arguments.length === 0 ? findAssignedVariable(call, source) : null;
            if (variable) forms.set(variable, { node: call.callee, hasFolder: false, keepsExtensions: false });
            if (call.arguments.length === 0) return;
            const extensions = getOptionProperties(call.arguments[0], source).get('keepExtensions');
            const hasFolder = Boolean(getOptionProperties(call.arguments[0], source).get('uploadDir'));
            report(call.callee, {
                hasFolder,
                keepsExtensions: extensions?.value.type === AST_NODE_TYPES.Literal && extensions.value.value === true,
            });
        };
        const checkMulter = (call: CallNode): void => {
            const storage = getExpressionValue(
                getOptionProperties(call.arguments[0], source).get('storage')?.value,
                source,
            );
            const isDisk =
                storage?.type === AST_NODE_TYPES.CallExpression &&
                storage.arguments.length > 0 &&
                storage.callee.type === AST_NODE_TYPES.MemberExpression &&
                ASTUtils.getPropertyName(storage.callee) === 'diskStorage';
            if (isDisk && !getOptionProperties(storage.arguments[0], source).get('destination'))
                report(call.callee, { hasFolder: false, keepsExtensions: false });
        };
        return {
            'CallExpression, NewExpression': function (call: CallNode) {
                const [module] =
                    call.callee.type === AST_NODE_TYPES.Identifier
                        ? (getQualifiedName(call.callee, source) ?? '').split('.')
                        : [];
                if (module === FORMIDABLE_MODULE) checkFormidable(call);
                else if (module === MULTER_MODULE) checkMulter(call);
            },
            AssignmentExpression(node) {
                const assignment = findMemberAssignment(node, source);
                const form = assignment ? forms.get(assignment.variable) : undefined;
                if (form === undefined || assignment === undefined) return;
                setFormOption(form, assignment.property, node.right);
            },
            'Program:exit': function () {
                for (const form of forms.values()) report(form.node, form);
            },
        };
    },
});
