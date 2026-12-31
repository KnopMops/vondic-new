<p align="center">
  <img src="./assets/vphp-logo.jpg" alt="VPHP Compiler Logo" width="680" />
</p>

<h1 align="center">VPHP Compiler (<code>vphpc</code> v1.6.0)</h1>

<p align="center">
  <strong>Нативный AOT-компилятор PHP 8.x → C++20 → одиночный исполняемый бинарник (Windows x64 / Linux x64)</strong><br/>
  Встроенный HTTP/WebSocket-сервер · Gzip · SSE-стриминг · Prometheus <code>/metrics</code> · PostgreSQL · Redis · Embedded SQL/PDO · Kafka · Native TLS SMTP · Argon2/JWT/AEAD · <strong>Нативный LSP-сервер + VS Code расширение</strong><br/>
  <strong>Ноль внешних зависимостей в рантайме.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-v1.6.0-6366f1?style=flat-square" alt="Version v1.6.0" />
  <img src="https://img.shields.io/badge/PHP-8.1--8.4-8B5CF6?style=flat-square" alt="PHP 8.x" />
  <img src="https://img.shields.io/badge/target-C%2B%2B20%20Native-22D3EE?style=flat-square" alt="C++20 Native" />
  <img src="https://img.shields.io/badge/IDE-Native%20LSP%20%2B%20VS%20Code-a855f7?style=flat-square" alt="Native LSP" />
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20x64-0ea5e9?style=flat-square" alt="Platforms" />
  <img src="https://img.shields.io/badge/dependencies-Zero%20Runtime%20Deps-10b981?style=flat-square" alt="Zero Dependencies" />
</p>

---

## Зачем VPHP?

VPHP берёт привычный код на **PHP 8.x**, проверяет синтаксис и типы на лету (`vphpc check`), транспилирует в чистый **C++20** и собирает **один автономный нативный бинарник** с автогенерируемым рантаймом (tree-shaking включает только те модули, которые реально использует ваш код).

| Возможность | VPHP `v1.6.0` | PHP-FPM 8.x | KPHP (VK) | Go |
|---|:---:|:---:|:---:|:---:|
| Одиночный нативный бинарник (0 зависимостей) | ✅ | ❌ | ⚠️ (требует Linux-сервисы) | ✅ |
| Поддержка Windows x64 + Linux x64 | ✅ | ✅ | ❌ (только Linux) | ✅ |
| Встроенный HTTP + WebSocket + Gzip + SSE + `/metrics` | ✅ | ❌ (нужен Nginx) | ⚠️ | ⚠️ (библиотеки) |
| Встроенные драйверы (PostgreSQL, Redis, SQLite/PDO, Kafka, SMTP) | ✅ (zero-deps) | ⚠️ (extensions) | ⚠️ | ⚠️ (пакеты) |
| PHP 8.x синтаксис (`enum`, `match`, `readonly`, closures, PSR-4) | ✅ | ✅ | ⚠️ (частично) | — |
| Встроенный `check`, `test`, `fmt`, `watch`, `lsp`, шаблоны `init` | ✅ | ❌ | ❌ | ✅ |

---

## Производительность (реальные замеры `vphpc v1.5.0 --prod`)

Запуск [benchmarks/bench_vphp.php](./benchmarks/bench_vphp.php) (`-O3`, нативный Windows x64 бинарник):

| Тест | Результат | Скорость / Эффективность |
|---|---|---|
| **JSON `json_encode` × 10 000 объектов** (638 КБ) | **7 мс** | ~1.4 млн объектов/сек |
| **Встроенный SQL/PDO** (500 `INSERT` + `ORDER BY DESC LIMIT 1`) | **2 мс** | 250 000 ops/sec in-memory |
| **Нативный Gzip × 20** (83.9 КБ → 4.5 КБ JSON) | **5 мс** | **~335 МБ/с**, сжатие **в 18.5×** (95% экономии) |
| **CPU `fib(36)`** (29.8 млн рекурсивных вызовов с PHP-стектрейсом) | **1 009 мс** | Нативный C++20 код |
| **Статическая проверка крупного проекта** (473 функции, 10 классов) | **36.3 мс** | Мгновенно, без вызова `g++` |

---

## Быстрый старт (за 30 секунд)

### 1. Сборка компилятора из исходников
Требуется Rust (`cargo`) и компилятор C++20 (`g++` / MinGW-w64 на Windows, `g++` + `libssl-dev` на Linux):

