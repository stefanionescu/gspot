// Expressive Code reads a plugin with code from this file only, because the `<Code>` component of the docs pages takes
// the options of the Astro config as JSON. The Astro config keeps the other options.
import { defineEcConfig } from '@astrojs/starlight/expressive-code';
import { select, addClassName } from '@astrojs/starlight/expressive-code/hast';

export default defineEcConfig({
    plugins: [
        {
            name: 'gspot-code-blocks',
            hooks: {
                // Each line of code is a block of its own, so the text of the page runs the lines together unless each
                // ends with a line break. The block ends the line already, so the break adds no blank line. An empty
                // line holds a line break already.
                postprocessRenderedLine: ({ renderData }) => {
                    const code = select('.code', renderData.lineAst);
                    if (code === undefined) throw new Error('Expressive Code renders a line without its code.');
                    const last = code.children.at(-1);
                    if (last?.type !== 'text' || !last.value.endsWith('\n'))
                        code.children.push({ type: 'text', value: '\n' });
                },
                // A block scrolls sideways, and the fade script of the site fades the side that holds more code.
                postprocessRenderedBlock: ({ renderData }) => {
                    const pre = select('pre', renderData.blockAst);
                    if (pre === undefined) throw new Error('Expressive Code renders a block without its pre element.');
                    addClassName(pre, 'scroll-fade');
                },
            },
        },
    ],
});
