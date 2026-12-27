import { join } from 'node:path';
import { createPackageRoot } from '#tests/setup/eslint/rule-tester.ts';
import { noDefaultUtilityImports } from '#eslint-plugin/rules/utilities/no-default-utility-imports.ts';

const { root, ruleTester } = createPackageRoot({
    modern: { dependencies: { lodash: '^4.17.21', rxjs: '~7.8.0', validator: '*' } },
    old: { dependencies: { lodash: '^3.10.0', rxjs: '~7.1.0', validator: 'github:validatorjs/validator.js' } },
    capped: { dependencies: { lodash: '<=4.0.0' } },
    major: { dependencies: { lodash: '4.x' } },
    zero: { dependencies: { rambda: '^0.0' } },
});
const filename = join(root, 'modern/cart.ts');

ruleTester.run('no-default-utility-imports', noDefaultUtilityImports, {
    valid: [
        { code: 'import _ from "lodash";', filename: join(root, 'old/cart.ts') },
        { code: 'import rx from "rxjs";', filename: join(root, 'old/cart.ts') },
        { code: 'import validator from "validator";', filename: join(root, 'old/cart.ts') },
        { code: 'import { map } from "lodash";', filename },
        { code: 'import dayjs from "dayjs";', filename },
        { name: 'rambda ^0.0', code: 'import R from "rambda";', filename: join(root, 'zero/cart.ts') },
        {
            name: 'rambda absent from dependencies',
            code: 'import R from "rambda";',
            filename: join(root, 'old/cart.ts'),
        },
        { code: 'import type _ from "lodash";', filename },
    ],
    invalid: [
        {
            name: 'lodash ^4.17.21',
            code: 'import _ from "lodash";',
            filename,
            errors: [{ messageId: 'method', data: { library: 'lodash', example: 'lodash/map' } }],
        },
        { code: 'import rx from "rxjs";', filename, errors: [{ messageId: 'named', data: { library: 'rxjs' } }] },
        {
            code: 'import validator from "validator";',
            filename,
            errors: [{ messageId: 'method', data: { library: 'validator', example: 'validator/es/lib/isEmail' } }],
        },
        {
            name: 'lodash <=4.0.0',
            code: 'import _ from "lodash";',
            filename: join(root, 'capped/cart.ts'),
            errors: [{ messageId: 'method', data: { library: 'lodash', example: 'lodash/map' } }],
        },
        {
            name: 'lodash 4.x',
            code: 'import _ from "lodash";',
            filename: join(root, 'major/cart.ts'),
            errors: [{ messageId: 'method', data: { library: 'lodash', example: 'lodash/map' } }],
        },
    ],
});