```bash
cargo build --release
```
Готовый компилятор появится в `target/release/vphpc` (`target\release\vphpc.exe` на Windows).
Готовые релизные бинарники: https://github.com/KnopMops/vondic-new/releases/tag/vphpc

### 2. Создание проекта из шаблона

```bash
# REST API с Gzip, SSE (/events) и Prometheus (/metrics)
vphpc init my-api --template api

# Автономный CRUD-сервис со встроенной SQL-БД (без установки Postgres/MySQL)
vphpc init my-crud --template crud

# Realtime HTTP + WebSocket сервер
vphpc init my-ws --template ws

# Лёгкая нативная CLI-утилита (минимальный бинарник без HTTP)
vphpc init my-cli --template cli
```

### 3. Проверка, тесты и продакшн-сборка

```bash
vphpc check                     # Мгновенная проверка синтаксиса и типов (без g++)
vphpc test tests/               # Запуск юнит-тестов test_*() в нативном коде
vphpc fmt index.php             # Автоформатирование исходников
vphpc lsp                       # Запуск нативного Language Server (JSON-RPC stdio)
vphpc watch                     # Горячая пересборка при сохранении .php
vphpc build --prod              # Продакшн-сборка с -O3, strip и Multi-TU кэшем
vphpc build --prod --target linux -o build/server
```

---

## Возможности по версиям

### v1.6.0 — Нативный LSP-сервер (`vphpc lsp`) и расширение VS Code / Antigravity
- **Встроенный Language Server (`vphpc lsp`):** чистый zero-dependency JSON-RPC 2.0 / LSP 3.17 сервер по stdio прямо внутри бинарника `vphpc`.
- **Возможности IDE в реальном времени:**
  - Живые диагностики (`textDocument/publishDiagnostics`) — ошибки лексера, парсера и статического typecheck подсвечиваются при наборе кода за ~2 мс (без запуска `g++`).
  - Автодополнение (`textDocument/completion`) — все встроенные функции рантайма (автоматически индексируются из `vphp_stubs.php`), ключевые слова PHP 8.x и символы текущего файла.
  - Документация при наведении (`textDocument/hover`), Go-to-Definition (`textDocument/definition`), Outline (`textDocument/documentSymbol`) и форматирование (`textDocument/formatting`).
- **Готовое расширение для VS Code / Antigravity ([editors/vscode-vphp](./editors/vscode-vphp)):** не требует `npm install`, включает подсветку `vphp.cfg`, автозапуск `vphpc lsp` и команды `VPHP: Check / Build / Test`.

### v1.5.0 — Production-сервер: Gzip, SSE/Стриминг, Prometheus `/metrics` и шаблоны
- **Нативное HTTP Gzip-сжатие (zero-dependency RFC 1951/1952):** LZ77 + Huffman DEFLATE + CRC32 прямо в C++20 рантайме (`gzip_compress()`, `gzip_decompress()`, `http_set_gzip(bool)`). Автоматически сжимает текстовые/JSON-ответы ≥ 1 КБ при наличии `Accept-Encoding: gzip` с заголовками `Content-Encoding: gzip` и `Vary: Accept-Encoding`.
- **SSE (Server-Sent Events) и Chunked-стриминг:** `sse_event()`, `sse_response()`, `stream_response()` (`text/event-stream`, `X-Accel-Buffering: no`, `Transfer-Encoding: chunked`) + произвольные HTTP-статусы и MIME через `http_response($status, $contentType, $body)`.
- **Встроенный мониторинг Prometheus `/metrics`:** атомарные счётчики `vphp_uptime_seconds`, `vphp_http_requests_total`, `vphp_http_errors_total`, `vphp_http_active_connections`, `vphp_http_request_duration_ms_sum`, `vphp_http_gzip_saved_bytes_total` + пользовательские метрики `metrics_inc()`, `metrics_gauge()`, `metrics_observe_ms()`, `metrics_export_prometheus()` и `http_enable_metrics(true)`.
- **Шаблоны проектов и бенчмарки:** `vphpc init [dir] --template api|crud|ws|cli` и воспроизводимый [benchmarks/bench_vphp.php](./benchmarks/bench_vphp.php).

