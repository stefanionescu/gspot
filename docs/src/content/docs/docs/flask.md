---
title: Flask routes
description: "gspot checks session settings, redirects, and how Flask templates use request data."
configurations: [flask]
---

## Review the app settings

The `gspot.flask.insecure-setting` rule checks cookie and form settings.
Check [Flask debug mode](https://flask.palletsprojects.com/en/stable/config/#DEBUG) separately. Keep it off in production.

For example, this assignment lets the browser send a session cookie over plain HTTP.

```python title="app.py"
from flask import Flask

app = Flask(__name__)
app.config["SESSION_COOKIE_SECURE"] = False
```

On macOS and Linux, `security/semgrep` reports the assignment before a push.
Serve the app over HTTPS and set `SESSION_COOKIE_SECURE` to `True`.

## Check routes

The [Flask rules](/docs/reference/configurations/flask/#semgrep-rules) also flag request data in
redirects, outbound requests, file paths, templates, and HTML responses. See [Semgrep](/docs/security/#semgrep)
to add project rules.
