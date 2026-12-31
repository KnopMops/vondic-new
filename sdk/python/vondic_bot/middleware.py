from __future__ import annotations
from typing import Any, Awaitable, Callable, Dict


class BaseMiddleware:
    """Base middleware class (aiogram-style)."""

    async def __call__(
        self,
        handler: Callable[[Any, Dict[str, Any]], Awaitable[Any]],
        event: Any,
        data: Dict[str, Any],
    ) -> Any:
        return await handler(event, data)
