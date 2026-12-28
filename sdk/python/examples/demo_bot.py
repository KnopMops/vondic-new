import asyncio
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from vondic_bot import (
    Bot,
    Command,
    Dispatcher,
    F,
    InlineKeyboardBuilder,
    InlineKeyboardButton,
    KeyboardButton,
    Message,
    CallbackQuery,
    ModalBuilder,
    ModalSubmission,
    ReplyKeyboardBuilder,
    ReplyKeyboardRemove,
)

BOT_TOKEN = os.environ.get("VONDIC_BOT_TOKEN", "PASTE_YOUR_VBOT_TOKEN_HERE")
dp = Dispatcher()


@dp.message(Command("start"))
async def cmd_start(message: Message):
    kb = (
        InlineKeyboardBuilder()
        .row(
            InlineKeyboardButton("Открыть анкету (Модалка)", callback_data="open_modal", style="primary"),
            InlineKeyboardButton("Проверить статус", callback_data="status", style="success"),
        )
        .row(
            InlineKeyboardButton("Сбросить", callback_data="danger_act", style="danger"),
            InlineKeyboardButton("Документация", url="https://vondic.app", style="secondary"),
        )
        .as_markup()
    )
    await message.answer(
        f"Привет, @{message.from_user}! Я демонстрационный бот на Vondic aiogram-style SDK.",
        reply_markup=kb,
    )


@dp.message(Command("keyboard"))
async def cmd_keyboard(message: Message):
    # Клавиатура снизу ВМЕСТО поля ввода сообщения с цветными inline-кнопками
    rkb = (
        ReplyKeyboardBuilder(replace_input=True)
        .row(
            KeyboardButton("Открыть анкету", callback_data="open_modal", style="primary"),
            KeyboardButton("Проверить статус", callback_data="status", style="success"),
        )
        .row(
            KeyboardButton("Документация", url="https://vondic.app", style="secondary"),
            KeyboardButton("Вернуть ввод текста", callback_data="close_keyboard", style="danger"),
        )
        .as_markup()
    )
    await message.answer("Клавиатура бота открыта снизу вместо поля ввода:", reply_markup=rkb)


@dp.callback_query(F.data == "close_keyboard")
async def on_close_keyboard(callback: CallbackQuery):
    await callback.answer("Поле ввода возвращено!", reply_markup=ReplyKeyboardRemove())


@dp.callback_query(F.data == "open_modal")
async def on_open_modal(callback: CallbackQuery):
    modal = (
        ModalBuilder("feedback_form", "Обратная связь Vondic", submit_text="Отправить")
        .add_input("topic", "Тема обращения", "Например: идея для фичи")
        .add_input("details", "Подробности", "Опишите вашу идею...")
        .build()
    )
    await callback.answer("Открываю форму обратной связи...", modal=modal)


@dp.callback_query(F.data == "status")
async def on_status(callback: CallbackQuery):
    await callback.answer("Все системы Vondic работают штатно!")


@dp.modal_submit(F.modal_id == "feedback_form")
async def on_feedback_submitted(sub: ModalSubmission):
    await sub.answer(
        f"Спасибо, @{sub.from_user}! Заявка принята.\n"
        f"Тема: {sub.values.get('topic', '—')}\n"
        f"Описание: {sub.values.get('details', '—')}"
    )


@dp.message(F.text == "Открыть анкету")
async def on_kb_modal(message: Message):
    modal = (
        ModalBuilder("feedback_form", "Анкета", submit_text="Отправить")
        .add_input("topic", "Имя", "Андрей")
        .add_input("details", "Комментарий", "Привет!")
        .build()
    )
    await message.open_modal(modal, "Заполните анкету:")


async def main():
    bot = Bot(token=BOT_TOKEN, api_url="http://127.0.0.1:8080")
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