### v1.4.0 — Драйверы и стандартный I/O (с полным tree-shaking)
- **Нативный Redis RESP2/RESP3 TCP-клиент:** `redis_connect()`, `redis_cmd()`, `redis_get/set/del/exists/incr/expire()`, `redis_hget/hset()`, `redis_lpush/rpop()`, `redis_publish()` — авто-реконнект, `AUTH`, `SELECT`, ноль внешних зависимостей.
- **Встроенный локальный SQL-движок + единый PDO API:** `pdo_connect("sqlite::memory:" | "sqlite:app.db" | "pgsql:...")`, `pdo_exec()`, `pdo_query()`, `pdo_query_one()`, `pdo_close()` с параметрами `?` / `$1`, `CREATE TABLE` / `INSERT` / `SELECT` (`WHERE`/`AND`/`ORDER BY`/`LIMIT`) / `UPDATE` / `DELETE`, атомарным сохранением на диск и прозрачным роутингом `pgsql:` в пул PostgreSQL.
- **Универсальный HTTP-клиент:** `http_request($method, $url, $headers, $body, $timeoutMs)` и `http_request_async(...)` для всех методов (`GET/POST/PUT/PATCH/DELETE/HEAD/OPTIONS`).
- **Стандартный файловый I/O:** `file_exists()`, `is_dir()`, `mkdir_p()`, `unlink()`, `file_get_contents()`, `file_put_contents()`.

### v1.3.0 — PHP 8.x совместимость и DX CLI
- **PHP 8.1–8.4:** `declare(strict_types=1)`, `namespace` / `use` + автозагрузка **PSR-4** из `composer.json`, чистые и backed **`enum`** (`Role::Admin->value`, `Role::cases()`), `match`, constructor property promotion + `readonly`, полноценные замыкания `function(...) use (...) { ... }`, `try / catch / finally`, null-safe `?->`, nullable `?T` и union-типы `T1|T2|null`.
- **Stdlib:** `array_map`, `array_filter`, `array_reduce`, `array_key_exists`, `preg_match`, `preg_replace`, `strval/intval/floatval/boolval/intdiv`, `assert_eq`, `assert_true`.
- **DX CLI:** `vphpc check` (с rustc-подобной подсветкой строки ошибки), `vphpc test`, `vphpc fmt`.

### v1.2.0 — Архитектура по мотивам KPHP
- **Pre-C++ статический type/semantic checker** (`src/typecheck.rs`) до запуска `g++`.
- **Параллельная инкрементальная Multi-TU сборка** с FNV-1a хэш-кэшем (`--no-cache` для полной пересборки).
- **Thread-local Request Memory Arena** (4 МБ slab + O(1) сброс на каждый запрос).
- **Асинхронные Futures:** `fork()`, `wait()`, `wait_all()`, `http_get_async()`, `http_post_json_async()`.
- **Рекурсивный `mixed` (`vphp::Value`)**, `json_parse()` / `json_stringify()`, битовые операторы, крипто/байтовые хелперы (`ord`, `chr`, `bin2hex`, `hex2bin`, `base64*`, `sha1_hex`, `hmac_sha1_hex`).
- **PHP стектрейсы** (`php_backtrace()`), HTTP 500 guard и graceful shutdown (`SIGINT`/`SIGTERM`).

---

## Пример Production-сервера на VPHP

```php
<?php
declare(strict_types=1);

enum Role: string {
    case Admin = "admin";
    case User = "user";
}

function handle(string $method, string $path, string $body): string {
    $clean = path_clean($path);

    if ($method === "GET" && $clean === "/health") {
        return json_encode(["status" => "ok", "role" => Role::Admin->value]);
    }

    if ($method === "GET" && $clean === "/events") {
        $stream = sse_event("message", json_encode(["text" => "Hello via SSE!"]), "1");
        return sse_response($stream);
    }

    metrics_inc("api_requests_total");
    return http_response(200, "application/json; charset=utf-8", json_encode([
        "engine" => "VPHP v1.5.0",
        "path" => $clean,
    ]));
}

env_load(".env");
http_set_gzip(true);
http_enable_metrics(true); // Автоматически отдаёт Prometheus на GET /metrics
vphp_http_serve(8080, "handle");
```

---

## Документация и сборка релиза

- **Подробное руководство по установке и запуску:** [SETUP_GUIDE.md](./SETUP_GUIDE.md)
- **Релизные архивы:** `./package-release.ps1` (Windows) / `./package-release.sh` (Linux)
- **Лицензия:** [LICENSE](./LICENSE) (Часть B — компилятор VPHP бесплатен и свободен для личного и коммерческого использования)
