# Гайд по установке VPHP Compiler v2.5.0 и Vondic Public API v1

**Официальный репозиторий и релизы VPHP:** [github.com/KnopMops/vphp-compilator/releases/tag/v2.5.0](https://github.com/KnopMops/vphp-compilator/releases/tag/v2.5.0)  
**Базовые пакеты (`vphpc select`):** [github.com/KnopMops/vphp-base-packages](https://github.com/KnopMops/vphp-base-packages)

**VPHP v2.4.0** — полностью самодостаточный AOT-компилятор PHP 8.1–8.4 → C++20 (написан на Rust). Компилятор анализирует AST проекта и автоматически генерирует в бинарник только реально используемые модули рантайма (`core`, `log`, `crypto_cache_pg`, `store_net`, `ws`, `redis`, `db`, `http`).

---

## 1. Установка зависимостей

### Windows 10 / 11
1. Установите **MinGW-w64 GCC 13/14+** (поддержка C++20) и добавьте `bin/` в `PATH`:
   ```powershell
   g++ --version
   ```
2. Скачайте `vphp-v2.4.0-windows-x64.zip` (или `vphpc-v2.4.0-windows-x64.exe`) из [GitHub Releases (`v2.4.0`)](https://github.com/KnopMops/vphp-compilator/releases/tag/v2.4.0).
3. Проверьте версию:
   ```powershell
   .\vphpc.exe --version
   # vphpc 2.4.0 (Rust -> C++20 Native PHP, Auto-Generated Zero-Dependency Runtime)
   ```

### Linux (Ubuntu / Debian / Rocky Linux)
1. Установите `g++`, OpenSSL, Argon2id и SQLite3 dev-библиотеки:
   ```bash
   sudo apt-get update && sudo apt-get install -y g++ libssl-dev libargon2-dev libsqlite3-dev
   ```
2. Скачайте `vphpc-v2.4.0-linux-x64` (или `vphp-v2.4.0-linux-x64.tar.gz`) из [GitHub Releases (`v2.4.0`)](https://github.com/KnopMops/vphp-compilator/releases/tag/v2.4.0):
   ```bash
   chmod +x ./vphpc-v2.4.0-linux-x64
   sudo mv ./vphpc-v2.4.0-linux-x64 /usr/local/bin/vphpc
   vphpc --version
   ```

---

## 2. Автогенерация рантайма (AST Tree-Shaking)

| Что использует ваш PHP-код | Автоматически генерируемые модули |
|---|---|
| `echo`, классы, `enum`, `match`, массивы, JSON, `.env`/`.cfg` | `core` |
| `log_info`, `log_error`, `log_security`, ... | `+ log` |
| `pg_*`, `jwt_*`, `argon2_*`, `vproto_*`, `cache_*`, `sha256_hex` | `+ crypto_cache_pg` (PG TLS `SSLRequest` + пул 2–64 + SCRAM-SHA-256 + AES-256-GCM) |
| `redis_*` | `+ redis` (пул 2–64 + TLS `rediss://` + 1-RTT pipelining) |
| `pdo_*` | `+ db` (нативный `libsqlite3` с WAL/ACID/JOIN/prepared + PG DSN) |
| `kv_*`, `mail_send`, `http_request*`, `kafka_*`, `req_*` | `+ store_net` |
| `ws_start`, `ws_start_tls`, `ws_broadcast`, `ws_online_users` | `+ ws` (lock-free WS + WSS TLS 1.2/1.3) |
| `vphp_http_serve`, `vphp_http_serve_tls`, `http_enable_tls`, `http_enable_auto_tls` | `+ http` (`epoll`/`WSAPoll` реактор + HTTP/1.1 & **HTTP/2 ALPN** + **Auto-TLS ACME v2** + HSTS + Gzip + SSE + `/metrics`) |

---

## 3. Команды CLI и запуск

```bash
vphpc init my-app --template api     # Создать стартовый проект (api | crud | ws | cli)
vphpc select                         # Интерактивный выбор базовых пакетов
vphpc check                          # Проверка типов и синтаксиса за миллисекунды
vphpc test tests/                    # Нативный запуск юнит-тестов test_*()
vphpc build --prod --argon2 --sqlite # Продакшн-сборка (-O3 + Multi-TU + PCH + strip)
vphpc watch                          # Горячая пересборка при сохранении .php
vphpc update                         # Самообновление vphpc с проверкой SHA-256
```

---

## 4. Vondic Public API v1 (по API-ключу `X-API-Key`)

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
