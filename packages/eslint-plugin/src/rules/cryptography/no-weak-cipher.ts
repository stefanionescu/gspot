import { createRule } from '../../rule.ts';
import { getCallText } from '../../libraries/cryptography.ts';
import { WEAK_CIPHER_PREFIXES } from '../../config/cryptography.ts';

export const noWeakCipher = createRule<[], 'weak'>({
    name: 'no-weak-cipher',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags Blowfish, DES, RC2, and RC4 in `crypto.createCipheriv` calls. It also checks algorithm names stored in constants.',
            why: 'Attackers can break these ciphers, so the data that they encrypt is not protected.',
            fix: 'Use AES with a mode that authenticates the data, such as `aes-256-gcm`.',
            example:
                'The call `crypto.createCipheriv("des-ede3-cbc", key, iv)` reports `weak`. Use `crypto.createCipheriv("aes-256-gcm", key, iv)`.',
        },
        schema: [],
        messages: { weak: 'This cipher is weak. Use a strong algorithm, such as AES-GCM.' },
    },
    create(context) {
        return {
            CallExpression(node) {
                const cipher = getCallText(node, context.sourceCode);
                const text = cipher?.text.toLowerCase() ?? '';
                if (cipher && WEAK_CIPHER_PREFIXES.some((prefix) => text.startsWith(prefix)))
                    context.report({ node: cipher.argument, messageId: 'weak' });
            },
        };
    },
});
