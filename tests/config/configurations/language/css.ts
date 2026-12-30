// check levels
export const CLASS_NAME_CSS = `.CartItem {
    unknown-property: blue;
}
`;
const PROPERTY_WARNING = { line: 2, rule: 'property-no-unknown' };
export const STYLELINT_LEVELS = [
    { level: 'basic', warnings: [PROPERTY_WARNING] },
    { level: 'all', warnings: [{ line: 1, rule: 'selector-class-pattern' }, PROPERTY_WARNING] },
] as const;

// css modules
export const CSS_MODULE = `@value primary: red;

.button {
    composes: base from "./base.module.css";
}

:global(.dark) .button {
    color: blue;
}
`;
export const MODULE_ERRORS = `.card {
    unknown-property: blue;
    color: #ggg;
}
`;
export const PROPERTY_IGNORE = `[[ignore]]
check = "css/stylelint"
rule = "property-no-unknown"
reason = "The renderer accepts custom properties."
`;
