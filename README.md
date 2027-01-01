<h1 align="center">Vondic</h1>

<p align="center">
  <strong>Быстрый защищённый мессенджер с нативным PHP → C++20 бэкендом, каналами, HD-звонками WebRTC, E2EE и собственным компилятором VPHP.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/backend-VPHP%20v2.0.0%20(C%2B%2B20)-6366f1?style=for-the-badge" alt="VPHP v2.0.0" />
  <img src="https://img.shields.io/badge/framework-VPHP%20v2.0-ec4899?style=for-the-badge" alt="VPHP Framework v2.0" />
  <img src="https://img.shields.io/badge/frontend-React%2019%20%2B%20TypeScript-0ea5e9?style=for-the-badge" alt="React 19" />
  <img src="https://img.shields.io/badge/desktop-Tauri%20%2B%20PWA-8b5cf6?style=for-the-badge" alt="Tauri Desktop + PWA" />
  <img src="https://img.shields.io/badge/database-PostgreSQL%2016-336791?style=for-the-badge" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/calls-WebRTC%20%2B%20LiveKit%20SFU-10b981?style=for-the-badge" alt="WebRTC + LiveKit" />
</p>

---

## Возможности Vondic

- **Мессенджер и чаты:**
  - Личные и групповые чаты, «Избранное» с напоминаниями, **Архив чатов** (над «Избранным», перенос через ПКМ или меню `⋯`), **закреплённые чаты (до 5)**, **Mute (1ч / 8ч / ∞)**, «Пометить непрочитанным», пользовательские папки, черновики в облаке, отложенная отправка, Date Jump календарь, быстрый поиск `Ctrl+K`, оффлайн-очередь (IndexedDB Outbox).
  - Вкладки вложений **«Медиа / Файлы / Ссылки / Голосовые»**, **QR-коды** профилей и каналов, публичные страницы **`/@username`**, кнопка **«Пожаловаться»** в модерацию, статус-страница **`/status`** и правовой раздел **`/documents`**.
  - Ответы, пересылка, редактирование, множественные закреплённые сообщения (у себя или у всех), уникальные реакции, индикаторы набора/записи, статусы прочтения (`✓` / `✓✓`), счётчики непрочитанных и экспорт истории (JSON/HTML).
- **Медиа и истории:**
  - Сжатые WebP-изображения с ручной обрезкой перед отправкой, фотоальбомы, сжатые WebM-видео, голосовые сообщения, видеокружочки, документы, кеш OG-превью ссылок, 24-часовые истории.
  - Все `/media/*` защищены строгой проверкой заголовков JWT + Site Gate (без утечек токенов в URL).
- **Каналы и голосовые комнаты:**
  - Каналы с постами, комментариями, просмотрами, реакциями, опросами/викторинами, live-уведомлениями через WebSocket и архивированием.
  - Живые голосовые комнаты / аудиостримы.
- **Звонки HD (WebRTC + LiveKit SFU):**
  - Opus 48 kHz с шумоподавлением, веб-камера, демонстрация экрана 1080p60, приглашение участников напрямую в чат, автоматическая отправка записи звонка в «Избранное» организатора, VAD-индикатор голоса и Push-to-Talk.
- **Безопасность, приватность и администрирование:**
  - Секретные чаты **E2EE** (ECDH P-256 + AES-256-GCM + таймер самоуничтожения) и облачное шифрование **VProto AEAD**.
  - **Обязательная 2FA по email и облачный пароль** на шаге `/setup` с защитой от обхода, Argon2id-хэширование паролей, TOTP / Passkeys, управление активными сессиями, приватность, чёрный список, антиспам-капча.
  - Переключатель режима администратора / поддержки, единый механизм блокировки пользователей, ботов, групп и каналов в статус **«Удалённый аккаунт»**.
  - Site-Only HMAC API Gate, строгий CSP, XSS/SQLi-защита (PostgreSQL Extended Query `$1, $2`).
- **Экосистема разработчиков и клиенты:**
  - **Public API v1** (`/public/v1/*`) по `X-API-Key`, **OAuth 2.0** приложения, **Bot Platform (`@BotFather`)** с Mini Apps, Python Bot SDK (`aiogram`-стиль) и PHP Bot SDK.
  - Web-версия, **PWA** с Web Push (строго для авторизованных сессий), **Desktop-приложение (Tauri)**, глобальная кастомизация внешнего вида и экономия трафика (компактный транспорт + нативное Gzip-сжатие).

---

## Компилятор VPHP `v2.0.0` (`vphpc`) и VPHP Framework `v2.0`

