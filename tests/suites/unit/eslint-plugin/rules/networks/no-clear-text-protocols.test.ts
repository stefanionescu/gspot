import { ruleTester } from '#tests/setup/eslint/rule-tester.ts';
import { noClearTextProtocols } from '#eslint-plugin/rules/networks/no-clear-text-protocols.ts';

const protocol = 'http:';
const cases = [
    {
        name: 'HTTP address',
        valid: "const a = 'https://api.acme.io';",
        code: `const a = '${protocol}//api.acme.io';`,
        errors: [{ messageId: 'clearText' as const, line: 1 }],
    },
    {
        name: 'dynamic HTTP host',
        valid: "const f = 'https://' + host;",
        code: "const f = 'http://' + host;",
        errors: [{ messageId: 'clearText' as const, line: 1 }],
    },
    {
        name: 'HTTP binding endpoint',
        valid: "const l = 'https://jabber.org/http-bind';",
        code: `const l = '${protocol}//jabber.org/http-bind';`,
        errors: [{ messageId: 'clearText' as const, line: 1 }],
    },
    {
        name: 'Telnet import',
        valid: "import Telnet from 'ssh2';",
        code: "import Telnet from 'telnet-client';",
        errors: [{ messageId: 'clearText' as const, line: 1 }],
    },
    {
        name: 'plain SMTP',
        valid: "const nodemailer = require('nodemailer');\nnodemailer.createTransport({ host: 'h', secure: true });",
        code: "const nodemailer = require('nodemailer');\nnodemailer.createTransport({ host: 'h' });",
        errors: [{ messageId: 'clearText' as const, line: 2 }],
    },
    {
        name: 'plain FTP',
        valid: `const Client = require('ftp');
const ftp = new Client();
ftp.connect({ secure: true });`,
        code: `const Client = require('ftp');
const ftp = new Client();
ftp.connect({ secure: false });`,
        errors: [{ messageId: 'clearText' as const, line: 3 }],
    },
    {
        name: 'Telnet require',
        valid: "require('ssh2');",
        code: "require('telnet-client');",
        errors: [{ messageId: 'clearText' as const, line: 1 }],
    },
    {
        name: 'application listener port',
        valid: `import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
const alb = new elbv2.ApplicationLoadBalancer(this, 'a', { vpc });
alb.addListener('l', { port: 443 });`,
        code: `import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
const alb = new elbv2.ApplicationLoadBalancer(this, 'a', { vpc });
alb.addListener('l', { port: 80 });`,
        errors: [{ messageId: 'noTls' as const, line: 3 }],
    },
    {
        name: 'application listener protocol',
        valid: `import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
const alb = new elbv2.ApplicationLoadBalancer(this, 'a', { vpc });
alb.addListener('m', { protocol: elbv2.ApplicationProtocol.HTTPS });`,
        code: `import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
const alb = new elbv2.ApplicationLoadBalancer(this, 'a', { vpc });
alb.addListener('m', { protocol: elbv2.ApplicationProtocol.HTTP });`,
        errors: [{ messageId: 'noTls' as const, line: 3 }],
    },
    {
        name: 'application listener constructor',
        valid: `import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
const alb = new elbv2.ApplicationLoadBalancer(this, 'a', { vpc });
new elbv2.ApplicationListener(this, 'o', { loadBalancer: alb, port: 8443 });`,
        code: `import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
const alb = new elbv2.ApplicationLoadBalancer(this, 'a', { vpc });
new elbv2.ApplicationListener(this, 'o', { loadBalancer: alb, port: 8080 });`,
        errors: [{ messageId: 'noTls' as const, line: 3 }],
    },
    {
        name: 'network listener certificate',
        valid: `import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
const nlb = new elbv2.NetworkLoadBalancer(this, 'p', { vpc });
nlb.addListener('q', { port: 443, certificates: [cert] });`,
        code: `import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
const nlb = new elbv2.NetworkLoadBalancer(this, 'p', { vpc });
nlb.addListener('q', { port: 443 });`,
        errors: [{ messageId: 'noTls' as const, line: 3 }],
    },
    {
        name: 'stream encryption',
        valid: "import * as kinesis from 'aws-cdk-lib/aws-kinesis';\nnew kinesis.Stream(this, 's', { encryption: kinesis.StreamEncryption.KMS });",
        code: "import * as kinesis from 'aws-cdk-lib/aws-kinesis';\nnew kinesis.Stream(this, 's', { encryption: kinesis.StreamEncryption.UNENCRYPTED });",
        errors: [{ messageId: 'streamEncryption' as const, line: 2 }],
    },
    {
        name: 'cache encryption in transit',
        valid: "import * as elasticache from 'aws-cdk-lib/aws-elasticache';\nnew elasticache.CfnReplicationGroup(this, 'u', { transitEncryptionEnabled: true });",
        code: "import * as elasticache from 'aws-cdk-lib/aws-elasticache';\nnew elasticache.CfnReplicationGroup(this, 'u', { transitEncryptionEnabled: false });",
        errors: [{ messageId: 'transitEncryption' as const, line: 2 }],
    },
    {
        name: 'load balancer protocols',
        valid: "import * as elb from 'aws-cdk-lib/aws-elasticloadbalancing';\nnew elb.LoadBalancer(this, 'v', { listeners: [{ externalProtocol: elb.LoadBalancingProtocol.HTTPS }] });",
        code: "import * as elb from 'aws-cdk-lib/aws-elasticloadbalancing';\nnew elb.LoadBalancer(this, 'v', { listeners: [{ externalProtocol: elb.LoadBalancingProtocol.HTTP }] });",
        errors: [{ messageId: 'noTls' as const, line: 2 }],
    },
    {
        name: 'listener protocols',
        valid: `import * as elb from 'aws-cdk-lib/aws-elasticloadbalancing';
const balancer = new elb.LoadBalancer(this, 'a', {});
balancer.addListener({ externalProtocol: elb.LoadBalancingProtocol.HTTPS });`,
        code: `import * as elb from 'aws-cdk-lib/aws-elasticloadbalancing';
const balancer = new elb.LoadBalancer(this, 'a', {});
balancer.addListener({ externalProtocol: elb.LoadBalancingProtocol.HTTP });`,
        errors: [{ messageId: 'noTls' as const, line: 3 }],
    },
];

