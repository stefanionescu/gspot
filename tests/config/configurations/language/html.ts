export const CONDITIONAL_SCRIPT_PAGE = {
    path: 'page.html',
    source: `<!doctype html>
<html lang="en">
<head><title>Page</title></head>
<body>
<!--[if !IE]><!-->
<script>document.title = 'modern';</script>
<a href="javascript:void(0)" onclick="run()">Run</a>
<!--<![endif]-->
<!-->
<script>window.start();</script>
<!-- The page ends here. -->
</body>
</html>
`,
    findings: [
        { line: 6, rule: 'inline-script' },
        { line: 10, rule: 'inline-script' },
        { line: 7, rule: 'script-link' },
        { line: 7, rule: 'handler-attribute' },
    ],
} as const;
export const INLINE_SCRIPT_PAGE = `<!doctype html>
<html lang="en">
<head><title>Shop</title></head>
<body>
<script>window.start();</script>
<button onclick="start()">Start</button>
<script type="application/json">{"name":"shop"}</script>
<script src="app.js"></script>
</body>
</html>
`;
export const SCRIPT_TYPE_CASES = [
    { type: 'text&#x2F;javascript', rules: ['inline-script', 'script-link'] },
    { type: 'text/plain', rules: [] },
    { type: ' Text/JavaScript ', rules: ['inline-script', 'script-link'] },
] as const;
export const URL_MARKUP_CASES = [
    { markup: '<a href="jav&#x61;script&colon;alert(1)">Link</a>', scheme: 'javascript:', columns: [4] },
    { markup: '<a href=" VbScRiPt:msgbox(1)">Link</a>', scheme: 'vbscript:', columns: [4] },
    { markup: '<a href="data:text/html;base64,PHNjcmlwdD4=">Link</a>', scheme: 'data:', columns: [4] },
    { markup: '<object data="data:image/svg+xml,example"></object>', scheme: 'data:', columns: [9] },
    { markup: '<a href="/page" title="javascript: is a scheme">Link</a>', scheme: '', columns: [] },
    { markup: '<img src="data:image/svg+xml,example" alt="Image">', scheme: '', columns: [] },
    { markup: '<a href="data:text/plain,example" download>Download</a>', scheme: '', columns: [] },
] as const;
