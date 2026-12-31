import asyncio
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from vondic_bot import (
    BaseMiddleware,
    Bot,
    CallbackQuery,
    Command,
    Dispatcher,
    F,
    FSMContext,
    InlineKeyboardBuilder,
    InlineKeyboardButton,
    InlineQuery,
    InlineQueryResultArticle,
    KeyboardButton,
    Message,
    ModalBuilder,
    ModalSubmission,
    ReplyKeyboardBuilder,
    ReplyKeyboardRemove,
    State,
    StatesGroup,
)

BOT_TOKEN = os.environ.get("VONDIC_BOT_TOKEN", "PASTE_YOUR_VBOT_TOKEN_HERE")
dp = Dispatcher()


class OrderForm(StatesGroup):
    waiting_name = State()
    waiting_comment = State()


class LoggingMiddleware(BaseMiddleware):
    async def __call__(self, handler, event, data):
        print(f"[middleware] event={type(event).__name__} from=@{getattr(event, 'from_user', '?')}")
        return await handler(event, data)


dp.middleware(LoggingMiddleware())


@dp.message(Command("start"))
async def cmd_start(message: Message):
    kb = (
        InlineKeyboardBuilder()
        .row(
            InlineKeyboardButton("Открыть анкету (Модалка)", callback_data="open_modal", style="primary"),
            InlineKeyboardButton("🔔 Toast", callback_data="status", style="success"),
        )
        .row(
            InlineKeyboardButton("📝 FSM-опрос", callback_data="start_fsm", style="primary"),
            InlineKeyboardButton("Документация", url="https://vondic.ru", style="secondary"),
        )
        .as_markup()
    )
    await message.answer(
        f"Привет, @{message.from_user}! Я бот на Vondic Python SDK v2 (FSM + Middleware + Inline).",
        reply_markup=kb,
    )


@dp.callback_query(F.data == "start_fsm")
async def on_start_fsm(callback: CallbackQuery, state: FSMContext):
    await state.set_state(OrderForm.waiting_name)
    await callback.toast("Начинаем пошаговую анкету")
    await callback.answer("Шаг 1/2: Как вас зовут?")


@dp.message(OrderForm.waiting_name)
async def fsm_name(message: Message, state: FSMContext):
    await state.update_data(name=message.text)
    await state.set_state(OrderForm.waiting_comment)
    await message.answer("Шаг 2/2: Напишите ваш комментарий:")


@dp.message(OrderForm.waiting_comment)
async def fsm_comment(message: Message, state: FSMContext):
    data = await state.get_data()
    await state.clear()
    await message.answer(f"Готово! Имя: {data.get('name')}\nКомментарий: {message.text}")


@dp.callback_query(F.data == "status")
async def on_status(callback: CallbackQuery):
    await callback.toast("✅ Все системы Vondic работают штатно!")


@dp.inline_query()
async def on_inline(iq: InlineQuery):
    q = iq.query or "Vondic"
    await iq.answer([
        InlineQueryResultArticle(
            id="1",
            title=f"Отправить: {q}",
            description="Быстрый inline-ответ от Python-бота",
            message_text=f"⚡ {q}",
        ),
        InlineQueryResultArticle(
            id="2",
            title=f"Цитата: {q}",
            description="Оформить цитатой",
            message_text=f"> {q}",
        ),
    ])


@dp.message(Command("keyboard"))
async def cmd_keyboard(message: Message):
    rkb = (
        ReplyKeyboardBuilder(replace_input=True)
        .row(
            KeyboardButton("Открыть анкету", callback_data="open_modal", style="primary"),
            KeyboardButton("Проверить статус", callback_data="status", style="success"),
        )
        .row(
            KeyboardButton("Вернуть ввод текста", callback_data="close_keyboard", style="danger"),
        )
        .as_markup()
    )
    await message.answer("Клавиатура бота открыта снизу:", reply_markup=rkb)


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


@dp.modal_submit(F.modal_id == "feedback_form")
async def on_feedback_submitted(sub: ModalSubmission):
    await sub.answer(
        f"Спасибо, @{sub.from_user}! Заявка принята.\n"
        f"Тема: {sub.values.get('topic', '—')}\n"
        f"Описание: {sub.values.get('details', '—')}"
    )


async def main():
    bot = Bot(token=BOT_TOKEN, api_url="http://127.0.0.1:8080")
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
