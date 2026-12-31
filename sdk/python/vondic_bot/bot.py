from __future__ import annotations
import asyncio
import hashlib
import inspect
import json
import urllib.request
from typing import Any, Callable, Coroutine, Dict, List, Optional, Tuple

from .filters import Filter
from .fsm import FSMContext, MemoryStorage, State
from .middleware import BaseMiddleware
from .types import (
    CallbackQuery,
    InlineKeyboardMarkup,
    InlineQuery,
    Message,
    ModalDialog,
    ModalSubmission,
    ReplyKeyboardMarkup,
    ReplyKeyboardRemove,
)

HandlerFn = Callable[..., Coroutine[Any, Any, Any]]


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
        return await asyncio.to_thread(self._request_sync, "POST", "/bot/getMe", {"token": self.token})

    async def get_updates(self, offset: int = 0) -> List[Dict[str, Any]]:
        res = await asyncio.to_thread(
            self._request_sync, "POST", "/bot/getUpdates", {"token": self.token, "offset": str(offset)}
        )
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

    async def edit_message(self, chat_id: str, message_id: str, text: str) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/editMessage",
            {"token": self.token, "chat_id": chat_id, "message_id": message_id, "text": text},
        )

    async def delete_message(self, chat_id: str, message_id: str) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/deleteMessage",
            {"token": self.token, "chat_id": chat_id, "message_id": message_id},
        )

    async def answer_callback_query(
        self, chat_id: str, to_user: str, text: str, show_alert: bool = False
    ) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/answerCallbackQuery",
            {
                "token": self.token,
                "chat_id": chat_id,
                "to_user": to_user,
                "text": text,
                "show_alert": "true" if show_alert else "false",
            },
        )

    async def set_webhook(self, url: str, secret: str = "") -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/setWebhook",
            {"token": self.token, "url": url, "secret": secret},
        )

    async def delete_webhook(self) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync, "POST", "/bot/deleteWebhook", {"token": self.token}
        )

    async def get_webhook_info(self) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync, "POST", "/bot/getWebhookInfo", {"token": self.token}
        )

    async def send_photo(self, chat_id: str, photo_url: str, caption: str = "") -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/sendPhoto",
            {"token": self.token, "chat_id": chat_id, "photo_url": photo_url, "caption": caption},
        )

    async def send_document(
        self, chat_id: str, document_url: str, filename: str = "document", caption: str = ""
    ) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/sendDocument",
            {
                "token": self.token,
                "chat_id": chat_id,
                "document_url": document_url,
                "filename": filename,
                "caption": caption,
            },
        )

    async def send_voice(
        self, chat_id: str, voice_url: str, duration: str = "0:05", caption: str = ""
    ) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/sendVoice",
            {
                "token": self.token,
                "chat_id": chat_id,
                "voice_url": voice_url,
                "duration": duration,
                "caption": caption,
            },
        )

    async def send_poll(
        self,
        chat_id: str,
        question: str,
        options: List[str],
        is_quiz: bool = False,
        correct_idx: int = -1,
    ) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/sendPoll",
            {
                "token": self.token,
                "chat_id": chat_id,
                "question": question,
                "options_json": json.dumps(options, ensure_ascii=False),
                "is_quiz": "true" if is_quiz else "false",
                "correct_idx": str(correct_idx),
            },
        )

    async def send_channel_post(self, channel_slug: str, text: str) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/sendChannelPost",
            {"token": self.token, "channel_slug": channel_slug, "text": text},
        )

    async def answer_inline_query(self, query_id: str, results: List[Dict[str, Any]]) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/answerInlineQuery",
            {
                "token": self.token,
                "query_id": query_id,
                "results_json": json.dumps(results, ensure_ascii=False),
            },
        )

    async def kick_member(self, chat_id: str, username: str) -> Dict[str, Any]:
        return await asyncio.to_thread(
            self._request_sync,
            "POST",
            "/bot/kickMember",
            {"token": self.token, "chat_id": chat_id, "username": username},
        )

    @staticmethod
    def verify_webhook(update_json: str, secret: str, signature: str) -> bool:
        expected = hashlib.sha256(f"{update_json}:{secret}".encode("utf-8")).hexdigest()
        return expected == signature