ruleTester.run('no-clear-text-protocols', noClearTextProtocols, {
    valid: [
        ...cases.map(({ name, valid }) => ({ name: `safe ${name}`, code: valid })),
        "const local = 'http://localhost:8080';\nconst svg = 'http://www.w3.org/2000/svg';",
        "const nodemailer = require('nodemailer');\nnodemailer.createTransport({ secure: useTls });",
        "const nodemailer = require('nodemailer');\nnodemailer.createTransport(buildOptions());",
        "const url = new URL(path, 'http://base');",
        "import nodemailer from 'nodemailer'; nodemailer.createTransport({ service: 'gmail', auth });",
    ],
    invalid: [
        ...cases.map(({ name, code, errors }) => ({ name, code, errors })),
        {
            name: 'addresses, module imports and client options in one file',
            code: `const a = '${protocol}//api.acme.io';
const f = '${protocol}//' + host;
const g = '${protocol}//';
const k = '${protocol}//jabber.org/protocol/x';
const l = '${protocol}//jabber.org/http-bind';
import Telnet from 'telnet-client';
const nodemailer = require('nodemailer');
nodemailer.createTransport({ host: 'h' });
nodemailer.createTransport({ port: 465 });
const Client = require('ftp');
const ftp = new Client();
ftp.connect({ secure: false });
require('telnet-client');
const o = '${protocol}//localhost:\${port}/x';`,
            errors: [
                { messageId: 'clearText', data: { protocol: 'http', alternative: 'https' }, line: 1 },
                { messageId: 'clearText', data: { protocol: 'http', alternative: 'https' }, line: 2 },
                { messageId: 'clearText', data: { protocol: 'http', alternative: 'https' }, line: 5 },
                { messageId: 'clearText', data: { protocol: 'telnet', alternative: 'ssh' }, line: 6 },
                { messageId: 'clearText', data: { protocol: 'http', alternative: 'https' }, line: 8 },
                { messageId: 'clearText', data: { protocol: 'ftp', alternative: 'sftp, scp, or ftps' }, line: 12 },
                { messageId: 'clearText', data: { protocol: 'telnet', alternative: 'ssh' }, line: 13 },
            ],
        },
    ],
});
