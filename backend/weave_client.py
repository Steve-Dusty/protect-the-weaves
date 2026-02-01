from __future__ import annotations

import os

import weave


_initialized = False


def init_weave() -> None:
    """Initialize Weave tracing. Safe to call multiple times."""
    global _initialized
    if _initialized:
        return

    project = os.getenv("WEAVE_PROJECT", "agent-devtools")
    api_key = os.getenv("WANDB_API_KEY")

    if api_key and api_key != "your_wandb_api_key":
        weave.init(project)
        _initialized = True
    else:
        # Run in local-only mode — traces still work via @weave.op
        # but won't be pushed to W&B cloud
        try:
            weave.init(project)
            _initialized = True
        except Exception:
            print("[weave_client] Weave init failed — running without tracing")
            _initialized = True
