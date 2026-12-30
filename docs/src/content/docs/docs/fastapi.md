---
title: FastAPI routes
description: "gspot can catch a missing route parameter or a response that exposes debug information."
configurations: [fastapi]
---

Ruff checks route declarations. Semgrep checks settings and responses.

## Path parameters

In this example, the route declares `item_id`. The function needs a parameter with the same name. `python/ruff` reports `FAST003`.

```python title="app/main.py"
from fastapi import FastAPI

app = FastAPI()


@app.get("/items/{item_id}")
def read_item() -> dict[str, int]:
    return {"id": 1}
```

Add `item_id` to the function and use it in the response.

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
