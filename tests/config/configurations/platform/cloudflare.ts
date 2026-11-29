export const CLOUDFLARE_HEADERS = `  Header-before-path: value
# Comment
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: same-origin
  Content-Security-Policy: frame-ancestors none
/assets/*
  X-Frame-Options: INVALID
  No colon
assets/*
  X-Robots-Tag: noindex
`;
export const CLOUDFLARE_REDIRECTS = `/old /new 200
/old /new
/old /new 404
/old /new 302!
/lonely
old /new 301
/old http://legacy.example/new 301
/old new 301
`;
export const SECURITY_HEADER_CASES = [
    {
        name: 'missing content type protection',
        text: `/*
  Referrer-Policy: same-origin
  X-Frame-Options: DENY
`,
        missing: ['x-content-type-options'],
    },
    {
        name: 'no global block',
        text: `/assets/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: same-origin
  X-Frame-Options: DENY
`,
        missing: ['x-content-type-options', 'referrer-policy', 'x-frame-options'],
    },
    {
        name: 'a detached unrelated header',
        text: `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: same-origin
  X-Frame-Options: DENY
  ! X-Powered-By
`,
        missing: [],
    },
] as const;
