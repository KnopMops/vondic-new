# Гайд по установке и настройке VPHP Compiler v1.0.0

**Официальный релиз компилятора:** [github.com/KnopMops/vondic-new/releases/tag/vphpc](https://github.com/KnopMops/vondic-new/releases/tag/vphpc)

**VPHP v1.0.0** — полностью самодостаточный нативный компилятор PHP → C++20 (написан на Rust).
Начиная с **v1.0.0**, **папка `runtime/` больше не нужна**: компилятор сам анализирует AST вашего PHP-кода и **автоматически генерирует** ровно те модули рантайма, которые реально используются (`core`, `log`, `crypto_cache_pg`, `store_net`, `ws`, `http`).

---

## 1. Состав starter-архива VPHP v1.0.0

После распаковки архива `vphp-v1.0.0-windows-x64.zip` (или `vphp-v1.0.0-linux-x64.tar.gz`) вы получаете чистый проект **без внешней папки `runtime/`**:

```text
my-vphp-app/
├── vphpc.exe (или vphpc на Linux)   # Единый самодостаточный компилятор VPHP v1.0.0
├── vphp.cfg                         # Конфигурация сборки
├── .env.example                     # Шаблон переменных окружения
├── index.php                        # Стартовый HTTP-сервер
└── SETUP_GUIDE.md                   # Этот гайд
```

Также можно скачать **только один файл** `vphpc.exe` (или `vphpc`) и создать проект в любой папке командой:

```bash
./vphpc init
```

---

## 2. Установка зависимостей

### Windows 10 / 11
1. Установите **MinGW-w64 GCC 13/14+** (поддержка C++20) и добавьте `bin/` в `PATH`:
   ```powershell
   g++ --version
   ```
2. Скачайте `vphp-v1.0.0-windows-x64.zip` (или один файл `vphpc-v1.0.0-windows-x64.exe`) из [релиза `vphpc`](https://github.com/KnopMops/vondic-new/releases/tag/vphpc).
3. Проверьте версию:
   ```powershell
   .\vphpc.exe --version
   # vphpc 1.0.0 (Rust -> C++20 Native PHP, Auto-Generated Zero-Dependency Runtime)
   ```

### Rocky Linux 9 / Linux
1. Установите `g++` и `curl`:
   ```bash
   sudo dnf install -y gcc-c++ curl
   g++ --version
   ```
2. Скачайте Linux-архив из [релиза `vphpc`](https://github.com/KnopMops/vondic-new/releases/tag/vphpc), распакуйте и выдайте права:
   ```bash
   chmod +x ./vphpc
   ./vphpc --version
   ```

---

## 3. Автогенерация рантайма (AST Tree-Shaking)

Во время `vphpc build` или `vphpc emit` компилятор сканирует AST и подключает только нужные подсистемы:

| Что использует ваш PHP-код | Автоматически генерируемые модули |
|---|---|
| `echo`, классы, массивы, JSON, `.env`/`.cfg` | `core` |
| `log_info`, `log_error`, `log_security`, ... | `+ log` |
| `pg_*`, `jwt_*`, `argon2_*`, `vproto_*`, `cache_*`, `sha256_hex` | `+ crypto_cache_pg` |
| `kv_*`, `mail_send`, `http_get`, `http_post_json`, `req_*`, `geoip_lookup` | `+ store_net` |
| `ws_start`, `ws_broadcast`, `ws_online_users` | `+ ws` |
| `vphp_http_serve` | `+ http` (ThreadPool, Keep-Alive, SPA, Site Gate) |

Обычный CLI-скрипт компилируется с одним модулем `core` за доли секунды, а полноценный сервер получает HTTP/WS/PG/Crypto автоматически.

---

## 4. Настройка `vphp.cfg` и `.env`

### `vphp.cfg` (параметры компиляции)
```ini
[compiler]
entry = index.php
out_dir = build
name = app-server
keep_cpp = false
opt = -O3

[app]
title = My VPHP v1.0 App
```

### `.env` (секреты, БД и логирование — не коммитится в Git!)
```ini
APP_PORT=8080
LOG_LEVEL=info
LOG_HTTP=true
LOG_SQL=false
LOG_COLOR=true
LOG_FILE=logs/app.log
STRICT_SITE_API=false

JWT_SECRET=your_random_secret
PG_HOST=127.0.0.1
PG_PORT=5432
PG_USER=postgres
PG_PASS=postgres
PG_DB=mydb
```

---

## 5. Команды CLI и запуск

```bash
# Создать стартовый проект в текущей папке
./vphpc init

# Собрать нативный бинарник (Windows -> build/app-server.exe, Linux -> build/app-server)
./vphpc build --prod

# Собрать и сразу запустить
./vphpc run

# Вывести полностью автономный C++20 файл (компилируется без -Iruntime!)
./vphpc emit index.php -o build/standalone.cpp
```

---

## 6. Vondic Public API v1 (по API-ключу `X-API-Key`)

Внутренние маршруты `/api/*` защищены от прямых запросов и доступны только с сайта Vondic.
Для сторонних сайтов, бэкендов и ботов открыт **Public API v1** по заголовку `X-API-Key: vkey_...` (ваш личный ключ и ключи OAuth-приложений доступны в **Настройки → OAuth и Public API**).

### Проверка авторизации пользователя (`POST /public/v1/auth/me`)
```bash
curl -X POST http://127.0.0.1:8080/public/v1/auth/me \
  -H "Content-Type: application/json" \
  -H "X-API-Key: vkey_ВАШ_КЛЮЧ" \
  -d '{"token": "JWT_ПОЛЬЗОВАТЕЛЯ"}'
```
Ответ:
```json
{
  "authenticated": "true",
  "id": "usr_...",
  "username": "andrew",
  "display_name": "Andrew",
  "avatar_url": ""
}
```

### Авторизация OAuth 2.0 на стороннем сайте
1. Направьте пользователя на страницу согласия Vondic:
   ```text
   https://YOUR_VONDIC_DOMAIN/oauth/authorize?client_id=vapp_...&app_name=MySite
   ```
2. После подтверждения пользователь вернётся на ваш `redirect_uri?code=vcode_...`.
3. Обменяйте `code` на `access_token` через Public API:
   ```bash
   curl -X POST http://127.0.0.1:8080/public/v1/oauth/token \
     -H "Content-Type: application/json" \
     -H "X-API-Key: vkey_ВАШ_КЛЮЧ" \
     -d '{"code":"vcode_...","client_id":"vapp_...","client_secret":"sec_..."}'
   ```
4. Получите профиль пользователя через `POST /public/v1/oauth/userinfo` или `POST /public/v1/auth/me` с `X-API-Key` и `{"token": "ACCESS_TOKEN"}`.

### Bot API через Public API (`X-API-Key` + токен бота `vbot_...`)
- `POST /public/v1/bot/getMe` — тело `{"token": "vbot_..."}`
- `POST /public/v1/bot/getUpdates` — тело `{"token": "vbot_...", "offset": "0"}`
- `POST /public/v1/bot/sendMessage` — тело `{"token": "vbot_...", "chat_id": "...", "text": "Привет!"}`
