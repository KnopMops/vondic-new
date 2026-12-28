from __future__ import annotations
from typing import Any, Callable


class Filter:
    def __call__(self, event: Any) -> bool:
        return True


class Command(Filter):
    def __init__(self, *commands: str) -> None:
        self.commands = {c.lstrip("/") for c in commands}

    def __call__(self, event: Any) -> bool:
        text = getattr(event, "text", "") or ""
        if not text.startswith("/"):
            return False
        cmd = text.split()[0].lstrip("/")
        return cmd in self.commands


class _FieldExpr(Filter):
    def __init__(self, attr: str, pred: Callable[[Any], bool] | None = None) -> None:
        self.attr = attr
        self.pred = pred

    def __eq__(self, other: object) -> Filter:  # type: ignore[override]
        return _FieldExpr(self.attr, lambda v: v == other)

    def startswith(self, prefix: str) -> Filter:
        return _FieldExpr(self.attr, lambda v: isinstance(v, str) and v.startswith(prefix))

    def contains(self, sub: str) -> Filter:
        return _FieldExpr(self.attr, lambda v: isinstance(v, str) and sub in v)

    def __call__(self, event: Any) -> bool:
        val = getattr(event, self.attr, None)
        if self.pred is None:
            return bool(val)
        return self.pred(val)


class _MagicFilter:
    @property
    def text(self) -> _FieldExpr:
        return _FieldExpr("text")

    @property
    def data(self) -> _FieldExpr:
        return _FieldExpr("data")

    @property
    def modal_id(self) -> _FieldExpr:
        return _FieldExpr("modal_id")


F = _MagicFilter()
