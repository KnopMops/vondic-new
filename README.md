# Vondic

**Vondic** — быстрый мессенджер с чистым минималистичным интерфейсом (светлая и тёмная темы), каналами, групповыми чатами, HD-звонками WebRTC, сквозным и облачным шифрованием (**E2EE ECDH P-256 + AES-256-GCM** и **VProto AEAD**), 24-часовыми историями, опросами, **Public API v1 / OAuth 2.0** и **Bot SDK** (`aiogram`-стиль для Python и компилируемый PHP).

Бэкенд написан на PHP и компилируется в единый автономный нативный бинарник C++20 собственным компилятором **VPHP v1.1.0** (без интерпретатора PHP, без внешней папки `runtime/`, со встроенным нативным TLS-клиентом SMTP).

---

## Возможности Vondic

- **Мессенджер и чаты:** личные и групповые чаты, «Избранное», ответы, пересылка, редактирование, множественные закреплённые сообщения (**у себя** или **у всех** с динамическим переключением при скролле как в Telegram), уникальные реакции с переключением (1 на вид от пользователя), индикаторы набора/записи, статусы прочтения (`✓` / `✓✓`), счётчики непрочитанных, черновики, отложенная отправка, пользовательские папки, поиск по чату и экспорт истории (JSON/HTML).
- **Медиа и истории:** сжатые WebP-изображения, фотоальбомы, сжатые WebM-видео, голосовые сообщения, видеокружочки, документы, 24-часовые истории (фото/видео/текст). Все `/media/*` защищены строгой проверкой заголовков JWT + Site Gate (без утечек ключей в URL).
- **Каналы:** лента постов, защита от повторной подписки, отписка, live-уведомления о новых постах через WebSocket + локальные уведомления, уникальные реакции, просмотры, комментарии и опросы/викторины.
- **Звонки HD (WebRTC + SFU):** аудио Opus 48 kHz с шумоподавлением, веб-камера, демонстрация экрана 1080p60, выбор устройств ввода/вывода, индивидуальная громкость, VAD-индикатор голоса, Push-to-Talk, рингтон входящего звонка, готовый адаптер LiveKit SFU + TURN.
- **Безопасность и приватность:**
  - Клиентские секретные чаты E2EE (Web Crypto ECDH P-256 + AES-256-GCM + таймер самоуничтожения).
  - Облачное шифрование VProto AEAD (SHA-256 CTR + HMAC-SHA256).
  - Обязательная 2FA-проверка по email при входе, Argon2id-хэширование паролей, контроль сессий (до 5 аккаунтов), трекер IP/устройств/VPN, настройки приватности и чёрный список.
  - Site-Only HMAC API Gate, строгий CSP, XSS/SQLi-защита (PostgreSQL Extended Query `$1, $2`).
- **Экосистема разработчиков:**
  - **Public API v1** (`/public/v1/*`) по персональному `X-API-Key` и создание **OAuth 2.0** приложений прямо в настройках.
  - **Bot Platform (`@BotFather`):** inline-кнопки, нижняя клавиатура, модальные формы, Bot Mini Apps (`initData`), SDK для Python (`aiogram`-стиль) и нативный PHP SDK.
- **Интерфейс и PWA:** минималистичный дизайн с переключением светлой и тёмной темы (на главной и в `/web`), code-splitting фронтенда (`React.lazy`), установка как PWA, локальные уведомления и звуки.

---

## VPHP Compiler v1.1.0 (`vphpc`)

