import { test, expect } from 'bun:test';
import { formatConfigurationChange } from '#cli/commands/edits.ts';

test('a configuration change writes is for one unchanged name and are for several', () => {
    const change = { action: 'Removed', changed: ['bash'], where: '', state: 'not selected' };
    expect(formatConfigurationChange({ ...change, unchanged: ['astro'] })).toBe('Removed bash. astro is not selected.');
    expect(formatConfigurationChange({ ...change, unchanged: ['astro', 'vue'] })).toBe(
        'Removed bash. astro and vue are not selected.',
    );
});
