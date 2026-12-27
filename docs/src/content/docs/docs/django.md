---
title: Django views
description: "Use a named Django view for a redirect and find the Semgrep rule that checks the target."
configurations: [django]
---

Semgrep flags unsafe uses of request data in Django views.

## Redirect to a named view

In this example a query parameter controls where the browser goes. Before a push, `security/semgrep` reports
`gspot.django.request-data-in-redirect` on the argument to `redirect`.

```python title="orders/views.py"
from django.shortcuts import redirect


def finish(request):
    return redirect(request.GET["next"])
```

If the destination is always the orders page, give that route the name `orders` and write
`return redirect("orders")`. [Django resolves the view name](https://docs.djangoproject.com/en/stable/topics/http/shortcuts/#redirect)
to its URL.

## Check other uses of request data

On macOS and Linux, Semgrep also checks file paths, outbound requests, HTML responses, and cookie settings.
See the [Django rules](/docs/reference/configurations/django/#semgrep-rules) for each finding and
[Semgrep](/docs/security/#semgrep) to add project rules.
