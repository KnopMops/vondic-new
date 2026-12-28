# Vondic

**Vondic** — быстрый мессенджер с каналами, групповыми чатами, HD-звонками WebRTC (Opus 48 kHz + DSP шумоподавление + 1080p60 демонстрация экрана), облачным шифрованием **VProto AEAD** и **Bot SDK** (`aiogram`-стиль для Python и компилируемый PHP).

Бэкенд написан на PHP и компилируется в нативный бинарник C++20 собственным компилятором **VPHP** (в духе KPHP).

---

## VPHP Compiler v1.0.0 (`vphpc`)

**Релиз компилятора:** [github.com/KnopMops/vondic-new/releases/tag/vphpc](https://github.com/KnopMops/vondic-new/releases/tag/vphpc)
**Подробный гайд по установке VPHP v1.0.0 и Public API:** [docs/VPHP_SETUP_GUIDE.md](docs/VPHP_SETUP_GUIDE.md)

**VPHP v1.0.0** — полностью самодостаточный компилятор PHP → C++20 (написан на Rust). Превращает модульный PHP-бэкенд (вместе с `require_once` и встроенным `.cfg`) в автономный нативный бинарник **без интерпретатора PHP и без внешней папки `runtime/`**: компилятор сам анализирует AST и автоматически генерирует ровно те модули рантайма, которые используются в коде.

### Требования
- **Компилятор C++20:** GCC 11+ (`g++` в `PATH` — MinGW-w64 на Windows или `gcc-c++` на Rocky Linux 9)
- **Один бинарник `vphpc`** — скачайте из [релиза `vphpc`](https://github.com/KnopMops/vondic-new/releases/tag/vphpc) и положите в корень проекта (`vphpc.exe` на Windows / `vphpc` на Linux). Внешняя папка `runtime/` больше не нужна!

### Конфигурация `vphp.cfg`
Компилятор автоматически читает `vphp.cfg` в корне проекта (секреты и параметры БД хранятся отдельно в `.env`):

```ini
[compiler]
entry = backend/index.php
out_dir = build
name = vondic-server
keep_cpp = false
opt = -O3

[app]
title = Vondic
```

### Команды CLI `vphpc` v1.0.0

```bash
# Создать новый стартовый проект (vphp.cfg, .env.example, index.php)
./vphpc init

# Проверить версию
./vphpc --version

# Сборка проекта по vphp.cfg (Windows -> build/vondic-server.exe, Linux -> build/vondic-server)
./vphpc build

# Production-сборка (включает -O3 -DNDEBUG -s — минимальный размер бинарника)
./vphpc build --prod

# Сборка под Linux (Rocky Linux 9)
./vphpc build --prod --target linux -o build/vondic-server

# Сборка конкретного PHP-файла (например, нативного бота на VPHP SDK)
./vphpc build sdk/php/examples/demo_bot.php -o build/demo_bot

# Скомпилировать и сразу запустить
./vphpc run backend/index.php

# Вывести сгенерированный C++20 код в файл для отладки
./vphpc emit backend/index.php -o build/out.cpp

# Указать свой файл конфигурации и сохранить промежуточный .cpp
./vphpc build --config custom.cfg --keep-cpp
```

> На Rocky Linux / Linux можно указать конкретный C++-компилятор через переменную `VPHP_CXX` (например, `VPHP_CXX=g++-13 ./vphpc build --prod`).

### Поддерживаемые возможности PHP в VPHP v1.0.0
- **Zero-External-Runtime & AST Tree-Shaking:** отсутствие внешней папки `runtime/` — компилятор сам анализирует вызовы функций в AST и автоматически генерирует только нужные подсистемы (`core`, `log`, `crypto_cache_pg`, `store_net`, `ws`, `http`).
- **Типы и ООП:** классы (`class`), наследование (`extends`), `const`, `static`-методы и свойства (`Class::method()`, `Class::CONST`), конструкторы, свойства, параметры по умолчанию (`string $x = ""`).
- **Конструкции управления:** `if / elseif / else`, `switch / case / default` (для `int` и `string`), `while`, `for`, `foreach`, `break`, `continue`, `try / catch / throw new Exception(...)`.
- **Операторы:** тернарный (`$a ? $b : $c`), null-coalescing (`$a ?? $b`), интерполяция `"{$var}"`, строгие сравнения (`===`, `!==`), конкатенация (`.`, `.=`).
- **Модульность:** рекурсивный `require_once` с трассировкой ошибок (точное имя PHP-файла, строка и колонка).
- **Автогенерируемые подсистемы рантайма:**
  - `core` — `Array`, строки/массивы (`explode`, `implode`, `substr`, `strpos`, `trim`, `json_encode/decode`, `json_get_path`), `.env`/`.cfg`, XSS-санитайзеры (`sanitize_text`, `safe_url`, `htmlspecialchars`).
  - `http` — нативный HTTP/1.1 сервер с **Worker Thread Pool (16 воркеров)**, **Keep-Alive**, встроенной раздачей SPA (`frontend/dist`), загрузкой медиа до 10 МБ, **Site-Only API Gate (HMAC)**, Public API CORS, строгим CSP и rate-limit.
  - `ws` — нативный WebSocket-сервер RFC 6455 (сигнализация WebRTC, live-сообщения, онлайн-статусы).
  - `crypto_cache_pg` — SHA-256, HMAC-SHA256, HS256 JWT, Argon2id KDF, VProto AEAD, 16-шардовый LRU-кэш, 4-слотовый пул PostgreSQL Wire Protocol v3 с **Extended Query (`$1, $2`)**.
  - `log` — цветное структурированное логирование в консоль и файл (`LOG_LEVEL`, `LOG_HTTP`, `LOG_SQL`, `LOG_COLOR`, `LOG_FILE`).
  - `store_net` — KV-хранилище, SMTP-почта, HTTP-клиент, трекер IP/GeoIP/устройств.

---

## Быстрый старт Vondic

### 1. Подготовка `.env` и PostgreSQL
```bash
cp .env.example .env
# Отредактируйте .env (PG_*, JWT_SECRET, VPROTO_MASTER_KEY, SMTP_*, ALLOWED_ORIGINS)
```

Запуск PostgreSQL 16 в Docker:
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
Сервер автоматически отдаёт и API, и собранный фронтенд на **`http://127.0.0.1:8080/web`** (WebSocket на `ws://127.0.0.1:8081`).

### 3. Production-сборка на Rocky Linux 9
```bash
chmod +x deploy/build-rocky.sh
./deploy/build-rocky.sh
./build/vondic-server
```
Для продакшна с HTTPS и доменом используйте готовые конфиги `deploy/vondic.service` и `deploy/nginx-vondic.conf`.

---

## Архитектура проекта

```text
├── backend/
│   ├── index.php              # Точка входа (подключает router.php и запускает HTTP + WS)
│   ├── router.php             # Корневой роутер (объединяет *.routes.php всех модулей)
│   ├── database/migrations.php# Версионированные миграции PostgreSQL (schema_migrations)
│   ├── lib/vphp_framework/    # Фреймворк (Request, Response, Router, Orm, Auth, Jwt, Pg)
│   ├── models/                # Модели сущностей
│   └── modules/               # NestJS-модули (*.service.php, *.controller.php, *.routes.php)
│       ├── auth/  oauth/  users/  friends/  chats/
│       ├── channels/  calls/  keys/  bots/  search/  tracker/
├── frontend/                  # React 19 + TypeScript + Tailwind CSS v4 + WebRTC
├── sdk/
│   ├── python/vondic_bot/     # aiogram-style Python Bot SDK (inline/bottom keyboards, modals)
│   └── php/vondic_bot.php     # Компилируемый VPHP Bot SDK
├── vphp.cfg                   # Конфигурация компилятора VPHP
└── vphp-cli.bat               # Генератор модулей и моделей
```

### Генерация нового NestJS-модуля
```powershell
.\vphp-cli.bat make:module notifications
.\vphp-cli.bat make:model Notification
```

### Bot SDK (`@BotFather`)
1. Откройте чат с **`@BotFather`** в Vondic и отправьте `/newbot my_helper_bot`.
2. Скопируйте полученный токен `vbot_...` в `VONDIC_BOT_TOKEN`.
3. Запустите демо-бота:
   ```powershell
   $env:VONDIC_BOT_TOKEN="vbot_..."
   py sdk\python\examples\demo_bot.py
   ```
