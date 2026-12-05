import { z } from 'zod';
import { INSTALLED_DEPENDENCY_SECTIONS } from '#cli/config/parsers/projects.ts';

const stringsSchema = z.string().array();

const stringRecordSchema = z.record(z.string(), z.string());

export const configTableSchema = z.record(z.string(), z.unknown());

export const stringValuesSchema = configTableSchema.transform((table) =>
    Object.fromEntries(
        Object.entries(table).filter((field): field is [string, string] => typeof field[1] === 'string'),
    ),
);

const stringListSchema = configTableSchema.transform((table) =>
    Object.values(table)
        .flat()
        .filter((value) => typeof value === 'string'),
);

const workspacePackagesSchema = z.object({
    packages: stringsSchema,
});

const devEngineSchema = z.object({
    name: z.string().optional(),
    version: z.string().optional(),
});

const devEnginesSchema = z.object({
    packageManager: z.union([devEngineSchema, devEngineSchema.array()]).optional(),
});

/**
Build the dependency sections of a package.json or of a lockfile importer, each read with the given schema: the sections
that the project installs, then the peer dependencies.
*/
function buildDependencySections<Section extends z.ZodType>(section: Section) {
    const installed = Object.fromEntries(
        INSTALLED_DEPENDENCY_SECTIONS.map((name) => [name, section.optional()]),
    ) as Record<(typeof INSTALLED_DEPENDENCY_SECTIONS)[number], z.ZodOptional<Section>>;
    return { ...installed, peerDependencies: section.optional() };
}

export const packageJsonSchema = z.looseObject({
    name: z.string().optional(),
    version: z.string().optional(),
    type: z.string().optional(),
    bin: z.union([z.string(), stringRecordSchema]).optional(),
    imports: configTableSchema.optional(),
    files: stringsSchema.optional(),
    packageManager: z.string().optional(),
    devEngines: devEnginesSchema.optional(),
    workspaces: z.union([stringsSchema, workspacePackagesSchema]).optional(),
    ...buildDependencySections(stringRecordSchema),
    scripts: stringValuesSchema.optional().catch(undefined),
    engines: stringRecordSchema.optional(),
    'lint-staged': stringListSchema.optional().catch(undefined),
    prettier: z.unknown().optional(),
    // A malformed hook table reads as empty, so the key still shows that the project runs simple-git-hooks.
    'simple-git-hooks': stringValuesSchema.optional().catch({}),
});

const dependencyGroupsSchema = z.record(z.string(), stringsSchema);

const groupIncludeSchema = z.object({
    'include-group': z.string(),
});

const dependencyGroupSchema = z.union([z.string(), groupIncludeSchema]).array();

const projectTableSchema = z.object({
    version: z.string().optional(),
    'requires-python': z.string().optional(),
    dependencies: stringsSchema.optional(),
    'optional-dependencies': dependencyGroupsSchema.optional(),
    scripts: z.record(z.string(), z.string()).optional(),
});

const pythonDependenciesSchema = z.record(
    z.string(),
    z.union([z.string(), configTableSchema, configTableSchema.array()]),
);

const poetryGroupSchema = z.object({
    dependencies: pythonDependenciesSchema.optional(),
});

const poetryToolSchema = z.object({
    dependencies: pythonDependenciesSchema.optional(),
    group: z.record(z.string(), poetryGroupSchema).optional(),
});

const toolSettingsSchema = z.object({
    pytest: z.unknown().optional(),
    poetry: poetryToolSchema.optional(),
});

export const pipfileSchema = z.object({
    packages: pythonDependenciesSchema.optional(),
    'dev-packages': pythonDependenciesSchema.optional(),
});

export const pyprojectSchema = z.object({
    project: projectTableSchema.optional(),
    'dependency-groups': z.record(z.string(), dependencyGroupSchema).optional(),
    tool: toolSettingsSchema.optional(),
});

export const dependencySectionsSchema = z.looseObject(buildDependencySections(configTableSchema));

export const importerSectionsSchema = dependencySectionsSchema.catch({});

const npmPackageSchema = z.looseObject({
    version: z.string().optional(),
});

export const npmLockfileSchema = z.looseObject({
    packages: z.record(z.string(), npmPackageSchema).default({}),
});

