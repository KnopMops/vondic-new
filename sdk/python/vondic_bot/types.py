from __future__ import annotations
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, TYPE_CHECKING

if TYPE_CHECKING:
    from .bot import Bot


@dataclass
class InlineKeyboardButton:
    text: str
    callback_data: Optional[str] = None
    url: Optional[str] = None
    style: str = "primary"  # primary | secondary | success | danger

    def to_dict(self) -> Dict[str, Any]:
        d: Dict[str, Any] = {"text": self.text, "style": self.style}
        if self.callback_data is not None:
            d["callback_data"] = self.callback_data
        if self.url is not None:
            d["url"] = self.url
        return d


@dataclass
class InlineKeyboardMarkup:
    inline_keyboard: List[List[InlineKeyboardButton]] = field(default_factory=list)

    def to_ui_dict(self) -> Dict[str, Any]:
        return {"inline": [[b.to_dict() for b in row] for row in self.inline_keyboard]}


class InlineKeyboardBuilder:
    def __init__(self) -> None:
        self._rows: List[List[InlineKeyboardButton]] = []

    def button(
        self,
        text: str,
        callback_data: Optional[str] = None,
        url: Optional[str] = None,
        style: str = "primary",
    ) -> "InlineKeyboardBuilder":
        btn = InlineKeyboardButton(text=text, callback_data=callback_data, url=url, style=style)
        if not self._rows:
            self._rows.append([btn])
        else:
            self._rows[-1].append(btn)
        return self

    def row(self, *buttons: InlineKeyboardButton) -> "InlineKeyboardBuilder":
        self._rows.append(list(buttons))
        return self

    def as_markup(self) -> InlineKeyboardMarkup:
        return InlineKeyboardMarkup(inline_keyboard=self._rows)


@dataclass
class KeyboardButton:
    text: str
    callback_data: Optional[str] = None
    url: Optional[str] = None
    style: str = "secondary"  # primary | secondary | success | danger

    def to_dict(self) -> Dict[str, Any]:
        d: Dict[str, Any] = {"text": self.text, "style": self.style}
        if self.callback_data is not None:
            d["callback_data"] = self.callback_data
        if self.url is not None:
            d["url"] = self.url
        return d


@dataclass
class ReplyKeyboardMarkup:
    keyboard: List[List[KeyboardButton]] = field(default_factory=list)
    replace_input: bool = False  # True -> replaces message input box with inline-style buttons

    def to_ui_dict(self) -> Dict[str, Any]:
        d: Dict[str, Any] = {
            "keyboard": [[b.to_dict() for b in row] for row in self.keyboard],
        }
        if self.replace_input:
            d["keyboard_replace_input"] = True
        return d


@dataclass
class ReplyKeyboardRemove:
    def to_ui_dict(self) -> Dict[str, Any]:
        return {"keyboard_remove": True}


class ReplyKeyboardBuilder:
    def __init__(self, replace_input: bool = False) -> None:
        self._rows: List[List[KeyboardButton]] = []
        self._replace_input = replace_input

    def replace_input(self, enabled: bool = True) -> "ReplyKeyboardBuilder":
        self._replace_input = enabled
        return self

    def button(
        self,
        text: str,
        callback_data: Optional[str] = None,
        url: Optional[str] = None,
        style: str = "primary",
    ) -> "ReplyKeyboardBuilder":
        btn = KeyboardButton(text=text, callback_data=callback_data, url=url, style=style)
        if not self._rows:
            self._rows.append([btn])
        else:
            self._rows[-1].append(btn)
        return self

    def row(self, *items: str | KeyboardButton | InlineKeyboardButton) -> "ReplyKeyboardBuilder":
        parsed: List[KeyboardButton] = []
        for item in items:
            if isinstance(item, str):
                parsed.append(KeyboardButton(text=item))
            elif isinstance(item, InlineKeyboardButton):
                parsed.append(
                    KeyboardButton(
                        text=item.text,
                        callback_data=item.callback_data,
                        url=item.url,
                        style=item.style,
                    )
                )
            else:
                parsed.append(item)
        self._rows.append(parsed)
        return self

    def as_markup(self, replace_input: Optional[bool] = None) -> ReplyKeyboardMarkup:
        rep = self._replace_input if replace_input is None else replace_input
        return ReplyKeyboardMarkup(keyboard=self._rows, replace_input=rep)


