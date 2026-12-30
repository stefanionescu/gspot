---
title: Express services
description: "gspot checks how Express handlers use request data in database queries, responses, and errors."
configurations: [express]
---

ESLint flags request data in SQL text and stack traces in responses.

## Return a name as data

This handler sends a query parameter back as HTML. In an Express app, `javascript/eslint` reports
`gspot/no-unchecked-request-data` on `res.send` before the commit.

```js title="src/server.js"
app.get('/hello', (req, res) => {
    const name = req.query.name;
    res.send(`<p>${name}</p>`);
});
```

If the client expects data, replace the last line of the handler with `res.json({ name })`.
If the client expects a page, render a template that escapes the value.

## Check database calls and errors

Pass request values as query parameters. Keep stack traces in the server logs and send a stable error
message to the client. See the [Express checks](/docs/reference/configurations/express/#eslint-syntax-checks)
and [server rules](/docs/reference/eslint-plugin/servers/#no-unchecked-request-data).

For an API description, add the [OpenAPI configuration](/docs/reference/configurations/openapi/).