export const bunLockfileSchema = z.looseObject({
    workspaces: configTableSchema.default({}),
    packages: z.record(z.string(), z.unknown().array()).default({}),
});

export const pnpmLockfileSchema = z.looseObject({
    importers: configTableSchema.default({}),
    packages: configTableSchema.default({}),
});

export const yarnPackageSchema = z.looseObject({
    version: z.string().optional(),
    resolved: z.string().optional(),
});

export const bunPackageSchema = z.tuple([z.string(), z.string(), configTableSchema, z.string()]);

export const npmToolLockSchemas = { npm: npmLockfileSchema, bun: bunLockfileSchema, pnpm: pnpmLockfileSchema } as const;

export const npmToolPackageSchema = z.looseObject({
    name: z.string().optional(),
    version: z.string(),
    resolved: z.string().optional(),
    integrity: z.string(),
});

export const pnpmToolPackageSchema = z.looseObject({
    name: z.string().optional(),
    resolution: z.looseObject({ integrity: z.string(), tarball: z.string().optional() }),
});

const miseVersionSchema = z.looseObject({ version: z.string() });

export const miseLockfileSchema = z.looseObject({
    tools: z.record(z.string(), miseVersionSchema.array()),
});

const uvSourceSchema = z.looseObject({
    virtual: z.string().optional(),
    registry: z.string().optional(),
});

const uvArchiveSchema = z.looseObject({ url: z.string().optional() });

const uvRequirementSchema = z.object({
    name: z.string(),
    specifier: z.string().optional(),
});

const uvMetadataSchema = z.looseObject({
    'requires-dist': uvRequirementSchema.array().optional(),
});

export const uvLockfileSchema = z.looseObject({
    options: z.object({ 'exclude-newer-span': z.string().optional() }).optional(),
    version: z.number().optional(),
    'requires-python': z.string().optional(),
    package: z
        .looseObject({
            name: z.string(),
            version: z.string().optional(),
            source: uvSourceSchema.optional(),
            sdist: uvArchiveSchema.optional(),
            wheels: uvArchiveSchema.array().optional(),
            metadata: uvMetadataSchema.optional(),
        })
        .array()
        .default([]),
});

export const tsconfigSchema = z.looseObject({
    compilerOptions: configTableSchema.optional(),
});

const buildSettingsSchema = z.object({
    SWIFT_STRICT_CONCURRENCY: z.string().optional(),
    SDKROOT: z.string().optional(),
    SWIFT_VERSION: z.string().optional(),
});

const pbxRecordSchema = z.object({
    isa: z.string(),
    buildSettings: buildSettingsSchema.optional(),
    buildConfigurationList: z.string().optional(),
    buildConfigurations: z.string().array().optional(),
    baseConfigurationReference: z.string().optional(),
    shellScript: z.string().optional(),
    inputPaths: z.string().array().optional(),
    outputPaths: z.string().array().optional(),
    inputFileListPaths: z.string().array().optional(),
    outputFileListPaths: z.string().array().optional(),
    name: z.string().optional(),
    path: z.string().optional(),
    sourceTree: z.string().optional(),
    children: z.string().array().optional(),
    fileRef: z.string().optional(),
    files: z.string().array().optional(),
    buildPhases: z.string().array().optional(),
    fileSystemSynchronizedGroups: z.string().array().optional(),
    exceptions: z.string().array().optional(),
    membershipExceptions: z.string().array().optional(),
    target: z.string().optional(),
    mainGroup: z.string().optional(),
    targets: z.string().array().optional(),
    projectDirPath: z.string().optional(),
});

export const pbxprojSchema = z.object({
    rootObject: z.string(),
    objects: z.record(z.string(), pbxRecordSchema),
});

const buildSchema = z.object({
    context: z.string().optional(),
    dockerfile: z.string().optional(),
});

const serviceSchema = z.object({
    image: z.string().min(1).optional(),
    build: z.union([z.string().transform((context) => ({ context, dockerfile: undefined })), buildSchema]).optional(),
});

export const composeSchema = z.object({
    services: z.record(z.string(), serviceSchema).optional(),
});

const plpgsqlFunctionSchema = z.object({
    datums: configTableSchema.array().default([]),
    action: configTableSchema,
});

export const plpgsqlResultSchema = z.object({
    plpgsql_funcs: z.object({ PLpgSQL_function: plpgsqlFunctionSchema }).array(),
});