- **Релиз компилятора:** [github.com/KnopMops/vondic-new/releases/tag/vphpc](https://github.com/KnopMops/vondic-new/releases/tag/vphpcomp)
- **Гайд по установке и Public API:** [docs/VPHP_SETUP_GUIDE.md](docs/VPHP_SETUP_GUIDE.md)

**VPHP v1.1.0** — самодостаточный компилятор PHP → C++20 на Rust. Превращает модульный PHP-бэкенд в один автономный нативный бинарник без PHP-интерпретатора и без внешней папки `runtime/`:
- **Zero-External-Runtime & AST Tree-Shaking:** автоматически генерирует ровно те C++20 модули рантайма, которые реально используются (`core`, `log`, `crypto_cache_pg`, `store_net`, `ws`, `http`).
- **Нативный TLS 1.2/1.3 SMTP-клиент + AsyncMailBroker:** отправка писем без `curl` и без временных файлов (Win32 Schannel на Windows / OpenSSL на Linux, фоновая очередь, авто-фолбэк `465 -> 587` STARTTLS).
- **Монтирование `.env` в бинарник:** секреты из корневого `.env` маскируются и встраиваются в исполняемый файл по параметру `env_file = .env` в `vphp.cfg`.
- **Автогенерация `.vphp_stubs.php`:** чистая подсветка в IDE без ложных ошибок на встроенных функциях VPHP.
- **PHP 8 возможности:** `class`, `extends`, `interface`/`implements`, `trait`/`use`, `static`, `const`, стрелочные замыкания `fn($x) => ...`, `match`, `array_map`, `array_filter`, `switch`, `try/catch/throw`, `??`, `?:`, параметры по умолчанию, рекурсивный `require_once`.

### Команды CLI `vphpc` v1.1.0

```bash
./vphpc init                                # создать стартовый проект
./vphpc --version                           # проверить версию
./vphpc build                               # сборка по vphp.cfg
./vphpc build --prod                        # production-сборка (-O3 -DNDEBUG -s)
./vphpc watch                               # горячая пересборка при сохранении .php
./vphpc build --prod --target linux         # сборка под Linux (Rocky Linux 9)
./vphpc run backend/index.php               # собрать и сразу запустить
./vphpc emit backend/index.php -o out.cpp   # выгрузить сгенерированный C++20
```

---

## Локальный запуск (для ознакомления)

### 1. Подготовка `.env` и PostgreSQL
```bash
cp .env.example .env
# Заполните PG_*, JWT_SECRET, VPROTO_MASTER_KEY, SMTP_*, ALLOWED_ORIGINS
```

```bash
docker run -d --name vondic-pg \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=vondic \
  -e POSTGRES_HOST_AUTH_METHOD=password \
  -p 5432:5432 \
  -v vondic_pgdata:/var/lib/postgresql/data \
  --restart unless-stopped \
  postgres:16-alpine
```

### 2. Сборка и запуск (Windows)
```powershell
cd frontend; npm install; npm run build; cd ..
.\vphpc.exe build --prod
.\build\vondic-server.exe
```
Сервер отдаёт главную страницу, SPA (`/web`) и API на **`http://127.0.0.1:8080`** (WebSocket на `ws://127.0.0.1:8081`).

---

## Архитектура проекта

```text
├── backend/
│   ├── index.php               # Точка входа (подключает router.php и запускает HTTP + WS)
│   ├── router.php              # Корневой роутер всех модулей
│   ├── database/migrations.php # Версионированные миграции PostgreSQL (v1–v11)
│   ├── lib/vphp_framework/     # Фреймворк (Request, Response, Router, Orm, Auth, Jwt, Pg)
│   ├── models/                 # Модели сущностей
│   └── modules/                # Модули NestJS-стиля (*.service.php, *.controller.php, *.routes.php)
│       ├── auth/  oauth/  users/  friends/  chats/  channels/
│       ├── calls/  keys/  bots/  search/  tracker/  public_api/
│       └── polls/  folders/  privacy/  stories/
├── frontend/                   # React 19 + TypeScript + Tailwind CSS v4 + WebRTC + PWA
├── sdk/
│   ├── python/vondic_bot/      # aiogram-style Python Bot SDK
│   └── php/vondic_bot.php      # Компилируемый VPHP Bot SDK
├── vphp.cfg                    # Конфигурация компилятора VPHP
├── LICENSE                     # Проприетарная лицензия (только просмотр кода)
└── vphp-cli.bat                # Генератор модулей и моделей
```

---

## Лицензия / License

Проект использует раздельную лицензию ([LICENSE](LICENSE)):

### 1. Мессенджер и проект Vondic — **Только просмотр исходного кода (All Rights Reserved)**
- Исходный код мессенджера Vondic открыт **исключительно для просмотра и личного ознакомления**.
- **Запрещено** продавать, перепродавать, сублицензировать или использовать проект Vondic в коммерческих целях.
- **Запрещено** выкладывать, хостить, разворачивать или предоставлять сервис Vondic (в исходном или изменённом виде) в публичный / общий доступ.
- **Запрещено** распространять исходный код или собранные бинарники проекта Vondic третьим лицам без письменного согласия правообладателя.

### 2. Компилятор VPHP (`vphpc`) — **Свободное использование для всех**
- Компилятор **VPHP (`vphpc`)** и его автогенерируемый рантайм **разрешено бесплатно использовать всем** для сборки и запуска собственных личных и коммерческих проектов.
- Нельзя продавать сам компилятор `vphpc` как отдельный продукт и выдавать его за свою разработку.

Полный текст условий: [LICENSE](LICENSE).
