from __future__ import annotations
import asyncio
import json
import urllib.parse
import urllib.request
from typing import Any, Callable, Coroutine, Dict, List, Optional, Tuple

from .filters import Filter
from .types import (
    CallbackQuery,
    InlineKeyboardMarkup,
    Message,
    ModalDialog,
    ModalSubmission,
    ReplyKeyboardMarkup,
    ReplyKeyboardRemove,
)

HandlerFn = Callable[[Any], Coroutine[Any, Any, Any]]


class Bot:
    def __init__(self, token: str, api_url: str = "http://127.0.0.1:8080") -> None:
        self.token = token
        self.api_url = api_url.rstrip("/")

    def _request_sync(self, method: str, path: str, body: Optional[Dict[str, Any]] = None) -> Any:
        url = f"{self.api_url}{path}"
        data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
        headers = {"Content-Type": "application/json"} if body is not None else {}
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}

    async def get_me(self) -> Dict[str, Any]:
        qs = urllib.parse.urlencode({"token": self.token})
        return await asyncio.to_thread(self._request_sync, "GET", f"/bot/getMe?{qs}")

    async def get_updates(self, offset: int = 0) -> List[Dict[str, Any]]:
        qs = urllib.parse.urlencode({"token": self.token, "offset": offset})
        res = await asyncio.to_thread(self._request_sync, "GET", f"/bot/getUpdates?{qs}")
        return res if isinstance(res, list) else []

    async def send_message(
        self,
        chat_id: str,
        text: str,
        reply_markup: Optional[InlineKeyboardMarkup | ReplyKeyboardMarkup | ReplyKeyboardRemove] = None,
        modal: Optional[ModalDialog] = None,
    ) -> Dict[str, Any]:
        ui: Dict[str, Any] = {}
        if reply_markup is not None:
            ui.update(reply_markup.to_ui_dict())
        if modal is not None:
            ui.update(modal.to_ui_dict())
        final_text = f"{text}\n[bot_ui:{json.dumps(ui, ensure_ascii=False)}]" if ui else text
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/sendMessage",
            {"token": self.token, "chat_id": chat_id, "text": final_text},
        )


class Router:
    def __init__(self) -> None:
        self.message_handlers: List[Tuple[Tuple[Filter, ...], HandlerFn]] = []
        self.callback_handlers: List[Tuple[Tuple[Filter, ...], HandlerFn]] = []
        self.modal_handlers: List[Tuple[Tuple[Filter, ...], HandlerFn]] = []
        self.sub_routers: List[Router] = []

    def include_router(self, router: "Router") -> None:
        self.sub_routers.append(router)

    def message(self, *filters: Filter) -> Callable[[HandlerFn], HandlerFn]:
        def decorator(fn: HandlerFn) -> HandlerFn:
            self.message_handlers.append((filters, fn))
            return fn
        return decorator

    def callback_query(self, *filters: Filter) -> Callable[[HandlerFn], HandlerFn]:
        def decorator(fn: HandlerFn) -> HandlerFn:
            self.callback_handlers.append((filters, fn))
            return fn
        return decorator

    def modal_submit(self, *filters: Filter) -> Callable[[HandlerFn], HandlerFn]:
        def decorator(fn: HandlerFn) -> HandlerFn:
            self.modal_handlers.append((filters, fn))
            return fn
        return decorator

    async def _dispatch_list(self, handlers: List[Tuple[Tuple[Filter, ...], HandlerFn]], event: Any) -> bool:
        for flts, fn in handlers:
            if all(f(event) for f in flts):
                await fn(event)
                return True
        for sub in self.sub_routers:
            if await sub.dispatch_event(event):
                return True
        return False

    async def dispatch_event(self, event: Any) -> bool:
        if isinstance(event, Message):
            return await self._dispatch_list(self.message_handlers, event)
        if isinstance(event, CallbackQuery):
            return await self._dispatch_list(self.callback_handlers, event)
        if isinstance(event, ModalSubmission):
            return await self._dispatch_list(self.modal_handlers, event)
        return False


class Dispatcher(Router):
    async def start_polling(self, bot: Bot, interval: float = 0.8) -> None:
        me = await bot.get_me()
        print(f"[vondic-bot] Бот @{me.get('username', '?')} запущен (aiogram-style polling)")
        offset = 0
        while True:
            try:
                updates = await bot.get_updates(offset=offset)
                for upd in updates:
                    uid = int(upd.get("update_id", 0))
                    if uid > offset:
                        offset = uid
                    kind = upd.get("kind", "message")
                    chat_id = upd.get("chat_id", "")
                    from_user = upd.get("from_user", "")
                    payload = upd.get("payload", "")

                    if kind == "message":
                        await self.dispatch_event(Message(uid, chat_id, from_user, payload, bot))
                    elif kind == "callback_query":
                        await self.dispatch_event(CallbackQuery(uid, chat_id, from_user, payload, bot))
                    elif kind == "modal_submit":
                        try:
                            parsed = json.loads(payload)
                        except Exception:
                            parsed = {}
                        mid = parsed.pop("_modal_id", "")
                        await self.dispatch_event(ModalSubmission(uid, chat_id, from_user, mid, parsed, bot))
            except Exception as exc:
                print(f"[vondic-bot] Ошибка polling: {exc}")
            await asyncio.sleep(interval)