Бэкенд Vondic написан на PHP 8.x с использованием **VPHP Framework v2.0** (параметризованный роутер, `Validator`, `Paginator`, `Middleware`, DI, Event Bus) и компилируется в единый нативный C++20 бинарник собственным компилятором **VPHP `v2.0.0`** (автообновление `vphpc update`, встроенный пакетный менеджер `vphpc add/install/search`, Precompiled Header `vphp_common.hpp.gch` и Docker BuildKit-кэш; исходники в ветке [`vphp-compiler`](https://github.com/KnopMops/vondic-new/tree/vphp-compiler)).

- **Скачать готовый компилятор и расширение VS Code:** [GitHub Releases (`vphpc`)](https://github.com/KnopMops/vondic-new/releases/tag/vphpc)
- **Документация и бенчмарки VPHP:** [ветка `vphp-compiler` → README.md](https://github.com/KnopMops/vondic-new/blob/vphp-compiler/README.md)
- **Гайд по установке и Public API:** [docs/VPHP_SETUP_GUIDE.md](docs/VPHP_SETUP_GUIDE.md)

### Что даёт VPHP `v2.0.0` проекту Vondic и внешним проектам:
- **Одиночный бинарник без PHP-FPM (линкуется только с системным OpenSSL):** AST tree-shaking включает только реально используемые модули рантайма.
- **Компилируемый диалект PHP 8.1–8.4 (KPHP-подход):** `declare(strict_types=1)`, `namespace`/`use` (PSR-4), `enum`, `match`, `readonly`, `private`/`protected`, замыкания `use (...)`, `try/catch/finally`, `?->`, статический `typecheck`, параллельный Multi-TU FNV-1a кэш (пересборка из кэша за **~0.5 с**), 4 МБ Request Memory Arena, Futures (`fork`/`wait_all`), PHP-стектрейсы и graceful shutdown.
- **Production HTTP & Драйверы (нативный OpenSSL, без `curl`):** нативный HTTP/HTTPS-клиент с обязательной проверкой TLS-сертификатов и hostname, нативное **HTTP Gzip-сжатие** (автоматически экономит 70–90% трафика JSON), **SSE/Chunked-стриминг**, встроенный **Prometheus `/metrics`** (`VPHP_METRICS=true`), пул PostgreSQL, Redis RESP2/RESP3, встроенный SQL/PDO, Kafka, Native TLS SMTP, `scrypt` (16 MiB) с уникальной солью для паролей.
- **DX CLI + IDE:** `vphpc check` (~36 мс на весь бэкенд), `vphpc test`, `vphpc fmt`, `vphpc watch`, шаблоны `vphpc init --template api|crud|ws|cli`, нативный **LSP-сервер (`vphpc lsp`)** и расширение для **VS Code / Antigravity**.

---

## Локальный запуск

### 1. Скачайте компилятор `vphpc`
Бинарники не хранятся в git-репозитории — скачайте свежий релиз со страницы [GitHub Releases](https://github.com/KnopMops/vondic-new/releases/tag/vphpc):
- **Windows:** положите `vphpc.exe` в корень проекта (или добавьте в `PATH`).
- **Linux:** положите `vphpc` в `/usr/local/bin/vphpc` (`chmod +x`).

### 2. Подготовьте `.env` и PostgreSQL
```bash
cp .env.example .env
# Заполните PG_*, JWT_SECRET, VPROTO_MASTER_KEY, SMTP_*, ALLOWED_ORIGINS
# Опционально: VPHP_HTTP_GZIP=true, VPHP_METRICS=true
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

### 3. Сборка и запуск
```powershell
# Сборка фронтенда
cd frontend; npm install; npm run build; cd ..

# Проверка и продакшн-сборка бэкенда через VPHP v2.0.0
.\vphpc.exe check
.\vphpc.exe build --prod

# Запуск сервера
.\build\vondic-server.exe
```
Сервер отдаёт интерфейс (`/web`) и API на **`http://127.0.0.1:8080`**, WebSocket на **`ws://127.0.0.1:8081`**.

---

## Архитектура проекта

```text
├── backend/
│   ├── index.php               # Точка входа (strict_types, Gzip, Prometheus, PG, WS, HTTP)
│   ├── router.php              # Корневой роутер всех модулей + компактный gRPC-Web транспорт
│   ├── database/migrations.php # Версионированные миграции PostgreSQL
│   ├── lib/vphp_framework/     # Фреймворк (Request, Response, Router, Orm, Auth, Jwt, Pg)
│   ├── models/                 # Модели сущностей
│   └── modules/                # Модули NestJS-стиля (*.service.php, *.controller.php, *.routes.php)
│       ├── auth/  oauth/  users/  friends/  chats/  channels/  calls/
│       ├── keys/  bots/  search/  tracker/  public_api/  polls/
│       └── folders/  privacy/  stories/  push/  support/  stickers/
├── frontend/                   # React 19 + TypeScript + Tailwind CSS v4 + WebRTC + PWA
├── desktop/                    # Нативное десктопное приложение (Tauri)
├── sdk/
│   ├── python/vondic_bot/      # aiogram-style Python Bot SDK
│   └── php/vondic_bot.php      # Компилируемый VPHP Bot SDK
├── vphp.cfg                    # Конфигурация компилятора VPHP
└── LICENSE                     # Раздельная лицензия (Vondic / VPHP)
```

---

## Лицензия / License

Проект использует раздельную лицензию ([LICENSE](LICENSE)):

### 1. Мессенджер Vondic — **Только просмотр исходного кода (All Rights Reserved)**
- Исходный код мессенджера Vondic открыт **исключительно для просмотра и личного ознакомления**.
- **Запрещено** продавать, перепродавать, сублицензировать, хостить в публичный доступ или распространять исходный код / бинарники проекта Vondic третьим лицам без письменного согласия правообладателя.

### 2. Компилятор VPHP (`vphpc`) — **Свободное использование для всех**
- Компилятор **VPHP (`vphpc`)**, его автогенерируемый рантайм, LSP-сервер и расширение VS Code **разрешено бесплатно использовать всем** для личных и коммерческих проектов.
- Запрещено продавать сам компилятор `vphpc` как отдельный продукт или выдавать его за свою разработку.

Полный текст условий: [LICENSE](LICENSE).
