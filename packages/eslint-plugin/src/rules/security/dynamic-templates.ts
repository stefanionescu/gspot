import { createRule } from '../../rule.ts';
import { getQualifiedName } from '../../language/modules.ts';
import { TEMPLATE_FUNCTIONS } from '../../config/security.ts';
import { getAssignedValue } from '../../language/variables.ts';
import { isDynamicString } from '../../language/expressions.ts';
import { ASTUtils, TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

function isCompiledTemplateCall(source: Readonly<TSESLint.SourceCode>, call: TSESTree.CallExpression): boolean {
    if (call.callee.type !== AST_NODE_TYPES.Identifier) return false;
    const variable = ASTUtils.findVariable(source.getScope(call.callee), call.callee);
    if (variable === null || variable.defs.some(({ type }) => type === TSESLint.Scope.DefinitionType.ImportBinding))
        return false;
    return getAssignedValue(variable)?.type === AST_NODE_TYPES.CallExpression;
}

function isBuiltTemplate(template: TSESTree.CallExpressionArgument): boolean {
    if (template.type === AST_NODE_TYPES.BinaryExpression && template.operator === '+')
        return isDynamicString(template);
    return template.type === AST_NODE_TYPES.TemplateLiteral
        ? template.expressions.length > 0
        : template.type !== AST_NODE_TYPES.Literal;
}

export const dynamicTemplates = createRule<[], 'builtTemplate'>({
    name: 'dynamic-templates',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags calls to `pug` and `ejs` that pass computed template text to `compile` or `render`. It covers interpolated templates, concatenations with a computed part, and other nonliteral values.',
            why: 'A template engine runs the code inside a template, so a template built from input lets an attacker run code on the server.',
            fix: 'Keep templates in fixed files or constants, and pass the values as template data.',
            example:
                'The call `pug.render("p Hello " + name)` reports `builtTemplate`. Use `pug.render("p Hello #{name}", { name })`.',
        },
        schema: [],
        messages: { builtTemplate: 'Pass the values of this template as data, not inside the template text.' },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            'CallExpression[arguments.length>0]': function (
                call: TSESTree.CallExpression & { arguments: [TSESTree.CallExpressionArgument] },
            ) {
                const [template] = call.arguments;
                const name = getQualifiedName(call, source);
                if (isBuiltTemplate(template) && TEMPLATE_FUNCTIONS.has(name) && !isCompiledTemplateCall(source, call))
                    context.report({ node: call.callee, messageId: 'builtTemplate' });
            },
        };
    },
});