class Router:
    def __init__(self) -> None:
        self.message_handlers: List[Tuple[Tuple[Any, ...], HandlerFn]] = []
        self.callback_handlers: List[Tuple[Tuple[Any, ...], HandlerFn]] = []
        self.modal_handlers: List[Tuple[Tuple[Any, ...], HandlerFn]] = []
        self.inline_handlers: List[Tuple[Tuple[Any, ...], HandlerFn]] = []
        self.middlewares: List[BaseMiddleware] = []
        self.sub_routers: List[Router] = []

    def include_router(self, router: "Router") -> None:
        self.sub_routers.append(router)

    def middleware(self, mw: BaseMiddleware) -> None:
        self.middlewares.append(mw)

    def message(self, *filters: Filter | State) -> Callable[[HandlerFn], HandlerFn]:
        def decorator(fn: HandlerFn) -> HandlerFn:
            self.message_handlers.append((filters, fn))
            return fn
        return decorator

    def callback_query(self, *filters: Filter | State) -> Callable[[HandlerFn], HandlerFn]:
        def decorator(fn: HandlerFn) -> HandlerFn:
            self.callback_handlers.append((filters, fn))
            return fn
        return decorator

    def modal_submit(self, *filters: Filter | State) -> Callable[[HandlerFn], HandlerFn]:
        def decorator(fn: HandlerFn) -> HandlerFn:
            self.modal_handlers.append((filters, fn))
            return fn
        return decorator

    def inline_query(self, *filters: Filter) -> Callable[[HandlerFn], HandlerFn]:
        def decorator(fn: HandlerFn) -> HandlerFn:
            self.inline_handlers.append((filters, fn))
            return fn
        return decorator

    async def _invoke_handler(self, fn: HandlerFn, event: Any, data: Dict[str, Any]) -> Any:
        sig = inspect.signature(fn)
        kwargs: Dict[str, Any] = {}
        params = list(sig.parameters.values())[1:]
        for p in params:
            if p.name in data:
                kwargs[p.name] = data[p.name]
        return await fn(event, **kwargs)

    async def _run_with_middlewares(self, fn: HandlerFn, event: Any, data: Dict[str, Any]) -> Any:
        async def final_call(ev: Any, d: Dict[str, Any]) -> Any:
            return await self._invoke_handler(fn, ev, d)

        chain = final_call
        for mw in reversed(self.middlewares):
            prev = chain
            cur_mw = mw

            async def wrapped(ev: Any, d: Dict[str, Any], _mw=cur_mw, _next=prev) -> Any:
                return await _mw(_next, ev, d)

            chain = wrapped
        return await chain(event, data)

    async def _matches(self, filters: Tuple[Any, ...], event: Any, current_state: Optional[str]) -> bool:
        for f in filters:
            if isinstance(f, State):
                if current_state != f.state:
                    return False
            elif callable(f):
                if not f(event):
                    return False
        return True

    async def _dispatch_list(
        self,
        handlers: List[Tuple[Tuple[Any, ...], HandlerFn]],
        event: Any,
        data: Dict[str, Any],
        current_state: Optional[str],
    ) -> bool:
        for flts, fn in handlers:
            if await self._matches(flts, event, current_state):
                await self._run_with_middlewares(fn, event, data)
                return True
        for sub in self.sub_routers:
            if await sub.dispatch_event(event, data=data, current_state=current_state):
                return True
        return False

    async def dispatch_event(
        self, event: Any, data: Optional[Dict[str, Any]] = None, current_state: Optional[str] = None
    ) -> bool:
        ctx_data = data if data is not None else {}
        if isinstance(event, Message):
            return await self._dispatch_list(self.message_handlers, event, ctx_data, current_state)
        if isinstance(event, CallbackQuery):
            return await self._dispatch_list(self.callback_handlers, event, ctx_data, current_state)
        if isinstance(event, ModalSubmission):
            return await self._dispatch_list(self.modal_handlers, event, ctx_data, current_state)
        if isinstance(event, InlineQuery):
            return await self._dispatch_list(self.inline_handlers, event, ctx_data, current_state)
        return False


class Dispatcher(Router):
    def __init__(self, storage: Optional[MemoryStorage] = None) -> None:
        super().__init__()
        self.storage = storage or MemoryStorage()

    async def feed_raw_update(self, bot: Bot, raw: Dict[str, Any]) -> None:
        uid = int(raw.get("update_id", 0))
        kind = str(raw.get("kind", "message"))
        chat_id = str(raw.get("chat_id", ""))
        from_user = str(raw.get("from_user", ""))
        payload = str(raw.get("payload", ""))

        fsm = FSMContext(self.storage, chat_id, from_user)
        cur_state = await fsm.get_state()
        data: Dict[str, Any] = {"state": fsm, "bot": bot}

        if kind == "callback_query":
            await self.dispatch_event(CallbackQuery(uid, chat_id, from_user, payload, bot), data, cur_state)
        elif kind == "modal_submit":
            try:
                parsed = json.loads(payload)
            except Exception:
                parsed = {}
            modal_id = str(parsed.get("modal_id", ""))
            values = parsed.get("values", {}) if isinstance(parsed.get("values"), dict) else {}
            await self.dispatch_event(
                ModalSubmission(uid, chat_id, from_user, modal_id, values, bot), data, cur_state
            )
        elif kind == "inline_query":
            try:
                parsed = json.loads(payload)
            except Exception:
                parsed = {}
            qid = str(parsed.get("query_id", ""))
            qtxt = str(parsed.get("query", ""))
            await self.dispatch_event(InlineQuery(uid, qid, chat_id, from_user, qtxt, bot), data, cur_state)
        else:
            await self.dispatch_event(Message(uid, chat_id, from_user, payload, bot), data, cur_state)

    async def start_polling(self, bot: Bot, interval: float = 0.8) -> None:
        me = await bot.get_me()
        print(f"[vondic-bot] Бот @{me.get('username', '?')} запущен (aiogram-style v2 polling + FSM + Middleware)")
        offset = 0
        while True:
            try:
                updates = await bot.get_updates(offset=offset)
                for raw in updates:
                    uid = int(raw.get("update_id", 0))
                    if uid > offset:
                        offset = uid
                    await self.feed_raw_update(bot, raw)
            except Exception as exc:
                print(f"[vondic-bot] Ошибка polling: {exc}")
            await asyncio.sleep(interval)
