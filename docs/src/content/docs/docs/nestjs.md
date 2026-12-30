---
title: NestJS services
description: "gspot checks the TypeScript options, providers, and controllers in a NestJS service."
configurations: [nestjs]
---

## Check the compiler options

NestJS uses decorators to describe classes and their dependencies. Enable `experimentalDecorators` and
`emitDecoratorMetadata` in `tsconfig.json`.

If the project has a tsconfig, `typescript/tsconfig` checks both options in each file.
If the project has none, gspot writes a tsconfig for the scope with both options on.

## Register a provider

When an `@Injectable()` service appears in no module's `providers`, `javascript/eslint` reports
`@darraghor/nestjs-typed/injectable-should-be-provided`. Add it to the module that owns the service.

```ts title="src/orders/orders.module.ts"
import { Module } from '@nestjs/common';
import { OrdersService } from './orders.service.js';

@Module({ providers: [OrdersService] })
export class OrdersModule {}
```

This example uses [JavaScript import extensions](/docs/javascript-typescript/#import-extensions).
A Nest module can have an empty class body. The decorator registers its providers.

## Check controllers

To let interceptors handle a response, return the value from the controller method.
If the method also needs the response object, pass `{ passthrough: true }` to `@Res`.
See the [NestJS checks](/docs/reference/configurations/nestjs/#eslint-syntax-checks).
Swagger rules run when the project depends on `@nestjs/swagger`.
