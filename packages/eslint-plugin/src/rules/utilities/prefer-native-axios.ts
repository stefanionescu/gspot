import { createRule } from '../../rule.ts';
import type { TSESTree } from '@typescript-eslint/utils';
import { getModuleName } from '../../language/modules.ts';
import { getOptionProperties } from '../../language/expressions.ts';
import { AXIOS_CANCEL_TOKEN, AXIOS_DEPRECATIONS, AXIOS_CONFIG_POSITIONS } from '../../config/utilities.ts';

export const preferNativeAxios = createRule<[], 'helper' | 'cancelToken'>({
    name: 'prefer-native-axios',
    meta: {
        defaultOptions: [],
        type: 'suggestion',
        docs: {
            level: 'recommended',
            description:
                'Reports the deprecated Axios helpers `axios.all()` and `axios.spread()`, each use of `axios.CancelToken`, and a `cancelToken` option in the config argument of an Axios request.',
            why: 'Axios deprecated these helpers and CancelToken. The language and the platform give the same behavior without them.',
            fix: 'Use `Promise.all()` for `axios.all()`, array destructuring for `axios.spread()`, and an `AbortController` signal for cancellation.',
            example: '`axios.all([first, second])` reports `helper`. Write `Promise.all([first, second])`.',
        },
        schema: [],
        messages: {
            helper: '{{symbol}} is a deprecated Axios helper; {{alternative}} is the native equivalent.',
            cancelToken:
                'CancelToken is a deprecated Axios API; AbortController is the standard cancellation mechanism.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            CallExpression(node) {
                const name = getModuleName(node.callee, source) ?? '';
                const deprecation = AXIOS_DEPRECATIONS.get(name);
                if (deprecation !== undefined) context.report({ node, messageId: 'helper', data: deprecation });
                const positions = AXIOS_CONFIG_POSITIONS.get(name) ?? [];
                for (const position of positions) {
                    const option = getOptionProperties(node.arguments[position], source).get('cancelToken');
                    if (option !== undefined) context.report({ node: option, messageId: 'cancelToken' });
                }
            },
            'MemberExpression[property.name="CancelToken"]': function (member: TSESTree.MemberExpression) {
                const name = getModuleName(member, source);
                const isCancelToken = name === AXIOS_CANCEL_TOKEN;
                if (isCancelToken) context.report({ node: member, messageId: 'cancelToken' });
            },
        };
    },
});
