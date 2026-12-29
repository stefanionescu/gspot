import type { z } from 'zod';
import type { supabaseProjectFileSchema } from '#cli/schemas/configurations.ts';

export type SupabaseProjectFile = z.infer<typeof supabaseProjectFileSchema>;

export type DatabaseHook = {
    key: string;
    line: number;
    column: number;
    target: { database: string; schema: string; name: string } | undefined;
};

export type FunctionEntrypoint = { path: string; importMap?: string | undefined };
