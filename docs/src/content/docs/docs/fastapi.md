---
title: Check FastAPI routes
description: "Match FastAPI route parameters to function arguments and keep debug output out of responses."
configurations: [fastapi]
---

Ruff checks route declarations. Semgrep checks settings and responses.

## Match the path

The route declares `item_id`, but the function takes no argument. `python/ruff` reports `FAST003`.

```python title="app/main.py"
from fastapi import FastAPI

app = FastAPI()


@app.get("/items/{item_id}")
def read_item() -> dict[str, int]:
    return {"id": 1}
```

Give the function a parameter with the same name as the one in the path. Replace the route with this version.

```python
@app.get("/items/{item_id}")
def read_item(item_id: int) -> dict[str, int]:
    return {"id": item_id}
```

Ruff also checks for a repeated response type and dependencies in parameter defaults.
For a separate API description, add the [OpenAPI configuration](/docs/reference/configurations/openapi/).

## Check the app settings

On macOS and Linux, `security/semgrep` reports `gspot.fastapi.debug-enabled` on `FastAPI(debug=True)`
before a push. Use `FastAPI()` to keep tracebacks out of client responses.

The [FastAPI rules](/docs/reference/configurations/fastapi/#semgrep-rules) also cover exception messages and
requests that include credentials.