@dataclass
class ModalField:
    name: str
    label: str
    placeholder: str = ""

    def to_dict(self) -> Dict[str, str]:
        return {"name": self.name, "label": self.label, "placeholder": self.placeholder}


@dataclass
class ModalDialog:
    id: str
    title: str
    submit_text: str = "Отправить"
    fields: List[ModalField] = field(default_factory=list)

    def to_ui_dict(self) -> Dict[str, Any]:
        return {
            "modal": {
                "id": self.id,
                "title": self.title,
                "submit_text": self.submit_text,
                "fields": [f.to_dict() for f in self.fields],
            }
        }


class ModalBuilder:
    def __init__(self, modal_id: str, title: str, submit_text: str = "Отправить") -> None:
        self._dialog = ModalDialog(id=modal_id, title=title, submit_text=submit_text)

    def add_input(self, name: str, label: str, placeholder: str = "") -> "ModalBuilder":
        self._dialog.fields.append(ModalField(name=name, label=label, placeholder=placeholder))
        return self

    def build(self) -> ModalDialog:
        return self._dialog


@dataclass
class InlineQueryResultArticle:
    id: str
    title: str
    message_text: str
    description: str = ""
    thumb_url: str = ""

    def to_dict(self) -> Dict[str, str]:
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "message_text": self.message_text,
            "thumb_url": self.thumb_url,
        }


@dataclass
class InlineQuery:
    update_id: int
    query_id: str
    chat_id: str
    from_user: str
    query: str
    bot: "Bot"

    async def answer(self, results: List[InlineQueryResultArticle | Dict[str, Any]]) -> Dict[str, Any]:
        serialized = [r.to_dict() if isinstance(r, InlineQueryResultArticle) else r for r in results]
        return await self.bot.answer_inline_query(self.query_id, serialized)


@dataclass
class Message:
    update_id: int
    chat_id: str
    from_user: str
    text: str
    bot: "Bot"

    async def answer(
        self,
        text: str,
        reply_markup: Optional[InlineKeyboardMarkup | ReplyKeyboardMarkup | ReplyKeyboardRemove] = None,
        modal: Optional[ModalDialog] = None,
    ) -> Dict[str, Any]:
        return await self.bot.send_message(
            chat_id=self.chat_id, text=text, reply_markup=reply_markup, modal=modal
        )

    async def edit_text(self, message_id: str, text: str) -> Dict[str, Any]:
        return await self.bot.edit_message(chat_id=self.chat_id, message_id=message_id, text=text)

    async def delete_message(self, message_id: str) -> Dict[str, Any]:
        return await self.bot.delete_message(chat_id=self.chat_id, message_id=message_id)

    async def open_modal(self, modal: ModalDialog, text: str = "Заполните форму:") -> Dict[str, Any]:
        return await self.bot.send_message(chat_id=self.chat_id, text=text, modal=modal)


@dataclass
class CallbackQuery:
    update_id: int
    chat_id: str
    from_user: str
    data: str
    bot: "Bot"

    async def toast(self, text: str, show_alert: bool = False) -> Dict[str, Any]:
        return await self.bot.answer_callback_query(
            chat_id=self.chat_id, to_user=self.from_user, text=text, show_alert=show_alert
        )

    async def answer(
        self,
        text: str,
        reply_markup: Optional[InlineKeyboardMarkup | ReplyKeyboardMarkup | ReplyKeyboardRemove] = None,
        modal: Optional[ModalDialog] = None,
        show_alert: Optional[bool] = None,
    ) -> Dict[str, Any]:
        if show_alert is not None and reply_markup is None and modal is None:
            return await self.toast(text, show_alert=show_alert)
        return await self.bot.send_message(
            chat_id=self.chat_id, text=text, reply_markup=reply_markup, modal=modal
        )


@dataclass
class ModalSubmission:
    update_id: int
    chat_id: str
    from_user: str
    modal_id: str
    values: Dict[str, str]
    bot: "Bot"

    async def answer(
        self,
        text: str,
        reply_markup: Optional[InlineKeyboardMarkup | ReplyKeyboardMarkup | ReplyKeyboardRemove] = None,
    ) -> Dict[str, Any]:
        return await self.bot.send_message(chat_id=self.chat_id, text=text, reply_markup=reply_markup)
