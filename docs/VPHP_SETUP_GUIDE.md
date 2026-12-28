# Гайд по установке и настройке VPHP Compiler (v0.5.0)

**Официальный релиз компилятора:** [github.com/KnopMops/vondic-new/releases/tag/vphpc](https://github.com/KnopMops/vondic-new/releases/tag/vphpc)

Этот гайд описывает установку базовой сборки **VPHP** (компилятор `vphpc` + модульный C++20-рантайм `runtime/`), создание первого проекта и сборку под Windows и Rocky Linux 9.

---

## 1. Состав базовой сборки VPHP

После распаковки архива релиза `vphpc` вы получите готовую структуру:

```text
my-vphp-app/
├── vphpc.exe (или vphpc на Linux)   # Компилятор PHP -> C++20
├── runtime/                         # Модульный C++20-рантайм (без внешних DLL)
│   ├── vphp_runtime.hpp             # Единая точка подключения
│   ├── vphp_core.hpp                # Типы, Array, строки, JSON, .env, XSS-санитайзеры
│   ├── vphp_http.hpp                # HTTP/1.1 ThreadPool, Keep-Alive, SPA, Site Gate
│   ├── vphp_ws.hpp                  # WebSocket RFC 6455
│   ├── vphp_crypto_cache_pg.hpp     # SHA-256, JWT, Argon2id, VProto AEAD, LRU, PG Pool
│   ├── vphp_log.hpp                 # Цветной логгер (консоль + файл)
│   └── vphp_store_net.hpp           # KV-хранилище, SMTP, HTTP-клиент, GeoIP
├── vphp.cfg                         # Конфигурация компилятора
├── .env.example                     # Шаблон переменных окружения
└── index.php                        # Стартовый HTTP-сервер
```

---

## 2. Установка зависимостей

### Windows 10 / 11
1. Установите **MinGW-w64 GCC 13/14+** (поддержка C++20) и добавьте `bin/` в `PATH`.
   Проверьте в PowerShell:
   ```powershell
   g++ --version
   ```
2. Скачайте сборку из [релиза `vphpc`](https://github.com/KnopMops/vondic-new/releases/tag/vphpc) и распакуйте в папку проекта.

### Rocky Linux 9 / Linux
1. Установите `g++` и `curl`:
   ```bash
   sudo dnf install -y gcc-c++ curl
   g++ --version
   ```
2. Скачайте Linux-архив из [релиза `vphpc`](https://github.com/KnopMops/vondic-new/releases/tag/vphpc), распакуйте и выдайте права:
   ```bash
   chmod +x ./vphpc
   ```

---

## 3. Настройка `vphp.cfg` и `.env`

### `vphp.cfg` (параметры компиляции)
```ini
[compiler]
entry = index.php
out_dir = build
name = app-server
keep_cpp = false
opt = -O3

[app]
title = My VPHP App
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

## 4. Минимальный сервер на VPHP (`index.php`)

```php
<?php

function handle(string $method, string $path, string $body): string {
    $clean = path_clean($path);
    if ($method === "GET" && $clean === "/health") {
        return json_encode(["status" => "ok", "app" => cfg("title")]);
    }
    return json_encode(["message" => "Hello from native VPHP!", "path" => $clean]);
}

env_load(".env");
$port = env_int("APP_PORT");
if ($port === 0) {
    $port = 8080;
}
log_info("Запуск сервера на порту {$port}");
vphp_http_serve($port, "handle");
```

### Сборка и запуск
```bash
# Windows:
.\vphpc.exe build --prod
.\build\app-server.exe

# Rocky Linux:
./vphpc build --prod --target linux
./build/app-server
```

---

## 5. Vondic Public API v1 (по API-ключу `X-API-Key`)

Внутренние маршруты `/api/*` защищены от прямых запросов и доступны только с сайта Vondic.
Для сторонних сайтов, бэкендов и ботов открыт **Public API v1** по заголовку `X-API-Key: vkey_...` (ключ выдаётся при создании OAuth-приложения в **Настройки → OAuth и Public API**).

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
