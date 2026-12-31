# VPHP Compiler (`vphpc` v1.4.0)

Нативный компилятор PHP 8.x -> C++20 -> одиночный исполняемый бинарник (Windows x64 / Linux x64) с автогенерируемым встроенным рантаймом (HTTP + WebSocket + PostgreSQL + Redis + Embedded SQL/PDO + Apache Kafka + Native TLS SMTP + Argon2/JWT/AEAD) и нулевыми внешними зависимостями.

### Новое в v1.4.0 (Драйверы и стандартный I/O с tree-shaking)
- **Нативный zero-dependency Redis RESP2/RESP3 TCP-клиент:** `redis_connect()`, `redis_cmd()`, `redis_get/set/del/exists/incr/expire()`, `redis_hget/hset()`, `redis_lpush/rpop()`, `redis_publish()`, `redis_close()` — авто-реконнект, `AUTH`, `SELECT`, ноль внешних библиотек
- **Встроенный локальный SQL-движок + единый PDO API:** `pdo_connect("sqlite::memory:" | "sqlite:app.db" | "pgsql:...")`, `pdo_exec()`, `pdo_query()`, `pdo_query_one()`, `pdo_close()` с параметризованными запросами (`?` и `$1`), `CREATE TABLE` / `INSERT` / `SELECT` (`WHERE`, `AND`, `ORDER BY`, `LIMIT`) / `UPDATE` / `DELETE`, атомарной записью на диск и прозрачным роутингом `pgsql:` в пул PostgreSQL
- **Универсальный HTTP-клиент:** `http_request($method, $url, $headers, $body, $timeoutMs)` и `http_request_async(...)` с поддержкой всех методов (`GET/POST/PUT/PATCH/DELETE/HEAD/OPTIONS`), кастомных заголовков, таймаутов, кода ответа и заголовков ответа
- **Полный tree-shaking:** модули `redis` и `db` включаются в генерируемый C++ только если код вызывает `redis_*` или `pdo_*`, сохраняя 100% обратную совместимость существующих проектов

### Новое в v1.3.0 (PHP 8.x совместимость + DX CLI)
- **Совместимость с PHP 8.1–8.4:** `declare(strict_types=1)`, `namespace` / `use` (с автозагрузкой **PSR-4** из `composer.json`), чистые и backed **`enum`** (`Role::Admin->value`, `Role::cases()`), `match`, constructor property promotion + `readonly`, полноценные замыкания `function(...) use (...) { ... }`, `try / catch / finally`, null-safe `?->`, nullable `?T` и union-типы `T1|T2|null`
- **Стандартная библиотека:** `array_map`, `array_filter`, `array_reduce`, `array_key_exists`, `preg_match`, `preg_replace`, `assert_eq`, `assert_true`
- **DX CLI в одном бинарнике:**
  - `vphpc check [file.php]` — мгновенная проверка синтаксиса и типов без запуска `g++` (с rustc-подобной подсветкой строки ошибки)
  - `vphpc test [file.php|dir]` — встроенный нативный тест-раннер для функций `test_*()`
  - `vphpc fmt <file.php>` — автоформаттер PHP-кода

### Новое в v1.2.0 (по мотивам KPHP)
- **Pre-C++ статический type/semantic checker** (`src/typecheck.rs`) — проверка деклараций, иерархии классов, трейтов, интерфейсов, арности вызовов и циклов до запуска `g++`
- **Параллельная инкрементальная Multi-TU сборка** с FNV-1a кэшем (`--no-cache` для принудительной полной пересборки)
- **Thread-local Request Memory Arena** (4 МБ slab + O(1) reset на каждый HTTP-запрос)
- **Асинхронные Futures**: `fork()`, `wait()`, `wait_all()`, `http_get_async()`, `http_post_json_async()`
- **Рекурсивный `mixed` (`vphp::Value`)** + `json_parse()` / `json_stringify()`, битовые операторы (`& | ^ ~ << >>`), `0x`/`0b` литералы и крипто/байтовые хелперы (`ord`, `chr`, `bin2hex`, `hex2bin`, `base64*`, `sha1_hex`, `hmac_sha1_hex`)
- **PHP стектрейсы** (`php_backtrace()`), HTTP 500 guard на необработанные исключения и graceful shutdown (`SIGINT`/`SIGTERM`)

- **Релизы (готовые бинарники):** https://github.com/KnopMops/vondic-new/releases/tag/vphpc
- **Руководство по установке и запуску:** [SETUP_GUIDE.md](./SETUP_GUIDE.md)
- **Лицензия:** [LICENSE](./LICENSE) (Часть B — компилятор VPHP бесплатен и свободен для использования в личных и коммерческих проектах)

## Быстрая сборка из исходников

Требуется Rust (`cargo`) и компилятор C++20 (`g++` / MinGW-w64 на Windows, `g++` + `libssl-dev` на Linux):

```bash
cargo build --release
```

Собранный компилятор появится в `target/release/vphpc` (`target\release\vphpc.exe` на Windows).

## Основные команды `vphpc`

- `vphpc build` — сборка проекта по `vphp.cfg` (автоматически монтирует `.env` и генерирует `.vphp_stubs.php` для IDE)
- `vphpc build --prod --target linux -o build/server` — продакшн-сборка под Linux
- `vphpc watch` — горячая пересборка и перезапуск при сохранении `.php` файлов
- `vphpc run` — быстрая сборка и запуск

## Сборка релизного архива

- Windows: `./package-release.ps1`
- Linux: `./package-release.sh`