import { createRule } from '../../rule.ts';
import type { AdminAccess } from '../../types/aws.ts';
import type { CallNode } from '../../types/plugin.ts';
import { DECIMAL_RADIX } from '../../config/plugin.ts';
import { getMemberRoot } from '../../language/syntax.ts';
import { type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { getCdkName, getCdkResult, getCdkArgument, getCdkProperty } from '../../libraries/aws.ts';

import {
    getOptionValue,
    getLiteralValue,
    getExpressionValue,
    listArgumentValues,
    getOptionProperties,
} from '../../language/expressions.ts';
import {
    ALL_PORTS,
    ANY_PEERS,
    ALLOW_FROM,
    PORT_RANGE,
    ADMIN_PORTS,
    SINGLE_PORT,
    INGRESS_RULE,
    ADDRESS_PEERS,
    ALL_PROTOCOLS,
    TCP_PROTOCOLS,
    OPEN_ADDRESSES,
    PORT_CONSTRUCT,
    SECURITY_GROUP,
    CONNECTION_OWNERS,
    DEFAULT_PORT_FROM,
    CDK_PROPS_POSITION,
    TCP_PROTOCOL_NAMES,
    ALLOW_FROM_ANY_IPV4,
    DEFAULT_PORT_ANYWHERE,
    SECURITY_GROUP_INGRESS,
} from '../../config/aws.ts';

function isAdminPortOptions(source: Readonly<TSESLint.SourceCode>, node: TSESTree.Node | undefined): boolean {
    const protocol = getOptionProperties(node, source).get('protocol');
    const isTcp = protocol !== undefined && TCP_PROTOCOL_NAMES.has(getCdkName(source, protocol.value));
    const start = Number.parseInt(String(getOptionValue(node, 'fromPort', source)?.value), DECIMAL_RADIX);
    const end = Number.parseInt(String(getOptionValue(node, 'toPort', source)?.value), DECIMAL_RADIX);
    return isTcp && ADMIN_PORTS.some((port) => port >= start && port <= end);
}

function isAdminPortCall(
    source: Readonly<TSESLint.SourceCode>,
    node: TSESTree.Node | undefined,
    name: string,
): boolean {
    const [start, end] = [0, 1].map((position) => {
        const argument = node && getCdkArgument(source, getCdkResult(source, node), position);
        return getLiteralValue(argument?.status === 'found' ? argument.node : undefined, source);
    });
    if (typeof start !== 'number') return false;
    const high = name === PORT_RANGE && typeof end === 'number' ? end : start;
    return ADMIN_PORTS.some((port) => port >= start && port <= high);
}

function isAdminPort(source: Readonly<TSESLint.SourceCode>, node: TSESTree.Node | undefined): boolean {
    const name = getCdkName(source, node);
    if (ALL_PORTS.has(name)) return true;
    if (name === PORT_CONSTRUCT) {
        const argument = node && getCdkArgument(source, getCdkResult(source, node), 0);
        return isAdminPortOptions(source, argument?.status === 'found' ? argument.node : undefined);
    }
    return (name === SINGLE_PORT || name === PORT_RANGE) && isAdminPortCall(source, node, name);
}

function isOpenPeer(source: Readonly<TSESLint.SourceCode>, node: TSESTree.Node | undefined): boolean {
    const name = getCdkName(source, node);
    if (ANY_PEERS.has(name)) return true;
    const address = ADDRESS_PEERS.get(name);
    if (address === undefined) return false;
    const argument = node && getCdkArgument(source, getCdkResult(source, node), 0);
    return getLiteralValue(argument?.status === 'found' ? argument.node : undefined, source) === address;
}

function listOpenRanges(source: Readonly<TSESLint.SourceCode>, call: TSESTree.CallExpression): AdminAccess[] {
    const [peer, port] = call.arguments;
    const isOpen = peer !== undefined && isOpenPeer(source, peer) && isAdminPort(source, port);
    return isOpen ? [{ node: peer, messageId: 'openRange' }] : [];
}

function listDefaultPortAccess(
    source: Readonly<TSESLint.SourceCode>,
    call: TSESTree.CallExpression,
    name: string,
): AdminAccess[] {
    const owner = getMemberRoot(call.callee);
    const isAny =
        name === DEFAULT_PORT_ANYWHERE || (name === DEFAULT_PORT_FROM && isOpenPeer(source, call.arguments[0]));
    const port = getCdkProperty(source, getCdkArgument(source, getCdkResult(source, owner), 0), 'defaultPort');
    const isConnections = getCdkResult(source, owner).node.type === AST_NODE_TYPES.NewExpression;
    return isAny && isConnections && port.status === 'found' && isAdminPort(source, port.node)
        ? [{ node: call.callee, messageId: 'anyAddress' }]
        : [];
}

function listAdminAccess(source: Readonly<TSESLint.SourceCode>, call: TSESTree.CallExpression): AdminAccess[] {
    const name = getCdkName(source, call.callee) ?? '';
    const separator = name.lastIndexOf('.');
    const isConnection = CONNECTION_OWNERS.has(name.slice(0, separator));
    const method = name.slice(separator + 1);
    if (name === INGRESS_RULE || (isConnection && method === ALLOW_FROM)) return listOpenRanges(source, call);
    if (isConnection && method === ALLOW_FROM_ANY_IPV4)
        return isAdminPort(source, call.arguments[0]) ? [{ node: call.callee, messageId: 'anyAddress' }] : [];
    return listDefaultPortAccess(source, call, name);
}

function listOpenIngress(source: Readonly<TSESLint.SourceCode>, node: TSESTree.Node | undefined): AdminAccess[] {
    const protocol = getOptionValue(node, 'ipProtocol', source)?.value;
    const start = Number.parseInt(String(getOptionValue(node, 'fromPort', source)?.value), DECIMAL_RADIX);
    const end = Number.parseInt(String(getOptionValue(node, 'toPort', source)?.value), DECIMAL_RADIX);
    const isAdmin =
        protocol === ALL_PROTOCOLS ||
        (TCP_PROTOCOLS.has(protocol) && ADMIN_PORTS.some((port) => port >= start && port <= end));
    return Object.entries(OPEN_ADDRESSES).flatMap(([key, address]) => {
        const property = getOptionProperties(node, source).get(key);
        const value = property ? getExpressionValue(property.value, source) : undefined;
        return isAdmin && value?.type === AST_NODE_TYPES.Literal && value.value === address
            ? [{ node: value, messageId: 'openRange' as const }]
            : [];
    });
}

function listGroupIngress(source: Readonly<TSESLint.SourceCode>, node: TSESTree.NewExpression): AdminAccess[] {
    const props = getCdkArgument(source, getCdkResult(source, node), CDK_PROPS_POSITION);
    const ingress = getCdkProperty(source, props, 'securityGroupIngress');
    const rules = ingress.status === 'found' ? listArgumentValues([ingress.node], source) : [];
    return rules.flatMap((rule) => listOpenIngress(source, rule));
}

export const awsOpenAdminPorts = createRule<[], 'openRange' | 'anyAddress'>({
    name: 'aws-open-admin-ports',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags AWS CDK security groups that open SSH port 22 or RDP port 3389 to every IPv4 or IPv6 address. It checks `allowFrom`, `allowFromAnyIpv4`, `allowDefaultPortFrom`, `allowDefaultPortFromAnyIpv4`, `addIngressRule`, `CfnSecurityGroup`, and `CfnSecurityGroupIngress`.',
            why: 'An administration port open to the internet invites password guessing and attacks on the service behind it.',
            fix: 'Allow the port only from the addresses of trusted networks, or reach the hosts through a bastion or AWS Systems Manager.',
            example:
                'The call `group.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(22))` reports `openRange`. Use `ec2.Peer.ipv4("203.0.113.0/24")`.',
        },
        schema: [],
        messages: {
            openRange: 'Change this IP range to a subset of trusted IP addresses.',
            anyAddress: 'Replace this method with allowFrom, and allow only a subset of trusted IP addresses.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            'CallExpression, NewExpression': function (call: CallNode) {
                const name = getCdkName(source, call.callee);
                let found: AdminAccess[] = [];
                if (call.type === AST_NODE_TYPES.CallExpression) found = listAdminAccess(source, call);
                else if (name === SECURITY_GROUP) found = listGroupIngress(source, call);
                else if (name === SECURITY_GROUP_INGRESS)
                    found = listOpenIngress(source, call.arguments[CDK_PROPS_POSITION]);
                for (const access of found) context.report(access);
            },
        };
    },
});
