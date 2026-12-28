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

    async def open_modal(self, modal: ModalDialog, text: str = "Заполните форму:") -> Dict[str, Any]:
        return await self.bot.send_message(chat_id=self.chat_id, text=text, modal=modal)


@dataclass
class CallbackQuery:
    update_id: int
    chat_id: str
    from_user: str
    data: str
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
